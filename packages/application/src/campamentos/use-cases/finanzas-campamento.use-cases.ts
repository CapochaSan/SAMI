import {
  ActualizarPlanCuotasCampamentoInputDto,
  ActualizarTarifaDiferenciadaInputDto,
  ActualizarTarifaInscripcionInputDto,
  AnularPagoCampamentoInputDto,
  AsignarPlanCuotasMasivoInputDto,
  AsignarTarifaMasivaInputDto,
  CrearMovimientoCajaExtendidoInputDto,
  CrearPagoCampamentoInputDto,
  CrearPlanCuotasCampamentoInputDto,
  CrearTarifaDiferenciadaInputDto,
  MovimientoCajaCampamentoDto,
  PagoCampamentoDto,
  PlanCuotasCampamentoDto,
  ResumenFinancieroCampamentoDto,
  TarifaDiferenciadaCampamentoDto
} from "@sami/contracts";
import {
  calcularResumenFinancieroCampamento,
  DomainError,
  MontoMonetario,
  TipoMovimientoCajaCampamento,
  validarDisponibilidadPozoOfrendas,
  validarMotivoTarifaManual
} from "@sami/domain";
import {
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork
} from "../ports/campamentos-store.port";

function decimalTextToCentavos(raw: string | null | undefined): MontoMonetario {
  const cleaned = (raw ?? "0").trim();
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return MontoMonetario.cero();
  const neg = Boolean(match[1]);
  const intPart = match[2] ?? "0";
  const fracPart = ((match[3] ?? "") + "00").slice(0, 2);
  const abs = Number(intPart) * 100 + Number(fracPart);
  return MontoMonetario.desdeCentavos(neg && abs !== 0 ? -abs : abs, {
    permitirNegativo: true
  });
}

function fmt(monto: MontoMonetario): string {
  return monto.aDecimal().toFixed(2);
}

