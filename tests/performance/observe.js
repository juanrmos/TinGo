// Injected by Playwright only; not bundled with TinGO.
(() => {
  const metrics = window.__performanceLab = { readyMs: null, json: [], locationCalls: 0, longTasks: [] };
  Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'denied' }) } });
  Object.defineProperty(navigator, 'geolocation', { value: {
    getCurrentPosition() { metrics.locationCalls++; throw Error('Real location must not be acquired'); },
    watchPosition() { throw Error('Tracking must not start'); }
  } });
  const originalJson = Response.prototype.json;
  Response.prototype.json = async function (...args) {
    const start = performance.now();
    const result = await originalJson.apply(this, args);
    if (new URL(this.url).pathname === '/catalog.json') {
      metrics.json.push({ start, end: performance.now(), records: result.length });
    }
    return result;
  };
  new PerformanceObserver(list => {
    metrics.longTasks.push(...list.getEntries().map(entry => ({ start: entry.startTime, duration: entry.duration })));
  }).observe({ type: 'longtask', buffered: true });
  // A second frame gives the browser a paint opportunity after the completed state.
  let scheduled = false;
  const observer = new MutationObserver(() => {
    const controls = document.querySelector('#discovery-controls');
    const map = document.querySelector('#discovery-map');
    if (scheduled || !controls || controls.disabled || map?.dataset.tileMode !== 'disabled' ||
        !document.querySelector('.leaflet-marker-icon') || !document.querySelector('#results-status')?.textContent) return;
    scheduled = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      metrics.readyMs = performance.now();
      performance.mark('lab.discovery-ready');
      observer.disconnect();
    }));
  });
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})();
