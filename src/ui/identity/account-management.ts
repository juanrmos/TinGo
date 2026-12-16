import { createAccountClient, type ManagedAccount } from '../../infrastructure/http/account-client';
import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Alerts } from '../feedback/alerts';
import type { Confirmations } from '../feedback/confirm-dialog';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';
import { accountStatusMessage, roleMessage } from '../../i18n/workspace-labels';
import { createStatusBadge } from '../shared/status-badge';

const messages: Record<string, WorkspaceMessageKey> = {
  invalid_credentials: 'workspaceAccountsErrorInvalidCredentials',
  reauthentication_required: 'workspaceAccountsErrorReauthentication',
  conflict: 'workspaceAccountsErrorConflict',
  email_in_use: 'workspaceAccountsErrorEmailInUse',
  not_found: 'workspaceAccountsErrorNotFound',
  invalid_input: 'workspaceAccountsErrorInvalidInput',
  last_administrator: 'workspaceAccountsErrorLastAdministrator',
  assignment_conflict: 'workspaceAccountsErrorAssignmentConflict',
  csrf_failed: 'workspaceAccountsErrorCsrfFailed',
  rate_limited: 'workspaceAccountsErrorRateLimited'
};

export function bindAccountManagement(surface: HTMLElement, language: WorkspaceLanguage, alerts: Alerts, confirm: Confirmations, onSessionLost: () => void) {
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
    language.clear(find('management-search-feedback'));
    find('management-search-next').hidden = true;
    find('management-search-first').hidden = true;
  }
  const allowed = () => principal?.role === 'administrator' && !principal.passwordChangeRequired;

  function clearSecret() {
    input('management-secret').value = '';
    input('management-secret').type = 'password';
    find('management-credential').hidden = true;
    language.clear(find('management-expiry'));
    find('management-reveal').setAttribute('aria-pressed', 'false');
    language.set(find('management-reveal'), 'workspaceAccountsShowPassword');
  }
  function clearRecord() {
    current = null;
    ['management-record-title', 'management-record-id', 'management-version', 'management-restricted'].forEach((id) => { language.clear(find(id)); });
    find<HTMLFormElement>('management-access').reset();
    find<HTMLFormElement>('management-reset').reset();
  }
  function render() {
    find('management-reauth').hidden = ready;
    find('management-tools').hidden = !ready;
    find('management-create').hidden = !creating;
    find('management-create-open').hidden = creating;
    find('management-directory').hidden = creating;
    find('management-record').hidden = current === null;
    find('management-reset').hidden = current?.id === principal?.id;
    find('management-own-password').hidden = current?.id !== principal?.id;
    pane.setAttribute('aria-busy', String(busy));
    pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input, select, button').forEach((control) => {
      control.disabled = busy && control.id !== 'management-back';
    });
    // Saving an access change is only possible once the role or status differs from the stored account.
    find('management-access').querySelector<HTMLButtonElement>('button')!.disabled = busy || !accessChanged();
  }
  function accessChanged() {
    return current !== null && (find<HTMLSelectElement>('management-role').value !== current.role
      || find<HTMLSelectElement>('management-account-status').value !== current.status);
  }
  function close() {
    generation++;
    ready = false;
    busy = false;
    creating = false;
    searchQuery = { q: '', role: '', status: '' };
    clearSecret(); clearRecord(); clearSearch();
    pane.querySelectorAll<HTMLFormElement>('form').forEach((form) => form.reset());
    pane.hidden = true;
    surface.classList.remove('is-managing');
    surface.setAttribute('aria-labelledby', 'account-title');
    render();
  }
  function display(account: ManagedAccount) {
    current = account;
    find('management-record-title').textContent = account.email;
    find('management-record-id').textContent = account.id;
    find('management-version').textContent = account.version;
    language.set(find('management-restricted'), account.passwordChangeRequired ? 'workspaceCommonYes' : 'workspaceCommonNo');
    find<HTMLSelectElement>('management-role').value = account.role;
    find<HTMLSelectElement>('management-account-status').value = account.status;
  }
  function showCredential(result: { account: ManagedAccount; temporaryPassword: string }) {
    display(result.account);
    input('management-secret').value = result.temporaryPassword;
    language.set(find('management-expiry'), 'workspaceAccountsExpires', { expiresAt: { utc: result.account.temporaryPasswordExpiresAt ?? '' } });
    find('management-credential').hidden = false;
  }
  async function perform<T>(operation: () => Promise<T>, complete: (value: T) => void, mutation = false, focusId: string | null = 'management-title') {
    if (busy || pane.hidden || !allowed()) return;
    const ticket = generation;
    busy = true;
    clearSecret();
    alerts.clearErrors();
    render();
    try {
      const value = await operation();
      if (ticket !== generation) return;
      complete(value);
      render();
      if (focusId) find(focusId).focus();
      if (mutation) { alerts.success('workspaceAlertSaved'); void refresh(); }
    } catch (cause) {
      if (ticket !== generation) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      if (['session_required', 'forbidden', 'password_change_required'].includes(code)) { onSessionLost(); return; }
      if (code === 'reauthentication_required') { ready = false; clearRecord(); clearSearch(); }
      if (code === 'conflict') { clearRecord(); creating = false; }
      alerts.error(messages[code] ?? (mutation ? 'workspaceAccountsErrorUnconfirmed' : 'workspaceAccountsErrorUnavailable'));
    } finally {
      if (ticket === generation) { busy = false; render(); }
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
    // After confirming the password the account list is shown at once, so there is nothing to recall or type.
    void perform(() => auth.reauthenticate(password), () => { ready = true; }).then(() => { if (ready) search(null); });
  });
  function chooseCreate(value: boolean) {
    if (busy) return;
    clearSecret(); clearRecord(); creating = value; render();
    (value ? input('management-email') : find('management-create-open')).focus();
  }
  listen('management-create-open', 'click', () => chooseCreate(true));
  listen('management-create-cancel', 'click', () => chooseCreate(false));
  function renderResults(page: Awaited<ReturnType<typeof client.list>>, after: string | null) {
      nextAfter = page.nextAfter;
      if (page.items.length) language.set(find('management-search-feedback'), 'workspaceAccountsSearchResults', { count: page.items.length });
      else language.set(find('management-search-feedback'), 'workspaceAccountsSearchEmpty');
      for (const account of page.items) {
        const row = document.createElement('tr');
        const emailCell = document.createElement('th'); emailCell.scope = 'row';
        const button = document.createElement('button'); button.type = 'button'; button.className = 'management-account-button';
        button.textContent = account.email;
        language.attribute(button, 'aria-label', 'workspaceAccountsResult', { email: account.email, role: { message: roleMessage[account.role] }, status: { message: accountStatusMessage[account.status] } });
        button.addEventListener('click', () => { clearRecord(); void perform(() => client.account(account.id), display, false, 'management-record-title'); });
        emailCell.append(button);
        const roleCell = document.createElement('td'); roleCell.className = 'management-col-role';
        language.set(roleCell, roleMessage[account.role]);
        const statusCell = document.createElement('td'); statusCell.className = 'management-col-status';
        statusCell.append(createStatusBadge(language, account.status, accountStatusMessage[account.status]));
        row.append(emailCell, roleCell, statusCell);
        find('management-search-results').append(row);
      }
      find('management-search-next').hidden = nextAfter === null;
      find('management-search-first').hidden = after === null;
  }
  function search(after: string | null) {
    clearSearch();
    void perform(() => client.list({ ...searchQuery, after }), (page) => renderResults(page, after), false, null);
  }
  // Keeps the list in step with a saved change without touching the record, credential or focus.
  async function refresh() {
    if (!ready || pane.hidden || !allowed()) return;
    const ticket = generation;
    try {
      const page = await client.list({ ...searchQuery, after: null });
      if (ticket !== generation || !ready) return;
      clearSearch();
      renderResults(page, null);
    } catch { /* The list stays as it was; the next explicit search reports availability. */ }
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
  listen('management-role', 'change', render);
  listen('management-account-status', 'change', render);
  listen('management-access', 'submit', async (event) => {
    event.preventDefault();
    if (!current || !accessChanged()) return;
    const target = current;
    const role = find<HTMLSelectElement>('management-role').value as ManagedAccount['role'];
    const status = find<HTMLSelectElement>('management-account-status').value as ManagedAccount['status'];
    if (!await confirm.ask({ title: 'workspaceAccountsAccessConfirmTitle', message: 'workspaceAccountsAccessHelp', confirm: 'workspaceAccountsAccessSave' }) || current !== target) return;
    void perform(() => client.changeAccess(target, role, status), (updated) => {
      if (updated.id === principal?.id) onSessionLost(); else display(updated);
    }, true);
  });
  listen('management-reset', 'submit', async (event) => {
    event.preventDefault();
    if (!current || current.id === principal?.id) return;
    const target = current;
    if (!await confirm.ask({ title: 'workspaceAccountsResetConfirmTitle', message: 'workspaceAccountsResetHelp', confirm: 'workspaceAccountsResetSubmit', tone: 'danger' }) || current !== target) return;
    void perform(() => client.reset(target), showCredential, true);
  });
  listen('management-reveal', 'click', () => {
    const reveal = input('management-secret').type === 'password';
    input('management-secret').type = reveal ? 'text' : 'password';
    find('management-reveal').setAttribute('aria-pressed', String(reveal));
    language.set(find('management-reveal'), reveal ? 'workspaceAccountsHidePassword' : 'workspaceAccountsShowPassword');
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
