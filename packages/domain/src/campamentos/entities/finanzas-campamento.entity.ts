import { DomainError } from "../../errors/domain-errors";
import { generarIdDominio } from "../../shared/id-generator";
import { TipoMovimientoCajaCampamento } from "../enums/campamento.enums";
import { MontoMonetario } from "../value-objects/monto-monetario.vo";

export interface PagoCampamentoProps {
  id?: string;
  campamentoId: string;
  inscripcionId: string;
  monto: MontoMonetario;
  fecha: Date;
  medioPago?: string | null;
  concepto?: string | null;
  cuotaNumero?: number | null;
  registradoPorUsuarioId: string;
  legacySaacId?: number | null;
}

export class PagoCampamento {
  public readonly id: string;
  public readonly campamentoId: string;
  public readonly inscripcionId: string;
  public readonly monto: MontoMonetario;
  public readonly fecha: Date;
  public readonly medioPago: string | null;
  public readonly concepto: string | null;
  public readonly cuotaNumero: number | null;
  public readonly registradoPorUsuarioId: string;
  public readonly legacySaacId: number | null;

  constructor(props: PagoCampamentoProps) {
    if (!props.campamentoId?.trim() || !props.inscripcionId?.trim()) {
      throw new DomainError(
        "PAGO_CAMPAMENTO_INVALIDO",
        "El pago debe estar asociado a un campamento y a una inscripción válidos."
      );
    }
    if (!props.registradoPorUsuarioId?.trim()) {
      throw new DomainError(
        "PAGO_CAMPAMENTO_INVALIDO",
        "Debe indicarse el usuario que registró el pago."
      );
    }
    if (!props.monto.esMayorQueCero()) {
      throw new DomainError(
        "PAGO_CAMPAMENTO_INVALIDO",
        "El monto del pago debe ser mayor a cero."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.campamentoId = props.campamentoId.trim();
    this.inscripcionId = props.inscripcionId.trim();
    this.monto = props.monto;
    this.fecha = new Date(props.fecha.getTime());
    this.medioPago = props.medioPago?.trim() || null;
    this.concepto = props.concepto?.trim() || null;
    this.cuotaNumero = props.cuotaNumero ?? null;
    this.registradoPorUsuarioId = props.registradoPorUsuarioId.trim();
    this.legacySaacId = props.legacySaacId ?? null;
  }
}

export interface MovimientoCajaCampamentoProps {
  id?: string;
  campamentoId: string;
  tipo: TipoMovimientoCajaCampamento;
  categoria?: string | null;
  descripcion: string;
  monto: MontoMonetario;
  fecha: Date;
  medioPago?: string | null;
  registradoPorUsuarioId: string;
  legacySaacId?: number | null;
}

export class MovimientoCajaCampamento {
  public readonly id: string;
  public readonly campamentoId: string;
  public readonly tipo: TipoMovimientoCajaCampamento;
  public readonly categoria: string | null;
  public readonly descripcion: string;
  public readonly monto: MontoMonetario;
  public readonly fecha: Date;
  public readonly medioPago: string | null;
  public readonly registradoPorUsuarioId: string;
  public readonly legacySaacId: number | null;

  constructor(props: MovimientoCajaCampamentoProps) {
    if (!props.campamentoId?.trim()) {
      throw new DomainError(
        "MOVIMIENTO_CAJA_INVALIDO",
        "El movimiento debe estar asociado a un campamento válido."
      );
    }
    if (!props.descripcion?.trim() || props.descripcion.trim().length < 2) {
      throw new DomainError(
        "MOVIMIENTO_CAJA_INVALIDO",
        "Ingresá una descripción breve para el movimiento de caja."
      );
    }
    if (!props.registradoPorUsuarioId?.trim()) {
      throw new DomainError(
        "MOVIMIENTO_CAJA_INVALIDO",
        "Debe indicarse el usuario que registró el movimiento."
      );
    }
    if (!props.monto.esMayorQueCero()) {
      throw new DomainError(
        "MOVIMIENTO_CAJA_INVALIDO",
        "El monto del movimiento de caja debe ser mayor a cero."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.campamentoId = props.campamentoId.trim();
    this.tipo = props.tipo;
    this.categoria = props.categoria?.trim() || null;
    this.descripcion = props.descripcion.trim();
    this.monto = props.monto;
    this.fecha = new Date(props.fecha.getTime());
    this.medioPago = props.medioPago?.trim() || null;
    this.registradoPorUsuarioId = props.registradoPorUsuarioId.trim();
    this.legacySaacId = props.legacySaacId ?? null;
  }
}

export interface ResumenBalanceCampamento {
  totalPagos: MontoMonetario;
  totalVentas: MontoMonetario;
  totalOfrendas: MontoMonetario;
  totalEgresos: MontoMonetario;
  totalAjustes: MontoMonetario;
  balanceTotal: MontoMonetario;
}

/**
 * Calcula el balance financiero consolidado de un campamento:
 * balanceTotal = pagos + ventas + ofrendas - egresos + ajustes.
 */
export function calcularBalanceCampamento(
  pagos: ReadonlyArray<PagoCampamento>,
  movimientos: ReadonlyArray<MovimientoCajaCampamento>
): ResumenBalanceCampamento {
  let totalPagos = MontoMonetario.cero();
  for (const pago of pagos) {
    totalPagos = totalPagos.sumar(pago.monto);
  }

  let totalVentas = MontoMonetario.cero();
  let totalOfrendas = MontoMonetario.cero();
  let totalEgresos = MontoMonetario.cero();
  let totalAjustes = MontoMonetario.cero();

  for (const mov of movimientos) {
    switch (mov.tipo) {
      case TipoMovimientoCajaCampamento.VENTA:
        totalVentas = totalVentas.sumar(mov.monto);
        break;
      case TipoMovimientoCajaCampamento.OFRENDA:
        totalOfrendas = totalOfrendas.sumar(mov.monto);
        break;
      case TipoMovimientoCajaCampamento.EGRESO:
        totalEgresos = totalEgresos.sumar(mov.monto);
        break;
      case TipoMovimientoCajaCampamento.AJUSTE:
        totalAjustes = totalAjustes.sumar(mov.monto);
        break;
    }
  }

  const balanceTotal = totalPagos
    .sumar(totalVentas)
    .sumar(totalOfrendas)
    .restar(totalEgresos)
    .sumar(totalAjustes);

  return {
    totalPagos,
    totalVentas,
    totalOfrendas,
    totalEgresos,
    totalAjustes,
    balanceTotal
  };
}

export const MIN_MOTIVO_TARIFA_MANUAL = 5;

export type OrigenTarifaInscripcion = "MANUAL" | "CATALOGO" | "BASE";

/**
 * Valida la invariante de dominio: toda tarifa manual personalizada requiere
 * un motivo o justificación de al menos 5 caracteres (trimmed).
 */
export function validarMotivoTarifaManual(
  motivo: string | null | undefined
): string {
  const limpio = (motivo ?? "").trim();
  if (limpio.length < MIN_MOTIVO_TARIFA_MANUAL) {
    throw new DomainError(
      "MOTIVO_TARIFA_OBLIGATORIO",
      `Debés indicar un motivo o justificación de al menos ${MIN_MOTIVO_TARIFA_MANUAL} caracteres para definir una tarifa manual.`
    );
  }
  return limpio;
}

/**
 * Regla de precedencia financiera exacta (en centavos enteros via MontoMonetario):
 * 1. Tarifa manual personalizada (costoPersonalizado != null y sin tarifaDiferenciadaId)
 * 2. Tarifa del catálogo (tarifaDiferenciadaId != null y monto definido)
 * 3. Tarifa base del campamento (costoProfe para PROFE, costoBase para el resto)
 */
export function resolverTarifaAplicableInscripcion(params: {
  rol: string;
  costoBase: MontoMonetario;
  costoProfe: MontoMonetario;
  costoPersonalizado: MontoMonetario | null;
  tarifaDiferenciadaId?: string | null;
  tarifaDiferenciadaMonto?: MontoMonetario | null;
}): { monto: MontoMonetario; origen: OrigenTarifaInscripcion } {
  if (params.costoPersonalizado !== null && !params.tarifaDiferenciadaId) {
    return { monto: params.costoPersonalizado, origen: "MANUAL" };
  }
  if (
    params.tarifaDiferenciadaId &&
    params.tarifaDiferenciadaMonto !== null &&
    params.tarifaDiferenciadaMonto !== undefined
  ) {
    return { monto: params.tarifaDiferenciadaMonto, origen: "CATALOGO" };
  }
  return {
    monto: params.rol === "PROFE" ? params.costoProfe : params.costoBase,
    origen: "BASE"
  };
}

export interface InscripcionParaResumenFinanciero {
  id: string;
  rol: string;
  costoPersonalizado: MontoMonetario | null;
  tarifaDiferenciadaId?: string | null;
  tarifaDiferenciadaMonto?: MontoMonetario | null;
}

export interface PagoParaResumenFinanciero {
  inscripcionId: string;
  monto: MontoMonetario;
}

export interface MovimientoParaResumenFinanciero {
  tipo: TipoMovimientoCajaCampamento;
  categoria: string | null;
  inscripcionId: string | null;
  monto: MontoMonetario;
}

export interface EstadoCuentaInscripcion {
  inscripcionId: string;
  tarifaAplicable: MontoMonetario;
  origenTarifa: OrigenTarifaInscripcion;
  pagosDirectos: MontoMonetario;
  ventasAsignadas: MontoMonetario;
  subsidiosOfrendaAsignados: MontoMonetario;
  totalCreditos: MontoMonetario;
  saldoPendiente: MontoMonetario;
  excedente: MontoMonetario;
  porcentajeCubierto: number;
  estadoPago: "COMPLETAMENTE_PAGO" | "PARCIALMENTE_PAGO" | "SIN_SALDO_A_FAVOR";
}

export interface ResumenFinancieroConsolidado {
  totalPagos: MontoMonetario;
  totalVentas: MontoMonetario;
  totalOfrendasPozo: MontoMonetario;
  totalSubsidiosAsignados: MontoMonetario;
  saldoDisponiblePozoOfrendas: MontoMonetario;
  totalEgresos: MontoMonetario;
  totalAjustesOtros: MontoMonetario;
  saldoCaja: MontoMonetario;
  totalPresupuesto: MontoMonetario;
  totalRecaudadoImputado: MontoMonetario;
  saldoPendienteGlobal: MontoMonetario;
  estadosCuenta: EstadoCuentaInscripcion[];
}

export function validarDisponibilidadPozoOfrendas(
  totalOfrendasPozo: MontoMonetario,
  totalSubsidiosActuales: MontoMonetario,
  montoNuevo: MontoMonetario
): void {
  const disponible = totalOfrendasPozo.restar(totalSubsidiosActuales);
  const resultante = disponible.restar(montoNuevo);
  if (resultante.esNegativo()) {
    throw new DomainError(
      "POZO_OFRENDAS_INSUFICIENTE",
      `No hay saldo suficiente en el pozo de ofrendas. Disponible: $${disponible.aDecimal().toFixed(2)}, solicitado: $${montoNuevo.aDecimal().toFixed(2)}.`,
      {
        disponibleCentavos: disponible.centavos,
        solicitadoCentavos: montoNuevo.centavos
      }
    );
  }
}

/**
 * Calcula con aritmética entera exacta el resumen financiero completo del campamento
 * y el estado de cuenta individual de cada inscripción (paridad exacta con etl-reconcile.ts):
 *   saldoCaja = totalPagos + totalVentas + totalOfrendasPozo - totalEgresos
 */
export function calcularResumenFinancieroCampamento(params: {
  costoBase: MontoMonetario;
  costoProfe: MontoMonetario;
  inscripciones: ReadonlyArray<InscripcionParaResumenFinanciero>;
  pagos: ReadonlyArray<PagoParaResumenFinanciero>;
  movimientos: ReadonlyArray<MovimientoParaResumenFinanciero>;
}): ResumenFinancieroConsolidado {
  let totalPagos = MontoMonetario.cero();
  const pagosPorInsc = new Map<string, MontoMonetario>();
  for (const p of params.pagos) {
    totalPagos = totalPagos.sumar(p.monto);
    const prev = pagosPorInsc.get(p.inscripcionId) ?? MontoMonetario.cero();
    pagosPorInsc.set(p.inscripcionId, prev.sumar(p.monto));
  }

  let totalVentas = MontoMonetario.cero();
  let totalOfrendasPozo = MontoMonetario.cero();
  let totalSubsidiosAsignados = MontoMonetario.cero();
  let totalEgresos = MontoMonetario.cero();
  let totalAjustesOtros = MontoMonetario.cero();

  const ventasPorInsc = new Map<string, MontoMonetario>();
  const subsidiosPorInsc = new Map<string, MontoMonetario>();

  for (const m of params.movimientos) {
    switch (m.tipo) {
      case TipoMovimientoCajaCampamento.VENTA:
        totalVentas = totalVentas.sumar(m.monto);
        if (m.inscripcionId) {
          const prev = ventasPorInsc.get(m.inscripcionId) ?? MontoMonetario.cero();
          ventasPorInsc.set(m.inscripcionId, prev.sumar(m.monto));
        }
        break;
      case TipoMovimientoCajaCampamento.OFRENDA:
        totalOfrendasPozo = totalOfrendasPozo.sumar(m.monto);
        break;
      case TipoMovimientoCajaCampamento.EGRESO:
        totalEgresos = totalEgresos.sumar(m.monto);
        break;
      case TipoMovimientoCajaCampamento.AJUSTE:
        if (m.categoria === "SUBSIDIO_OFRENDA") {
          totalSubsidiosAsignados = totalSubsidiosAsignados.sumar(m.monto);
          if (m.inscripcionId) {
            const prev =
              subsidiosPorInsc.get(m.inscripcionId) ?? MontoMonetario.cero();
            subsidiosPorInsc.set(m.inscripcionId, prev.sumar(m.monto));
          }
        } else {
          totalAjustesOtros = totalAjustesOtros.sumar(m.monto);
        }
        break;
    }
  }

  const saldoDisponiblePozoOfrendas = totalOfrendasPozo.restar(
    totalSubsidiosAsignados
  );
  const saldoCaja = totalPagos
    .sumar(totalVentas)
    .sumar(totalOfrendasPozo)
    .restar(totalEgresos);

  let totalPresupuesto = MontoMonetario.cero();
  let totalRecaudadoImputado = MontoMonetario.cero();
  let totalPendiente = MontoMonetario.cero();

  const estadosCuenta: EstadoCuentaInscripcion[] = params.inscripciones.map(
    (insc) => {
      const tarifaResuelta = resolverTarifaAplicableInscripcion({
        rol: insc.rol,
        costoBase: params.costoBase,
        costoProfe: params.costoProfe,
        costoPersonalizado: insc.costoPersonalizado,
        tarifaDiferenciadaId: insc.tarifaDiferenciadaId,
        tarifaDiferenciadaMonto: insc.tarifaDiferenciadaMonto
      });
      const tarifaAplicable = tarifaResuelta.monto;
      const pagosDirectos = pagosPorInsc.get(insc.id) ?? MontoMonetario.cero();
      const ventasAsignadas =
        ventasPorInsc.get(insc.id) ?? MontoMonetario.cero();
      const subsidiosOfrendaAsignados =
        subsidiosPorInsc.get(insc.id) ?? MontoMonetario.cero();
      const totalCreditos = pagosDirectos
        .sumar(ventasAsignadas)
        .sumar(subsidiosOfrendaAsignados);

      const diff = tarifaAplicable.restar(totalCreditos);
      const saldoPendiente = diff.esNegativo() ? MontoMonetario.cero() : diff;
      const excedente = diff.esNegativo()
        ? totalCreditos.restar(tarifaAplicable)
        : MontoMonetario.cero();

      let porcentajeCubierto = 100;
      if (tarifaAplicable.esMayorQueCero()) {
        const raw = (totalCreditos.centavos / tarifaAplicable.centavos) * 100;
        porcentajeCubierto = Math.min(100, Math.round(raw * 100) / 100);
      }

      const estadoPago: EstadoCuentaInscripcion["estadoPago"] =
        saldoPendiente.esCero()
          ? "COMPLETAMENTE_PAGO"
          : totalCreditos.esMayorQueCero()
            ? "PARCIALMENTE_PAGO"
            : "SIN_SALDO_A_FAVOR";

      totalPresupuesto = totalPresupuesto.sumar(tarifaAplicable);
      totalRecaudadoImputado = totalRecaudadoImputado.sumar(totalCreditos);
      totalPendiente = totalPendiente.sumar(saldoPendiente);

      return {
        inscripcionId: insc.id,
        tarifaAplicable,
        origenTarifa: tarifaResuelta.origen,
        pagosDirectos,
        ventasAsignadas,
        subsidiosOfrendaAsignados,
        totalCreditos,
        saldoPendiente,
        excedente,
        porcentajeCubierto,
        estadoPago
      };
    }
  );

  return {
    totalPagos,
    totalVentas,
    totalOfrendasPozo,
    totalSubsidiosAsignados,
    saldoDisponiblePozoOfrendas,
    totalEgresos,
    totalAjustesOtros,
    saldoCaja,
    totalPresupuesto,
    totalRecaudadoImputado,
    saldoPendienteGlobal: totalPendiente,
    estadosCuenta
  };
}
