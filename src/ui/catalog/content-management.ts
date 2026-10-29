import { createContentClient, contentSet, type ContentReviewComparison } from '../../infrastructure/http/content-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import type { ContentRequest, ContentSet, CategorySnapshot, PlaceSnapshot } from '../../application/catalog/content-service';
import type { CatalogWorkspace, EditableContent } from '../../application/catalog/workspace-service';
import { renderContentEditor, ContentEditorError } from './content-editor';
import { bindMediaManagement } from './media-management';
import { renderContentComparison } from './content-comparison';

const messages: Record<string, string> = {
  invalid_input: 'Check the highlighted fields, coordinate precision and price formats, then save again.',
  invalid_publication: 'This draft needs publication checks. Confirm entrance and verification dates, source dates, a primary approved image with Spanish description, and the required admission, room or menu prices.',
  category_in_use: 'This category is still used by published places. Include their reassignment in the same proposal before withdrawing it.',
  conflict: 'This proposal changed. Reload the saved version and review it before trying again.',
  stale_public_base: 'The published version changed. Start a new proposal from the latest catalog entry and review your intended edits.',
  public_id_conflict: 'This entry is already reserved. Reload the catalog before creating another entry.',
  logical_id_conflict: 'An item belongs to another place. Recreate that item in this place instead of copying it.',
  blocked_request: 'Part of this proposal was removed. It can no longer be edited or approved.',
  reauthentication_required: 'Confirm your password, review the saved proposal, then make the decision again.',
  invalid_credentials: 'The password is incorrect. Try again.',
  csrf_failed: 'The form or session changed. Reload the saved proposal before trying again.',
  empty_request: 'Add at least one category or place before submitting.',
  not_found: 'This catalog entry or proposal is unavailable. Refresh the catalog.',
  temporarily_unavailable: 'The service is unavailable or the result could not be confirmed. Refresh the catalog and reload the saved proposal before repeating a write.'
};
type Selection = { kind: 'category' | 'place'; index: number };
const empty = (): CatalogWorkspace => ({ categories: [], places: [], businesses: [], media: [], sources: [], requests: [], truncated: false });
export function bindContentManagement(surface: HTMLElement, sessionLost: () => void) {
  const element = surface.querySelector<HTMLElement>('#content-management');
  if (!element) return { close() {}, setAccount(_value: PublicAccount | null) {}, destroy() {} };
  const pane: HTMLElement = element, events = new AbortController(), client = createContentClient(), auth = createAuthClient();
  const find = <T extends HTMLElement>(id: string) => pane.querySelector<T>('#' + id)!;
  const opener = surface.querySelector<HTMLButtonElement>('#content-open')!;
  const form = find<HTMLFormElement>('content-editor');
  let principal: PublicAccount | null = null, current: ContentRequest | null = null;
  let catalog = empty(), set: ContentSet = { categories: [], places: [] }, selection: Selection | null = null;
  let editor: ReturnType<typeof renderContentEditor> | undefined;
  let busy = false, dirty = false, needsReload = false, unlocked = false, generation = 0;
  let comparison: ContentReviewComparison | null = null, comparisonState: 'idle' | 'loading' | 'ready' | 'stale' | 'failed' = 'idle', comparisonGeneration = 0;
  let media: ReturnType<typeof bindMediaManagement> | undefined;
  const allowed = () => principal && !principal.passwordChangeRequired && ['administrator', 'operator'].includes(principal.role);
  const blocked = () => Boolean(current?.blockedByRemovalId || current?.members.length || current?.categories.some((r) => r.redacted) || current?.places.some((r) => r.redacted));
  const editable = () => current?.state === 'draft' && !blocked() && !needsReload;
  const entries = () => selection?.kind === 'category' ? set.categories : set.places;
  const stateLabels: Record<string, string> = {
    draft: 'Draft', submitted: 'Awaiting administrator review', approved: 'Approved', rejected: 'Rejected'
  };
  function controls() {
    find('content-record').hidden = !current;
    find('content-dirty').hidden = !dirty;
    find('content-summary').textContent = current ? `${current.state === 'draft' ? 'Draft' : current.state === 'submitted' ? 'Awaiting administrator review' : current.state === 'approved' ? 'Approved' : 'Rejected'} · ${set.categories.length} categories · ${set.places.length} places${blocked() ? ' · This proposal cannot be edited or reviewed here.' : ''}` : '';
    pane.setAttribute('aria-busy', String(busy));
    pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button').forEach((control) => {
      control.disabled = busy && control.id !== 'content-back';
    });
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button').forEach((control) => { control.disabled = busy || !editable(); });
    for (const id of ['content-save', 'content-submit', 'content-new-category', 'content-new-place']) find<HTMLButtonElement>(id).disabled = busy || needsReload || Boolean(current && !editable());
    find<HTMLButtonElement>('content-save').disabled ||= !current || !dirty;
    find<HTMLButtonElement>('content-create').disabled = busy || needsReload;
    find<HTMLButtonElement>('content-submit').disabled ||= !current || dirty || set.categories.length + set.places.length === 0;
    find('content-source-options').hidden = !editable();
    const review = current?.state === 'submitted' && principal?.role === 'administrator' && !blocked() && !needsReload;
    find('content-review').hidden = !review;
    find('content-reauth').hidden = unlocked;
    find('content-decision').hidden = !unlocked;
    find<HTMLButtonElement>('content-decide').disabled = busy || find<HTMLSelectElement>('content-outcome').value === 'approved' && comparisonState !== 'ready';
    find<HTMLButtonElement>('content-comparison-retry').disabled = busy || comparisonState === 'loading';
    const primary = !current ? 'content-create' : editable() ? (dirty ? 'content-save' : 'content-submit') : null;
    for (const id of ['content-create', 'content-save', 'content-submit']) find(id).classList.toggle('content-primary', id === primary);
    media?.setDisabled(busy);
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
      options.categories.push({ entityId: c.entityId, publicId: c.publicId, version: c.baseHeadVersion, status: 'draft', name: c.snapshot.translations.find((r) => r.locale === 'es')?.name || 'New category' });
    }
    form.hidden = false;
    editor = renderContentEditor(form, selection.kind, member.snapshot, options, !editable(), () => { dirty = true; controls(); });
  }
  function showComparison() {
    const target = find('content-comparison'), status = find('content-comparison-status'); target.replaceChildren();
    const messages = { idle: '', loading: 'Loading the previous values for this saved proposal…',
      stale: 'The public version changed. Approval is blocked. Reject this proposal or create a new one from the latest catalog entry.',
      failed: 'Previous values could not be verified. Retry the comparison before approving. You can still reject the proposal.', ready: 'Compare every proposed member before deciding. Before values match the proposal’s base version.' };
    status.textContent = messages[comparisonState];
    if (comparisonState !== 'ready' || !selection) return;
    const selected = entries()[selection.index], member = comparison?.members.find(row => row.kind === selection!.kind && row.entityId === selected?.entityId);
    if (!member) return;
    if (member.action === 'withdraw') status.textContent += ' This change withdraws the entry from publication; it does not permanently erase its stored content.';
    renderContentComparison(target, member.differences, catalog);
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
  function label(member: EditableContent, kind: Selection['kind']) {
    const snapshot = member.snapshot as (CategorySnapshot & PlaceSnapshot) | null;
    return (kind === 'category' ? snapshot?.translations : snapshot?.place_translations)?.find((r) => r.locale === 'es')?.name ||
      catalog[kind === 'category' ? 'categories' : 'places'].find((r) => r.entityId === member.entityId)?.name || (kind === 'category' ? 'New category' : 'New place');
  }
  function members() {
    const list = find('content-members'); list.replaceChildren();
    for (const kind of ['category', 'place'] as const) (kind === 'category' ? set.categories : set.places).forEach((member, index) => {
      const row = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
      row.className = 'content-row'; button.className = 'content-record-button';
      button.textContent = `${member.action === 'withdraw' ? 'Withdraw: ' : ''}${label(member, kind)}`;
      button.addEventListener('click', () => { try { capture(); selection = { kind, index }; showEditor(); controls(); } catch (cause) { fail(cause); } }); row.append(button);
      if (editable()) {
        const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove from proposal';
        remove.setAttribute('aria-label', `Remove from proposal: ${label(member, kind)}`);
        remove.addEventListener('click', () => {
          if (!window.confirm('Remove this change from the draft?')) return;
          capture();
          const rowIndex = Array.from(list.children).indexOf(row);
          (kind === 'category' ? set.categories : set.places).splice(index, 1); selection = null; dirty = true; members(); showEditor(); controls();
          const remaining = list.querySelectorAll<HTMLButtonElement>('.content-record-button');
          (remaining[Math.min(rowIndex, remaining.length - 1)] ?? find('content-record-title')).focus();
        });
        const actions = document.createElement('span'); actions.className = 'content-row-actions';
        actions.append(remove); row.append(actions);
      }
      list.append(row);
    });
  }
  function display(request: ContentRequest) {
    current = request; dirty = false; needsReload = false; unlocked = false;
    set = blocked() ? { categories: [], places: [] } : contentSet(request);
    selection = set.places.length ? { kind: 'place', index: 0 } : set.categories.length ? { kind: 'category', index: 0 } : null;
    members(); showEditor(); controls();
    void loadComparison(request);
  }
  function fail(cause: unknown, mutation = false) {
    if (cause instanceof ContentEditorError) { find('content-error').textContent = cause.message; return; }
    const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
    if (['session_required', 'password_change_required', 'forbidden'].includes(code)) { close(); sessionLost(); return; }
    if (['conflict', 'stale_public_base', 'blocked_request'].includes(code) || mutation && ['temporarily_unavailable', 'csrf_failed'].includes(code)) needsReload = true;
    unlocked = false;
    find('content-error').textContent = messages[code] ?? messages.temporarily_unavailable;
  }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false, focusId?: string) {
    if (busy || pane.hidden || !allowed()) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let completed = false;
    const ticket = generation; busy = true; find('content-error').textContent = ''; find('content-status').textContent = 'Please wait…'; controls();
    try { const result = await operation(); if (ticket === generation) { complete(result); completed = true; find('content-status').textContent = mutation ? 'Saved.' : ''; } }
    catch (cause) { if (ticket === generation) { find('content-status').textContent = ''; fail(cause, mutation); } }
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
  function discard() { return !dirty || window.confirm('Discard the unsaved changes and continue?'); }
  function close() {
    media?.close();
    comparisonGeneration++; comparison = null; comparisonState = 'idle';
    generation++; editor?.destroy(); editor = undefined; current = null; catalog = empty(); set = { categories: [], places: [] };
    selection = null; dirty = false; busy = false; needsReload = false; unlocked = false; form.replaceChildren(); form.hidden = true;
    find<HTMLInputElement>('content-password').value = ''; find<HTMLFormElement>('content-source').reset();
    for (const id of ['content-places', 'content-categories', 'content-proposals', 'content-members', 'content-error', 'content-status', 'content-results', 'content-comparison', 'content-comparison-status']) find(id).replaceChildren();
    pane.hidden = true; surface.classList.remove('is-editing-content'); surface.setAttribute('aria-labelledby', 'account-title');
  }
  function browser() {
    find('content-truncated').hidden = !catalog.truncated;
    for (const kind of ['category', 'place'] as const) {
      const list = find(kind === 'category' ? 'content-categories' : 'content-places'); list.replaceChildren();
      for (const entry of catalog[kind === 'category' ? 'categories' : 'places']) {
        const row = document.createElement('li'), edit = document.createElement('button'); edit.type = 'button'; edit.textContent = entry.name;
        row.className = 'content-row'; edit.className = 'content-record-button';
        edit.addEventListener('click', () => addLive(kind, entry.entityId, false)); row.append(edit);
        if (entry.status === 'published') { const withdraw = document.createElement('button'); withdraw.type = 'button'; withdraw.textContent = 'Propose withdrawal';
          withdraw.setAttribute('aria-label', `Propose withdrawal of ${entry.name}`);
          withdraw.addEventListener('click', () => addLive(kind, entry.entityId, true));
          const actions = document.createElement('span'); actions.className = 'content-row-actions';
          actions.append(withdraw); row.append(actions); }
        list.append(row);
      }
      if (!list.children.length) { const row = document.createElement('li'); row.className = 'content-empty';
        row.textContent = find<HTMLInputElement>('content-query').value.trim() ? 'No matches. Clear the search or try another name.' :
          `No ${kind === 'category' ? 'categories' : 'places'} returned. Use ${kind === 'category' ? 'Add category' : 'Add place'} to prepare a proposal.`; list.append(row); }
    }
    const proposals = find('content-proposals'); proposals.replaceChildren();
    for (const request of catalog.requests) {
      const row = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
      row.className = 'content-row'; button.className = 'content-record-button'; const title = document.createElement('span'); title.textContent = request.name;
      const badge = document.createElement('span'); badge.className = 'content-state'; badge.textContent = stateLabels[request.state] ?? request.state;
      button.append(title, document.createTextNode(' · '), badge);
      button.addEventListener('click', () => { if (discard()) void perform(() => client.read(request.id), display, false, 'content-record-title'); }); row.append(button); proposals.append(row);
    }
    find('content-results').textContent = `Showing ${catalog.places.length} places, ${catalog.categories.length} categories and ${catalog.requests.length} proposals.${catalog.truncated ? ' Some results are not shown; narrow your search.' : ''}`;
    if (!proposals.children.length) { const row = document.createElement('li'); row.className = 'content-empty'; row.textContent = 'No proposals returned. Clear the search or use New proposal to start a draft.'; proposals.append(row); }
  }
  async function ensureDraft() { if (!current) display(await client.create()); if (!editable()) throw new ContentEditorError('Open a draft or start a new proposal before adding changes.'); }
  function addLive(kind: Selection['kind'], id: string, withdraw: boolean) {
    if (busy) return;
    try { capture(); } catch (cause) { fail(cause); return; }
    void perform(async () => { await ensureDraft(); return client.live(kind, id); }, (member) => {
      const list = kind === 'category' ? set.categories : set.places;
      if (list.some((r) => r.entityId === member.entityId)) throw new ContentEditorError('This entry is already in the proposal. Open it under Proposed changes.');
      const value = { ...member, ...(withdraw ? { action: 'withdraw' as const, snapshot: null } : {}) };
      list.push(value as never); selection = { kind, index: list.length - 1 }; dirty = true; members(); showEditor();
    }, true, 'content-record-title');
  }
  function addNew(kind: Selection['kind']) {
    try { capture(); } catch (cause) { fail(cause); return; }
    void perform(ensureDraft, () => {
      const id = crypto.randomUUID(), member = { entityId: id, publicId: `${kind}-${id}`, baseHeadVersion: '0', action: 'upsert' as const,
        snapshot: kind === 'category' ? { icon_key: 'pin', translations: [{ locale: 'es', name: '' }] } :
          { root: { category_id: '', kind: 'attraction', latitude: null, longitude: null }, place_translations: [{ locale: 'es', name: '' }] } };
      const list = kind === 'category' ? set.categories : set.places;
      list.push(member as never); selection = { kind, index: list.length - 1 }; dirty = true; members(); showEditor();
    }, true, 'content-record-title');
  }
  const listen = (id: string, event: string, action: (event: Event) => void) => find(id).addEventListener(event, action, { signal: events.signal });
  opener.addEventListener('click', () => {
    if (!allowed()) return; close(); pane.hidden = false; surface.classList.add('is-editing-content'); surface.setAttribute('aria-labelledby', 'content-title'); find('content-title').focus();
    void perform(() => client.catalog(), (value) => { catalog = value; browser(); });
  }, { signal: events.signal });
  listen('content-back', 'click', () => { if (discard()) { close(); opener.focus(); } });
  listen('content-search', 'submit', (event) => {
    event.preventDefault();
    try { capture(); } catch (cause) { fail(cause); return; }
    void perform(() => client.catalog(find<HTMLInputElement>('content-query').value), (value) => {
      catalog = value; if (!current) needsReload = false; browser(); showEditor();
    });
  });
  listen('content-clear-search', 'click', () => {
    find<HTMLInputElement>('content-query').value = '';
    find<HTMLFormElement>('content-search').requestSubmit();
  });
  listen('content-create', 'click', () => { if (discard()) void perform(() => client.create(), display, true, 'content-record-title'); });
  listen('content-new-category', 'click', () => addNew('category')); listen('content-new-place', 'click', () => addNew('place'));
  listen('content-reload', 'click', () => { if (current && discard()) void perform(() => client.read(current!.id), display, false, 'content-record-title'); });
  listen('content-comparison-retry', 'click', () => { if (current && !busy) void loadComparison(current); });
  listen('content-outcome', 'change', controls);
  listen('content-save', 'click', () => {
    if (!current || !editable()) return;
    try { capture(true); const saved = current, copy = structuredClone(set); void perform(() => client.save(saved, copy), (value) => { display(value); browser(); }, true, 'content-record-title'); }
    catch (cause) { fail(cause); }
  });
  listen('content-submit', 'click', () => { if (current && editable() && !dirty) { const saved = current; void perform(() => client.submit(saved), display, true, 'content-record-title'); } });
  listen('content-source', 'submit', (event) => {
    event.preventDefault(); const url = find<HTMLInputElement>('content-source-url').value, title = find<HTMLInputElement>('content-source-title').value;
    try { capture(); } catch (cause) { fail(cause); return; }
    void perform(() => client.source(url, title), (source) => { if (!catalog.sources.some((r) => r.id === source.id)) catalog.sources.push(source); find<HTMLFormElement>('content-source').reset(); showEditor(); }, true);
  });
  listen('content-reauth', 'submit', (event) => {
    event.preventDefault(); const password = find<HTMLInputElement>('content-password').value; find<HTMLInputElement>('content-password').value = '';
    void perform(() => auth.reauthenticate(password), () => { unlocked = true; find<HTMLInputElement>('content-confirm').checked = false; }, false, 'content-outcome');
  });
  listen('content-decision', 'submit', (event) => {
    event.preventDefault(); if (!current || current.state !== 'submitted' || principal?.role !== 'administrator' || !unlocked || blocked()) return;
    const saved = current, outcome = find<HTMLSelectElement>('content-outcome').value as 'approved' | 'rejected';
    if (outcome === 'approved' && comparisonState !== 'ready') return;
    void perform(() => client.decide(saved, outcome, outcome === 'approved' ? null : find<HTMLSelectElement>('content-reason').value), display, true, 'content-record-title');
  });
  form.addEventListener('submit', (event) => event.preventDefault(), { signal: events.signal });
  window.addEventListener('pagehide', close, { signal: events.signal });
  window.addEventListener('beforeunload', (event) => { if (dirty && !pane.hidden) { event.preventDefault(); event.returnValue = ''; } }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { find<HTMLInputElement>('content-password').value = ''; unlocked = false; controls(); } }, { signal: events.signal });
  media = bindMediaManagement(pane, () => principal, (rows) => {
    capture();
    for (const row of rows) {
      catalog.media = catalog.media.filter((item) => item.id !== row.id);
      if (row.state === 'ready' && row.rightsStatus !== 'rejected') catalog.media.push({ id: row.id,
        credit: row.credit + (row.rightsStatus === 'pending' ? ' · awaiting rights approval' : ''), width: row.width!, height: row.height! });
    }
    showEditor(); controls();
  }, sessionLost);
  return { close, setAccount(value: PublicAccount | null) {
    if (value?.id !== principal?.id || value?.role !== principal?.role || value?.passwordChangeRequired !== principal?.passwordChangeRequired) close();
    principal = value; opener.hidden = !allowed();
    if (!pane.hidden) controls();
  }, destroy() { close(); media?.destroy(); events.abort(); } };
}
