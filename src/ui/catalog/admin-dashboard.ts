import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError, createPrivateClient } from '../../infrastructure/http/auth-client';
import type { Dashboard } from '../../application/catalog/dashboard-service';
import { placePath } from '../../domain/navigation/place-links';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Alerts } from '../feedback/alerts';
import { chartGeometry, drawChart, drawSparkline } from './dashboard-chart';
import { setSidebarActionCount } from '../shared/status-badge';

const TOP_PLACES = 5;
const PREVIEW_DAYS = 5;

export function bindAdminDashboard(surface: HTMLElement, language: WorkspaceLanguage, alerts: Alerts, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#admin-dashboard');
  if (!root) return { setAccount(_account: PublicAccount | null) {}, close() {}, destroy() {} };
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#dashboard-' + id)!;
  const events = new AbortController(), client = createPrivateClient();
  const from = find<HTMLInputElement>('from'), to = find<HTMLInputElement>('to');
  const rangeForm = find<HTMLFormElement>('range');
  const customToggle = find<HTMLButtonElement>('custom-toggle');
  const customLabel = find('custom-label');
  const customPanel = find('custom-panel');
  const plot = root.querySelector<SVGSVGElement>('#dashboard-chart-plot')!;
  let generation = 0, accountId: string | null = null, destroyed = false;
  const day = (time: number) => new Date(time).toISOString().slice(0, 10);
  const count = (element: HTMLElement, value: string) => language.set(element, 'workspaceFormatValue', { value: Number(value) });
  function setCustomOpen(open: boolean) {
    customPanel.hidden = !open;
    customToggle.setAttribute('aria-expanded', String(open));
  }
  function formatShortUtcDay(isoDay: string): string {
    const parsed = Date.parse(isoDay + 'T00:00:00Z');
    if (!Number.isFinite(parsed)) return isoDay;
    return new Intl.DateTimeFormat(language.locale(), { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(parsed);
  }
  function preset(days: number) {
    to.value = day(Date.now()); from.value = day(Date.parse(to.value) - (days - 1) * 86400000);
    from.min = to.min = day(Date.parse(to.value) - 89 * 86400000); from.max = to.max = to.value;
  }
  // Presets are the ranges ending today; any other range activates the custom range button with formatted dates.
  function markPresets() {
    const days = to.value === day(Date.now()) ? (Date.parse(to.value) - Date.parse(from.value)) / 86400000 + 1 : 0;
    const isCustom = Boolean(from.value && to.value && days !== 7 && days !== 30);
    root!.querySelectorAll<HTMLButtonElement>('[data-dashboard-days]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.dashboardDays) === days)));
    customToggle.setAttribute('aria-pressed', String(isCustom));
    customToggle.classList.toggle('is-active', isCustom);
    if (isCustom) {
      language.clear(customLabel);
      customLabel.textContent = `${formatShortUtcDay(from.value)} – ${formatShortUtcDay(to.value)}`;
    } else {
      language.set(customLabel, 'workspaceOverviewCustomRange');
    }
  }
  function badge(id: string, value: string, active: 'workspaceOverviewBadgeDrafts' | 'workspaceOverviewBadgePending', idle: 'workspaceOverviewBadgeNone' | 'workspaceOverviewBadgeClear') {
    const element = find(id + '-badge'), pending = Number(value) > 0;
    language.set(element, pending ? active : idle);
    element.dataset.tone = pending ? (active === 'workspaceOverviewBadgePending' ? 'attention' : 'warning') : 'ok';
  }
  const sparkline = (id: string) => root!.querySelector<SVGSVGElement>('#dashboard-sparkline-' + id);
  const historyDialog = root.querySelector<HTMLDialogElement>('#dashboard-history-dialog');
  const metricsInfo = root.querySelector<HTMLDetailsElement>('#dashboard-metrics-info');
  function clear() {
    for (const id of ['days', 'days-full', 'top', 'chart-x']) find(id).replaceChildren();
    plot.replaceChildren();
    for (const id of ['attraction', 'hotel', 'restaurant', 'views']) sparkline(id)?.replaceChildren();
    root!.querySelectorAll<HTMLElement>('[data-dashboard-count]').forEach((element) => language.clear(element));
    for (const id of ['status', 'metrics-status', 'total', 'kpi-views', 'kpi-views-context', 'chart-max', 'drafts-badge', 'reviews-badge']) language.clear(find(id));
    for (const id of ['drafts-badge', 'reviews-badge']) delete find(id).dataset.tone;
    if (metricsInfo) metricsInfo.open = false;
    setCustomOpen(false);
    if (historyDialog?.open) historyDialog.close();
    find('chart').removeAttribute('aria-label'); find('chart').removeAttribute('data-i18n-attrs');
    find('metrics').hidden = true; find('lower').hidden = true; find('top-empty').hidden = true;
    find('chart-empty').hidden = true; find('chart-legend').hidden = true;
  }
  function close() { generation++; accountId = null; clear(); root!.hidden = true; root!.setAttribute('aria-busy', 'false'); }
  function buildDayRow(entry: { date: string; views: string | null }, maxViews: number, overflow: boolean) {
    const row = document.createElement('tr'), date = document.createElement('th'), views = document.createElement('td');
    if (overflow) row.className = 'is-overflow-day';
    date.scope = 'row'; language.set(date, 'workspaceFormatValue', { value: { utcDay: entry.date } });
    const cellWrap = document.createElement('div');
    cellWrap.className = 'dashboard-day-cell';
    const valueSpan = document.createElement('span');
    valueSpan.className = 'dashboard-day-value';
    const countValue = entry.views === null ? null : Number(entry.views);
    if (countValue === null) language.set(valueSpan, 'workspaceOverviewHistoryUnavailable');
    else language.set(valueSpan, 'workspaceFormatValue', { value: countValue });
    const barTrack = document.createElement('span');
    barTrack.className = 'dashboard-day-bar';
    barTrack.setAttribute('aria-hidden', 'true');
    const barFill = document.createElement('span');
    const pct = countValue && maxViews > 0 ? Math.max(8, Math.round((countValue / maxViews) * 100)) : 0;
    barFill.style.width = `${pct}%`;
    barTrack.append(barFill);
    cellWrap.append(barTrack, valueSpan);
    views.append(cellWrap);
    row.append(date, views);
    return row;
  }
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
      for (const [id, raw] of [['attraction', published.attraction], ['hotel', published.hotel], ['restaurant', published.restaurant]] as const) {
        const svg = sparkline(id);
        if (svg) drawSparkline(svg, [Number(raw)], 'catalog');
      }
      count(find('drafts'), draftRequests); count(find('reviews'), pendingReviews);
      badge('drafts', draftRequests, 'workspaceOverviewBadgeDrafts', 'workspaceOverviewBadgeNone');
      badge('reviews', pendingReviews, 'workspaceOverviewBadgePending', 'workspaceOverviewBadgeClear');
      setSidebarActionCount(surface, '#content-open', Number(pendingReviews));
      language.set(find('status'), 'workspaceOverviewStatus', { updatedAt: { utc: data.catalog.updatedAt } });
      const metrics = data.metrics;
      if (metrics.status === 'unavailable') {
        if (metricsInfo) metricsInfo.open = true;
        const viewsSpark = sparkline('views');
        if (viewsSpark) drawSparkline(viewsSpark, [0], 'views');
        language.set(find('metrics-status'), 'workspaceOverviewMetricsUnavailable');
        language.set(find('kpi-views-context'), 'workspaceOverviewKpiViewsUnavailable');
        return;
      }
      if (metricsInfo) metricsInfo.open = false;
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
      const viewsSpark = sparkline('views');
      if (viewsSpark) drawSparkline(viewsSpark, metrics.days.map((entry) => entry.views === null ? 0 : Number(entry.views)), 'views');
      drawActivity(metrics);
      const maxDayViews = Math.max(1, ...metrics.days.map((entry) => entry.views === null ? 0 : Number(entry.views)));
      const previewStart = Math.max(0, metrics.days.length - PREVIEW_DAYS);
      metrics.days.forEach((entry, index) => {
        find('days').append(buildDayRow(entry, maxDayViews, index < previewStart));
        find('days-full').append(buildDayRow(entry, maxDayViews, false));
      });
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
  rangeForm.addEventListener('submit', (event) => { event.preventDefault(); setCustomOpen(false); void load(); }, { signal: events.signal });
  customToggle.addEventListener('click', () => { setCustomOpen(customPanel.hidden); }, { signal: events.signal });
  document.addEventListener('click', (event) => {
    if (!customPanel.hidden && !rangeForm.contains(event.target as Node)) setCustomOpen(false);
  }, { signal: events.signal });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !customPanel.hidden) { setCustomOpen(false); customToggle.focus(); }
  }, { signal: events.signal });
  root.querySelectorAll<HTMLButtonElement>('[data-dashboard-days]').forEach((button) => button.addEventListener('click', () => {
    setCustomOpen(false); preset(Number(button.dataset.dashboardDays)); void load();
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
  root.querySelectorAll<HTMLButtonElement>('[data-dashboard-quick-kind]').forEach((button) => {
    button.addEventListener('click', () => {
      const targetKind = button.dataset.dashboardQuickKind;
      const opener = surface.querySelector<HTMLButtonElement>('#content-open');
      if (!targetKind || !opener || opener.hidden || opener.disabled) return;
      opener.click();
      const started = Date.now();
      const triggerNew = () => {
        if (destroyed) return;
        const addBtn = surface.querySelector<HTMLButtonElement>('#content-new-place');
        const panel = surface.querySelector<HTMLElement>('#content-management');
        if (panel && !panel.hidden && addBtn && !addBtn.disabled) {
          addBtn.click();
          const kindChoice = surface.querySelector<HTMLButtonElement>(`#content-kind-dialog [data-kind="${targetKind}"]`);
          kindChoice?.click();
          return;
        }
        if (Date.now() - started < 2500) window.requestAnimationFrame(triggerNew);
      };
      window.requestAnimationFrame(triggerNew);
    }, { signal: events.signal });
  });
  find('history-open')?.addEventListener('click', () => {
    historyDialog?.showModal();
  }, { signal: events.signal });
  find('history-close')?.addEventListener('click', () => {
    historyDialog?.close();
  }, { signal: events.signal });
  historyDialog?.addEventListener('click', (event) => {
    if (event.target === historyDialog) historyDialog.close();
  }, { signal: events.signal });
  return {
    setAccount(account: PublicAccount | null) {
      if (!account || account.role !== 'administrator' || account.passwordChangeRequired) { close(); return; }
      root.hidden = false;
      if (accountId !== account.id) { accountId = account.id; preset(7); void load(); }
    }, close, destroy() { destroyed = true; close(); events.abort(); }
  };
}