export class FinanzasCampamentoUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async obtenerResumen(
    campamentoId: string
  ): Promise<ResumenFinancieroCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const [inscripciones, pagos, movimientos, planes] = await Promise.all([
        store.listarInscripcionesDetalle(campamentoId),
        store.listarPagos(campamentoId),
        store.listarMovimientos(campamentoId),
        store.listarPlanesCuotas(campamentoId)
      ]);

      const calc = calcularResumenFinancieroCampamento({
        costoBase: camp.costoBase,
        costoProfe: camp.costoProfe,
        inscripciones: inscripciones.map((i) => ({
          id: i.id,
          rol: i.rol,
          costoPersonalizado:
            i.costoPersonalizado !== null
              ? decimalTextToCentavos(i.costoPersonalizado)
              : null,
          tarifaDiferenciadaId: i.tarifaDiferenciadaId ?? null,
          tarifaDiferenciadaMonto:
            i.tarifaDiferenciadaMonto !== null &&
            i.tarifaDiferenciadaMonto !== undefined
              ? decimalTextToCentavos(i.tarifaDiferenciadaMonto)
              : null
        })),
        pagos: pagos.map((p) => ({
          inscripcionId: p.inscripcionId,
          monto: decimalTextToCentavos(p.monto)
        })),
        movimientos: movimientos.map((m) => ({
          tipo: m.tipo as TipoMovimientoCajaCampamento,
          categoria: m.categoria,
          inscripcionId: m.inscripcionId,
          monto: decimalTextToCentavos(m.monto)
        }))
      });

      const esTransferencia = (medio?: string | null): boolean =>
        (medio ?? "").trim().toLowerCase().includes("transf");

      let totalPagosEfectivo = MontoMonetario.cero();
      let totalPagosTransferencia = MontoMonetario.cero();
      for (const p of pagos) {
        const m = decimalTextToCentavos(p.monto);
        if (esTransferencia(p.medioPago)) {
          totalPagosTransferencia = totalPagosTransferencia.sumar(m);
        } else {
          totalPagosEfectivo = totalPagosEfectivo.sumar(m);
        }
      }

      let egresosEfectivo = MontoMonetario.cero();
      let egresosTransferencia = MontoMonetario.cero();
      for (const mov of movimientos) {
        if (mov.tipo !== "EGRESO") continue;
        const m = decimalTextToCentavos(mov.monto);
        if (esTransferencia(mov.medioPago)) {
          egresosTransferencia = egresosTransferencia.sumar(m);
        } else {
          egresosEfectivo = egresosEfectivo.sumar(m);
        }
      }

      const inscById = new Map(inscripciones.map((i) => [i.id, i]));
      const planesById = new Map(planes.map((pl) => [pl.id, pl]));
      const hoyIso = new Date().toISOString().slice(0, 10);

      const estadoCuotasResumen = {
        alDia: 0,
        conPagosParciales: 0,
        conCuotasVencidas: 0,
        sinPlanAsignado: 0
      };

      for (const ec of calc.estadosCuenta) {
        const i = inscById.get(ec.inscripcionId)!;
        const plan = i.planCuotasId ? planesById.get(i.planCuotasId) : undefined;
        if (!i.planCuotasId || !plan) {
          estadoCuotasResumen.sinPlanAsignado += 1;
          continue;
        }
        if (ec.estadoPago === "COMPLETAMENTE_PAGO") {
          estadoCuotasResumen.alDia += 1;
          continue;
        }
        const detalle = plan.detalleCuotas;
        if (Array.isArray(detalle) && detalle.length > 0) {
          const ordenadas = [...detalle].sort((a, b) => a.numero - b.numero);
          let acumuladoEsperado = MontoMonetario.cero();
          let tieneVencidaImpaga = false;
          for (const cuota of ordenadas) {
            const montoCuota = decimalTextToCentavos(String(cuota.monto));
            acumuladoEsperado = acumuladoEsperado.sumar(montoCuota);
            if (
              cuota.vencimiento < hoyIso &&
              acumuladoEsperado.centavos > ec.totalCreditos.centavos
            ) {
              tieneVencidaImpaga = true;
              break;
            }
          }
          if (tieneVencidaImpaga) {
            estadoCuotasResumen.conCuotasVencidas += 1;
          } else if (ec.totalCreditos.centavos > 0) {
            estadoCuotasResumen.conPagosParciales += 1;
          } else {
            estadoCuotasResumen.alDia += 1;
          }
        } else if (ec.estadoPago === "PARCIALMENTE_PAGO") {
          estadoCuotasResumen.conPagosParciales += 1;
        } else {
          estadoCuotasResumen.alDia += 1;
        }
      }

      return {
        campamentoId: camp.id,
        nombre: camp.nombre,
        costoBase: fmt(camp.costoBase),
        costoProfe: fmt(camp.costoProfe),
        totalInscriptos: inscripciones.length,
        totalPagos: fmt(calc.totalPagos),
        totalVentas: fmt(calc.totalVentas),
        totalOfrendasPozo: fmt(calc.totalOfrendasPozo),
        totalSubsidiosAsignados: fmt(calc.totalSubsidiosAsignados),
        saldoDisponiblePozoOfrendas: fmt(calc.saldoDisponiblePozoOfrendas),
        totalEgresos: fmt(calc.totalEgresos),
        totalAjustesOtros: fmt(calc.totalAjustesOtros),
        saldoCaja: fmt(calc.saldoCaja),
        totalPresupuesto: fmt(calc.totalPresupuesto),
        totalRecaudadoImputado: fmt(calc.totalRecaudadoImputado),
        saldoPendienteGlobal: fmt(calc.saldoPendienteGlobal),
        totalPagosEfectivo: fmt(totalPagosEfectivo),
        totalPagosTransferencia: fmt(totalPagosTransferencia),
        egresosEfectivo: fmt(egresosEfectivo),
        egresosTransferencia: fmt(egresosTransferencia),
        estadoCuotasResumen,
        estadosCuenta: calc.estadosCuenta.map((ec) => {
          const i = inscById.get(ec.inscripcionId)!;
          return {
            inscripcionId: ec.inscripcionId,
            personaId: i.personaId,
            nombreCompleto: `${i.apellido} ${i.nombre}`.trim(),
            dni: i.dni,
            rol: i.rol,
            asiste: i.asiste,
            planCuotasId: i.planCuotasId,
            tarifaDiferenciadaId: i.tarifaDiferenciadaId ?? null,
            tarifaDiferenciadaNombre: i.tarifaDiferenciadaNombre ?? null,
            motivoCostoPersonalizado: i.motivoCostoPersonalizado ?? null,
            origenTarifa: ec.origenTarifa,
            tarifaAplicable: fmt(ec.tarifaAplicable),
            pagosDirectos: fmt(ec.pagosDirectos),
            ventasAsignadas: fmt(ec.ventasAsignadas),
            subsidiosOfrendaAsignados: fmt(ec.subsidiosOfrendaAsignados),
            totalCreditos: fmt(ec.totalCreditos),
            saldoPendiente: fmt(ec.saldoPendiente),
            excedente: fmt(ec.excedente),
            porcentajeCubierto: ec.porcentajeCubierto,
            estadoPago: ec.estadoPago
          };
        })
      };
    });
  }

  public async listarPagos(campamentoId: string): Promise<PagoCampamentoDto[]> {
    const rows = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarPagos(campamentoId)
    );
    return rows.map((p) => ({
      id: p.id,
      campamentoId: p.campamentoId,
      inscripcionId: p.inscripcionId,
      monto: Number(p.monto),
      fecha: p.fecha,
      medioPago: p.medioPago,
      concepto: p.concepto,
      cuotaNumero: p.cuotaNumero,
      comprobante: p.comprobante,
      registradoPorUsuarioId: p.registradoPorUsuarioId,
      legacySaacId: p.legacySaacId
    }));
  }

  public async registrarPago(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: CrearPagoCampamentoInputDto;
  }): Promise<PagoCampamentoDto> {
    const pago = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      const insc = await store.obtenerInscripcionDetalle(
        params.campamentoId,
        params.datos.inscripcionId
      );
      if (!insc) {
        throw new DomainError(
          "INSCRIPCION_NO_ENCONTRADA",
          "No se encontró la inscripción indicada en este campamento."
        );
      }
      return store.crearPago({
        campamentoId: params.campamentoId,
        datos: params.datos,
        registradoPorUsuarioId: params.actorUsuarioId
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_PAGO_REGISTRADO",
      entidad: "PagoCampamento",
      entidadId: pago.id,
      resumen: `Pago de $${pago.monto.toFixed(2)} registrado.`
    });
    return pago;
  }

  public async anularPago(params: {
    campamentoId: string;
    pagoId: string;
    actorUsuarioId: string;
    datos: AnularPagoCampamentoInputDto;
  }): Promise<{ ok: true }> {
    const eliminado = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      const pago = await store.obtenerPago(params.campamentoId, params.pagoId);
      if (!pago) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el pago indicado."
        );
      }
      await store.eliminarPago(params.campamentoId, params.pagoId);
      return pago;
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_PAGO_ANULADO",
      entidad: "PagoCampamento",
      entidadId: eliminado.id,
      resumen: `Pago de $${eliminado.monto} anulado. Motivo: ${params.datos.motivo}`
    });
    return { ok: true };
  }

  public async listarMovimientos(
    campamentoId: string
  ): Promise<MovimientoCajaCampamentoDto[]> {
    const rows = await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarMovimientos(campamentoId)
    );
    return rows.map((m) => ({
      id: m.id,
      campamentoId: m.campamentoId,
      tipo: m.tipo,
      categoria: m.categoria,
      descripcion: m.descripcion,
      monto: Number(m.monto),
      fecha: m.fecha,
      medioPago: m.medioPago,
      inscripcionId: m.inscripcionId,
      registradoPorUsuarioId: m.registradoPorUsuarioId,
      legacySaacId: m.legacySaacId
    }));
  }

  public async registrarMovimiento(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: CrearMovimientoCajaExtendidoInputDto;
  }): Promise<MovimientoCajaCampamentoDto> {
    const esSubsidio =
      params.datos.esSubsidioOfrenda ||
      (params.datos.tipo === "AJUSTE" &&
        params.datos.categoria === "SUBSIDIO_OFRENDA");

    const creado = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();

      if (esSubsidio) {
        const movs = await store.listarMovimientos(params.campamentoId);
        let pozo = MontoMonetario.cero();
        let subsidios = MontoMonetario.cero();
        for (const m of movs) {
          if (m.tipo === "OFRENDA") {
            pozo = pozo.sumar(decimalTextToCentavos(m.monto));
          } else if (m.tipo === "AJUSTE" && m.categoria === "SUBSIDIO_OFRENDA") {
            subsidios = subsidios.sumar(decimalTextToCentavos(m.monto));
          }
        }
        validarDisponibilidadPozoOfrendas(
          pozo,
          subsidios,
          MontoMonetario.desdeDecimal(params.datos.monto)
        );
      }

      return store.crearMovimiento({
        campamentoId: params.campamentoId,
        datos: esSubsidio
          ? {
              ...params.datos,
              tipo: "AJUSTE",
              categoria: "SUBSIDIO_OFRENDA"
            }
          : params.datos,
        registradoPorUsuarioId: params.actorUsuarioId
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_MOVIMIENTO_REGISTRADO",
      entidad: "MovimientoCajaCampamento",
      entidadId: creado.id,
      resumen: `${creado.tipo}: ${creado.descripcion} ($${creado.monto.toFixed(2)}).`
    });
    return creado;
  }

  public async eliminarMovimiento(params: {
    campamentoId: string;
    movimientoId: string;
    actorUsuarioId: string;
  }): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      const mov = await store.obtenerMovimiento(
        params.campamentoId,
        params.movimientoId
      );
      if (!mov) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el movimiento de caja indicado."
        );
      }
      await store.eliminarMovimiento(params.campamentoId, params.movimientoId);
    });
    return { ok: true };
  }

  public async listarPlanesCuotas(
    campamentoId: string
  ): Promise<PlanCuotasCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarPlanesCuotas(campamentoId)
    );
  }

  public async crearPlanCuotas(
    campamentoId: string,
    datos: CrearPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.crearPlanCuotas(campamentoId, datos);
    });
  }

  public async actualizarPlanCuotas(
    campamentoId: string,
    planId: string,
    datos: ActualizarPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.actualizarPlanCuotas(campamentoId, planId, datos)
    );
  }

  public async eliminarPlanCuotas(
    campamentoId: string,
    planId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.eliminarPlanCuotas(campamentoId, planId)
    );
    return { ok: true };
  }

  public async asignarPlanCuotas(
    campamentoId: string,
    datos: AsignarPlanCuotasMasivoInputDto
  ): Promise<{ actualizadas: number }> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.asignarPlanCuotasAInscripciones({
        campamentoId,
        inscripcionIds: datos.inscripcionIds,
        planCuotasId: datos.planCuotasId
      });
    });
  }

  // --- Tarifas Diferenciadas y Asignación Individual/Masiva ---

  public listarTarifas(
    campamentoId: string
  ): Promise<TarifaDiferenciadaCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarTarifasDiferenciadas(campamentoId)
    );
  }

  public async crearTarifa(
    campamentoId: string,
    datos: CrearTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.crearTarifaDiferenciada(campamentoId, datos);
    });
  }

  public async actualizarTarifa(
    campamentoId: string,
    tarifaId: string,
    datos: ActualizarTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarTarifaDiferenciada(campamentoId, tarifaId, datos);
    });
  }

  public async eliminarTarifa(
    campamentoId: string,
    tarifaId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      await store.eliminarTarifaDiferenciada(campamentoId, tarifaId);
    });
    return { ok: true };
  }

  public async actualizarTarifaInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    actorUsuarioId: string;
    datos: ActualizarTarifaInscripcionInputDto;
  }) {
    const modo =
      params.datos.modo ??
      (params.datos.tarifaDiferenciadaId
        ? "CATALOGO"
        : params.datos.costoPersonalizado !== null &&
            params.datos.costoPersonalizado !== undefined
          ? "MANUAL"
          : "BASE");

    const normalized: ActualizarTarifaInscripcionInputDto =
      modo === "MANUAL"
        ? {
            modo: "MANUAL",
            tarifaDiferenciadaId: null,
            costoPersonalizado: params.datos.costoPersonalizado ?? null,
            motivoCostoPersonalizado: validarMotivoTarifaManual(
              params.datos.motivoCostoPersonalizado
            )
          }
        : modo === "CATALOGO"
          ? {
              modo: "CATALOGO",
              tarifaDiferenciadaId: params.datos.tarifaDiferenciadaId ?? null,
              costoPersonalizado: null,
              motivoCostoPersonalizado:
                params.datos.motivoCostoPersonalizado?.trim() || null
            }
          : {
              modo: "BASE",
              tarifaDiferenciadaId: null,
              costoPersonalizado: null,
              motivoCostoPersonalizado: null
            };

    const result = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarTarifaInscripcion({
        campamentoId: params.campamentoId,
        inscripcionId: params.inscripcionId,
        datos: normalized
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_TARIFA_ACTUALIZADA",
      entidad: "InscripcionCampamento",
      entidadId: params.inscripcionId,
      resumen:
        modo === "MANUAL"
          ? `Tarifa manual $${normalized.costoPersonalizado} asignada a ${result.apellido} ${result.nombre}. Motivo: ${normalized.motivoCostoPersonalizado}`
          : modo === "CATALOGO"
            ? `Tarifa de catálogo asignada a ${result.apellido} ${result.nombre}.`
            : `Se restableció la tarifa base para ${result.apellido} ${result.nombre}.`,
      metadata: {
        campamentoId: params.campamentoId,
        modo,
        tarifaDiferenciadaId: normalized.tarifaDiferenciadaId,
        costoPersonalizado: normalized.costoPersonalizado,
        motivoCostoPersonalizado: normalized.motivoCostoPersonalizado
      }
    });

    return result;
  }

  public async asignarTarifaMasiva(params: {
    campamentoId: string;
    actorUsuarioId: string;
    datos: AsignarTarifaMasivaInputDto;
  }): Promise<{ actualizadas: number }> {
    const res = await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(params.campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.asignarTarifaMasiva({
        campamentoId: params.campamentoId,
        inscripcionIds: params.datos.inscripcionIds,
        tarifaDiferenciadaId: params.datos.tarifaDiferenciadaId
      });
    });

    await this.auditoria?.registrar({
      usuarioId: params.actorUsuarioId,
      modulo: "CAMPAMENTOS",
      accion: "CAMPAMENTO_TARIFA_MASIVA_ASIGNADA",
      entidad: "Campamento",
      entidadId: params.campamentoId,
      resumen: params.datos.tarifaDiferenciadaId
        ? `Tarifa de catálogo asignada masivamente a ${res.actualizadas} participante(s).`
        : `Se restableció la tarifa base masivamente a ${res.actualizadas} participante(s).`,
      metadata: {
        tarifaDiferenciadaId: params.datos.tarifaDiferenciadaId,
        actualizadas: res.actualizadas
      }
    });

    return res;
  }
}
