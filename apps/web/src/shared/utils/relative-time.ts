export function formatearTiempoRelativoEs(
  iso?: string | null,
  nowMs = Date.now()
): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;

  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "Activo hace instantes";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `Activo hace ${diffMin} min`;
  }

  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) {
    return `Activo hace ${diffHrs} h`;
  }

  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "Ayer";
  if (diffDays < 30) return `Activo hace ${diffDays} días`;

  return new Date(ts).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short"
  });
}
