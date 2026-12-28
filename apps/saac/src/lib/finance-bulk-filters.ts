import { normalizeSearchText } from "@/adapters/campamentos-view.adapter";
import type { EstadoCuentaInscripcionDto } from "@/types/campamentos";

export type BulkPaymentFilter =
  | "ALL"
  | "CON_DEUDA"
  | "PARCIALMENTE_PAGO"
  | "SIN_SALDO_A_FAVOR";

export interface BulkPlanFilterOptions {
  search: string;
  rol: string;
  paymentFilter: BulkPaymentFilter;
  onlyWithoutPlan: boolean;
}

export function filterBulkPlanAccounts(
  cuentas: EstadoCuentaInscripcionDto[],
  opts: BulkPlanFilterOptions
): EstadoCuentaInscripcionDto[] {
  const q = normalizeSearchText(opts.search);
  return cuentas.filter((c) => {
    if (opts.rol !== "ALL" && c.rol !== opts.rol) return false;
    if (opts.onlyWithoutPlan && Boolean(c.planCuotasId)) return false;
    if (opts.paymentFilter === "CON_DEUDA") {
      if (Number(c.saldoPendiente) <= 0) return false;
    } else if (
      opts.paymentFilter !== "ALL" &&
      c.estadoPago !== opts.paymentFilter
    ) {
      return false;
    }
    if (!q) return true;
    const hay = normalizeSearchText(`${c.nombreCompleto} ${c.dni ?? ""}`);
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}

export function countActiveBulkPlanFilters(opts: BulkPlanFilterOptions): number {
  let count = 0;
  if (opts.rol !== "ALL") count += 1;
  if (opts.paymentFilter !== "ALL") count += 1;
  if (opts.onlyWithoutPlan) count += 1;
  return count;
}
