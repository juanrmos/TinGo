import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import { isAcceptablePassword } from '../../domain/identity/identity';
import { bindAccountManagement } from './account-management';
import { bindOwnershipManagement } from '../catalog/ownership-management';
import { bindContentManagement } from '../catalog/content-management';
import { bindOwnerBusinesses } from '../catalog/owner-businesses';
import { bindPriceReports } from '../catalog/price-reports';
import { bindAdminDashboard } from '../catalog/admin-dashboard';
import { bindWorkspaceNavigation } from './workspace-navigation';

const feedback: Record<string, string> = {
  invalid_credentials: 'The email or password is incorrect. Check your details and try again.',
  session_required: 'Your session has expired. Sign in again to continue.',
  session_not_saved: 'Your session could not be saved. Check that cookies are enabled and try signing in again.',
  csrf_failed: 'This form has expired or your session changed. Try again.',
  rate_limited: 'Too many attempts. Wait before trying again.',
  invalid_input: 'Check the fields and password requirements, then try again.',
  password_change_required: 'Change your temporary password before continuing.',
  temporarily_unavailable: 'Account access is temporarily unavailable. Try again or explore without signing in.'
};
const roles = { administrator: 'Administrator', operator: 'Operator', business_owner: 'Business owner' };

export function bindAccessEntry(root: HTMLElement) {
  const surface = root.querySelector<HTMLElement>('#access-entry');
  if (!surface) return { destroy() {} };
  const events = new AbortController();
  const client = createAuthClient();
  const find = <T extends HTMLElement>(id: string) => surface.querySelector<T>(`#${id}`)!;
  const login = find<HTMLFormElement>('access-login');
  const change = find<HTMLFormElement>('access-change');
  const title = find('account-title');
  const error = find('access-error');
  const status = find('access-status');
  const workspace = surface.dataset.accessPage === 'workspace';
  const input = (id: string) => find<HTMLInputElement>(id);
  let principal: PublicAccount | null = null;
  let changing = false;
  let busy = false;
  let unavailable = false;
  let destroyed = false;
  let notice = '';
  const management = bindAccountManagement(surface, () => {
    principal = null; changing = false;
    error.textContent = 'Your access changed or your session expired. Sign in again to continue.';
    routeAccount();
    render();
  });
  const ownership = bindOwnershipManagement(surface, () => {
    principal = null; changing = false;
    error.textContent = 'Your access changed or your session expired. Sign in again to continue.';
    routeAccount();
    render();
  });
  const content = bindContentManagement(surface, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const businesses = bindOwnerBusinesses(surface, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const reports = bindPriceReports(surface, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const dashboard = bindAdminDashboard(surface, () => { principal = null; changing = false; routeAccount(); render(); });

  const navigation = bindWorkspaceNavigation(surface);

  function clearPasswords() {
    surface!.querySelectorAll<HTMLInputElement>('input[type=password]').forEach((field) => { field.value = ''; });
  }
  function routeAccount() {
    if (workspace && (!principal || principal.passwordChangeRequired)) window.location.replace('/login/');
    else if (!workspace && principal && !principal.passwordChangeRequired) window.location.replace('/workspace/');
  }
  function render() {
    const password = principal && (principal.passwordChangeRequired || changing);
    title.textContent = password ? 'Change your password' : principal ?
      ({ administrator: 'Administration', operator: 'Catalog workspace', business_owner: 'Business workspace' }[principal.role]) : workspace ? 'Your workspace' : 'Sign in';
    find('access-description').textContent = password
      ? principal?.passwordChangeRequired ? 'Replace your temporary password before using your account.' : 'Choose a new password. Your other sessions will be signed out.'
      : 'For administrators, operators and business owners.';
    const navigationElement = surface!.querySelector<HTMLElement>('#workspace-navigation');
    if (navigationElement) navigationElement.hidden = !principal || Boolean(password);
    const accountActions = surface!.querySelector<HTMLElement>('#workspace-account-actions');
    if (accountActions) accountActions.hidden = !principal;
    const menuToggle = surface!.querySelector<HTMLButtonElement>('#workspace-menu-toggle');
    if (menuToggle) menuToggle.hidden = !principal || Boolean(password);
    find('access-change-open').hidden = !principal || Boolean(password);
    surface!.classList.toggle('is-changing-password', Boolean(password));
    login.hidden = workspace || Boolean(principal) || unavailable;
    change.hidden = !password;
    find('access-signed-in').hidden = !principal || Boolean(password);
    find('access-change-cancel').hidden = !principal || principal.passwordChangeRequired || !changing;
    find('access-logout').hidden = !principal;
    find('access-retry').hidden = !unavailable;
    find('access-role').textContent = principal ? roles[principal.role] : '';
    status.textContent = busy ? 'Please wait…' : notice;
    surface!.setAttribute('aria-busy', String(busy));
    surface!.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button').forEach((control) => {
      control.disabled = busy;
    });
    management.setAccount(principal);
    ownership.setAccount(principal);
    content.setAccount(principal);
    businesses.setAccount(changing || busy || unavailable || document.hidden ? null : principal);
    reports.setAccount(changing || busy || unavailable || document.hidden ? null : principal);
    dashboard.setAccount(changing || busy || unavailable || document.hidden ? null : principal);
  }
  function fail(cause: unknown) {
    const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
    if (['session_required', 'session_not_saved'].includes(code)) { principal = null; changing = false; routeAccount(); }
    notice = '';
    error.textContent = feedback[code] ?? feedback.temporarily_unavailable;
  }
  async function run(operation: () => Promise<void>) {
    if (busy || destroyed) return;
    busy = true;
    notice = '';
    error.textContent = '';
    render();
    try { await operation(); }
    catch (cause) { if (!destroyed) fail(cause); }
    finally {
      busy = false;
      if (!destroyed) {
        render();
        title.focus();
      }
    }
  }
  async function restore() {
    await run(async () => {
      unavailable = false;
      const hadSession = principal !== null;
      try { principal = await client.session(); }
      catch (cause) {
        principal = null;
        if (!(cause instanceof AuthClientError && cause.code === 'session_required')) {
          unavailable = true;
          throw cause;
        }
        if (hadSession) throw cause;
      }
      changing = false;
      routeAccount();
    });
  }
  const listen = (element: EventTarget, type: string, action: (event: Event) => void) =>
    element.addEventListener(type, action, { signal: events.signal });
  listen(find('access-retry'), 'click', () => { void restore(); });
  listen(login, 'submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const email = input('access-email').value;
    const password = input('access-password').value;
    clearPasswords();
    void run(async () => { principal = await client.login(email, password); changing = false; unavailable = false; routeAccount(); });
  });
  listen(change, 'submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const current = input('access-current').value;
    const next = input('access-new').value;
    if (!isAcceptablePassword(next)) {
      error.textContent = feedback.invalid_input;
      input('access-new').focus();
      return;
    }
    if (next !== input('access-confirm').value) {
      error.textContent = 'The new passwords do not match. Enter the same password in both fields.';
      input('access-confirm').focus();
      return;
    }
    clearPasswords();
    void run(async () => {
      principal = await client.changePassword(current, next);
      changing = false;
      notice = 'Your password was changed. Other sessions have been signed out.';
      error.textContent = '';
      routeAccount();
    });
  });
  listen(find('access-change-open'), 'click', () => { changing = true; error.textContent = ''; render(); input('access-current').focus(); });
  listen(find('access-change-cancel'), 'click', () => { changing = false; clearPasswords(); error.textContent = ''; render(); title.focus(); });
  listen(find('access-logout'), 'click', () => {
    clearPasswords();
    void run(async () => { await client.logout(); principal = null; changing = false; unavailable = false; login.reset(); routeAccount(); });
  });
  // Recheck restored tabs without renewing idle expiry or polling in the background.
  listen(document, 'visibilitychange', () => { dashboard.close(); businesses.close(); reports.close(); if (!document.hidden) { clearPasswords(); void restore(); } });
  listen(window, 'pageshow', (event) => { if ((event as PageTransitionEvent).persisted) { clearPasswords(); void restore(); } });
  listen(window, 'pagehide', () => { dashboard.close(); clearPasswords(); management.close(); ownership.close(); content.close(); businesses.close(); reports.close(); });
  render();
  void restore();
  return { destroy() { navigation.destroy(); dashboard.destroy(); reports.destroy(); businesses.destroy(); content.destroy(); ownership.destroy(); management.destroy(); destroyed = true; clearPasswords(); events.abort(); } };
}
