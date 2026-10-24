import { createOwnershipClient, type Assignment, type OwnershipProposal } from '../../infrastructure/http/ownership-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';

const messages: Record<string, string> = {
  conflict: 'The proposal changed. Reload the saved proposal and review it before continuing.',
  stale_public_base: 'A business changed since this proposal was prepared. Reload and review its current owner and version.',
  invalid_owner: 'An owner account is missing, disabled or no longer has the business-owner role.',
  invalid_input: 'Check the business/account IDs and versions. Add at most 25 assignments.',
  not_found: 'No accessible proposal was found. Check the ID; operators can open only their own proposals.',
  forbidden: 'You cannot access or change this proposal. Operators can work only with their own proposals; only administrators can decide.',
  empty_request: 'Add and save at least one assignment before submitting.',
  blocked_request: 'This proposal is blocked by removed information. Reload it and review the affected assignments.',
  unsupported_request: 'This proposal contains another kind of change and cannot be handled in this workspace.',
  reauthentication_required: 'Confirm your password, review the proposal, then confirm the decision again.',
  invalid_credentials: 'The password is incorrect. Try again.',
  csrf_failed: 'The form or session changed. Reload the saved proposal before repeating a write.'
};
const uuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export function bindOwnershipManagement(surface: HTMLElement, onSessionLost: () => void) {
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
    find<HTMLButtonElement>('ownership-save').disabled = busy || !dirty || editing;
    find<HTMLButtonElement>('ownership-submit').disabled = busy || dirty || editing || !assignments.length;
    const metadata = find('ownership-metadata'); metadata.replaceChildren();
    if (current) {
      const pairs = [['Proposal ID', current.id], ['State', current.state], ['Version', current.version],
        ['Author account', current.authorId], ['Submitted version', current.submittedVersion ?? 'Not submitted'],
        ['Decision', current.decidedBy ? `${current.state} by ${current.decidedBy}${current.rejectionReason ? ' · ' + current.rejectionReason : ''}` : 'Not decided']];
      for (const [label, value] of pairs) {
        const term = document.createElement('dt'), detail = document.createElement('dd');
        term.textContent = label; detail.textContent = value; metadata.append(term, detail);
      }
    }
    const list = find('ownership-members'); list.replaceChildren();
    assignments.forEach((row, index) => {
      const item = document.createElement('li');
      const saved = current?.members.find((member) => member.businessId === row.businessId);
      const heading = document.createElement('strong'); heading.textContent = saved?.businessName ?? row.businessId;
      const proposed = document.createElement('p');
      proposed.textContent = `Business ${row.businessId} · reviewed version ${row.baseBusinessVersion} · proposed owner: ${row.ownerAccountId ?? 'Unassigned'}`;
      const active = document.createElement('p');
      active.textContent = saved ? `Current version ${saved.currentBusinessVersion} · current owner: ${saved.currentOwnerAccountId ?? 'Unassigned'}` : 'Current ownership is checked when this proposal is saved.';
      item.append(heading, proposed, active);
      if (editable()) for (const [action, label] of [['edit', 'Edit assignment'], ['remove', 'Remove assignment']]) {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.assignmentAction = action;
        button.dataset.assignmentIndex = String(index); button.textContent = label; button.disabled = busy; item.append(button);
      }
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
    pane.querySelectorAll<HTMLFormElement>('form').forEach((form) => form.reset());
    find('ownership-business-result').textContent = ''; find('ownership-business-result').hidden = true;
    find('ownership-status').textContent = ''; find('ownership-error').textContent = '';
    pane.hidden = true; surface.classList.remove('is-assigning');
    find<HTMLDetailsElement>('ownership-business-options').open = false;
    if (!surface.classList.contains('is-managing')) surface.setAttribute('aria-labelledby', 'account-title');
    render();
  }
  function discard() { return (!dirty && !editing) || window.confirm('Discard unsaved assignments and open the saved proposal?'); }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false) {
    if (busy || pane.hidden || !allowed()) return;
    const ticket = generation; busy = true;
    find('ownership-error').textContent = ''; find('ownership-status').textContent = 'Please wait…'; render();
    try {
      const value = await operation();
      if (ticket !== generation) return;
      complete(value); render(); find('ownership-title').focus();
    } catch (cause) {
      if (ticket !== generation) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      if (['session_required', 'password_change_required'].includes(code)) { onSessionLost(); return; }
      if (['conflict', 'stale_public_base', 'blocked_request', 'csrf_failed'].includes(code)) needsReload = true;
      if (code === 'reauthentication_required') reauth = true;
      find('ownership-error').textContent = messages[code] ?? (mutation
        ? 'The result could not be confirmed. Reload the saved proposal before repeating a write. A new business or proposal may need an administrator to recover its ID.'
        : 'Business assignments are temporarily unavailable. Try again.');
    } finally {
      if (ticket === generation) { busy = false; find('ownership-status').textContent = ''; render(); }
    }
  }
  const listen = (id: string, type: string, action: (event: Event) => void) => find(id).addEventListener(type, action, { signal: events.signal });
  opener.addEventListener('click', () => {
    if (!allowed()) return;
    close(); pane.hidden = false; surface.classList.add('is-assigning'); surface.setAttribute('aria-labelledby', 'ownership-title'); find('ownership-title').focus();
  }, { signal: events.signal });
  listen('ownership-back', 'click', () => { if (discard()) { close(); opener.focus(); } });
  listen('ownership-business', 'submit', (event) => {
    event.preventDefault(); const name = input('ownership-business-name').value;
    void perform(() => client.createBusiness(name), (business) => {
      find('ownership-business-result').textContent = `${business.name} · Business ID: ${business.id} · version ${business.version}. Save this ID for future proposals.`;
      find('ownership-business-result').hidden = false;
      input('ownership-business-id').value = business.id; input('ownership-business-version').value = business.version;
      if (editable()) editing = true;
    }, true);
  });
  listen('ownership-create', 'click', () => { if (discard()) void perform(() => client.create(), display, true); });
  listen('ownership-lookup', 'submit', (event) => {
    event.preventDefault(); const id = input('ownership-request-id').value;
    if (discard()) void perform(() => client.request(id), display);
  });
  listen('ownership-reload', 'click', () => {
    if (current && discard()) { const id = current.id; void perform(() => client.request(id), display); }
  });
  listen('ownership-member', 'input', () => { editing = true; find('ownership-dirty').hidden = false;
    find<HTMLButtonElement>('ownership-save').disabled = true; find<HTMLButtonElement>('ownership-submit').disabled = true; });
  listen('ownership-member', 'submit', (event) => {
    event.preventDefault(); if (!editable() || busy) return;
    const businessId = input('ownership-business-id').value, baseBusinessVersion = input('ownership-business-version').value;
    const ownerAccountId = input('ownership-owner-id').value || null;
    if (!uuid(businessId) || (ownerAccountId !== null && !uuid(ownerAccountId)) || !/^[1-9][0-9]{0,18}$/.test(baseBusinessVersion)) {
      find('ownership-error').textContent = messages.invalid_input; return;
    }
    const index = assignments.findIndex((row) => row.businessId.toLowerCase() === businessId.toLowerCase());
    if (index < 0 && assignments.length >= 25) { find('ownership-error').textContent = messages.invalid_input; return; }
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
