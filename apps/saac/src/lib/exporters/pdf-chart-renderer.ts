export interface ChartSliceInput {
  label: string;
  value: number;
  color: string;
  formattedValue?: string;
}

export interface ComputedDonutSegment {
  label: string;
  value: number;
  color: string;
  formattedValue: string;
  percent: number;
  startAngle: number;
  endAngle: number;
  isFullCircle: boolean;
}

export interface ComputedBarItem {
  label: string;
  value: number;
  color: string;
  formattedValue: string;
  ratio: number;
  percent: number;
}

export interface RenderedChartPng {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
}

const DEFAULT_PALETTE = [
  "#1B4D3E",
  "#4A7C59",
  "#C87A32",
  "#3B6B8C",
  "#8C4A4A",
  "#6B7280",
  "#8B6B4A",
  "#2F6F6D"
];

export function computeDonutSegments(
  slices: ChartSliceInput[]
): { total: number; segments: ComputedDonutSegment[] } {
  const valid = slices
    .filter((s) => Number.isFinite(s.value) && s.value > 0)
    .map((s, idx) => ({
      ...s,
      color: s.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!
    }));

  const total = valid.reduce((acc, s) => acc + s.value, 0);
  if (total <= 0 || valid.length === 0) {
    return { total: 0, segments: [] };
  }

  const single = valid.length === 1;
  let cursor = -Math.PI / 2;
  const segments: ComputedDonutSegment[] = valid.map((s) => {
    const ratio = s.value / total;
    const sweep = single ? Math.PI * 2 : ratio * Math.PI * 2;
    const seg: ComputedDonutSegment = {
      label: s.label,
      value: s.value,
      color: s.color,
      formattedValue: s.formattedValue ?? String(s.value),
      percent: Math.round(ratio * 1000) / 10,
      startAngle: cursor,
      endAngle: cursor + sweep,
      isFullCircle: single
    };
    cursor += sweep;
    return seg;
  });

  return { total, segments };
}

