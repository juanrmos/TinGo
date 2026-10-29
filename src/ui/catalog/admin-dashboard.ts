import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError, createPrivateClient } from '../../infrastructure/http/auth-client';
import type { Dashboard } from '../../application/catalog/dashboard-service';
import { placePath } from '../../domain/navigation/place-links';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { WorkspaceMessageKey } from '../../i18n/workspace-messages';

export function bindAdminDashboard(surface: HTMLElement, language: WorkspaceLanguage, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#admin-dashboard');
  if (!root) return { setAccount(_account: PublicAccount | null) {}, close() {}, destroy() {} };
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#dashboard-' + id)!;
  const events = new AbortController(), client = createPrivateClient();
  const from = find<HTMLInputElement>('from'), to = find<HTMLInputElement>('to');
  let generation = 0, accountId: string | null = null, destroyed = false;
  const day = (time: number) => new Date(time).toISOString().slice(0, 10);
  function preset(days: number) {
    to.value = day(Date.now()); from.value = day(Date.parse(to.value) - (days - 1) * 86400000);
    from.min = to.min = day(Date.parse(to.value) - 89 * 86400000); from.max = to.max = to.value;
  }
  function clear() {
    for (const id of ['catalog', 'days', 'top']) find(id).replaceChildren();
    for (const id of ['status', 'error', 'metrics-status', 'total']) language.clear(find(id));
    find('metrics').hidden = true; find('top-empty').hidden = true;
  }
  function close() { generation++; accountId = null; clear(); root!.hidden = true; root!.setAttribute('aria-busy', 'false'); }
  async function load() {
    const current = ++generation;
    clear(); language.set(find('status'), 'workspaceOverviewLoading'); root!.setAttribute('aria-busy', 'true');
    root!.querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = true; });
    try {
      const data = await client.request(`admin/dashboard?from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`) as unknown as Dashboard;
      if (destroyed || current !== generation) return;
      const counts = [data.catalog.published.attraction, data.catalog.published.restaurant, data.catalog.published.hotel, data.catalog.draftRequests, data.catalog.pendingReviews];
      const labels: WorkspaceMessageKey[] = ['workspaceOverviewAttractions', 'workspaceOverviewRestaurants', 'workspaceOverviewHotels', 'workspaceOverviewDrafts', 'workspaceOverviewReviews'];
      counts.forEach((value, index) => {
        const label = document.createElement('dt'), count = document.createElement('dd');
        language.set(label, labels[index]); language.set(count, 'workspaceFormatValue', { value: Number(value) }); find('catalog').append(label, count);
      });
      language.set(find('status'), 'workspaceOverviewStatus', { updatedAt: { utc: data.catalog.updatedAt } });
      const metrics = data.metrics;
      if (metrics.status === 'unavailable') { language.set(find('metrics-status'), 'workspaceOverviewMetricsUnavailable'); return; }
      if (metrics.collectionStartedAt) language.set(find('metrics-status'), 'workspaceOverviewMetricsStatus', {
        from: { utcDay: metrics.from }, to: { utcDay: metrics.to }, updatedAt: { utc: metrics.updatedAt }, startedAt: { utc: metrics.collectionStartedAt }
      });
      else language.set(find('metrics-status'), 'workspaceOverviewMetricsNotStarted');
      find('metrics').hidden = false;
      if (metrics.total === null) language.set(find('total'), 'workspaceOverviewTotalNone');
      else language.set(find('total'), 'workspaceOverviewTotal', { total: Number(metrics.total) });
      for (const entry of metrics.days) {
        const row = document.createElement('tr'), date = document.createElement('th'), views = document.createElement('td');
        date.scope = 'row'; language.set(date, 'workspaceFormatValue', { value: { utcDay: entry.date } });
        if (entry.views === null) language.set(views, 'workspaceOverviewHistoryUnavailable'); else language.set(views, 'workspaceFormatValue', { value: Number(entry.views) });
        row.append(date, views); find('days').append(row);
      }
      for (const place of metrics.topPlaces) {
        const item = document.createElement('li'), link = document.createElement('a');
        link.href = placePath(place.publicId, 'es'); language.set(link, 'workspaceOverviewTopPlace', { name: place.name, views: Number(place.views) }); item.append(link); find('top').append(item);
      }
      find('top-empty').hidden = metrics.topPlaces.length > 0;
    } catch (error) {
      if (destroyed || current !== generation) return;
      clear();
      if (error instanceof AuthClientError && ['session_required', 'forbidden', 'password_change_required'].includes(error.code)) { close(); accessChanged(); return; }
      language.set(find('error'), error instanceof AuthClientError && error.code === 'invalid_input' ? 'workspaceOverviewErrorRange' : 'workspaceOverviewErrorLoad');
    } finally {
      if (!destroyed && current === generation) {
        root!.setAttribute('aria-busy', 'false'); root!.querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = false; });
      }
    }
  }
  find('range').addEventListener('submit', (event) => { event.preventDefault(); void load(); }, { signal: events.signal });
  root.querySelectorAll<HTMLButtonElement>('[data-dashboard-days]').forEach((button) => button.addEventListener('click', () => {
    preset(Number(button.dataset.dashboardDays)); void load();
  }, { signal: events.signal }));
  return {
    setAccount(account: PublicAccount | null) {
      if (!account || account.role !== 'administrator' || account.passwordChangeRequired) { close(); return; }
      root.hidden = false;
      if (accountId !== account.id) { accountId = account.id; preset(7); void load(); }
    }, close, destroy() { destroyed = true; close(); events.abort(); }
  };
}
