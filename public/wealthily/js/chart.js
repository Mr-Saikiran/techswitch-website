// SVG line chart with a legend, crosshair tooltip and a table view.
// series: [{ name, slot (1-3), values: [number per x] }]; x is an index 0..n-1.
import { el } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

function niceTicks(max, count = 4) {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const ticks = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function lineChart({ title, series, xLabel, yFormat, xFormat, height = 260, tableLabel = 'Show as table', tableEvery = 1 }) {
  const root = el('figure', { class: 'chart viz-root' });
  if (title) root.append(el('figcaption', { class: 'chart-title' }, title));
  if (series.length > 1) {
    root.append(el('div', { class: 'legend', role: 'list' }, series.map((s) => el('span', { class: 'legend-item', role: 'listitem' }, [el('i', { class: `key s${s.slot}`, 'aria-hidden': 'true' }), s.name]))));
  }
  const plot = el('div', { class: 'plot' });
  const tip = el('div', { class: 'tooltip', role: 'status', hidden: true });
  plot.append(tip);
  root.append(plot);

  const n = Math.max(...series.map((s) => s.values.length));
  const maxY = Math.max(1, ...series.flatMap((s) => s.values.filter(Number.isFinite)));
  const ticks = niceTicks(maxY);
  const top = ticks[ticks.length - 1];

  const draw = () => {
    plot.querySelector('svg')?.remove();
    const W = Math.max(280, plot.clientWidth || 600);
    const H = height;
    const m = { l: 64, r: 16, t: 12, b: 34 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const x = (i) => m.l + (n <= 1 ? 0 : (i / (n - 1)) * iw);
    const y = (v) => m.t + ih - (v / top) * ih;
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title || 'Line chart' });

    for (const t of ticks) {
      svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: t === 0 ? 'axis' : 'grid' }));
      const label = svgEl('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' });
      label.textContent = yFormat(t);
      svg.append(label);
    }
    const xticks = Math.min(6, n);
    for (let k = 0; k < xticks; k++) {
      const i = Math.round((k / Math.max(1, xticks - 1)) * (n - 1));
      const label = svgEl('text', { x: x(i), y: H - 12, 'text-anchor': k === 0 ? 'start' : k === xticks - 1 ? 'end' : 'middle', class: 'tick' });
      label.textContent = xFormat(i);
      svg.append(label);
    }
    if (xLabel) {
      const t = svgEl('text', { x: W - m.r, y: H - 0, 'text-anchor': 'end', class: 'tick axis-title' });
      t.textContent = xLabel;
      svg.append(t);
    }
    for (const s of series) {
      const pts = s.values.map((v, i) => (Number.isFinite(v) ? `${x(i).toFixed(1)},${y(v).toFixed(1)}` : null)).filter(Boolean);
      svg.append(svgEl('path', { d: `M${pts.join('L')}`, class: `line s${s.slot}` }));
      const last = s.values.length - 1;
      svg.append(svgEl('circle', { cx: x(last), cy: y(s.values[last]), r: 4.5, class: `dot s${s.slot}` }));
    }
    const cross = svgEl('line', { y1: m.t, y2: m.t + ih, class: 'crosshair', visibility: 'hidden' });
    svg.append(cross);
    const hoverDots = series.map((s) => {
      const c = svgEl('circle', { r: 5, class: `dot s${s.slot}`, visibility: 'hidden' });
      svg.append(c);
      return c;
    });
    const hit = svgEl('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' });
    svg.append(hit);

    const show = (clientX) => {
      const r = svg.getBoundingClientRect();
      const px = clientX - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1))));
      cross.setAttribute('x1', x(i));
      cross.setAttribute('x2', x(i));
      cross.setAttribute('visibility', 'visible');
      series.forEach((s, k) => {
        const v = s.values[i];
        if (Number.isFinite(v)) {
          hoverDots[k].setAttribute('cx', x(i));
          hoverDots[k].setAttribute('cy', y(v));
          hoverDots[k].setAttribute('visibility', 'visible');
        } else hoverDots[k].setAttribute('visibility', 'hidden');
      });
      tip.replaceChildren(
        el('strong', {}, xFormat(i)),
        ...series.map((s) => el('div', { class: 'tip-row' }, [el('i', { class: `key s${s.slot}`, 'aria-hidden': 'true' }), el('span', {}, s.name), el('b', {}, Number.isFinite(s.values[i]) ? yFormat(s.values[i], true) : '—')])),
      );
      tip.hidden = false;
      const right = x(i) + 12;
      tip.style.left = `${right + tip.offsetWidth > W ? Math.max(0, x(i) - tip.offsetWidth - 12) : right}px`;
      tip.style.top = `${m.t}px`;
    };
    const hide = () => {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
      hoverDots.forEach((d) => d.setAttribute('visibility', 'hidden'));
    };
    hit.addEventListener('pointermove', (e) => show(e.clientX));
    hit.addEventListener('pointerdown', (e) => show(e.clientX));
    hit.addEventListener('pointerleave', hide);
    plot.prepend(svg);
  };

  const ro = new ResizeObserver(() => draw());
  ro.observe(plot);
  requestAnimationFrame(draw);

  const rows = [];
  for (let i = 0; i < n; i += tableEvery) rows.push(i);
  if (rows[rows.length - 1] !== n - 1) rows.push(n - 1);
  root.append(
    el('details', { class: 'chart-table' }, [
      el('summary', {}, tableLabel),
      el('div', { class: 'table-wrap' }, el('table', {}, [
        el('thead', {}, el('tr', {}, [el('th', {}, xLabel || ''), ...series.map((s) => el('th', { class: 'num' }, s.name))])),
        el('tbody', {}, rows.map((i) => el('tr', {}, [el('td', {}, xFormat(i)), ...series.map((s) => el('td', { class: 'num' }, Number.isFinite(s.values[i]) ? yFormat(s.values[i], true) : '—'))]))),
      ])),
    ]),
  );
  return root;
}