export function normalizeBarItems(
  items: ChartSliceInput[]
): { max: number; total: number; bars: ComputedBarItem[] } {
  const valid = items
    .filter((i) => Number.isFinite(i.value) && i.value > 0)
    .map((i, idx) => ({
      ...i,
      color: i.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!
    }));
  const max = valid.reduce((m, i) => Math.max(m, i.value), 0);
  const total = valid.reduce((acc, i) => acc + i.value, 0);
  const bars: ComputedBarItem[] = valid.map((i) => ({
    label: i.label,
    value: i.value,
    color: i.color,
    formattedValue: i.formattedValue ?? String(i.value),
    ratio: max > 0 ? i.value / max : 0,
    percent: total > 0 ? Math.round((i.value / total) * 1000) / 10 : 0
  }));
  return { max, total, bars };
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * Renderiza un gráfico de dona estrictamente 1:1 (sin distorsión ni bordes negros)
 * en canvas offscreen 3x DPR con leyenda vertical alineada a la derecha.
 */
export function renderDonutChartPng(opts: {
  title?: string;
  slices: ChartSliceInput[];
  centerValue?: string;
  centerLabel?: string;
  widthMm?: number;
  heightMm?: number;
  accentColor?: string;
}): RenderedChartPng | null {
  if (typeof document === "undefined") return null;
  const { total, segments } = computeDonutSegments(opts.slices);
  if (total <= 0 || segments.length === 0) return null;

  const dpr = 3;
  const logicalW = 460;
  const logicalH = 220;
  const canvas = document.createElement("canvas");
  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(dpr, dpr);
  // Fondo blanco limpio
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Título opcional
  let contentTop = 14;
  if (opts.title) {
    ctx.fillStyle = opts.accentColor ?? "#1B4D3E";
    ctx.font = "700 13px Helvetica, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(opts.title, 12, 10);
    contentTop = 34;
  }

  // Anillo estrictamente cuadrado 1:1
  const availH = logicalH - contentTop - 14;
  const diameter = Math.min(162, availH);
  const outerR = diameter / 2;
  const thickness = outerR * 0.38;
  const midR = outerR - thickness / 2;
  const cx = 18 + outerR;
  const cy = contentTop + availH / 2;

  for (const seg of segments) {
    ctx.beginPath();
    if (seg.isFullCircle) {
      ctx.arc(cx, cy, midR, 0, Math.PI * 2);
    } else {
      ctx.arc(cx, cy, midR, seg.startAngle, seg.endAngle);
    }
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = thickness;
    ctx.lineCap = "butt";
    ctx.stroke();
  }

  // Separador blanco sutil solo cuando hay >= 2 segmentos
  if (segments.length > 1) {
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.6;
    for (const seg of segments) {
      const innerR = outerR - thickness - 1;
      const outR = outerR + 1;
      ctx.beginPath();
      ctx.moveTo(
        cx + Math.cos(seg.startAngle) * innerR,
        cy + Math.sin(seg.startAngle) * innerR
      );
      ctx.lineTo(
        cx + Math.cos(seg.startAngle) * outR,
        cy + Math.sin(seg.startAngle) * outR
      );
      ctx.stroke();
    }
  }

  // Texto central
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cVal = opts.centerValue ?? String(Math.round(total * 100) / 100);
  ctx.fillStyle = "#18221D";
  ctx.font = "700 18px Helvetica, Arial, sans-serif";
  ctx.fillText(cVal, cx, opts.centerLabel ? cy - 7 : cy);
  if (opts.centerLabel) {
    ctx.fillStyle = "#62706A";
    ctx.font = "600 9.5px Helvetica, Arial, sans-serif";
    ctx.fillText(opts.centerLabel.toUpperCase(), cx, cy + 11);
  }

  // Leyenda derecha limpia
  const legendX = cx + outerR + 24;
  const legendMaxW = logicalW - legendX - 12;
  const rowH = Math.min(26, Math.max(18, availH / Math.max(1, segments.length)));
  const shown = segments.slice(0, 7);
  const startY = cy - (shown.length * rowH) / 2 + rowH / 2;

  shown.forEach((seg, idx) => {
    const ry = startY + idx * rowH;
    // Dot
    ctx.beginPath();
    ctx.fillStyle = seg.color;
    ctx.arc(legendX + 5, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Label
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#222E28";
    ctx.font = "600 11px Helvetica, Arial, sans-serif";
    const rightMeta = `${seg.formattedValue} (${seg.percent}%)`;
    ctx.font = "600 10.5px Helvetica, Arial, sans-serif";
    const metaW = ctx.measureText(rightMeta).width;
    ctx.font = "600 11px Helvetica, Arial, sans-serif";
    const lbl = truncateText(ctx, seg.label, Math.max(60, legendMaxW - metaW - 22));
    ctx.fillText(lbl, legendX + 15, ry);

    // Value + %
    ctx.textAlign = "right";
    ctx.fillStyle = "#4B5952";
    ctx.font = "700 10.5px Helvetica, Arial, sans-serif";
    ctx.fillText(rightMeta, logicalW - 12, ry);
  });

  const widthMm = opts.widthMm ?? 92;
  const heightMm = (logicalH / logicalW) * widthMm;
  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthMm,
    heightMm,
    widthPx: logicalW,
    heightPx: logicalH
  };
}

/**
 * Renderiza un gráfico de barras horizontales nítido en canvas offscreen 3x DPR.
 */
export function renderHorizontalBarChartPng(opts: {
  title?: string;
  items: ChartSliceInput[];
  widthMm?: number;
  accentColor?: string;
  trackColor?: string;
}): RenderedChartPng | null {
  if (typeof document === "undefined") return null;
  const { bars } = normalizeBarItems(opts.items);
  if (bars.length === 0) return null;

  const shown = bars.slice(0, 8);
  const rowH = 26;
  const headerH = opts.title ? 32 : 12;
  const logicalW = 460;
  const logicalH = headerH + shown.length * rowH + 12;
  const dpr = 3;

  const canvas = document.createElement("canvas");
  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, logicalW, logicalH);

  if (opts.title) {
    ctx.fillStyle = opts.accentColor ?? "#1B4D3E";
    ctx.font = "700 13px Helvetica, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(opts.title, 12, 10);
  }

  const labelW = 148;
  const barX = 12 + labelW;
  const metaW = 104;
  const barMaxW = Math.max(80, logicalW - barX - metaW - 14);
  const barH = 11;

  shown.forEach((b, idx) => {
    const cy = headerH + idx * rowH + rowH / 2;
    // Label
    ctx.fillStyle = "#222E28";
    ctx.font = "600 10.5px Helvetica, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(truncateText(ctx, b.label, labelW - 10), 12, cy);

    // Track
    ctx.fillStyle = opts.trackColor ?? "#EEF1EE";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(barX, cy - barH / 2, barMaxW, barH, 5);
    } else {
      ctx.rect(barX, cy - barH / 2, barMaxW, barH);
    }
    ctx.fill();

    // Fill
    const fillW = Math.max(4, barMaxW * b.ratio);
    ctx.fillStyle = b.color;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(barX, cy - barH / 2, fillW, barH, 5);
    } else {
      ctx.rect(barX, cy - barH / 2, fillW, barH);
    }
    ctx.fill();

    // Value + %
    ctx.fillStyle = "#3E4C45";
    ctx.font = "700 10px Helvetica, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${b.formattedValue} (${b.percent}%)`, logicalW - 12, cy);
  });

  const widthMm = opts.widthMm ?? 186;
  const heightMm = (logicalH / logicalW) * widthMm;
  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthMm,
    heightMm,
    widthPx: logicalW,
    heightPx: logicalH
  };
}
