import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError, createPrivateClient } from '../../infrastructure/http/auth-client';
import type { Dashboard } from '../../application/catalog/dashboard-service';
import { placePath } from '../../domain/navigation/place-links';

export function bindAdminDashboard(surface: HTMLElement, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#admin-dashboard');
  if (!root) return { setAccount(_account: PublicAccount | null) {}, close() {}, destroy() {} };
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#dashboard-' + id)!;
  const events = new AbortController(), client = createPrivateClient();
  const from = find<HTMLInputElement>('from'), to = find<HTMLInputElement>('to');
  let generation = 0, accountId: string | null = null, destroyed = false;
  const day = (time: number) => new Date(time).toISOString().slice(0, 10);
  const timestamp = (value: string) => new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  function preset(days: number) {
    to.value = day(Date.now()); from.value = day(Date.parse(to.value) - (days - 1) * 86400000);
    from.min = to.min = day(Date.parse(to.value) - 89 * 86400000); from.max = to.max = to.value;
  }
  function clear() {
    for (const id of ['catalog', 'days', 'top']) find(id).replaceChildren();
    for (const id of ['status', 'error', 'metrics-status', 'total']) find(id).textContent = '';
    find('metrics').hidden = true; find('top-empty').hidden = true;
  }
  function close() { generation++; accountId = null; clear(); root!.hidden = true; root!.setAttribute('aria-busy', 'false'); }
  async function load() {
    const current = ++generation;
    clear(); find('status').textContent = 'Loading overview…'; root!.setAttribute('aria-busy', 'true');
    root!.querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = true; });
    try {
      const data = await client.request(`admin/dashboard?from=${encodeURIComponent(from.value)}&to=${encodeURIComponent(to.value)}`) as unknown as Dashboard;
      if (destroyed || current !== generation) return;
      const counts = [data.catalog.published.attraction, data.catalog.published.restaurant, data.catalog.published.hotel, data.catalog.draftRequests, data.catalog.pendingReviews];
      const labels = ['Published attractions', 'Published restaurants', 'Published hotels', 'Draft requests', 'Pending reviews'];
      counts.forEach((value, index) => {
        const label = document.createElement('dt'), count = document.createElement('dd');
        label.textContent = labels[index]; count.textContent = value; find('catalog').append(label, count);
      });
      find('status').textContent = `Current catalog · Updated ${timestamp(data.catalog.updatedAt)}. Drafts and reviews count change requests, not places.`;
      const metrics = data.metrics;
      if (metrics.status === 'unavailable') { find('metrics-status').textContent = 'Page views are temporarily unavailable. Refresh overview to try again.'; return; }
      find('metrics-status').textContent = metrics.collectionStartedAt ?
        `${metrics.from} to ${metrics.to} · UTC · Updated ${timestamp(metrics.updatedAt)}. Collection started ${timestamp(metrics.collectionStartedAt)}; the first day is partial. Earlier dates have no history.` :
        'Collection has not started. No historical page-view figures are available.';
      find('metrics').hidden = false;
      find('total').textContent = metrics.total === null ? 'Page views: no available history in this range.' : `Page views: ${metrics.total} (available collection days only).`;
      for (const entry of metrics.days) {
        const row = document.createElement('tr'), date = document.createElement('th'), views = document.createElement('td');
        date.scope = 'row'; date.textContent = entry.date; views.textContent = entry.views ?? 'Unavailable history'; row.append(date, views); find('days').append(row);
      }
      for (const place of metrics.topPlaces) {
        const item = document.createElement('li'), link = document.createElement('a');
        link.href = placePath(place.publicId, 'es'); link.textContent = `${place.name} · ${place.views} page views`; item.append(link); find('top').append(item);
      }
      find('top-empty').hidden = metrics.topPlaces.length > 0;
    } catch (error) {
      if (destroyed || current !== generation) return;
      clear();
      if (error instanceof AuthClientError && ['session_required', 'forbidden', 'password_change_required'].includes(error.code)) { close(); accessChanged(); return; }
      find('error').textContent = error instanceof AuthClientError && error.code === 'invalid_input' ?
        'Choose an ordered UTC date range within the last 90 days, ending today or earlier.' : 'The overview could not be loaded. Refresh overview to try again.';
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
