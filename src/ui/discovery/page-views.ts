// One best-effort signal per document navigation; no identity, queue or retries.
export function signalPageView(routeKind: 'discovery' | 'place', placeId?: string, send: typeof fetch = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  return send('/api/v1/public/page-views/', {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ routeKind, ...(placeId ? { placeId } : {}) }), signal: controller.signal
  }).catch(() => {}).finally(() => clearTimeout(timer));
}
