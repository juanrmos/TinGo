import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError, createPrivateClient } from '../../infrastructure/http/auth-client';
import type { Dashboard } from '../../application/catalog/dashboard-service';
import { placePath } from '../../domain/navigation/place-links';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Alerts } from '../feedback/alerts';
import { chartGeometry, drawChart } from './dashboard-chart';
import { setSidebarActionCount } from './status-badge';

const TOP_PLACES = 5;

export function bindAdminDashboard(surface: HTMLElement, language: WorkspaceLanguage, alerts: Alerts, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#admin-dashboard');
  if (!root) return { setAccount(_account: PublicAccount | null) {}, close() {}, destroy() {} };
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#dashboard-' + id)!;
  const events = new AbortController(), client = createPrivateClient();
  const from = find<HTMLInputElement>('from'), to = find<HTMLInputElement>('to');
  const plot = root.querySelector<SVGSVGElement>('#dashboard-chart-plot')!;
  let generation = 0, accountId: string | null = null, destroyed = false;
  const day = (time: number) => new Date(time).toISOString().slice(0, 10);
  const count = (element: HTMLElement, value: string) => language.set(element, 'workspaceFormatValue', { value: Number(value) });
  function preset(days: number) {
    to.value = day(Date.now()); from.value = day(Date.parse(to.value) - (days - 1) * 86400000);
    from.min = to.min = day(Date.parse(to.value) - 89 * 86400000); from.max = to.max = to.value;
  }
  // Presets are the ranges ending today; any other range is custom and presses neither button.
  function markPresets() {
    const days = to.value === day(Date.now()) ? (Date.parse(to.value) - Date.parse(from.value)) / 86400000 + 1 : 0;
    root!.querySelectorAll<HTMLButtonElement>('[data-dashboard-days]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.dashboardDays) === days)));
  }
  function badge(id: string, value: string, active: 'workspaceOverviewBadgeDrafts' | 'workspaceOverviewBadgePending', idle: 'workspaceOverviewBadgeNone' | 'workspaceOverviewBadgeClear') {
    const element = find(id + '-badge'), pending = Number(value) > 0;
    language.set(element, pending ? active : idle);
    element.dataset.tone = pending ? (active === 'workspaceOverviewBadgePending' ? 'attention' : 'neutral') : 'ok';
  }
  function clear() {
    for (const id of ['days', 'top', 'chart-x']) find(id).replaceChildren();
    plot.replaceChildren();
    root!.querySelectorAll<HTMLElement>('[data-dashboard-count]').forEach((element) => language.clear(element));
    for (const id of ['status', 'metrics-status', 'total', 'kpi-views', 'kpi-views-context', 'chart-max', 'drafts-badge', 'reviews-badge']) language.clear(find(id));
    for (const id of ['drafts-badge', 'reviews-badge']) delete find(id).dataset.tone;
    find('chart').removeAttribute('aria-label'); find('chart').removeAttribute('data-i18n-attrs');
    find('metrics').hidden = true; find('lower').hidden = true; find('top-empty').hidden = true;
    find('chart-empty').hidden = true; find('chart-legend').hidden = true;
  }
  function close() { generation++; accountId = null; clear(); root!.hidden = true; root!.setAttribute('aria-busy', 'false'); }
  function drawActivity(metrics: Extract<Dashboard['metrics'], { status: 'available' }>) {
    const days = metrics.days.map((entry) => ({ date: entry.date, views: entry.views === null ? null : Number(entry.views) }));
    const geometry = chartGeometry(days), chart = find('chart');
    find('chart-empty').hidden = geometry.hasData;
    chart.hidden = !geometry.hasData;
    find('chart-legend').hidden = !geometry.hasData || geometry.gaps.length === 0;
    if (!geometry.hasData) return;
    drawChart(plot, geometry);
    count(find('chart-max'), String(geometry.max));
    language.attribute(chart, 'aria-label', 'workspaceOverviewChartLabel', { from: { utcDay: metrics.from }, to: { utcDay: metrics.to }, total: Number(metrics.total) });
    const labelled = new Set([0, Math.floor((days.length - 1) / 2), days.length - 1]);
    for (const index of labelled) {
      const label = document.createElement('span');
      language.set(label, 'workspaceFormatValue', { value: { utcDay: days[index].date } });
      find('chart-x').append(label);
    }
  }
  async function load() {
    const current = ++generation;
    clear(); alerts.clearErrors(); language.set(find('status'), 'workspaceOverviewLoading'); root!.setAttribute('aria-busy', 'true');
    root!.querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = true; });
    markPresets();
    try {
      const data = await client.request(`admin/dashboard?from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`) as unknown as Dashboard;
      if (destroyed || current !== generation) return;
      const { published, draftRequests, pendingReviews } = data.catalog;
      count(find('kpi-attraction'), published.attraction); count(find('kpi-hotel'), published.hotel); count(find('kpi-restaurant'), published.restaurant);
      count(find('drafts'), draftRequests); count(find('reviews'), pendingReviews);
      badge('drafts', draftRequests, 'workspaceOverviewBadgeDrafts', 'workspaceOverviewBadgeNone');
      badge('reviews', pendingReviews, 'workspaceOverviewBadgePending', 'workspaceOverviewBadgeClear');
      setSidebarActionCount(surface, '#content-open', Number(pendingReviews));
      language.set(find('status'), 'workspaceOverviewStatus', { updatedAt: { utc: data.catalog.updatedAt } });
      const metrics = data.metrics;
      if (metrics.status === 'unavailable') {
        language.set(find('metrics-status'), 'workspaceOverviewMetricsUnavailable');
        language.set(find('kpi-views-context'), 'workspaceOverviewKpiViewsUnavailable');
        return;
      }
      if (metrics.collectionStartedAt) language.set(find('metrics-status'), 'workspaceOverviewMetricsStatus', {
        from: { utcDay: metrics.from }, to: { utcDay: metrics.to }, updatedAt: { utc: metrics.updatedAt }, startedAt: { utc: metrics.collectionStartedAt }
      });
      else language.set(find('metrics-status'), 'workspaceOverviewMetricsNotStarted');
      find('metrics').hidden = false; find('lower').hidden = false;
      if (metrics.total === null) {
        language.set(find('total'), 'workspaceOverviewTotalNone');
        language.set(find('kpi-views-context'), 'workspaceOverviewKpiViewsNoHistory');
      } else {
        language.set(find('total'), 'workspaceOverviewTotal', { total: Number(metrics.total) });
        count(find('kpi-views'), metrics.total);
        language.set(find('kpi-views-context'), 'workspaceOverviewKpiViewsContext', { from: { utcDay: metrics.from }, to: { utcDay: metrics.to } });
      }
      drawActivity(metrics);
      for (const entry of metrics.days) {
        const row = document.createElement('tr'), date = document.createElement('th'), views = document.createElement('td');
        date.scope = 'row'; language.set(date, 'workspaceFormatValue', { value: { utcDay: entry.date } });
        if (entry.views === null) language.set(views, 'workspaceOverviewHistoryUnavailable'); else language.set(views, 'workspaceFormatValue', { value: Number(entry.views) });
        row.append(date, views); find('days').append(row);
      }
      const top = metrics.topPlaces.slice(0, TOP_PLACES);
      for (const place of top) {
        const item = document.createElement('li'), link = document.createElement('a'), views = document.createElement('span');
        link.href = placePath(place.publicId, 'es'); link.textContent = place.name;
        views.className = 'dashboard-ranking-views'; language.set(views, 'workspaceOverviewViewsCount', { views: Number(place.views) });
        item.append(link, views); find('top').append(item);
      }
      find('top-empty').hidden = top.length > 0;
    } catch (error) {
      if (destroyed || current !== generation) return;
      clear();
      if (error instanceof AuthClientError && ['session_required', 'forbidden', 'password_change_required'].includes(error.code)) { close(); accessChanged(); return; }
      alerts.error(error instanceof AuthClientError && error.code === 'invalid_input' ? 'workspaceOverviewErrorRange' : 'workspaceOverviewErrorLoad');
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
  // Refreshing keeps the chosen range; a preset is re-anchored to today.
  find('refresh').addEventListener('click', () => {
    const pressed = root.querySelector<HTMLButtonElement>('[data-dashboard-days][aria-pressed="true"]');
    if (pressed) preset(Number(pressed.dataset.dashboardDays));
    void load();
  }, { signal: events.signal });
  // Requests are reviewed in the places task; the sidebar owns whether it is available.
  root.querySelector<HTMLButtonElement>('[data-dashboard-open]')?.addEventListener('click', (event) => {
    const opener = surface.querySelector<HTMLButtonElement>('#' + (event.currentTarget as HTMLElement).dataset.dashboardOpen);
    if (opener && !opener.hidden && !opener.disabled) opener.click();
  }, { signal: events.signal });
  return {
    setAccount(account: PublicAccount | null) {
      if (!account || account.role !== 'administrator' || account.passwordChangeRequired) { close(); return; }
      root.hidden = false;
      if (accountId !== account.id) { accountId = account.id; preset(7); void load(); }
    }, close, destroy() { destroyed = true; close(); events.abort(); }
  };
}
