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
