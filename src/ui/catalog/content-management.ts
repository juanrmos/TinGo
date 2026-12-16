import { createContentClient, contentSet, type ContentReviewComparison } from '../../infrastructure/http/content-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import type { ContentRequest, ContentSet, CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service';
import type { CatalogEntry, CatalogWorkspace, EditableContent } from '../../application/catalog/workspace-service';
import { renderContentEditor, ContentEditorError } from './content-editor';
import { bindMediaManagement } from './media-management';
import { bindContentTabs } from './content-tabs';
import { renderBreadcrumbs, type Crumb } from '../shared/breadcrumbs';
import { renderProposalDetails } from './content-proposal-details';
import { isPlaceKind, matchingCategoryForKind, type PlaceKind } from './place-kinds';
import { createRowMenu, type RowMenuItem } from '../shared/row-menu';
import { renderContentComparison } from './content-comparison';
import { createStatusBadge, setSidebarActionCount } from '../shared/status-badge';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Feedback } from '../feedback/feedback';
import { guardLeave } from '../feedback/leave-guard';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';
import { proposalStateMessage } from '../../i18n/workspace-labels';
import { normalizeHttpUrl, sanitizeHttpUrlInput, sanitizeSingleLineText } from './place-inputs';

const messages: Record<string, WorkspaceMessageKey> = {
  invalid_input: 'workspacePlacesErrorInvalidInput',
  invalid_publication: 'workspacePlacesErrorInvalidPublication',
  category_in_use: 'workspacePlacesErrorCategoryInUse',
  conflict: 'workspacePlacesErrorConflict',
  stale_public_base: 'workspacePlacesErrorStaleBase',
  public_id_conflict: 'workspacePlacesErrorPublicId',
  logical_id_conflict: 'workspacePlacesErrorLogicalId',
  blocked_request: 'workspacePlacesErrorBlocked',
  reauthentication_required: 'workspacePlacesErrorReauthentication',
  invalid_credentials: 'workspacePlacesErrorInvalidCredentials',
  csrf_failed: 'workspacePlacesErrorCsrfFailed',
  empty_request: 'workspacePlacesErrorEmpty',
  not_found: 'workspacePlacesErrorNotFound',
  temporarily_unavailable: 'workspacePlacesErrorUnavailable'
};
// Place view wording: the same failures without the proposal vocabulary.
const placeMessages: Record<string, WorkspaceMessageKey> = {
  conflict: 'workspacePlacesPlaceErrorConflict',
  stale_public_base: 'workspacePlacesPlaceErrorStaleBase',
  blocked_request: 'workspacePlacesPlaceErrorBlocked'
};
type Selection = { kind: 'category' | 'place'; index: number };
const empty = (): CatalogWorkspace => ({ categories: [], places: [], businesses: [], media: [], sources: [], requests: [], truncated: false });
export function bindContentManagement(surface: HTMLElement, language: WorkspaceLanguage, { alerts, confirm }: Feedback, sessionLost: () => void) {
  const element = surface.querySelector<HTMLElement>('#content-management');
  if (!element) return { close() {}, setAccount(_value: PublicAccount | null) {}, destroy() {} };
  const pane: HTMLElement = element, events = new AbortController(), client = createContentClient(), auth = createAuthClient();
  const find = <T extends HTMLElement>(id: string) => pane.querySelector<T>('#' + id)!;
  const opener = surface.querySelector<HTMLButtonElement>('#content-open')!;
  const form = find<HTMLFormElement>('content-editor'), titleInput = find<HTMLInputElement>('content-proposal-title'), reviewNote = find<HTMLTextAreaElement>('content-review-note');
  let principal: PublicAccount | null = null, current: ContentRequest | null = null;
  let catalog = empty(), set: ContentSet = { categories: [], places: [] }, selection: Selection | null = null;
  let editor: ReturnType<typeof renderContentEditor> | undefined;
  // True while the record view edits one place started from the Places tab, so it hides the proposal wrapper.
  let placeFlow = false;
  let busy = false, dirty = false, needsReload = false, unlocked = false, generation = 0;
  let comparison: ContentReviewComparison | null = null, comparisonState: 'idle' | 'loading' | 'ready' | 'stale' | 'failed' = 'idle', comparisonGeneration = 0;
  let media: ReturnType<typeof bindMediaManagement> | undefined;
  // The record view is titled after what opened it: a new place is not presented as a generic proposal.
  const defaultRecordTitle: WorkspaceMessageKey = 'workspacePlacesRecordTitle';
  let recordTitle: WorkspaceMessageKey = defaultRecordTitle;
  let query = '', totals = { places: 0, categories: 0, proposals: 0, pending: 0 }, rowsEvents = new AbortController(), searchTicket = 0, searchTimer = 0;
  type PagedTab = 'places' | 'proposals' | 'categories';
  const pagedTabs: readonly PagedTab[] = ['places', 'proposals', 'categories'];
  const paging: Record<PagedTab, { page: number; size: number }> = {
    places: { page: 1, size: 10 },
    proposals: { page: 1, size: 10 },
    categories: { page: 1, size: 10 }
  };
  function resetPages(target?: PagedTab) {
    for (const tab of target ? [target] : pagedTabs) paging[tab].page = 1;
  }
  const allowed = () => principal && !principal.passwordChangeRequired && ['administrator', 'operator'].includes(principal.role);
  const blocked = () => Boolean(current?.blockedByRemovalId || current?.members.length || current?.categories.some((r) => r.redacted) || current?.places.some((r) => r.redacted));
  const editable = () => current?.state === 'draft' && !blocked() && !needsReload;
  // A new proposal exists only in this pane until its first save: the server creates the draft then, so leaving never leaves an empty draft behind.
  const unsaved = () => current !== null && current.id === '';
  const unsavedProposal = (): ContentRequest => ({ id: '', authorId: principal?.id ?? '', state: 'draft', version: '0', submittedVersion: null, submittedBy: null,
    decidedBy: null, rejectionReason: null, title: null, reviewNote: null, authorEmail: '', submittedByEmail: null, decidedByEmail: null, blockedByRemovalId: null, decisionCatalogRevision: null, createdAt: '', updatedAt: '', submittedAt: null, decidedAt: null,
    members: [], categories: [], places: [] });
  const entries = () => selection?.kind === 'category' ? set.categories : set.places;
  function controls() {
    find('content-record').hidden = !current;
    find('content-dirty').hidden = !dirty;
    language.set(find('content-record-title'), recordTitle);
    // A single place is edited as a place: proposal wording and controls stay in the Proposals tab.
    const solo = placeFlow && Boolean(current);
    find('content-record').dataset.flow = solo ? 'place' : 'proposal';
    language.set(find('content-save'), solo ? 'workspacePlacesPlaceSave' : 'workspacePlacesSaveDraft');
    language.set(find('content-submit'), solo ? 'workspacePlacesPlaceSubmit' : 'workspacePlacesSubmit');
    language.set(find('content-dirty'), solo ? 'workspacePlacesPlaceDirty' : 'workspacePlacesDirty');
    language.set(find('content-reload'), solo ? 'workspacePlacesPlaceReload' : 'workspacePlacesReload');
    find('content-reload').hidden = !(current && needsReload && !unsaved());
    // A draft is the expected state of a place being edited; only a different state (e.g. awaiting review) is worth naming.
    if (current && solo && current.state === 'draft') language.clear(find('content-summary'));
    else if (current && solo) language.set(find('content-summary'), 'workspaceFormatValue', { value: { message: proposalStateMessage[current.state] } });
    else if (current) language.set(find('content-summary'), blocked() ? 'workspacePlacesSummaryBlocked' : 'workspacePlacesSummary', { state: { message: proposalStateMessage[current.state] }, categories: set.categories.length, places: set.places.length });
    else language.clear(find('content-summary'));
    pane.setAttribute('aria-busy', String(busy));
    pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button').forEach((control) => {
      control.disabled = busy && control.id !== 'content-back';
    });
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button:not([data-step-control])').forEach((control) => { control.disabled = busy || !editable(); });
    for (const id of ['content-save', 'content-submit', 'content-new-category', 'content-new-place', 'content-record-new-category', 'content-record-new-place']) find<HTMLButtonElement>(id).disabled = busy || needsReload || Boolean(current && !editable());
    find<HTMLButtonElement>('content-save').disabled ||= !current || !dirty || unsaved() && set.categories.length + set.places.length === 0;
    find<HTMLButtonElement>('content-submit').disabled ||= !current || dirty || set.categories.length + set.places.length === 0;
    find('content-source-options').hidden = !editable() || selection?.kind !== 'place' || !(editor?.showsSources() ?? false);
    titleInput.disabled = busy || !current || !editable();
    find('content-reopen').hidden = !(current?.state === 'rejected' && !blocked());
    find('content-discard').hidden = !(current && current.id !== '' && current.state === 'draft' && !blocked());
    const review = current?.state === 'submitted' && principal?.role === 'administrator' && !blocked() && !needsReload;
    find('content-review').hidden = !review;
    find('content-reauth').hidden = unlocked;
    find('content-decision').hidden = !unlocked;
    find<HTMLButtonElement>('content-decide').disabled = busy || find<HTMLSelectElement>('content-outcome').value === 'approved' && comparisonState !== 'ready';
    find<HTMLButtonElement>('content-comparison-retry').disabled = busy || comparisonState === 'loading';
    const primary = current && editable() ? (dirty ? 'content-save' : 'content-submit') : null;
    for (const id of ['content-save', 'content-submit']) find(id).classList.toggle('content-primary', id === primary);
    media?.setDisabled(busy);
    view();
  }
  function capture(validate = false) {
    if (editor && selection && editable()) entries()[selection.index].snapshot = editor.read(validate) as never;
  }
  function showEditor() {
    editor?.destroy(); editor = undefined; form.replaceChildren(); form.hidden = true;
    showComparison();
    if (!selection) return;
    const member = entries()[selection.index]; if (!member?.snapshot) return;
    const options = structuredClone(catalog);
    for (const c of set.categories) if (c.snapshot && c.action === 'upsert' && !options.categories.some((r) => r.entityId === c.entityId)) {
      options.categories.push({ entityId: c.entityId, publicId: c.publicId, version: c.baseHeadVersion, status: 'draft', name: c.snapshot.translations.find((r) => r.locale === 'es')?.name || '' });
    }
    form.hidden = false;
    editor = renderContentEditor(form, language, confirm, selection.kind, member.snapshot, options, !editable(), () => { dirty = true; controls(); }, find('content-source-options'));
  }
  function showComparison() {
    const target = find('content-comparison'), status = find('content-comparison-status'); target.replaceChildren();
    const statusKeys = { loading: 'workspacePlacesComparisonLoading', stale: 'workspacePlacesComparisonStale',
      failed: 'workspacePlacesComparisonFailed', ready: 'workspacePlacesComparisonReady' } as const;
    if (comparisonState === 'idle') language.clear(status); else language.set(status, statusKeys[comparisonState]);
    if (comparisonState !== 'ready' || !selection) return;
    const selected = entries()[selection.index], member = comparison?.members.find(row => row.kind === selection!.kind && row.entityId === selected?.entityId);
    if (!member) return;
    if (member.action === 'withdraw') language.set(status, 'workspacePlacesComparisonReadyWithdraw');
    renderContentComparison(target, language, member.differences, catalog);
  }
  async function loadComparison(request: ContentRequest) {
    comparison = null; comparisonState = 'idle'; const ticket = ++comparisonGeneration, session = generation;
    if (request.state !== 'submitted' || principal?.role !== 'administrator' || blocked()) { showComparison(); return; }
    comparisonState = 'loading'; showComparison(); controls();
    try {
      const result = await client.comparison(request);
      if (session !== generation || ticket !== comparisonGeneration) return;
      comparison = result; comparisonState = result.state;
    } catch (cause) {
      if (session !== generation || ticket !== comparisonGeneration) return;
      if (cause instanceof AuthClientError && ['session_required', 'password_change_required', 'forbidden'].includes(cause.code)) { fail(cause); return; }
      comparisonState = 'failed';
    }
    showComparison(); controls();
  }
  // A stored name is user content; the placeholder for an unnamed entry is a message that follows the language.
  function label(member: EditableContent, kind: Selection['kind']): string | { message: WorkspaceMessageKey } {
    const snapshot = member.snapshot as (CategorySnapshot & PlaceSnapshot) | null;
    return (kind === 'category' ? snapshot?.translations : snapshot?.place_translations)?.find((r) => r.locale === 'es')?.name ||
      catalog[kind === 'category' ? 'categories' : 'places'].find((r) => r.entityId === member.entityId)?.name || { message: kind === 'category' ? 'workspacePlacesNewCategory' : 'workspacePlacesNewPlace' };
  }
  function members() {
    const list = find('content-members'); list.replaceChildren();
    for (const kind of ['category', 'place'] as const) (kind === 'category' ? set.categories : set.places).forEach((member, index) => {
      const row = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
      row.className = 'content-row'; button.className = 'content-record-button';
      language.set(button, member.action === 'withdraw' ? 'workspacePlacesWithdrawLabel' : 'workspaceFormatValue', member.action === 'withdraw' ? { name: label(member, kind) } : { value: label(member, kind) });
      button.addEventListener('click', () => { try { capture(); selection = { kind, index }; showEditor(); controls(); } catch (cause) { fail(cause); } }); row.append(button);
      if (editable()) {
        const remove = document.createElement('button'); remove.type = 'button'; language.set(remove, 'workspacePlacesRemoveMember');
        language.attribute(remove, 'aria-label', 'workspacePlacesRemoveMemberLabel', { name: label(member, kind) });
        remove.addEventListener('click', () => {
          void confirm.ask({ message: 'workspacePlacesRemoveConfirm', tone: 'danger' }).then((accepted) => {
            if (!accepted || !row.isConnected) return;
            capture();
            const rowIndex = Array.from(list.children).indexOf(row);
            (kind === 'category' ? set.categories : set.places).splice(index, 1); selection = null; dirty = true; members(); showEditor(); controls();
            const remaining = list.querySelectorAll<HTMLButtonElement>('.content-record-button');
            (remaining[Math.min(rowIndex, remaining.length - 1)] ?? find('content-record-title')).focus();
          });
        });
        const actions = document.createElement('span'); actions.className = 'content-row-actions';
        actions.append(remove); row.append(actions);
      }
      list.append(row);
    });
    const only = set.categories.length + set.places.length <= 1;
    // A lone member is already shown by the editor, but the list stays while it is editable: it carries the only control to remove it.
    list.hidden = only && !editable() && Boolean(selection && entries()[selection.index]?.snapshot);
  }
  function display(request: ContentRequest) {
    current = request; dirty = false; needsReload = false; unlocked = false;
    titleInput.value = request.title ?? ''; reviewNote.value = ''; renderProposalDetails(find('content-proposal-details'), language, request);
    set = blocked() ? { categories: [], places: [] } : contentSet(request);
    selection = set.places.length ? { kind: 'place', index: 0 } : set.categories.length ? { kind: 'category', index: 0 } : null;
    members(); showEditor(); controls();
    void loadComparison(request);
  }
  function fail(cause: unknown, mutation = false) {
    // A modal dialog covers the alerts, so its own errors stay inside it.
    const report = (key: WorkspaceMessageKey) => { if (dialog.open) language.set(find('content-category-dialog-error'), key); else alerts.error(key); };
    if (cause instanceof ContentEditorError) { report(cause.key); return; }
    const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
    if (['session_required', 'password_change_required', 'forbidden'].includes(code)) { close(); sessionLost(); return; }
    if (['conflict', 'stale_public_base', 'blocked_request'].includes(code) || mutation && ['temporarily_unavailable', 'csrf_failed'].includes(code)) needsReload = true;
    unlocked = false;
    report(placeFlow && placeMessages[code] || messages[code] || messages.temporarily_unavailable);
  }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false, focusId?: string) {
    if (busy || pane.hidden || !allowed()) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let completed = false;
    const ticket = generation; busy = true; alerts.clearErrors(); controls();
    try { const result = await operation(); if (ticket === generation) { complete(result); completed = true; if (mutation) alerts.success('workspacePlacesSaved'); } }
    catch (cause) { if (ticket === generation) fail(cause, mutation); }
    finally { if (ticket === generation) {
      busy = false; controls();
      // Disabling or replacing a control loses focus; preserve deliberate navigation elsewhere.
      if (document.activeElement === document.body || document.activeElement === trigger) {
        const target = completed && focusId ? find(focusId) : trigger;
        if (target?.isConnected && target.getClientRects().length && !target.matches(':disabled')) {
          target.focus({ preventScroll: !completed || !focusId });
        }
      }
    } }
  }
  // Nothing to lose answers at once; unsaved changes ask the user, so callers continue only after the answer.
  const discard = (): true | Promise<boolean> => dirty ? confirm.discardChanges('workspacePlacesDiscardConfirm') : true;
  function whenDiscarded(action: () => void) {
    const answer = discard();
    if (answer === true) action(); else void answer.then((accepted) => { if (accepted) action(); });
  }
  function close() {
    media?.close(); shownView = ''; placeFlow = false; recordTitle = defaultRecordTitle; dialog.close(); kindDialog.close(); window.clearTimeout(searchTimer); searchTicket++; rowsEvents.abort(); setQuery('');
    for (const tab of pagedTabs) {
      paging[tab] = { page: 1, size: 10 };
      find<HTMLSelectElement>('content-page-size-' + tab).value = '10';
      find('content-pagination-' + tab).hidden = true;
      find('content-pagination-' + tab + '-pages').replaceChildren();
      language.clear(find('content-pagination-' + tab + '-summary'));
    }
    pane.querySelectorAll<HTMLSelectElement>('.content-filter[id^="content-filter-"]').forEach((select) => { select.value = ''; });
    comparisonGeneration++; comparison = null; comparisonState = 'idle';
    generation++; editor?.destroy(); editor = undefined; current = null; catalog = empty(); set = { categories: [], places: [] };
    selection = null; dirty = false; busy = false; needsReload = false; unlocked = false; form.replaceChildren(); form.hidden = true;
    find<HTMLInputElement>('content-password').value = ''; find<HTMLFormElement>('content-source').reset();
    titleInput.value = ''; reviewNote.value = ''; renderProposalDetails(find('content-proposal-details'), language, null);
    for (const id of ['content-places', 'content-categories', 'content-proposals', 'content-members', 'content-results', 'content-comparison', 'content-comparison-status', 'content-kpi-places', 'content-kpi-categories', 'content-kpi-proposals', 'content-kpi-pending', 'content-count-places', 'content-count-categories', 'content-count-proposals']) language.clear(find(id));
    view(); pane.hidden = true; surface.classList.remove('is-editing-content'); surface.setAttribute('aria-labelledby', 'account-title');
  }
  // Media is its own view of this pane: the sidebar's Multimedia entry opens it, and it replaces the catalog until the pane closes.
  // Opening a proposal also takes over the pane (data-view="record") so the editor is not buried below the catalog.
  let shownView = '';
  function view() {
    const mode = find<HTMLDetailsElement>('media-management').open ? 'media' : current ? 'record' : 'catalog';
    // An upload opened in the media view adds a third level to the trail, like a place does under Places.
    const upload = mode === 'media' && !find('media-record').hidden;
    const stamp = mode === 'record' ? mode + recordTitle : upload ? 'media-record' : mode;
    if (stamp === shownView) return;
    shownView = stamp; pane.dataset.view = mode;
    // Home leaves through the same guard as the hidden back button; Places returns from a proposal to the catalog.
    const home: Crumb = { key: 'workspaceNavigationOverview', go: () => find('content-back').click() };
    renderBreadcrumbs(find('content-breadcrumbs'), language, upload ? [home, { key: 'workspaceNavigationMedia', go: () => media?.closeRecord() }, { key: 'workspaceMediaRecordTitle' }]
      : mode === 'media' ? [home, { key: 'workspaceNavigationMedia' }]
      : mode === 'record' ? [home, { key: 'workspaceNavigationPlaces', go: leaveRecord }, { key: recordTitle }]
      : [home, { key: 'workspaceNavigationPlaces' }]);
    language.set(find('content-title'), mode === 'media' ? 'workspaceNavigationMedia' : 'workspacePlacesTitle');
  }
  // Summary cards show the whole catalog; only the tab counts and the results line follow the search and status filters.
  function counters(shown: { places: number; categories: number; proposals: number }) {
    for (const id of ['places', 'categories', 'proposals'] as const) {
      language.set(find('content-kpi-' + id), 'workspaceFormatValue', { value: totals[id] });
      language.set(find('content-count-' + id), 'workspaceFormatValue', { value: shown[id] });
    }
    language.set(find('content-kpi-pending'), 'workspaceFormatValue', { value: totals.pending });
  }
  const statusOf = (tab: string) => find<HTMLSelectElement>('content-filter-' + tab).value;
  function cell(tag: 'th' | 'td', row: HTMLElement, className = '') {
    const node = document.createElement(tag); node.className = className; if (node instanceof HTMLTableCellElement && tag === 'th') node.scope = 'row'; row.append(node); return node;
  }
  function badge(parent: HTMLElement, state: string, key: WorkspaceMessageKey | null) {
    if (!key) return;
    parent.append(createStatusBadge(language, state, key));
  }
  function emptyRow(body: HTMLElement, key: WorkspaceMessageKey) {
    const row = document.createElement('tr'), data = cell('td', row, 'content-empty') as HTMLTableCellElement;
    data.colSpan = body.closest('table')!.querySelectorAll('thead th').length; language.set(data, key); body.append(row);
  }
  // Category choices come from the loaded rows; a selection that the current search no longer returns is cleared.
  function categoryChoices() {
    const select = find<HTMLSelectElement>('content-filter-category'), chosen = select.value;
    const names = [...new Set(catalog.places.map((entry) => entry.categoryName).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b));
    select.querySelectorAll('option:not([value=""])').forEach((option) => option.remove());
    for (const name of names) { const option = document.createElement('option'); option.value = name; option.textContent = name; select.append(option); }
    select.value = names.includes(chosen) ? chosen : '';
  }
  function pageTokens(currentPage: number, pageCount: number): (number | 'gap')[] {
    if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
    const pages = new Set([1, pageCount, currentPage - 1, currentPage, currentPage + 1].filter((n) => n >= 1 && n <= pageCount));
    const sorted = [...pages].sort((a, b) => a - b);
    const tokens: (number | 'gap')[] = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0) {
        const diff = sorted[i] - sorted[i - 1];
        if (diff === 2) tokens.push(sorted[i] - 1);
        else if (diff > 2) tokens.push('gap');
      }
      tokens.push(sorted[i]);
    }
    return tokens;
  }
  function renderPagination(tab: PagedTab, total: number, signal: AbortSignal) {
    const nav = find('content-pagination-' + tab);
    const summary = find('content-pagination-' + tab + '-summary');
    const pages = find('content-pagination-' + tab + '-pages');
    if (total === 0) {
      nav.hidden = true;
      pages.replaceChildren();
      language.clear(summary);
      return;
    }
    nav.hidden = false;
    const state = paging[tab];
    const totalPages = Math.max(1, Math.ceil(total / state.size));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const from = (state.page - 1) * state.size + 1;
    const to = Math.min(total, state.page * state.size);
    language.set(summary, 'workspacePaginationSummary', { from, to, total });
    pages.replaceChildren();

    const goTo = (nextPage: number, focusTarget: { kind: 'page'; page: number } | { kind: 'nav'; dir: 'prev' | 'next' }) => {
      paging[tab].page = nextPage;
      browser();
      const updatedNav = find('content-pagination-' + tab);
      const selector = focusTarget.kind === 'page' ? `[data-page="${focusTarget.page}"]` : `[data-page-nav="${focusTarget.dir}"]`;
      const targetButton = updatedNav.querySelector<HTMLButtonElement>(selector);
      if (targetButton && !targetButton.disabled) targetButton.focus();
      else find(tab === 'places' ? 'content-places' : tab === 'categories' ? 'content-categories' : 'content-proposals')
        .querySelector<HTMLButtonElement>('.content-record-button')?.focus();
    };

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'workspace-page-btn';
    prev.dataset.pageNav = 'prev';
    prev.disabled = state.page <= 1;
    language.set(prev, 'workspacePaginationPrevious');
    prev.addEventListener('click', () => { if (state.page > 1) goTo(state.page - 1, { kind: 'nav', dir: 'prev' }); }, { signal });
    pages.append(prev);

    for (const token of pageTokens(state.page, totalPages)) {
      if (token === 'gap') {
        const gap = document.createElement('span');
        gap.className = 'workspace-page-gap';
        gap.setAttribute('aria-hidden', 'true');
        gap.textContent = '…';
        pages.append(gap);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'workspace-page-btn';
      btn.dataset.page = String(token);
      btn.textContent = String(token);
      language.attribute(btn, 'aria-label', 'workspacePaginationPage', { page: token });
      if (token === state.page) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () => { if (token !== state.page) goTo(token, { kind: 'page', page: token }); }, { signal });
      pages.append(btn);
    }

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'workspace-page-btn';
    next.dataset.pageNav = 'next';
    next.disabled = state.page >= totalPages;
    language.set(next, 'workspacePaginationNext');
    next.addEventListener('click', () => { if (state.page < totalPages) goTo(state.page + 1, { kind: 'nav', dir: 'next' }); }, { signal });
    pages.append(next);
  }
  function browser() {
    rowsEvents.abort(); rowsEvents = new AbortController(); const signal = rowsEvents.signal;
    categoryChoices();
    find('content-truncated').hidden = !catalog.truncated;
    if (!query) totals = { places: catalog.places.length, categories: catalog.categories.length, proposals: catalog.requests.filter((request) => request.state !== 'discarded').length,
      pending: catalog.requests.filter((request) => request.state === 'draft' || request.state === 'submitted').length };
    const shown = { places: 0, categories: 0, proposals: 0 };
    for (const kind of ['category', 'place'] as const) {
      const tab = kind === 'category' ? 'categories' : 'places', body = find(kind === 'category' ? 'content-categories' : 'content-places'); body.replaceChildren();
      const statusFilter = statusOf(tab);
      const categoryFilter = kind === 'place' ? find<HTMLSelectElement>('content-filter-category').value : '';
      const filtered = catalog[tab].filter((entry) => {
        if (statusFilter && entry.status !== statusFilter) return false;
        if (kind === 'place' && categoryFilter && entry.categoryName !== categoryFilter) return false;
        return true;
      });
      shown[tab] = filtered.length;
      const totalPages = Math.max(1, Math.ceil(filtered.length / paging[tab].size));
      paging[tab].page = Math.min(Math.max(1, paging[tab].page), totalPages);
      const start = (paging[tab].page - 1) * paging[tab].size;
      for (const entry of filtered.slice(start, start + paging[tab].size)) {
        const row = document.createElement('tr'), edit = document.createElement('button'); edit.type = 'button'; edit.textContent = entry.name; edit.className = 'content-record-button';
        edit.addEventListener('click', () => editEntry(kind, entry.entityId));
        const primaryCell = cell('th', row); primaryCell.append(edit);
        if (kind === 'category') {
          const placeCount = catalog.places.filter((place) => place.categoryName === entry.name && place.status === 'published').length;
          const meta = document.createElement('span'); meta.className = 'content-chip content-category-places';
          if (placeCount > 0) language.set(meta, 'workspacePlacesCategoryPlaceCount', { count: placeCount });
          else { meta.dataset.tone = 'warning'; language.set(meta, 'workspacePlacesCategoryEmptyHint'); }
          primaryCell.append(' ', meta);
        }
        if (kind === 'place') cell('td', row, 'content-col-category').textContent = entry.categoryName || '';
        badge(cell('td', row), entry.status, entry.status === 'published' ? 'workspacePlacesStatusPublished' : entry.status === 'draft' ? 'workspaceProposalStateDraft' : null);
        const updated = cell('td', row, 'content-col-updated');
        if (entry.updatedAt) language.set(updated, 'workspacePlacesUpdated', { updatedAt: { utc: entry.updatedAt } });
        const items: RowMenuItem[] = [{ label: 'workspacePlacesMenuEdit', run: () => editEntry(kind, entry.entityId) }];
        if (entry.status === 'published') items.push({ label: 'workspacePlacesProposeWithdrawal', run: () => addLive(kind, entry.entityId, true) });
        cell('td', row, 'content-col-actions').append(createRowMenu(language, signal, entry.name, items)); body.append(row);
      }
      const narrowed = query || statusFilter || categoryFilter;
      if (!body.children.length) emptyRow(body, narrowed ? 'workspacePlacesNoMatches' : kind === 'category' ? 'workspacePlacesNoCategories' : 'workspacePlacesNoPlaces');
      renderPagination(tab, filtered.length, signal);
    }
    const proposals = find('content-proposals'); proposals.replaceChildren();
    const proposalFilter = statusOf('proposals');
    const filteredProposals = catalog.requests.filter((request) =>
      proposalFilter ? request.state === proposalFilter : request.state !== 'discarded'
    );
    shown.proposals = filteredProposals.length;
    const totalProposalPages = Math.max(1, Math.ceil(filteredProposals.length / paging.proposals.size));
    paging.proposals.page = Math.min(Math.max(1, paging.proposals.page), totalProposalPages);
    const proposalStart = (paging.proposals.page - 1) * paging.proposals.size;
    for (const request of filteredProposals.slice(proposalStart, proposalStart + paging.proposals.size)) {
      // A proposal with no title, place or category name has a null name; the interface words the gap in its own language.
      const untitled = request.name === null, name = request.name ?? language.text('workspacePlacesUntitledProposal');
      const row = document.createElement('tr'), button = document.createElement('button'); button.type = 'button'; button.className = 'content-record-button';
      if (untitled) language.set(button, 'workspacePlacesUntitledProposal'); else button.textContent = request.name;
      const open = () => whenDiscarded(() => void perform(() => client.read(request.id), (value) => { placeFlow = false; recordTitle = defaultRecordTitle; display(value); }, false, 'content-record-title'));
      const items: RowMenuItem[] = [{ label: 'workspacePlacesMenuOpen', run: open }];
      if (request.state === 'draft') items.push({ label: 'workspacePlacesDiscardDraft', run: () => discardDraft(request.id, request.version) });
      button.addEventListener('click', open); cell('th', row).append(button);
      cell('td', row, 'content-col-author').textContent = request.authorEmail;
      const state = cell('td', row), key = proposalStateMessage[request.state as keyof typeof proposalStateMessage];
      if (key) badge(state, request.state, key); else { const raw = document.createElement('span'); raw.className = 'content-state'; raw.dataset.state = request.state; raw.textContent = request.state; state.append(raw); }
      language.set(cell('td', row, 'content-col-updated'), 'workspacePlacesUpdated', { updatedAt: { utc: request.updatedAt } });
      cell('td', row, 'content-col-actions').append(createRowMenu(language, signal, name, items)); proposals.append(row);
    }
    if (!proposals.children.length) emptyRow(proposals, query || proposalFilter ? 'workspacePlacesNoMatches' : 'workspacePlacesNoProposals');
    renderPagination('proposals', filteredProposals.length, signal);
    counters(shown);
    setSidebarActionCount(surface, '#content-open', catalog.requests.filter((request) => request.state === 'submitted').length);
    language.set(find('content-results'), catalog.truncated ? 'workspacePlacesResultsTruncated' : 'workspacePlacesResults', shown);
  }
  // Searching is live and does not lock the page, so typing continues; only the newest response is applied.
  function search() {
    window.clearTimeout(searchTimer);
    if (pane.hidden || !allowed()) return;
    try { capture(); } catch (cause) { fail(cause); return; }
    const ticket = ++searchTicket, session = generation;
    client.catalog(query).then((value) => {
      if (ticket !== searchTicket || session !== generation) return;
      alerts.clearErrors(); // A search that now succeeds supersedes the failure announced for an earlier one.
      catalog = value; if (!current) needsReload = false; browser(); if (current) showEditor();
    }, (cause) => { if (ticket === searchTicket && session === generation) fail(cause); });
  }
  function setQuery(value: string) {
    query = value.trim();
    resetPages();
    pane.querySelectorAll<HTMLInputElement>('.content-search[data-tab] .content-query').forEach((input) => { if (input.value !== value) input.value = value; });
    pane.querySelectorAll<HTMLButtonElement>('.content-search[data-tab] .content-search-clear').forEach((button) => { button.hidden = !value; });
  }
  async function ensureDraft() { if (!current) display(unsavedProposal()); if (!editable()) throw new ContentEditorError('workspacePlacesErrorOpenDraft'); }
  function addLive(kind: Selection['kind'], id: string, withdraw: boolean) {
    if (busy) return;
    try { capture(); } catch (cause) { fail(cause); return; }
    const fresh = !current;
    void perform(async () => { await ensureDraft(); return client.live(kind, id); }, (member) => {
      if (fresh && kind === 'place' && !withdraw) placeFlow = true;
      const list = kind === 'category' ? set.categories : set.places;
      if (list.some((r) => r.entityId === member.entityId)) throw new ContentEditorError('workspacePlacesErrorAlreadyInProposal');
      const value = { ...member, ...(withdraw ? { action: 'withdraw' as const, snapshot: null } : {}) };
      list.push(value as never); selection = { kind, index: list.length - 1 }; dirty = true; members(); showEditor();
    }, false, 'content-record-title');
  }
  function addNewPlace(kind: PlaceKind) {
    try { capture(); } catch (cause) { fail(cause); return; }
    const fresh = !current;
    void perform(ensureDraft, () => {
      const id = crypto.randomUUID();
      const availableCategories = [...catalog.categories, ...set.categories.filter((c) => c.snapshot && c.action === 'upsert' && !catalog.categories.some((r) => r.entityId === c.entityId))
        .map((c) => ({ entityId: c.entityId, publicId: c.publicId, name: c.snapshot!.translations.find((t) => t.locale === 'es')?.name || '' }))];
      const categoryId = matchingCategoryForKind(availableCategories, kind);
      const member = { entityId: id, publicId: `place-${id}`, baseHeadVersion: '0', action: 'upsert' as const,
        snapshot: { root: { category_id: categoryId, kind, latitude: null, longitude: null, source_checked_on: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) }, place_translations: [{ locale: 'es', name: '' }] } };
      if (fresh) { recordTitle = 'workspacePlacesNewPlace'; placeFlow = true; }
      set.places.push(member as never); selection = { kind: 'place', index: set.places.length - 1 }; dirty = true; members(); showEditor();
    }, false, 'content-record-title');
  }
  // The kind of place decides what the editor asks for, so it is chosen before the editor opens.
  const kindDialog = find<HTMLDialogElement>('content-kind-dialog');
  function chooseKind() { if (!busy) kindDialog.showModal(); }
  kindDialog.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((button) => button.addEventListener('click', () => {
    const kind = button.dataset.kind;
    kindDialog.close(); if (isPlaceKind(kind)) addNewPlace(kind);
  }, { signal: events.signal }));
  find('content-kind-cancel').addEventListener('click', () => kindDialog.close(), { signal: events.signal });
  const editEntry = (kind: Selection['kind'], id: string) => {
    if (kind === 'place') { addLive(kind, id, false); return; }
    if (!busy) void perform(() => client.live('category', id), (member) => openCategoryDialog(member));
  };
  // A category is two fields, so it is edited in a dialog. From the catalog the dialog saves it in a new draft proposal;
  // inside an open proposal it only adds the category to that draft, which is saved with the proposal.
  const dialog = find<HTMLDialogElement>('content-category-dialog'), dialogForm = find<HTMLFormElement>('content-category-form');
  let dialogEditor: ReturnType<typeof renderContentEditor> | undefined, dialogBase: EditableContent | null = null, dialogDraft: ContentRequest | null = null;
  function openCategoryDialog(live: EditableContent | null = null) {
    if (current && !editable()) { alerts.error('workspacePlacesErrorOpenDraft'); return; }
    language.clear(find('content-category-dialog-error'));
    const id = crypto.randomUUID();
    dialogBase = live ?? { entityId: id, publicId: `category-${id}`, baseHeadVersion: '0', action: 'upsert', snapshot: null } as unknown as EditableContent;
    dialogDraft = null;
    const snapshot: CategorySnapshot = live?.snapshot ? structuredClone(live.snapshot) as CategorySnapshot : { icon_key: 'pin', translations: [{ locale: 'es', name: '' }] };
    dialogEditor?.destroy(); dialogForm.replaceChildren();
    dialogEditor = renderContentEditor(dialogForm, language, confirm, 'category', snapshot, catalog, false, () => {});
    language.set(find('content-category-dialog-title'), live ? 'workspacePlacesCategoryDialogEdit' : 'workspacePlacesAddCategory');
    language.set(find('content-category-confirm'), current ? 'workspacePlacesCategoryDialogAddToProposal' : 'workspacePlacesCategoryDialogSave');
    dialog.showModal();
  }
  function confirmCategory() {
    const errorTarget = find('content-category-dialog-error'); language.clear(errorTarget);
    let snapshot: CategorySnapshot;
    try { snapshot = dialogEditor!.read(true) as CategorySnapshot; }
    catch (cause) { language.set(errorTarget, cause instanceof ContentEditorError ? cause.key : messages.invalid_input); return; }
    const member = { ...dialogBase!, action: 'upsert' as const, snapshot };
    if (current) {
      try { capture(); } catch (cause) { fail(cause); return; }
      if (set.categories.some((r) => r.entityId === member.entityId)) { language.set(errorTarget, 'workspacePlacesErrorAlreadyInProposal'); return; }
      set.categories.push(member as never); selection = { kind: 'category', index: set.categories.length - 1 }; dirty = true;
      dialog.close(); members(); showEditor(); controls(); find('content-record-title').focus();
      return;
    }
    let saved = false;
    void perform(async () => { dialogDraft ??= await client.create(); return client.save(dialogDraft, { categories: [member as never], places: [] }); },
      () => { saved = true; dialog.close(); search(); }, true).then(() => { if (saved) alerts.success('workspacePlacesCategoryDraftSaved'); });
  }
  dialog.addEventListener('close', () => { dialogEditor?.destroy(); dialogEditor = undefined; dialogForm.replaceChildren(); dialogBase = null; dialogDraft = null; }, { signal: events.signal });
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); }, { signal: events.signal });
  const tabs = bindContentTabs(pane.querySelector<HTMLElement>('.content-browser')!, events.signal);
  const listen = (id: string, event: string, action: (event: Event) => void) => find(id).addEventListener(event, action, { signal: events.signal });
  opener.addEventListener('click', () => {
    if (!allowed()) return; close(); tabs.select('content-tab-places'); pane.hidden = false; surface.classList.add('is-editing-content'); surface.setAttribute('aria-labelledby', 'content-title'); view(); find('content-title').focus();
    void perform(() => client.catalog(), (value) => { catalog = value; browser(); });
  }, { signal: events.signal });
  find('media-management').addEventListener('toggle', view, { signal: events.signal });
  // In the media view the summary is the page heading, so it must not collapse the view.
  find('media-management').querySelector('summary')!.addEventListener('click', (event) => event.preventDefault(), { signal: events.signal });
  function leaveRecord() { whenDiscarded(clearRecord); }
  function clearRecord() {
    comparisonGeneration++; comparison = null; comparisonState = 'idle';
    current = null; placeFlow = false; recordTitle = defaultRecordTitle; set = { categories: [], places: [] }; selection = null; dirty = false; needsReload = false; unlocked = false;
    find<HTMLInputElement>('content-password').value = ''; find<HTMLFormElement>('content-source').reset();
    titleInput.value = ''; reviewNote.value = ''; renderProposalDetails(find('content-proposal-details'), language, null);
    members(); showEditor(); controls(); search(); find('content-title').focus();
  }
  listen('content-record-back', 'click', leaveRecord);
  listen('content-record-new-place', 'click', chooseKind); listen('content-record-new-category', 'click', () => openCategoryDialog());
  listen('content-category-cancel', 'click', () => { if (!busy) dialog.close(); }); listen('content-category-confirm', 'click', confirmCategory);
  listen('content-back', 'click', () => guardLeave(find('content-back'), discard, () => { close(); opener.focus(); }));
  pane.querySelectorAll<HTMLFormElement>('.content-search[data-tab]').forEach((searchForm) => {
    const input = searchForm.querySelector<HTMLInputElement>('.content-query')!, clear = searchForm.querySelector<HTMLButtonElement>('.content-search-clear')!;
    input.addEventListener('input', () => { setQuery(input.value); window.clearTimeout(searchTimer); searchTimer = window.setTimeout(search, 300); }, { signal: events.signal });
    input.addEventListener('keydown', (event) => { if (event.key === 'Escape' && input.value) { event.preventDefault(); setQuery(''); search(); } }, { signal: events.signal });
    searchForm.addEventListener('submit', (event) => { event.preventDefault(); search(); }, { signal: events.signal });
    clear.addEventListener('click', () => { setQuery(''); input.focus(); search(); }, { signal: events.signal });
  });
  pane.querySelectorAll<HTMLSelectElement>('.content-filter[id^="content-filter-"]').forEach((select) => select.addEventListener('change', () => {
    resetPages(select.id === 'content-filter-category' ? 'places' : (select.id.replace('content-filter-', '') as PagedTab));
    browser();
  }, { signal: events.signal }));
  for (const tab of pagedTabs) {
    const sizeSelect = find<HTMLSelectElement>('content-page-size-' + tab);
    sizeSelect.addEventListener('change', () => {
      const nextSize = Number(sizeSelect.value);
      paging[tab].size = [10, 25, 50].includes(nextSize) ? nextSize : 10;
      resetPages(tab);
      browser();
    }, { signal: events.signal });
  }
  listen('content-new-category', 'click', () => openCategoryDialog()); listen('content-new-place', 'click', chooseKind);
  titleInput.addEventListener('input', () => { dirty = true; controls(); }, { signal: events.signal });
  // A discarded draft stays in the history, never deleted, so the confirmation says it can no longer be edited or sent.
  function discardDraft(id: string, version: string) {
    if (busy) return;
    void confirm.ask({ message: placeFlow && current?.id === id ? 'workspacePlacesPlaceDiscardConfirm' : 'workspacePlacesDiscardDraftConfirm', confirm: 'workspacePlacesDiscardDraft', tone: 'danger' }).then((accepted) => {
      if (!accepted || busy) return;
      let done = false;
      void perform(() => client.discard({ id, version }), () => { done = true; if (current?.id === id) clearRecord(); else search(); }, true)
        .then(() => { if (done) alerts.success('workspacePlacesDraftDiscarded'); });
    });
  }
  listen('content-discard', 'click', () => { if (current && current.id !== '' && current.state === 'draft') discardDraft(current.id, current.version); });
  // A rejected proposal cannot be edited, so its content seeds a new unsaved draft; existing records are rebased on the current public version.
  listen('content-reopen', 'click', () => {
    if (!current || current.state !== 'rejected' || blocked() || busy) return;
    whenDiscarded(() => {
      const source = current;
      if (!source) return;
      let copy: ContentSet;
      try { copy = contentSet(source); } catch (cause) { fail(cause); return; }
      const rebased = <T extends { entityId: string; baseHeadVersion: string }>(rows: T[], stored: { entityId: string; currentHeadVersion: string }[]) =>
        rows.map((row) => ({ ...row, baseHeadVersion: row.baseHeadVersion === '0' ? '0' : stored.find((item) => item.entityId === row.entityId)?.currentHeadVersion ?? row.baseHeadVersion }));
      placeFlow = false; recordTitle = defaultRecordTitle;
      display(unsavedProposal());
      set = { categories: rebased(copy.categories, source.categories), places: rebased(copy.places, source.places) };
      titleInput.value = source.title ?? ''; dirty = true;
      selection = set.places.length ? { kind: 'place', index: 0 } : set.categories.length ? { kind: 'category', index: 0 } : null;
      members(); showEditor(); controls();
      alerts.info('workspacePlacesReopened'); find('content-record-title').focus();
    });
  });
  listen('content-reload', 'click', () => {
    if (!current) return;
    // Nothing exists on the server yet, so there is nothing to reload: keep the edits and allow saving again.
    if (unsaved()) { needsReload = false; controls(); return; }
    whenDiscarded(() => { if (current) void perform(() => client.read(current!.id), display, false, 'content-record-title'); });
  });
  listen('content-comparison-retry', 'click', () => { if (current && !busy) void loadComparison(current); });
  listen('content-outcome', 'change', controls);
  listen('content-save', 'click', () => {
    if (!current || !editable()) return;
    try {
      capture(true); const saved = current, copy = structuredClone(set);
      // The first save creates the draft; it becomes current before the members are saved so a failed save retries on it instead of creating another.
      const title = titleInput.value.trim() || null;
      void perform(async () => { let target = saved; if (!target.id) { target = await client.create(); current = target; } return client.save(target, copy, title); },
        (value) => { display(value); browser(); }, true, 'content-record-title');
    }
    catch (cause) { fail(cause); }
  });
  listen('content-submit', 'click', () => { if (current && editable() && !dirty) { const saved = current; void perform(() => client.submit(saved), display, true, 'content-record-title'); } });
  const sourceUrlEl = find<HTMLInputElement>('content-source-url');
  sourceUrlEl.addEventListener('keydown', (event) => { if (event.key === ' ') event.preventDefault(); }, { signal: events.signal });
  sourceUrlEl.addEventListener('input', () => {
    const clean = sanitizeHttpUrlInput(sourceUrlEl.value);
    if (clean !== sourceUrlEl.value) sourceUrlEl.value = clean;
  }, { signal: events.signal });
  sourceUrlEl.addEventListener('blur', () => {
    if (!sourceUrlEl.value) return;
    const normalized = normalizeHttpUrl(sourceUrlEl.value);
    if (normalized !== sourceUrlEl.value) sourceUrlEl.value = normalized;
  }, { signal: events.signal });
  const sourceTitleEl = find<HTMLInputElement>('content-source-title');
  sourceTitleEl.addEventListener('input', () => {
    const clean = sanitizeSingleLineText(sourceTitleEl.value, 200);
    if (clean !== sourceTitleEl.value) sourceTitleEl.value = clean;
  }, { signal: events.signal });
  sourceTitleEl.addEventListener('blur', () => {
    const trimmed = sourceTitleEl.value.trim();
    if (trimmed !== sourceTitleEl.value) sourceTitleEl.value = trimmed;
  }, { signal: events.signal });
  const proposalTitleEl = find<HTMLInputElement>('content-proposal-title');
  proposalTitleEl.addEventListener('input', () => {
    const clean = sanitizeSingleLineText(proposalTitleEl.value, 120);
    if (clean !== proposalTitleEl.value) proposalTitleEl.value = clean;
  }, { signal: events.signal });
  listen('content-source', 'submit', (event) => {
    event.preventDefault();
    const urlInput = find<HTMLInputElement>('content-source-url');
    const titleInput = find<HTMLInputElement>('content-source-title');
    urlInput.value = normalizeHttpUrl(urlInput.value);
    titleInput.value = titleInput.value.trim();
    const url = urlInput.value, title = titleInput.value;
    try { capture(); } catch (cause) { fail(cause); return; }
    void perform(() => client.source(url, title), (source) => { if (!catalog.sources.some((r) => r.id === source.id)) catalog.sources.push(source); find<HTMLFormElement>('content-source').reset(); editor?.addSource(source); }, true);
  });
  listen('content-reauth', 'submit', (event) => {
    event.preventDefault(); const password = find<HTMLInputElement>('content-password').value; find<HTMLInputElement>('content-password').value = '';
    void perform(() => auth.reauthenticate(password), () => { unlocked = true; find<HTMLInputElement>('content-confirm').checked = false; }, false, 'content-outcome');
  });
  listen('content-decision', 'submit', (event) => {
    event.preventDefault(); if (!current || current.state !== 'submitted' || principal?.role !== 'administrator' || !unlocked || blocked()) return;
    const saved = current, outcome = find<HTMLSelectElement>('content-outcome').value as 'approved' | 'rejected';
    if (outcome === 'approved' && comparisonState !== 'ready') return;
    const note = reviewNote.value.trim() || null;
    void perform(() => client.decide(saved, outcome, outcome === 'approved' ? null : find<HTMLSelectElement>('content-reason').value, note), display, true, 'content-record-title');
  });
  form.addEventListener('submit', (event) => event.preventDefault(), { signal: events.signal });
  window.addEventListener('pagehide', close, { signal: events.signal });
  window.addEventListener('beforeunload', (event) => { if (dirty && !pane.hidden) { event.preventDefault(); event.returnValue = ''; } }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { find<HTMLInputElement>('content-password').value = ''; unlocked = false; controls(); } }, { signal: events.signal });
  media = bindMediaManagement(pane, language, alerts, () => principal, (rows, uploaded) => {
    for (const row of rows) {
      catalog.media = catalog.media.filter((item) => item.id !== row.id);
      if (row.state === 'ready' && row.rightsStatus !== 'rejected') catalog.media.push({ id: row.id,
        credit: row.credit, awaitingRights: row.rightsStatus === 'pending', width: row.width!, height: row.height! });
    }
    if (uploaded && editor && !find<HTMLDetailsElement>('media-management').open) {
      const added = catalog.media.find((item) => item.id === uploaded.id);
      if (added) {
        editor.addMedia(added, true);
        controls();
        return;
      }
    }
    capture();
    showEditor(); controls();
  }, sessionLost, view);
  return { close, setAccount(value: PublicAccount | null) {
    if (value?.id !== principal?.id || value?.role !== principal?.role || value?.passwordChangeRequired !== principal?.passwordChangeRequired) close();
    principal = value; opener.hidden = !allowed();
    if (!pane.hidden) controls();
  }, destroy() { close(); media?.destroy(); events.abort(); } };
}
