import { AuthClientError, createAuthClient, type PublicAccount } from '../../infrastructure/http/auth-client';
import { isAcceptablePassword } from '../../domain/identity/identity';
import { bindAccountManagement } from './account-management';
import { bindOwnershipManagement } from '../catalog/ownership-management';
import { bindContentManagement } from '../catalog/content-management';
import { bindOwnerBusinesses } from '../catalog/owner-businesses';
import { bindPriceReports } from '../catalog/price-reports';
import { bindAdminDashboard } from '../catalog/admin-dashboard';
import { bindWorkspaceNavigation } from './workspace-navigation';
import { createFeedback } from '../feedback/feedback';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';
import { roleMessage } from '../../i18n/workspace-labels';

const feedback: Record<string, WorkspaceMessageKey> = {
  invalid_credentials: 'workspaceAccessErrorInvalidCredentials',
  session_required: 'workspaceAccessErrorSessionRequired',
  session_not_saved: 'workspaceAccessErrorSessionNotSaved',
  csrf_failed: 'workspaceAccessErrorCsrfFailed',
  rate_limited: 'workspaceAccessErrorRateLimited',
  invalid_input: 'workspaceAccessErrorInvalidInput',
  password_change_required: 'workspaceAccessErrorPasswordChangeRequired',
  temporarily_unavailable: 'workspaceAccessErrorUnavailable'
};
const principalTitle = { administrator: 'workspaceAccessTitleAdministrator', operator: 'workspaceAccessTitleOperator', business_owner: 'workspaceAccessTitleOwner' } as const;

export function bindAccessEntry(root: HTMLElement, language: WorkspaceLanguage) {
  const surface = root.querySelector<HTMLElement>('#access-entry');
  if (!surface) return { destroy() {} };
  const events = new AbortController();
  const client = createAuthClient();
  const find = <T extends HTMLElement>(id: string) => surface.querySelector<T>(`#${id}`)!;
  const login = find<HTMLFormElement>('access-login');
  const change = find<HTMLFormElement>('access-change');
  const title = find('account-title');
  const workspace = surface.dataset.accessPage === 'workspace';
  const input = (id: string) => find<HTMLInputElement>(id);
  let principal: PublicAccount | null = null;
  let changing = false;
  let busy = false;
  let unavailable = false;
  let destroyed = false;
  // Results and unsaved-change questions reach the user through the shared alert region.
  const notifier = createFeedback(surface, language);
  const management = bindAccountManagement(surface, language, notifier.alerts, notifier.confirm, () => {
    principal = null; changing = false;
    notifier.alerts.error('workspaceAccessErrorAccessChanged');
    routeAccount();
    render();
  });
  const ownership = bindOwnershipManagement(surface, language, notifier, () => {
    principal = null; changing = false;
    notifier.alerts.error('workspaceAccessErrorAccessChanged');
    routeAccount();
    render();
  });
  const content = bindContentManagement(surface, language, notifier, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const businesses = bindOwnerBusinesses(surface, language, notifier.alerts, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const reports = bindPriceReports(surface, language, notifier.alerts, () => {
    principal = null; changing = false; routeAccount(); render();
  });
  const dashboard = bindAdminDashboard(surface, language, notifier.alerts, () => { principal = null; changing = false; routeAccount(); render(); });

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
    language.set(title, password ? 'workspaceAccessTitleChangePassword' : principal ? principalTitle[principal.role] : workspace ? 'workspaceAccessTitleWorkspace' : 'workspaceAccessTitleSignIn');
    language.set(find('access-description'), password
      ? principal?.passwordChangeRequired ? 'workspaceAccessDescriptionTemporary' : 'workspaceAccessDescriptionChoose'
      : workspace ? 'workspaceAccessDescriptionDefault' : 'workspaceAccessDescriptionLogin');
    const navigationElement = surface!.querySelector<HTMLElement>('#workspace-navigation');
    if (navigationElement) navigationElement.hidden = !principal;
    const accountActions = surface!.querySelector<HTMLElement>('#workspace-account-actions');
    if (accountActions) accountActions.hidden = !principal;
    const menuToggle = surface!.querySelector<HTMLButtonElement>('#workspace-menu-toggle');
    if (menuToggle) menuToggle.hidden = !principal;
    find('access-change-open').hidden = !principal || Boolean(password);
    surface!.classList.toggle('is-changing-password', Boolean(password));
    login.hidden = workspace || Boolean(principal) || unavailable;
    change.hidden = !password;
    find('access-signed-in').hidden = !principal || Boolean(password);
    find('access-change-cancel').hidden = !principal || principal.passwordChangeRequired || !changing;
    find('access-logout').hidden = !principal;
    find('access-retry').hidden = !unavailable;
    if (principal) language.set(find('access-role'), roleMessage[principal.role]); else language.clear(find('access-role'));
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
    notifier.alerts.error(feedback[code] ?? feedback.temporarily_unavailable);
  }
  async function run(operation: () => Promise<void>) {
    if (busy || destroyed) return;
    busy = true;
    notifier.alerts.clearErrors();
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
    notifier.alerts.clearErrors();
    if (!isAcceptablePassword(next)) {
      notifier.alerts.error(feedback.invalid_input);
      input('access-new').focus();
      return;
    }
    if (next !== input('access-confirm').value) {
      notifier.alerts.error('workspaceAccessErrorPasswordMismatch');
      input('access-confirm').focus();
      return;
    }
    clearPasswords();
    void run(async () => {
      principal = await client.changePassword(current, next);
      changing = false;
      notifier.alerts.success('workspaceAccessPasswordChanged');
      routeAccount();
    });
  });
  listen(find('access-change-open'), 'click', () => { changing = true; notifier.alerts.clearErrors(); render(); input('access-current').focus(); });
  listen(find('access-change-cancel'), 'click', () => { changing = false; clearPasswords(); notifier.alerts.clearErrors(); render(); title.focus(); });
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
  return { destroy() { navigation.destroy(); dashboard.destroy(); reports.destroy(); businesses.destroy(); content.destroy(); ownership.destroy(); management.destroy(); notifier.alerts.destroy(); notifier.confirm.destroy(); destroyed = true; clearPasswords(); events.abort(); } };
}
