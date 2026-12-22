// 작은 SVG 그래프 두 가지. 바깥 라이브러리를 쓰지 않는다.
const W = 340, H = 170, L = 30, R = 8, T = 10, B = 24;

export function lineChart({ points, xMin, xMax, yMin, yMax, color, refY, marks = [], xLabels = [], label }) {
  const x = (v) => L + ((v - xMin) / (xMax - xMin || 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - T - B);
  const step = (yMax - yMin) / 3;
  const grid = [0, 1, 2, 3].map((i) => { const v = yMin + step * i; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--separator)" stroke-width="0.5"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`; }).join("");
  const ref = refY != null && refY > yMin && refY < yMax ? `<line x1="${L}" x2="${W - R}" y1="${y(refY)}" y2="${y(refY)}" stroke="${color}" stroke-width="1" stroke-dasharray="3 4" opacity="0.7"/>` : "";
  const mk = marks.filter((m) => m >= xMin && m <= xMax).map((m) => `<path d="M${x(m)} ${H - B - 1}l-4.5 -8h9z" fill="var(--c-med)"/>`).join("");
  const path = points.map((p, i) => (i ? "L" : "M") + x(p.x).toFixed(1) + " " + y(p.y).toFixed(1)).join("");
  const dots = points.map((p) => `<circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="3.5" fill="var(--card)" stroke="${color}" stroke-width="2"/>`).join("");
  const xl = xLabels.map((l) => `<text x="${x(l.x)}" y="${H - 6}" text-anchor="middle">${l.text}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${grid}${ref}${mk}<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}${xl}</svg>`;
}

export function barChart({ bars, color, fmt = (v) => v, label }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const bw = (W - L - R) / bars.length;
  const y = (v) => T + 12 + (1 - v / max) * (H - T - B - 12);
  const rects = bars.map((b, i) => {
    const cx = L + bw * i + bw / 2, w = Math.min(26, bw * 0.62), top = y(b.value);
    const showVal = bars.length <= 10 && b.value > 0;
    return (b.value > 0 ? `<rect x="${cx - w / 2}" y="${top}" width="${w}" height="${H - B - top}" rx="${Math.min(5, w / 2)}" fill="${color}" opacity="${b.dim ? 0.45 : 0.9}"/>` : `<rect x="${cx - w / 2}" y="${H - B - 2}" width="${w}" height="2" rx="1" fill="var(--fill)"/>`)
      + (showVal ? `<text x="${cx}" y="${top - 4}" text-anchor="middle">${fmt(b.value)}</text>` : "")
      + (b.label ? `<text x="${cx}" y="${H - 6}" text-anchor="middle">${b.label}</text>` : "");
  }).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}"><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--separator)" stroke-width="0.5"/>${rects}</svg>`;
}
