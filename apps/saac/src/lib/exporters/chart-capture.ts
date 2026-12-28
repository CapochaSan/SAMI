import type { ReportChartImage } from "./report-types";

/**
 * Captures the first `<svg>` chart rendered inside a container (e.g. Recharts)
 * as a crisp 2x PNG data URL suitable for embedding inside jsPDF reports.
 * Returns `null` gracefully if running outside a browser or if the SVG is missing.
 */
export async function captureChartSvgAsPng(
  container: HTMLElement | null | undefined,
  title: string
): Promise<ReportChartImage | null> {
  if (!container || typeof document === "undefined") return null;
  const svg = container.querySelector("svg");
  if (!svg) return null;

  const rect = svg.getBoundingClientRect();
  const widthPx = Math.max(300, Math.round(rect.width || 600));
  const heightPx = Math.max(180, Math.round(rect.height || 260));

  try {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(widthPx));
    clone.setAttribute("height", String(heightPx));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8"
    });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = new Image();
      img.decoding = "async";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = (e) => reject(e);
        img.src = url;
      });

      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = widthPx * scale;
      canvas.height = heightPx * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, widthPx, heightPx);

      return {
        title,
        dataUrl: canvas.toDataURL("image/png"),
        widthPx,
        heightPx
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}
