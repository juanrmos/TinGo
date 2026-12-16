import { createOwnershipClient, type Assignment, type OwnershipProposal, type OwnershipDirectory } from '../../infrastructure/http/ownership-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Feedback } from '../feedback/feedback';
import { guardLeave } from '../feedback/leave-guard';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { createStatusBadge, setSidebarActionCount } from '../shared/status-badge';

const messages: Record<string, WorkspaceMessageKey> = {
  conflict: 'workspaceAssignmentsErrorConflict',
  stale_public_base: 'workspaceAssignmentsErrorStaleBase',
  invalid_owner: 'workspaceAssignmentsErrorInvalidOwner',
  invalid_input: 'workspaceAssignmentsErrorInvalidInput',
  not_found: 'workspaceAssignmentsErrorNotFound',
  forbidden: 'workspaceAssignmentsErrorForbidden',
  empty_request: 'workspaceAssignmentsErrorEmpty',
  blocked_request: 'workspaceAssignmentsErrorBlocked',
  unsupported_request: 'workspaceAssignmentsErrorUnsupported',
  reauthentication_required: 'workspaceAssignmentsErrorReauthentication',
  invalid_credentials: 'workspaceAssignmentsErrorInvalidCredentials',
  csrf_failed: 'workspaceAssignmentsErrorCsrfFailed'
};
const stateMessages: Record<string, WorkspaceMessageKey> = {
  draft: 'workspaceProposalStateDraft', submitted: 'workspaceAssignmentsStateSubmittedOption', approved: 'workspaceProposalStateApproved', rejected: 'workspaceProposalStateRejected'
};
const reasonMessages: Record<string, WorkspaceMessageKey> = {
  content_invalid: 'workspaceAssignmentsReasonInvalid', source_missing: 'workspaceRejectionSourceMissing', conflict: 'workspaceRejectionConflict', other: 'workspaceRejectionOther'
};
const uuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function bindOwnershipManagement(surface: HTMLElement, language: WorkspaceLanguage, { alerts, confirm }: Feedback, onSessionLost: () => void) {
  const element = surface.querySelector<HTMLElement>('#ownership-management');
  if (!element) return { close() {}, setAccount(_value: PublicAccount | null) {}, destroy() {} };
  const pane: HTMLElement = element;
  const opener = surface.querySelector<HTMLButtonElement>('#ownership-open')!;
  const find = <T extends HTMLElement>(id: string) => pane.querySelector<T>(`#${id}`)!;
  const input = (id: string) => find<HTMLInputElement>(id);
  const client = createOwnershipClient(), auth = createAuthClient();
  const events = new AbortController();
  let principal: PublicAccount | null = null;
  let current: OwnershipProposal | null = null;
  let assignments: Assignment[] = [];
  let busy = false, dirty = false, editing = false, needsReload = false, reauth = false;
  let generation = 0;
  const directoryKinds = ['requests', 'businesses', 'owners'] as const;
  function selectTab(kind: typeof directoryKinds[number], focus = false) {
    for (const other of directoryKinds) {
      const tab = find<HTMLButtonElement>(`ownership-tab-${other}`), selected = other === kind;
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
      find(`ownership-directory-${other}`).hidden = !selected;
      if (selected && focus) tab.focus();
    }
  }
  const pages = new Map<keyof OwnershipDirectory, { nextAfter: string | null; q: string; state: string }>();
  function clearDirectory(kind: keyof OwnershipDirectory) {
    pages.delete(kind);
    find(`ownership-results-${kind}`).replaceChildren();
    language.clear(find(`ownership-feedback-${kind}`));
    find(`ownership-next-${kind}`).hidden = true;
    find(`ownership-first-${kind}`).hidden = true;
  }
  const allowed = () => Boolean(principal && !principal.passwordChangeRequired && ['administrator', 'operator'].includes(principal.role));
  const editable = () => current?.state === 'draft' && !needsReload;

  function render() {
    find('ownership-record').hidden = !current;
    find('ownership-member').hidden = !editable();
    find('ownership-save').hidden = !editable();
    find('ownership-submit').hidden = !editable();
    find('ownership-dirty').hidden = !dirty && !editing;
    find('ownership-reauth').hidden = !reauth;
    find('ownership-decision').hidden = current?.state !== 'submitted' || principal?.role !== 'administrator' || reauth || needsReload;
    pane.setAttribute('aria-busy', String(busy));
    pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input, select, button').forEach((control) => {
      control.disabled = busy && control.id !== 'ownership-back';
    });
    pane.querySelectorAll<HTMLButtonElement>('button[data-directory-candidate]').forEach((button) => { button.disabled = busy || !editable(); });
    find<HTMLButtonElement>('ownership-save').disabled = busy || !dirty || editing;
    find<HTMLButtonElement>('ownership-submit').disabled = busy || dirty || editing || !assignments.length;
    const metadata = find('ownership-metadata'); metadata.replaceChildren();
    if (current) {
      const state = { message: stateMessages[current.state] ?? 'workspaceAssignmentsStateUnknown' } as const;
      const reason = current.rejectionReason ? { message: reasonMessages[current.rejectionReason] ?? 'workspaceRejectionOther' } as const : null;
      const decision: [WorkspaceMessageKey, WorkspaceMessageParameters] = !current.decidedBy ? ['workspaceAssignmentsNotDecided', {}] :
        reason ? ['workspaceAssignmentsDecidedWithReason', { state, by: current.decidedBy, reason }] : ['workspaceAssignmentsDecided', { state, by: current.decidedBy }];
      const pairs: [WorkspaceMessageKey, WorkspaceMessageKey, WorkspaceMessageParameters][] = [
        ['workspaceAssignmentsMetaId', 'workspaceFormatValue', { value: current.id }], ['workspaceAssignmentsMetaState', 'workspaceFormatValue', { value: state }],
        ['workspaceAssignmentsMetaVersion', 'workspaceFormatValue', { value: current.version }], ['workspaceAssignmentsMetaAuthor', 'workspaceFormatValue', { value: current.authorId }],
        ['workspaceAssignmentsMetaSubmitted', 'workspaceFormatValue', { value: current.submittedVersion ?? { message: 'workspaceAssignmentsNotSubmitted' } }],
        ['workspaceAssignmentsMetaDecision', ...decision]];
      for (const [label, key, parameters] of pairs) {
        const term = document.createElement('dt'), detail = document.createElement('dd');
        language.set(term, label); language.set(detail, key, parameters);
        metadata.append(term, detail);
      }
    }
    const list = find('ownership-members'); list.replaceChildren();
    assignments.forEach((row, index) => {
      const item = document.createElement('tr');
      const saved = current?.members.find((member) => member.businessId === row.businessId);
      const business = document.createElement('th'); business.scope = 'row';
      const heading = document.createElement('strong'); heading.textContent = saved?.businessName ?? row.businessId;
      const identifier = document.createElement('span'); identifier.className = 'assignment-id'; identifier.textContent = row.businessId;
      business.append(heading, identifier);
      const proposed = document.createElement('td');
      language.set(proposed, 'workspaceAssignmentsProposed', { version: row.baseBusinessVersion, owner: row.ownerAccountId ?? { message: 'workspaceAssignmentsUnassigned' } });
      const active = document.createElement('td');
      if (saved) language.set(active, 'workspaceAssignmentsCurrent', { version: saved.currentBusinessVersion, owner: saved.currentOwnerAccountId ?? { message: 'workspaceAssignmentsUnassigned' } });
      else language.set(active, 'workspaceAssignmentsCurrentUnchecked');
      const actions = document.createElement('td'); actions.className = 'assignment-col-actions';
      if (editable()) for (const [action, label] of [['edit', 'workspaceAssignmentsEdit'], ['remove', 'workspaceAssignmentsRemove']] as const) {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.assignmentAction = action;
        button.dataset.assignmentIndex = String(index); language.set(button, label); button.disabled = busy; actions.append(button);
      }
      item.append(business, proposed, active, actions);
      list.append(item);
    });
  }
  function display(value: OwnershipProposal) {
    current = value;
    assignments = value.members.map(({ businessId, baseBusinessVersion, ownerAccountId }) => ({ businessId, baseBusinessVersion, ownerAccountId }));
    dirty = false; editing = false; needsReload = false; reauth = false;
    find<HTMLFormElement>('ownership-member').reset();
    input('ownership-request-id').value = value.id;
    input('ownership-confirm').checked = false;
    find<HTMLDetailsElement>('ownership-business-options').open = false;
  }
  function close() {
    generation++; current = null; assignments = []; busy = false; dirty = false; editing = false; needsReload = false; reauth = false;
    for (const kind of directoryKinds) clearDirectory(kind);
    selectTab('requests');
    pane.querySelectorAll<HTMLFormElement>('form').forEach((form) => form.reset());
    language.clear(find('ownership-business-result')); find('ownership-business-result').hidden = true;
    pane.hidden = true; surface.classList.remove('is-assigning');
    find<HTMLDetailsElement>('ownership-business-options').open = false;
    if (!surface.classList.contains('is-managing')) surface.setAttribute('aria-labelledby', 'account-title');
    render();
  }
  // Nothing to lose answers at once; unsaved assignments ask the user, so callers continue only after the answer.
  const discard = (): true | Promise<boolean> => !dirty && !editing ? true : confirm.discardChanges('workspaceAssignmentsDiscardConfirm');
  function whenDiscarded(action: () => void) {
    const answer = discard();
    if (answer === true) action(); else void answer.then((accepted) => { if (accepted) action(); });
  }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false, focusId = 'ownership-title') {
    if (busy || pane.hidden || !allowed()) return;
    const ticket = generation; busy = true; alerts.clearErrors(); render();
    try {
      const value = await operation();
      if (ticket !== generation) return;
      complete(value); render(); find(focusId).focus();
      if (mutation) alerts.success('workspaceAlertSaved');
    } catch (cause) {
      if (ticket !== generation) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      if (['session_required', 'password_change_required'].includes(code)) { onSessionLost(); return; }
      if (['conflict', 'stale_public_base', 'blocked_request', 'csrf_failed'].includes(code)) needsReload = true;
      if (code === 'reauthentication_required') reauth = true;
      alerts.error(messages[code] ?? (mutation ? 'workspaceAssignmentsErrorUnconfirmed' : 'workspaceAssignmentsErrorUnavailable'));
    } finally {
      if (ticket === generation) { busy = false; render(); }
    }
  }
  const listen = (id: string, type: string, action: (event: Event) => void) => find(id).addEventListener(type, action, { signal: events.signal });
  function search<K extends keyof OwnershipDirectory>(kind: K, q: string, state: string, after: string | null) {
    clearDirectory(kind);
    void perform(() => client.list(kind, { q, state, after }), (page) => {
      pages.set(kind, { q, state, nextAfter: page.nextAfter });
      if (kind === 'requests' && !q && !state && after === null) setSidebarActionCount(surface, '#ownership-open', page.items.filter((r) => (r as OwnershipDirectory['requests']).state === 'submitted').length);
      language.set(find(`ownership-feedback-${kind}`), page.items.length
        ? kind === 'requests' ? 'workspaceAssignmentsResults' : editable() ? 'workspaceAssignmentsResultsSelect' : 'workspaceAssignmentsResultsOpenDraft'
        : 'workspaceAssignmentsResultsEmpty', { count: page.items.length });
      for (const row of page.items) {
        const item = document.createElement('tr'), first = document.createElement('th'), button = document.createElement('button'); button.type = 'button'; first.scope = 'row';
        const extra: HTMLTableCellElement[] = [];
        if (kind === 'requests') {
          const request = row as OwnershipDirectory['requests'];
          button.textContent = request.name;
          const state = document.createElement('td'), updated = document.createElement('td');
          state.append(createStatusBadge(language, request.state, stateMessages[request.state] ?? 'workspaceAssignmentsStateUnknown', 'assignment-state content-state'));


          language.set(updated, 'workspaceFormatValue', { value: { utc: request.updatedAt } }); updated.className = 'assignment-col-updated';
          item.dataset.requestId = request.id; extra.push(state, updated);
          button.addEventListener('click', () => whenDiscarded(() => void perform(() => client.request(request.id), display, false, 'ownership-record-title')));
        } else {
          button.dataset.directoryCandidate = kind;
          if (kind === 'businesses') {
            const business = row as OwnershipDirectory['businesses'];
            button.textContent = business.name;
            const owner = document.createElement('td');
            language.set(owner, 'workspaceFormatValue', { value: business.ownerAccountId ?? { message: 'workspaceAssignmentsUnassigned' } }); extra.push(owner);
            button.addEventListener('click', () => {
              if (!editable() || busy) return;
              input('ownership-business-id').value = business.id;
              input('ownership-business-version').value = business.version;
              editing = true; render(); input('ownership-owner-id').focus();
            });
          } else {
            const owner = row as OwnershipDirectory['owners']; button.textContent = owner.email;
            button.addEventListener('click', () => {
              if (!editable() || busy) return;
              input('ownership-owner-id').value = owner.id;
              editing = true; render(); input('ownership-owner-id').focus();
            });
          }
        }
        first.append(button); item.append(first, ...extra); find(`ownership-results-${kind}`).append(item);
      }
      find(`ownership-next-${kind}`).hidden = page.nextAfter === null;
      find(`ownership-first-${kind}`).hidden = after === null;
    });
  }
  for (const kind of directoryKinds) {
    listen(`ownership-tab-${kind}`, 'click', () => selectTab(kind));
    listen(`ownership-tab-${kind}`, 'keydown', (event) => {
      const key = (event as KeyboardEvent).key, at = directoryKinds.indexOf(kind);
      const target = key === 'ArrowRight' ? at + 1 : key === 'ArrowLeft' ? at - 1 : key === 'Home' ? 0 : key === 'End' ? directoryKinds.length - 1 : null;
      if (target === null) return;
      event.preventDefault(); selectTab(directoryKinds[(target + directoryKinds.length) % directoryKinds.length], true);
    });
    listen(`ownership-search-${kind}`, 'input', () => clearDirectory(kind));
    listen(`ownership-search-${kind}`, 'submit', (event) => {
      event.preventDefault();
      const filter = kind === 'requests' ? 'ownership-search-state' : kind === 'businesses' ? 'ownership-search-assignment' : null;
      search(kind, input(`ownership-query-${kind}`).value, filter ? find<HTMLSelectElement>(filter).value : '', null);
    });
    listen(`ownership-next-${kind}`, 'click', () => { const page = pages.get(kind); if (page?.nextAfter) search(kind, page.q, page.state, page.nextAfter); });
    listen(`ownership-first-${kind}`, 'click', () => { const page = pages.get(kind); if (page) search(kind, page.q, page.state, null); });
  }
  opener.addEventListener('click', () => {
    if (!allowed()) return;
    close(); pane.hidden = false; surface.classList.add('is-assigning'); surface.setAttribute('aria-labelledby', 'ownership-title'); find('ownership-title').focus();
  }, { signal: events.signal });
  listen('ownership-back', 'click', () => guardLeave(find('ownership-back'), discard, () => { close(); opener.focus(); }));
  listen('ownership-business', 'submit', (event) => {
    event.preventDefault(); const name = input('ownership-business-name').value;
    void perform(() => client.createBusiness(name), (business) => {
      language.set(find('ownership-business-result'), 'workspaceAssignmentsReserved', { name: business.name, id: business.id, version: business.version });
      find('ownership-business-result').hidden = false;
      input('ownership-business-id').value = business.id; input('ownership-business-version').value = business.version;
      if (editable()) editing = true;
    }, true);
  });
  listen('ownership-create', 'click', () => whenDiscarded(() => void perform(() => client.create(), display, true)));
  listen('ownership-lookup', 'submit', (event) => {
    event.preventDefault(); const id = input('ownership-request-id').value;
    whenDiscarded(() => void perform(() => client.request(id), display));
  });
  listen('ownership-reload', 'click', () => {
    if (current) whenDiscarded(() => { if (current) { const id = current.id; void perform(() => client.request(id), display); } });
  });
  listen('ownership-member', 'input', () => { editing = true; find('ownership-dirty').hidden = false;
    find<HTMLButtonElement>('ownership-save').disabled = true; find<HTMLButtonElement>('ownership-submit').disabled = true; });
  listen('ownership-member', 'submit', (event) => {
    event.preventDefault(); if (!editable() || busy) return;
    const businessId = input('ownership-business-id').value, baseBusinessVersion = input('ownership-business-version').value;
    const ownerAccountId = input('ownership-owner-id').value || null;
    if (!uuid(businessId) || (ownerAccountId !== null && !uuid(ownerAccountId)) || !/^[1-9][0-9]{0,18}$/.test(baseBusinessVersion)) {
      alerts.error(messages.invalid_input); return;
    }
    const index = assignments.findIndex((row) => row.businessId.toLowerCase() === businessId.toLowerCase());
    if (index < 0 && assignments.length >= 25) { alerts.error(messages.invalid_input); return; }
    const row = { businessId, baseBusinessVersion, ownerAccountId };
    if (index < 0) assignments.push(row); else assignments[index] = row;
    dirty = true; editing = false; find<HTMLFormElement>('ownership-member').reset(); render();
  });
  listen('ownership-members', 'click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-assignment-action]');
    if (!button || !editable() || busy) return;
    const index = Number(button.dataset.assignmentIndex), row = assignments[index]; if (!row) return;
    if (button.dataset.assignmentAction === 'remove') { assignments.splice(index, 1); dirty = true; render(); }
    else { input('ownership-business-id').value = row.businessId; input('ownership-business-version').value = row.baseBusinessVersion;
      input('ownership-owner-id').value = row.ownerAccountId ?? ''; editing = true; render(); input('ownership-business-id').focus(); }
  });
  listen('ownership-save', 'click', () => { if (current && editable() && dirty && !editing) {
    const saved = current, rows = assignments.map((row) => ({ ...row })); void perform(() => client.save(saved, rows), display, true);
  } });
  listen('ownership-submit', 'click', () => { if (current && editable() && !dirty && !editing) {
    const saved = current; void perform(() => client.submit(saved), display, true);
  } });
  listen('ownership-decision', 'submit', (event) => {
    event.preventDefault(); if (!current || needsReload || current.state !== 'submitted' || principal?.role !== 'administrator') return;
    const saved = current, outcome = find<HTMLSelectElement>('ownership-outcome').value as 'approved' | 'rejected';
    const reason = outcome === 'rejected' ? find<HTMLSelectElement>('ownership-reason').value : null;
    void perform(() => client.decide(saved, outcome, reason), display, true);
  });
  listen('ownership-reauth', 'submit', (event) => {
    event.preventDefault(); const password = input('ownership-password').value; input('ownership-password').value = '';
    void perform(() => auth.reauthenticate(password), () => { reauth = false; input('ownership-confirm').checked = false; });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); }, { signal: events.signal });
  window.addEventListener('pagehide', close, { signal: events.signal });
  return { close, setAccount(value: PublicAccount | null) {
    if (value?.id !== principal?.id || value?.role !== principal?.role || value?.passwordChangeRequired !== principal?.passwordChangeRequired) close();
    principal = value; opener.hidden = !allowed();
  }, destroy() { close(); events.abort(); } };
}
