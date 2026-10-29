export interface ChartDay { date: string; views: number | null }
export interface ChartGeometry {
  max: number;
  hasData: boolean;
  lines: string[];
  areas: string[];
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
    } else run.push({ x: x(index), y: y(day.views) });
  });
  flush();
  return { max, hasData: days.some((day) => day.views !== null), lines, areas, gaps };
}

const SVG = 'http://www.w3.org/2000/svg';

export function drawChart(plot: SVGSVGElement, geometry: ChartGeometry) {
  const shape = (name: string, attributes: Record<string, string>) => {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  };
  plot.setAttribute('viewBox', `0 0 ${PLOT} ${PLOT}`);
  plot.replaceChildren(
    ...[0, 50, 100].map((line) => shape('line', { class: 'dashboard-chart-grid', x1: '0', x2: String(PLOT), y1: String(line), y2: String(line) })),
    ...geometry.gaps.map((gap) => shape('rect', { class: 'dashboard-chart-gap', x: String(gap.x), y: '0', width: String(gap.width), height: String(PLOT) })),
    ...geometry.areas.map((path) => shape('path', { class: 'dashboard-chart-area', d: path })),
    ...geometry.lines.map((path) => shape('path', { class: 'dashboard-chart-line', d: path }))
  );
}
