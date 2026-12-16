export interface ChartDay { date: string; views: number | null }
export interface ChartGeometry {
  max: number;
  hasData: boolean;
  lines: string[];
  areas: string[];
  lastPoint: { x: number; y: number } | null;
  // Days without collection history, as horizontal spans of the 100-unit plot.
  gaps: { x: number; width: number }[];
}

const PLOT = 100, TOP_MARGIN = 4;

// Days with null views have no collection history: they break the line and are marked as gaps,
// whereas a day with zero views stays on the baseline.
export function chartGeometry(days: ChartDay[]): ChartGeometry {
  const slot = PLOT / Math.max(days.length, 1);
  const max = Math.max(1, ...days.map((day) => day.views ?? 0));
  const x = (index: number) => +(slot * (index + 0.5)).toFixed(2);
  const y = (views: number) => +(PLOT - (views / max) * (PLOT - TOP_MARGIN)).toFixed(2);
  const lines: string[] = [], areas: string[] = [], gaps: ChartGeometry['gaps'] = [];
  let run: { x: number; y: number }[] = [];
  let lastPoint: { x: number; y: number } | null = null;
  const flush = () => {
    if (run.length === 1) lines.push(`M${run[0].x} ${run[0].y}L${run[0].x} ${run[0].y}`);
    else if (run.length > 1) {
      const path = run.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join('');
      lines.push(path);
      areas.push(`${path}L${run[run.length - 1].x} ${PLOT}L${run[0].x} ${PLOT}Z`);
    }
    run = [];
  };
  days.forEach((day, index) => {
    if (day.views === null) {
      flush();
      gaps.push({ x: +(slot * index).toFixed(2), width: +slot.toFixed(2) });
    } else {
      const pt = { x: x(index), y: y(day.views) };
      run.push(pt);
      lastPoint = pt;
    }
  });
  flush();
  return { max, hasData: days.some((day) => day.views !== null), lines, areas, lastPoint, gaps };
}

const SVG = 'http://www.w3.org/2000/svg';

function svgEl(name: string, attributes: Record<string, string>) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

export function drawChart(plot: SVGSVGElement, geometry: ChartGeometry) {
  const defs = svgEl('defs', {});
  const gradient = svgEl('linearGradient', { id: 'dashboard-area-grad', x1: '0', y1: '0', x2: '0', y2: '1' });
  gradient.append(
    svgEl('stop', { offset: '0%', 'stop-color': '#175e42', 'stop-opacity': '0.24' }),
    svgEl('stop', { offset: '100%', 'stop-color': '#175e42', 'stop-opacity': '0.01' })
  );
  defs.append(gradient);

  plot.setAttribute('viewBox', `0 0 ${PLOT} ${PLOT}`);
  const nodes: SVGElement[] = [
    defs,
    ...[0, 50, 100].map((line) => svgEl('line', { class: 'dashboard-chart-grid', x1: '0', x2: String(PLOT), y1: String(line), y2: String(line) })),
    ...geometry.gaps.map((gap) => svgEl('rect', { class: 'dashboard-chart-gap', x: String(gap.x), y: '0', width: String(gap.width), height: String(PLOT) })),
    ...geometry.areas.map((path) => svgEl('path', { class: 'dashboard-chart-area', d: path })),
    ...geometry.lines.map((path) => svgEl('path', { class: 'dashboard-chart-line', d: path }))
  ];
  if (geometry.lastPoint) {
    const px = String(geometry.lastPoint.x), py = String(geometry.lastPoint.y);
    nodes.push(
      svgEl('line', { class: 'dashboard-chart-dot-ring', x1: px, y1: py, x2: px, y2: py }),
      svgEl('line', { class: 'dashboard-chart-dot', x1: px, y1: py, x2: px, y2: py })
    );
  }
  plot.replaceChildren(...nodes);
}

export function drawSparkline(svg: SVGSVGElement, values: number[], variant: 'catalog' | 'views') {
  svg.setAttribute('viewBox', '0 0 64 24');
  const max = Math.max(0, ...values);
  if (max === 0) {
    svg.replaceChildren(svgEl('path', { class: 'dashboard-sparkline-flat', d: 'M2 18 L62 18' }));
    return;
  }
  if (variant === 'catalog') {
    const path = 'M2 19 C16 19 26 14 40 10 C48 8 55 6 62 4';
    svg.replaceChildren(
      svgEl('path', { class: 'dashboard-sparkline-area', d: `${path} L62 22 L2 22 Z` }),
      svgEl('path', { class: 'dashboard-sparkline-line', d: path }),
      svgEl('circle', { class: 'dashboard-sparkline-dot', cx: '62', cy: '4', r: '2.2' })
    );
    return;
  }
  const pts = values.length > 1 ? values : [0, values[0] ?? 0];
  const coords = pts.map((v, idx) => ({
    x: +(2 + (60 * idx) / (pts.length - 1)).toFixed(1),
    y: +(19 - (v / max) * 14).toFixed(1)
  }));
  const d = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`).join(' ');
  const last = coords[coords.length - 1];
  svg.replaceChildren(
    svgEl('path', { class: 'dashboard-sparkline-area is-views', d: `${d} L${last.x} 22 L${coords[0].x} 22 Z` }),
    svgEl('path', { class: 'dashboard-sparkline-line is-views', d }),
    svgEl('circle', { class: 'dashboard-sparkline-dot is-views', cx: String(last.x), cy: String(last.y), r: '2.5' })
  );
}
