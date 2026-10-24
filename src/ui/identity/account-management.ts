import { createAccountClient, type ManagedAccount } from '../../infrastructure/http/account-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';

const messages: Record<string, string> = {
  invalid_credentials: 'The password is incorrect. Try again.',
  reauthentication_required: 'Confirm your password again, then repeat your intended action.',
  conflict: 'This account changed. Open it again and review the latest version before making changes.',
  email_in_use: 'This email is already assigned to an account. Use a different address or open the existing account.',
  not_found: 'No accessible account was found for that ID. Check it and try again.',
  invalid_input: 'Check the email, account ID, role and status, then try again.',
  last_administrator: 'This change would remove the last active administrator. Keep an active administrator.',
  assignment_conflict: 'Resolve this account’s active business assignments before changing its access.',
  csrf_failed: 'The form or session changed. Check the current account before trying again.',
  rate_limited: 'Too many attempts. Wait before trying again.'
};

export function bindAccountManagement(surface: HTMLElement, onSessionLost: () => void) {
  const element = surface.querySelector<HTMLElement>('#account-management');
  if (!element) return { close() {}, setAccount(_value: PublicAccount | null) {}, destroy() {} };
  const pane: HTMLElement = element;
  const find = <T extends HTMLElement>(id: string) => pane.querySelector<T>(`#${id}`)!;
  const opener = surface.querySelector<HTMLButtonElement>('#management-open')!;
  const input = (id: string) => find<HTMLInputElement>(id);
  const client = createAccountClient();
  const auth = createAuthClient();
  const events = new AbortController();
  let principal: PublicAccount | null = null;
  let current: ManagedAccount | null = null;
  let ready = false;
  let busy = false;
  let generation = 0;
  let creating = false;
  let nextAfter: string | null = null;
  let searchQuery = { q: '', role: '', status: '' };
  function clearSearch() {
    nextAfter = null;
    find('management-search-results').replaceChildren();
    find('management-search-feedback').textContent = '';
    find('management-search-next').hidden = true;
    find('management-search-first').hidden = true;
  }
  const allowed = () => principal?.role === 'administrator' && !principal.passwordChangeRequired;

  function clearSecret() {
    input('management-secret').value = '';
    input('management-secret').type = 'password';
    find('management-credential').hidden = true;
    find('management-expiry').textContent = '';
    find('management-reveal').setAttribute('aria-pressed', 'false');
    find('management-reveal').textContent = 'Show password';
  }
  function clearRecord() {
    current = null;
    ['management-record-title', 'management-record-id', 'management-version', 'management-restricted'].forEach((id) => { find(id).textContent = ''; });
    find<HTMLFormElement>('management-access').reset();
    find<HTMLFormElement>('management-reset').reset();
  }
  function render() {
    find('management-reauth').hidden = ready;
    find('management-tools').hidden = !ready;
    find('management-create').hidden = !creating;
    find('management-lookup').hidden = creating;
    find('management-directory').hidden = creating;
    find('management-record').hidden = current === null;
    find('management-reset').hidden = current?.id === principal?.id;
    find('management-own-password').hidden = current?.id !== principal?.id;
    pane.setAttribute('aria-busy', String(busy));
    pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input, select, button').forEach((control) => {
      control.disabled = busy && control.id !== 'management-back';
    });
  }
  function close() {
    generation++;
    ready = false;
    busy = false;
    creating = false;
    searchQuery = { q: '', role: '', status: '' };
    clearSecret(); clearRecord(); clearSearch();
    pane.querySelectorAll<HTMLFormElement>('form').forEach((form) => form.reset());
    find('management-error').textContent = '';
    find('management-status').textContent = '';
    pane.hidden = true;
    surface.classList.remove('is-managing');
    surface.setAttribute('aria-labelledby', 'account-title');
    render();
  }
  function display(account: ManagedAccount) {
    current = account;
    input('management-id').value = account.id;
    find('management-record-title').textContent = account.email;
    find('management-record-id').textContent = account.id;
    find('management-version').textContent = account.version;
    find('management-restricted').textContent = account.passwordChangeRequired ? 'Yes' : 'No';
    find<HTMLSelectElement>('management-role').value = account.role;
    find<HTMLSelectElement>('management-account-status').value = account.status;
    input('management-access-confirm').checked = false;
    input('management-reset-confirm').checked = false;
  }
  function showCredential(result: { account: ManagedAccount; temporaryPassword: string }) {
    display(result.account);
    input('management-secret').value = result.temporaryPassword;
    find('management-expiry').textContent = `Expires: ${result.account.temporaryPasswordExpiresAt} (UTC)`;
    find('management-credential').hidden = false;
  }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false, focusId = 'management-title') {
    if (busy || pane.hidden || !allowed()) return;
    const ticket = generation;
    busy = true;
    clearSecret();
    find('management-error').textContent = '';
    find('management-status').textContent = 'Please wait…';
    render();
    try {
      const value = await operation();
      if (ticket !== generation) return;
      complete(value);
      render();
      find(focusId).focus();
    } catch (cause) {
      if (ticket !== generation) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      if (['session_required', 'forbidden', 'password_change_required'].includes(code)) { onSessionLost(); return; }
      if (code === 'reauthentication_required') { ready = false; clearRecord(); clearSearch(); }
      if (code === 'conflict') { clearRecord(); creating = false; }
      find('management-error').textContent = messages[code] ?? (mutation
        ? 'The result could not be confirmed. The change may have completed. Check the account before retrying; do not repeat a password reset blindly.'
        : 'Account management is temporarily unavailable. Try again.');
    } finally {
      if (ticket === generation) { busy = false; find('management-status').textContent = ''; render(); }
    }
  }
  const listen = (id: string, type: string, action: (event: Event) => void) =>
    find(id).addEventListener(type, action, { signal: events.signal });
  opener.addEventListener('click', () => {
    if (!allowed()) return;
    close();
    pane.hidden = false;
    surface.classList.add('is-managing');
    surface.setAttribute('aria-labelledby', 'management-title');
    input('management-password').focus();
  }, { signal: events.signal });
  listen('management-back', 'click', () => { close(); opener.focus(); });
  listen('management-reauth', 'submit', (event) => {
    event.preventDefault();
    const password = input('management-password').value;
    input('management-password').value = '';
    void perform(() => auth.reauthenticate(password), () => { ready = true; });
  });
  function chooseCreate(value: boolean) {
    if (busy) return;
    clearSecret(); clearRecord(); creating = value; render();
    input(value ? 'management-email' : 'management-id').focus();
  }
  listen('management-create-open', 'click', () => chooseCreate(true));
  listen('management-lookup-open', 'click', () => chooseCreate(false));
  function search(after: string | null) {
    clearSearch();
    void perform(() => client.list({ ...searchQuery, after }), (page) => {
      nextAfter = page.nextAfter;
      find('management-search-feedback').textContent = page.items.length
        ? `${page.items.length} accounts on this page. Select an account to open its latest record.`
        : 'No accounts match these filters. Change the email, role or status and search again.';
      for (const account of page.items) {
        const item = document.createElement('li'), button = document.createElement('button');
        const role = { administrator: 'Administrator', operator: 'Operator', business_owner: 'Business owner' }[account.role];
        button.type = 'button'; button.textContent = `${account.email} · ${role} · ${account.status}`;
        button.addEventListener('click', () => { clearRecord(); void perform(() => client.account(account.id), display, false, 'management-record-title'); });
        item.append(button); find('management-search-results').append(item);
      }
      find('management-search-next').hidden = nextAfter === null;
      find('management-search-first').hidden = after === null;
    });
  }
  listen('management-search', 'input', clearSearch);
  listen('management-search', 'submit', (event) => {
    event.preventDefault();
    searchQuery = { q: input('management-query').value, role: find<HTMLSelectElement>('management-search-role').value,
      status: find<HTMLSelectElement>('management-search-status').value };
    search(null);
  });
  listen('management-search-next', 'click', () => { if (nextAfter) search(nextAfter); });
  listen('management-search-first', 'click', () => search(null));
  listen('management-create', 'submit', (event) => {
    event.preventDefault();
    const email = input('management-email').value;
    const role = find<HTMLSelectElement>('management-create-role').value as 'operator' | 'business_owner';
    void perform(() => client.create(email, role), (result) => { creating = false; showCredential(result); }, true);
  });
  listen('management-lookup', 'submit', (event) => {
    event.preventDefault();
    const id = input('management-id').value;
    clearRecord();
    void perform(() => client.account(id), display);
  });
  listen('management-access', 'submit', (event) => {
    event.preventDefault();
    if (!current) return;
    const target = current;
    const role = find<HTMLSelectElement>('management-role').value as ManagedAccount['role'];
    const status = find<HTMLSelectElement>('management-account-status').value as ManagedAccount['status'];
    void perform(() => client.changeAccess(target, role, status), (updated) => {
      if (updated.id === principal?.id) onSessionLost(); else display(updated);
    }, true);
  });
  listen('management-reset', 'submit', (event) => {
    event.preventDefault();
    if (!current || current.id === principal?.id) return;
    const target = current;
    void perform(() => client.reset(target), showCredential, true);
  });
  listen('management-reveal', 'click', () => {
    const reveal = input('management-secret').type === 'password';
    input('management-secret').type = reveal ? 'text' : 'password';
    find('management-reveal').setAttribute('aria-pressed', String(reveal));
    find('management-reveal').textContent = reveal ? 'Hide password' : 'Show password';
  });
  listen('management-dismiss', 'click', clearSecret);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); }, { signal: events.signal });
  window.addEventListener('pagehide', close, { signal: events.signal });
  return {
    close,
    setAccount(value: PublicAccount | null) {
      if (value?.id !== principal?.id || value?.role !== principal?.role || value?.passwordChangeRequired !== principal?.passwordChangeRequired) close();
      principal = value;
      opener.hidden = !allowed();
    },
    destroy() { close(); events.abort(); }
  };
}
