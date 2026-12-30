import { Prisma } from "@prisma/client";
import {
  CampamentosEquipoItemDetalle,
  ICampamentosAgendaSyncPort,
  ICampamentosStorePort,
  InscripcionDetallePersistida,
  InvitacionExternaPersistida,
  MapaPredioPersistido,
  MovimientoPersistido,
  PagoPersistido,
  PinMapaPersistidoInput
} from "@sami/application";
import {
  ActividadCronogramaCampamentoDto,
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarConfigCronogramaInputDto,
  ActualizarGrupoCampamentoInputDto,
  ActualizarHabitacionInscripcionInputDto,
  ActualizarIdentidadInscripcionInputDto,
  ActualizarInscripcionCampamentoInputDto,
  ActualizarPlanCuotasCampamentoInputDto,
  ActualizarSaludInscripcionInputDto,
  ActualizarTarifaDiferenciadaInputDto,
  ActualizarTarifaInscripcionInputDto,
  ActualizarVehiculoCampamentoInputDto,
  AsignarGrupoCampamentoInputDto,
  AsignarPasajeroVehiculoInputDto,
  CampamentoDto,
  CategoriaActividadCampamentoDto,
  CrearActividadCronogramaCampamentoInputDto,
  CrearCategoriaActividadCampamentoInputDto,
  CrearGrupoCampamentoInputDto,
  CrearInscripcionFlexibleInputDto,
  CrearMovimientoCajaExtendidoInputDto,
  CrearPagoCampamentoInputDto,
  CrearPlanCuotasCampamentoInputDto,
  CrearTarifaDiferenciadaInputDto,
  CrearVehiculoCampamentoInputDto,
  EstadoCampamentoDto,
  GrupoCampamentoDto,
  InvitacionExternaCampamentoDto,
  MapaConfigDto,
  MapElementDto,
  MapaPredioHabitacionResumenDto,
  MapaPredioPinDto,
  ModoMapaPredioDto,
  MovimientoCajaCampamentoDto,
  PagoCampamentoDto,
  PaseListaVehiculoInputDto,
  PersonaDisponibleCampamentoDto,
  PlanCuotasCampamentoDto,
  RolEquipoCampamentoDto,
  RolParticipanteCampamentoDto,
  sanitizePhone,
  TarifaDiferenciadaCampamentoDto,
  TipoGrupoCampamentoDto,
  TipoMovimientoCajaCampamentoDto,
  TipoPinMapaPredioDto,
  IconoPinMapaDto,
  TipoVehiculoCampamentoDto,
  TramoVehiculoCampamentoDto,
  VehiculoCampamentoDto
} from "@sami/contracts";
import {
  Campamento,
  DomainError,
  EstadoCampamento,
  MontoMonetario
} from "@sami/domain";

type DbClient = Prisma.TransactionClient;

function dateToIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isoToDate(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

function isoWithHourToDate(iso: string, hhmm: string | null, fallback: string): Date {
  const h = (hhmm && /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : fallback).slice(0, 5);
  return new Date(`${iso.slice(0, 10)}T${h}:00.000Z`);
}

function normalizarDni(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

function normalizarTextoBusqueda(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizarSexoDb(
  raw: string | null | undefined
): "MASCULINO" | "FEMENINO" | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper === "M" || upper === "MASCULINO") return "MASCULINO";
  if (upper === "F" || upper === "FEMENINO") return "FEMENINO";
  return null;
}

function decimalToNumber(dec: Prisma.Decimal | number | string): number {
  return Number(new Prisma.Decimal(dec).toFixed(2));
}

function decimalToMonto(dec: Prisma.Decimal | number | string): MontoMonetario {
  const txt = new Prisma.Decimal(dec).toFixed(2);
  const [intPart, fracPart] = txt.split(".");
  const neg = txt.startsWith("-");
  const absInt = Math.abs(Number(intPart ?? 0));
  const cents = absInt * 100 + Number((fracPart ?? "00").slice(0, 2));
  return MontoMonetario.desdeCentavos(neg && cents !== 0 ? -cents : cents, {
    permitirNegativo: true
  });
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as Record<string, unknown>;
}

function toJsonInput(
  val: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (val === undefined) return undefined;
  if (val === null) return Prisma.DbNull;
  return val as Prisma.InputJsonValue;
}

function mapCampamentoDto(row: {
  id: string;
  iglesiaId: string;
  ministerioId: string | null;
  reunionAgendaId: string | null;
  nombre: string;
  descripcion: string;
  lugar: string;
  ubicacionUrl: string | null;
  coordenadas: string | null;
  esGeneralIglesia: boolean;
  sincronizarAgendaSami: boolean;
  emergenciaInfo: Prisma.JsonValue | null;
  fechaInicio: Date;
  fechaFin: Date;
  horaInicio: string | null;
  horaFin: string | null;
  costoBase: Prisma.Decimal;
  costoProfe: Prisma.Decimal;
  estado: string;
  permitirSolapamientoCronograma: boolean;
  hitosCronogramaPorDia: Prisma.JsonValue | null;
  mapaPredioUrl: string | null;
  mapaPredioActualizadoEn: Date | null;
  clonadoDesdeCampamentoId: string | null;
  legacySaacId: number | null;
  creadoEn: Date;
  actualizadoEn: Date;
}): CampamentoDto {
  return {
    id: row.id,
    iglesiaId: row.iglesiaId,
    ministerioId: row.ministerioId,
    reunionAgendaId: row.reunionAgendaId,
    nombre: row.nombre,
    descripcion: row.descripcion,
    lugar: row.lugar,
    ubicacionUrl: row.ubicacionUrl,
    coordenadas: row.coordenadas,
    esGeneralIglesia: row.esGeneralIglesia,
    sincronizarAgendaSami: row.sincronizarAgendaSami,
    emergenciaInfo: asRecord(row.emergenciaInfo),
    fechaInicio: dateToIso(row.fechaInicio),
    fechaFin: dateToIso(row.fechaFin),
    horaInicio: row.horaInicio,
    horaFin: row.horaFin,
    costoBase: decimalToNumber(row.costoBase),
    costoProfe: decimalToNumber(row.costoProfe),
    estado: row.estado as EstadoCampamentoDto,
    permitirSolapamientoCronograma: row.permitirSolapamientoCronograma,
    hitosCronogramaPorDia: asRecord(row.hitosCronogramaPorDia),
    mapaPredioUrl: row.mapaPredioUrl ?? null,
    mapaPredioActualizadoEn: row.mapaPredioActualizadoEn
      ? row.mapaPredioActualizadoEn.toISOString()
      : null,
    clonadoDesdeCampamentoId: row.clonadoDesdeCampamentoId ?? null,
    legacySaacId: row.legacySaacId,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString()
  };
}

function mapCampamentoDominio(row: {
  id: string;
  iglesiaId: string;
  ministerioId: string | null;
  reunionAgendaId: string | null;
  nombre: string;
  descripcion: string;
  lugar: string;
  ubicacionUrl: string | null;
  coordenadas: string | null;
  esGeneralIglesia: boolean;
  sincronizarAgendaSami: boolean;
  emergenciaInfo: Prisma.JsonValue | null;
  fechaInicio: Date;
  fechaFin: Date;
  horaInicio: string | null;
  horaFin: string | null;
  costoBase: Prisma.Decimal;
  costoProfe: Prisma.Decimal;
  estado: string;
  permitirSolapamientoCronograma: boolean;
  hitosCronogramaPorDia: Prisma.JsonValue | null;
  legacySaacId: number | null;
  creadoEn: Date;
}): Campamento {
  return new Campamento({
    id: row.id,
    iglesiaId: row.iglesiaId,
    ministerioId: row.ministerioId,
    reunionAgendaId: row.reunionAgendaId,
    nombre: row.nombre,
    descripcion: row.descripcion,
    lugar: row.lugar,
    ubicacionUrl: row.ubicacionUrl,
    coordenadas: row.coordenadas,
    esGeneralIglesia: row.esGeneralIglesia,
    sincronizarAgendaSami: row.sincronizarAgendaSami,
    emergenciaInfo: asRecord(row.emergenciaInfo),
    fechaInicio: dateToIso(row.fechaInicio),
    fechaFin: dateToIso(row.fechaFin),
    horaInicio: row.horaInicio,
    horaFin: row.horaFin,
    costoBase: decimalToMonto(row.costoBase),
    costoProfe: decimalToMonto(row.costoProfe),
    estado: row.estado as EstadoCampamento,
    permitirSolapamientoCronograma: row.permitirSolapamientoCronograma,
    hitosCronogramaPorDia: asRecord(row.hitosCronogramaPorDia),
    legacySaacId: row.legacySaacId,
    creadoEn: row.creadoEn
  });
}

function mapInscripcionDetalle(row: {
  id: string;
  campamentoId: string;
  personaId: string;
  rol: string;
  estadoInscripcion: string;
  asiste: boolean;
  planCuotasId: string | null;
  tarifaDiferenciadaId?: string | null;
  tarifaDiferenciada?: {
    nombre: string;
    monto: Prisma.Decimal;
    activa: boolean;
  } | null;
  costoPersonalizado: Prisma.Decimal | null;
  motivoCostoPersonalizado?: string | null;
  habitacion: string | null;
  restriccionesAlimentarias: string | null;
  menuEspecial: string | null;
  alergias: string | null;
  medicacion: string | null;
  obraSocial: string | null;
  grupoSanguineo: string | null;
  observacionesMedicas: string | null;
  contactoEmergenciaNombre: string | null;
  contactoEmergenciaTelefono: string | null;
  legacySaacId: number | null;
  persona: {
    nombre: string;
    apellido: string;
    dni: string | null;
    fechaNacimiento: Date | null;
    sexo: string | null;
    telefonoNormalizado: string | null;
    domicilio: string | null;
    tutorNombre: string | null;
    telefonoEmergencia: string | null;
  };
}): InscripcionDetallePersistida {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    personaId: row.personaId,
    nombre: row.persona.nombre,
    apellido: row.persona.apellido,
    dni: row.persona.dni,
    fechaNacimiento: row.persona.fechaNacimiento
      ? dateToIso(row.persona.fechaNacimiento)
      : null,
    sexo: row.persona.sexo,
    telefono: row.persona.telefonoNormalizado,
    domicilio: row.persona.domicilio,
    tutorNombre: row.persona.tutorNombre,
    telefonoEmergencia: row.persona.telefonoEmergencia,
    rol: row.rol as RolParticipanteCampamentoDto,
    estadoInscripcion: row.estadoInscripcion,
    asiste: row.asiste,
    planCuotasId: row.planCuotasId,
    tarifaDiferenciadaId: row.tarifaDiferenciadaId ?? null,
    tarifaDiferenciadaNombre: row.tarifaDiferenciada?.nombre ?? null,
    tarifaDiferenciadaMonto: row.tarifaDiferenciada
      ? row.tarifaDiferenciada.monto.toFixed(2)
      : null,
    costoPersonalizado:
      row.costoPersonalizado !== null
        ? row.costoPersonalizado.toFixed(2)
        : null,
    motivoCostoPersonalizado: row.motivoCostoPersonalizado ?? null,
    habitacion: row.habitacion,
    restriccionesAlimentarias: row.restriccionesAlimentarias,
    menuEspecial: row.menuEspecial,
    alergias: row.alergias,
    medicacion: row.medicacion,
    obraSocial: row.obraSocial,
    grupoSanguineo: row.grupoSanguineo,
    observacionesMedicas: row.observacionesMedicas,
    contactoEmergenciaNombre: row.contactoEmergenciaNombre,
    contactoEmergenciaTelefono: row.contactoEmergenciaTelefono,
    legacySaacId: row.legacySaacId
  };
}

function mapPagoDto(row: {
  id: string;
  campamentoId: string;
  inscripcionId: string;
  monto: Prisma.Decimal;
  fecha: Date;
  medioPago: string | null;
  concepto: string | null;
  cuotaNumero: number | null;
  comprobante?: string | null;
  registradoPorUsuarioId: string;
  legacySaacId: number | null;
}): PagoCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    inscripcionId: row.inscripcionId,
    monto: decimalToNumber(row.monto),
    fecha: dateToIso(row.fecha),
    medioPago: row.medioPago,
    concepto: row.concepto,
    cuotaNumero: row.cuotaNumero,
    comprobante: row.comprobante ?? null,
    registradoPorUsuarioId: row.registradoPorUsuarioId,
    legacySaacId: row.legacySaacId
  };
}

function mapMovimientoDto(row: {
  id: string;
  campamentoId: string;
  tipo: string;
  categoria: string | null;
  descripcion: string;
  monto: Prisma.Decimal;
  fecha: Date;
  medioPago: string | null;
  inscripcionId?: string | null;
  registradoPorUsuarioId: string;
  legacySaacId: number | null;
}): MovimientoCajaCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    tipo: row.tipo as TipoMovimientoCajaCampamentoDto,
    categoria: row.categoria,
    descripcion: row.descripcion,
    monto: decimalToNumber(row.monto),
    fecha: dateToIso(row.fecha),
    medioPago: row.medioPago,
    inscripcionId: row.inscripcionId ?? null,
    registradoPorUsuarioId: row.registradoPorUsuarioId,
    legacySaacId: row.legacySaacId
  };
}

function mapPlanCuotasDto(row: {
  id: string;
  campamentoId: string;
  nombre: string;
  descripcion: string;
  cantidadCuotas: number;
  montoTotal: Prisma.Decimal;
  detalleCuotas: Prisma.JsonValue | null;
  activo: boolean;
}): PlanCuotasCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    nombre: row.nombre,
    descripcion: row.descripcion,
    cantidadCuotas: row.cantidadCuotas,
    montoTotal: decimalToNumber(row.montoTotal),
    detalleCuotas: Array.isArray(row.detalleCuotas)
      ? (row.detalleCuotas as PlanCuotasCampamentoDto["detalleCuotas"])
      : null,
    activo: row.activo
  };
}

function mapGrupoDto(row: {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: string;
  capacidad: number | null;
  restriccionSexo: string | null;
  color: string | null;
  descripcion: string;
  legacySaacId: number | null;
}): GrupoCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    nombre: row.nombre,
    tipo: row.tipo as TipoGrupoCampamentoDto,
    capacidad: row.capacidad,
    restriccionSexo: row.restriccionSexo,
    color: row.color,
    descripcion: row.descripcion,
    legacySaacId: row.legacySaacId
  };
}

function mapVehiculoDto(row: {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: string;
  capacidadAsientos: number;
  patente: string | null;
  tramo: string;
  responsableInscripcionId?: string | null;
  responsableNombre: string | null;
  responsableTelefono: string | null;
  observaciones: string | null;
  legacySaacId: number | null;
}): VehiculoCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    nombre: row.nombre,
    tipo: row.tipo as TipoVehiculoCampamentoDto,
    capacidadAsientos: row.capacidadAsientos,
    patente: row.patente,
    tramo: row.tramo as TramoVehiculoCampamentoDto,
    responsableInscripcionId: row.responsableInscripcionId ?? null,
    responsableNombre: row.responsableNombre,
    responsableTelefono: row.responsableTelefono,
    observaciones: row.observaciones,
    legacySaacId: row.legacySaacId
  };
}

function mapActividadDto(row: {
  id: string;
  campamentoId: string;
  categoriaId: string | null;
  titulo: string;
  descripcion: string;
  lugar: string;
  fecha: Date;
  horaInicio: string;
  horaFin: string;
  responsable: string | null;
  legacySaacId: number | null;
}): ActividadCronogramaCampamentoDto {
  return {
    id: row.id,
    campamentoId: row.campamentoId,
    categoriaId: row.categoriaId,
    titulo: row.titulo,
    descripcion: row.descripcion,
    lugar: row.lugar,
    fecha: dateToIso(row.fecha),
    horaInicio: row.horaInicio,
    horaFin: row.horaFin,
    responsable: row.responsable,
    legacySaacId: row.legacySaacId
  };
}

/**
 * Implementación Prisma del almacenamiento de `campamentos` y sincronización nativa
 * 1:1 con `ReunionAgendaRecord`.
 * Invariante RN-06: cero referencias a tablas confidenciales de consejería.
 */
export class PrismaCampamentosStore
  implements ICampamentosStorePort, ICampamentosAgendaSyncPort
{
  constructor(private readonly db: DbClient) {}

  // --- ICampamentosAgendaSyncPort (100% nativo en la misma transacción) ---

  public async sincronizarActividadEspecial(params: {
    iglesiaId: string;
    campamento: Campamento;
    actorUsuarioId: string;
  }): Promise<string> {
    const { iglesiaId, campamento, actorUsuarioId } = params;
    const fechaInicio = isoWithHourToDate(
      campamento.fechaInicio,
      campamento.horaInicio,
      "09:00"
    );
    const fechaFin = isoWithHourToDate(
      campamento.fechaFin,
      campamento.horaFin,
      "18:00"
    );
    const saacEventKey = `camp_${campamento.id}`;
    const data = {
      iglesiaId,
      ministerioId: campamento.esGeneralIglesia
        ? null
        : campamento.ministerioId,
      tipo: "ACTIVIDAD_ESPECIAL" as const,
      estado: "PROGRAMADA" as const,
      titulo: campamento.nombre,
      descripcion: campamento.descripcion || "",
      fechaInicio,
      fechaFin,
      lugar: campamento.lugar || "",
      lugarLibre: campamento.lugar || "",
      visibilidad: "PUBLICO_CONGREGACION" as const,
      saacEventId: saacEventKey
    };

    if (campamento.reunionAgendaId) {
      const existente = await this.db.reunionAgendaRecord.findUnique({
        where: { id: campamento.reunionAgendaId },
        select: { id: true }
      });
      if (existente) {
        const updated = await this.db.reunionAgendaRecord.update({
          where: { id: existente.id },
          data,
          select: { id: true }
        });
        return updated.id;
      }
    }

    const byKey = await this.db.reunionAgendaRecord.findUnique({
      where: { saacEventId: saacEventKey },
      select: { id: true }
    });
    if (byKey) {
      const updated = await this.db.reunionAgendaRecord.update({
        where: { id: byKey.id },
        data,
        select: { id: true }
      });
      return updated.id;
    }

    const created = await this.db.reunionAgendaRecord.create({
      data: {
        ...data,
        creadoPorId: actorUsuarioId
      },
      select: { id: true }
    });
    return created.id;
  }

  public async desvincularOCancelar(params: {
    reunionAgendaId: string;
    cancelar: boolean;
  }): Promise<void> {
    const existente = await this.db.reunionAgendaRecord.findUnique({
      where: { id: params.reunionAgendaId },
      select: { id: true }
    });
    if (!existente) return;
    if (params.cancelar) {
      await this.db.reunionAgendaRecord.update({
        where: { id: existente.id },
        data: {
          estado: "CANCELADA",
          motivoCambio: "Sincronización desactivada o campamento archivado."
        }
      });
    }
  }

  // --- Campamentos ---

  public async listarCampamentosParaUsuario(params: {
    usuarioId: string;
    iglesiaId: string | null;
    accesoTotal: boolean;
  }): Promise<Array<CampamentoDto & { rolCampamento: string }>> {
    if (params.accesoTotal && params.iglesiaId) {
      const rows = await this.db.campamento.findMany({
        where: { iglesiaId: params.iglesiaId },
        orderBy: [{ fechaInicio: "desc" }, { creadoEn: "desc" }]
      });
      return rows.map((r) => ({
        ...mapCampamentoDto(r),
        rolCampamento: "ADMIN_CAMPAMENTO"
      }));
    }

    const asignaciones = await this.db.equipoCampamento.findMany({
      where: { usuarioId: params.usuarioId, activo: true },
      include: { campamento: true },
      orderBy: { campamento: { fechaInicio: "desc" } }
    });
    return asignaciones.map((a) => ({
      ...mapCampamentoDto(a.campamento),
      rolCampamento: a.rolCampamento
    }));
  }

  public async obtenerCampamentoDominio(
    campamentoId: string
  ): Promise<Campamento | null> {
    const row = await this.db.campamento.findUnique({
      where: { id: campamentoId }
    });
    return row ? mapCampamentoDominio(row) : null;
  }

  public async obtenerCampamentoDto(
    campamentoId: string
  ): Promise<CampamentoDto | null> {
    const row = await this.db.campamento.findUnique({
      where: { id: campamentoId }
    });
    return row ? mapCampamentoDto(row) : null;
  }

  public async crearCampamento(
    campamento: Campamento,
    categoriasIniciales: ReadonlyArray<{
      nombre: string;
      color: string;
      icono: string;
      orden: number;
    }>
  ): Promise<CampamentoDto> {
    const created = await this.db.campamento.create({
      data: {
        id: campamento.id,
        iglesiaId: campamento.iglesiaId,
        ministerioId: campamento.ministerioId,
        reunionAgendaId: campamento.reunionAgendaId,
        nombre: campamento.nombre,
        descripcion: campamento.descripcion,
        lugar: campamento.lugar,
        ubicacionUrl: campamento.ubicacionUrl,
        coordenadas: campamento.coordenadas,
        esGeneralIglesia: campamento.esGeneralIglesia,
        sincronizarAgendaSami: campamento.sincronizarAgendaSami,
        emergenciaInfo: toJsonInput(campamento.emergenciaInfo),
        fechaInicio: isoToDate(campamento.fechaInicio),
        fechaFin: isoToDate(campamento.fechaFin),
        horaInicio: campamento.horaInicio,
        horaFin: campamento.horaFin,
        costoBase: new Prisma.Decimal(campamento.costoBase.aDecimal().toFixed(2)),
        costoProfe: new Prisma.Decimal(
          campamento.costoProfe.aDecimal().toFixed(2)
        ),
        estado: campamento.estado,
        permitirSolapamientoCronograma:
          campamento.permitirSolapamientoCronograma,
        hitosCronogramaPorDia: toJsonInput(campamento.hitosCronogramaPorDia),
        categorias: {
          create: categoriasIniciales.map((c) => ({
            nombre: c.nombre,
            color: c.color,
            icono: c.icono,
            orden: c.orden
          }))
        }
      }
    });
    return mapCampamentoDto(created);
  }

  public async actualizarCampamento(
    campamento: Campamento
  ): Promise<CampamentoDto> {
    const updated = await this.db.campamento.update({
      where: { id: campamento.id },
      data: {
        ministerioId: campamento.ministerioId,
        reunionAgendaId: campamento.reunionAgendaId,
        nombre: campamento.nombre,
        descripcion: campamento.descripcion,
        lugar: campamento.lugar,
        ubicacionUrl: campamento.ubicacionUrl,
        coordenadas: campamento.coordenadas,
        esGeneralIglesia: campamento.esGeneralIglesia,
        sincronizarAgendaSami: campamento.sincronizarAgendaSami,
        emergenciaInfo: toJsonInput(campamento.emergenciaInfo),
        fechaInicio: isoToDate(campamento.fechaInicio),
        fechaFin: isoToDate(campamento.fechaFin),
        horaInicio: campamento.horaInicio,
        horaFin: campamento.horaFin,
        costoBase: new Prisma.Decimal(campamento.costoBase.aDecimal().toFixed(2)),
        costoProfe: new Prisma.Decimal(
          campamento.costoProfe.aDecimal().toFixed(2)
        ),
        estado: campamento.estado,
        permitirSolapamientoCronograma:
          campamento.permitirSolapamientoCronograma,
        hitosCronogramaPorDia: toJsonInput(campamento.hitosCronogramaPorDia)
      }
    });
    return mapCampamentoDto(updated);
  }

  public async eliminarCampamento(campamentoId: string): Promise<void> {
    await this.db.campamento.delete({ where: { id: campamentoId } });
  }

  // --- Equipo e invitaciones externas ---

  public async listarEquipo(
    campamentoId: string
  ): Promise<CampamentosEquipoItemDetalle[]> {
    const rows = await this.db.equipoCampamento.findMany({
      where: { campamentoId },
      include: {
        usuario: { select: { email: true, estadoVinculacion: true } }
      },
      orderBy: [{ rolCampamento: "asc" }, { creadoEn: "asc" }]
    });
    return rows.map((r) => ({
      id: r.id,
      campamentoId: r.campamentoId,
      usuarioId: r.usuarioId,
      rolCampamento: r.rolCampamento as RolEquipoCampamentoDto,
      activo: r.activo,
      email: r.usuario.email,
      estadoVinculacion: r.usuario.estadoVinculacion
    }));
  }

  public async asignarMiembroEquipo(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento: RolEquipoCampamentoDto;
    activo: boolean;
  }): Promise<CampamentosEquipoItemDetalle> {
    const usuario = await this.db.usuarioRecord.findUnique({
      where: { id: params.usuarioId },
      select: { id: true, email: true, estadoVinculacion: true }
    });
    if (!usuario) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "El usuario seleccionado no existe."
      );
    }

    const row = await this.db.equipoCampamento.upsert({
      where: {
        campamentoId_usuarioId: {
          campamentoId: params.campamentoId,
          usuarioId: params.usuarioId
        }
      },
      create: {
        campamentoId: params.campamentoId,
        usuarioId: params.usuarioId,
        rolCampamento: params.rolCampamento,
        activo: params.activo
      },
      update: {
        rolCampamento: params.rolCampamento,
        activo: params.activo
      }
    });
    return {
      id: row.id,
      campamentoId: row.campamentoId,
      usuarioId: row.usuarioId,
      rolCampamento: row.rolCampamento as RolEquipoCampamentoDto,
      activo: row.activo,
      email: usuario.email,
      estadoVinculacion: usuario.estadoVinculacion
    };
  }

  public async actualizarMiembroEquipo(params: {
    campamentoId: string;
    usuarioId: string;
    rolCampamento?: RolEquipoCampamentoDto;
    activo?: boolean;
  }): Promise<CampamentosEquipoItemDetalle> {
    const existing = await this.db.equipoCampamento.findUnique({
      where: {
        campamentoId_usuarioId: {
          campamentoId: params.campamentoId,
          usuarioId: params.usuarioId
        }
      },
      include: {
        usuario: { select: { email: true, estadoVinculacion: true } }
      }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "El integrante no pertenece al equipo de este campamento."
      );
    }
    const updated = await this.db.equipoCampamento.update({
      where: { id: existing.id },
      data: {
        ...(params.rolCampamento !== undefined
          ? { rolCampamento: params.rolCampamento }
          : {}),
        ...(params.activo !== undefined ? { activo: params.activo } : {})
      }
    });
    return {
      id: updated.id,
      campamentoId: updated.campamentoId,
      usuarioId: updated.usuarioId,
      rolCampamento: updated.rolCampamento as RolEquipoCampamentoDto,
      activo: updated.activo,
      email: existing.usuario.email,
      estadoVinculacion: existing.usuario.estadoVinculacion
    };
  }

  public async quitarMiembroEquipo(
    campamentoId: string,
    usuarioId: string
  ): Promise<void> {
    await this.db.equipoCampamento.deleteMany({
      where: { campamentoId, usuarioId }
    });
  }

  public async contarAdminsCampamento(campamentoId: string): Promise<number> {
    return this.db.equipoCampamento.count({
      where: {
        campamentoId,
        rolCampamento: "ADMIN_CAMPAMENTO",
        activo: true
      }
    });
  }

  public async crearInvitacionExterna(params: {
    campamentoId: string;
    email: string;
    rolCampamento: RolEquipoCampamentoDto;
    token: string;
    expiraEn: Date;
    creadaPorUsuarioId: string;
  }): Promise<InvitacionExternaCampamentoDto> {
    const row = await this.db.invitacionExternaCampamento.create({
      data: {
        campamentoId: params.campamentoId,
        email: params.email.trim().toLowerCase(),
        rolCampamento: params.rolCampamento,
        token: params.token,
        expiraEn: params.expiraEn,
        creadaPorUsuarioId: params.creadaPorUsuarioId
      }
    });
    return {
      id: row.id,
      campamentoId: row.campamentoId,
      email: row.email,
      rolCampamento: row.rolCampamento as RolEquipoCampamentoDto,
      expiraEn: row.expiraEn.toISOString(),
      usadaEn: row.usadaEn ? row.usadaEn.toISOString() : null,
      revocada: row.revocada,
      creadaPorUsuarioId: row.creadaPorUsuarioId
    };
  }

  public async listarInvitacionesExternas(
    campamentoId: string
  ): Promise<InvitacionExternaCampamentoDto[]> {
    const rows = await this.db.invitacionExternaCampamento.findMany({
      where: { campamentoId },
      orderBy: { creadoEn: "desc" }
    });
    return rows.map((row) => ({
      id: row.id,
      campamentoId: row.campamentoId,
      email: row.email,
      rolCampamento: row.rolCampamento as RolEquipoCampamentoDto,
      expiraEn: row.expiraEn.toISOString(),
      usadaEn: row.usadaEn ? row.usadaEn.toISOString() : null,
      revocada: row.revocada,
      creadaPorUsuarioId: row.creadaPorUsuarioId
    }));
  }

  public async revocarInvitacionExterna(
    campamentoId: string,
    invitacionId: string
  ): Promise<void> {
    await this.db.invitacionExternaCampamento.updateMany({
      where: {
        id: invitacionId,
        campamentoId,
        usadaEn: null
      },
      data: { revocada: true }
    });
  }

  public async obtenerInvitacionPorToken(
    token: string
  ): Promise<InvitacionExternaPersistida | null> {
    const row = await this.db.invitacionExternaCampamento.findUnique({
      where: { token },
      include: { campamento: { select: { nombre: true } } }
    });
    if (!row) return null;
    return {
      id: row.id,
      campamentoId: row.campamentoId,
      campamentoNombre: row.campamento.nombre,
      email: row.email,
      rolCampamento: row.rolCampamento as RolEquipoCampamentoDto,
      token: row.token,
      expiraEn: row.expiraEn,
      usadaEn: row.usadaEn,
      revocada: row.revocada,
      creadaPorUsuarioId: row.creadaPorUsuarioId
    };
  }

  public async aceptarInvitacionYRegistrarStaff(params: {
    invitacionId: string;
    campamentoId: string;
    rolCampamento: RolEquipoCampamentoDto;
    email: string;
    passwordHash?: string;
    iglesiaId: string;
    usuarioExistenteId?: string | null;
  }): Promise<{
    usuarioId: string;
    email: string;
    rol: string;
    personaId: string | null;
    iglesiaId: string | null;
    estadoVinculacion: string;
    esSuperAdmin: boolean;
  }> {
    let usuario: {
      id: string;
      email: string;
      rol: string;
      personaId: string | null;
      iglesiaId: string | null;
      estadoVinculacion: string;
      esSuperAdmin: boolean;
    };

    if (params.usuarioExistenteId) {
      // No degrada ni sobrescribe rol/estadoVinculacion de un usuario existente
      const existing = await this.db.usuarioRecord.findUnique({
        where: { id: params.usuarioExistenteId },
        select: {
          id: true,
          email: true,
          rol: true,
          personaId: true,
          iglesiaId: true,
          estadoVinculacion: true,
          esSuperAdmin: true
        }
      });
      if (!existing) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "La cuenta de usuario no fue encontrada."
        );
      }
      usuario = existing;
    } else {
      usuario = await this.db.usuarioRecord.create({
        data: {
          email: params.email.trim().toLowerCase(),
          passwordHash: params.passwordHash ?? "",
          rol: "MIEMBRO",
          activo: true,
          esAncianoOPastor: false,
          esSuperAdmin: false,
          verTodosMinisterios: false,
          puedeModificarPersonas: false,
          verTodasCelulas: false,
          iglesiaId: params.iglesiaId,
          proveedorAuth: "LOCAL",
          estadoVinculacion: "SOLO_CAMPAMENTO"
        },
        select: {
          id: true,
          email: true,
          rol: true,
          personaId: true,
          iglesiaId: true,
          estadoVinculacion: true,
          esSuperAdmin: true
        }
      });
    }

    await this.db.equipoCampamento.upsert({
      where: {
        campamentoId_usuarioId: {
          campamentoId: params.campamentoId,
          usuarioId: usuario.id
        }
      },
      create: {
        campamentoId: params.campamentoId,
        usuarioId: usuario.id,
        rolCampamento: params.rolCampamento,
        activo: true
      },
      update: {
        rolCampamento: params.rolCampamento,
        activo: true
      }
    });

    await this.db.invitacionExternaCampamento.update({
      where: { id: params.invitacionId },
      data: { usadaEn: new Date() }
    });

    return {
      usuarioId: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      estadoVinculacion: usuario.estadoVinculacion,
      esSuperAdmin: usuario.esSuperAdmin
    };
  }

  // --- Personas disponibles e inscripciones ---

  public async buscarPersonasDisponibles(params: {
    campamentoId: string;
    q?: string;
  }): Promise<PersonaDisponibleCampamentoDto[]> {
    const [personas, inscripcionesActuales] = await Promise.all([
      this.db.personaRecord.findMany({
        where: { eliminado: false },
        select: {
          id: true,
          nombre: true,
          apellido: true,
          dni: true,
          fechaNacimiento: true,
          sexo: true,
          telefonoNormalizado: true,
          tutorNombre: true,
          telefonoEmergencia: true
        },
        orderBy: [{ apellido: "asc" }, { nombre: "asc" }],
        take: 1000
      }),
      this.db.inscripcionCampamento.findMany({
        where: { campamentoId: params.campamentoId },
        select: { id: true, personaId: true }
      })
    ]);

    const inscMap = new Map(
      inscripcionesActuales.map((i) => [i.personaId, i.id])
    );

    const qNorm = params.q ? normalizarTextoBusqueda(params.q) : "";
    const filtradas = qNorm
      ? personas.filter((p) => {
          const hay = normalizarTextoBusqueda(
            `${p.apellido} ${p.nombre} ${p.dni ?? ""}`
          );
          return hay.includes(qNorm);
        })
      : personas;

    const subset = filtradas.slice(0, 100);
    const personaIds = subset.map((p) => p.id);

    const historialMedico =
      personaIds.length > 0
        ? await this.db.inscripcionCampamento.findMany({
            where: {
              personaId: { in: personaIds },
              campamentoId: { not: params.campamentoId }
            },
            select: {
              personaId: true,
              obraSocial: true,
              grupoSanguineo: true,
              alergias: true,
              restriccionesAlimentarias: true,
              menuEspecial: true,
              medicacion: true
            },
            orderBy: { actualizadoEn: "desc" }
          })
        : [];

    const sugerenciaMap = new Map<
      string,
      PersonaDisponibleCampamentoDto["sugerenciaMedica"]
    >();
    for (const h of historialMedico) {
      if (sugerenciaMap.has(h.personaId)) continue;
      if (
        h.obraSocial ||
        h.grupoSanguineo ||
        h.alergias ||
        h.restriccionesAlimentarias ||
        h.menuEspecial ||
        h.medicacion
      ) {
        sugerenciaMap.set(h.personaId, {
          obraSocial: h.obraSocial,
          grupoSanguineo: h.grupoSanguineo,
          alergias: h.alergias,
          restriccionesAlimentarias: h.restriccionesAlimentarias,
          menuEspecial: h.menuEspecial,
          medicacion: h.medicacion
        });
      }
    }

    return subset.map((p) => ({
      personaId: p.id,
      nombre: p.nombre,
      apellido: p.apellido,
      nombreCompleto: `${p.apellido} ${p.nombre}`.trim(),
      dni: p.dni,
      fechaNacimiento: p.fechaNacimiento ? dateToIso(p.fechaNacimiento) : null,
      sexo: p.sexo,
      telefono: p.telefonoNormalizado,
      tutorNombre: p.tutorNombre,
      telefonoEmergencia: p.telefonoEmergencia,
      yaInscripta: inscMap.has(p.id),
      inscripcionId: inscMap.get(p.id) ?? null,
      sugerenciaMedica: sugerenciaMap.get(p.id) ?? null
    }));
  }

  public async listarInscripcionesDetalle(
    campamentoId: string
  ): Promise<InscripcionDetallePersistida[]> {
    const rows = await this.db.inscripcionCampamento.findMany({
      where: { campamentoId },
      include: {
        tarifaDiferenciada: {
          select: {
            nombre: true,
            monto: true,
            activa: true
          }
        },
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      },
      orderBy: [{ persona: { apellido: "asc" } }, { persona: { nombre: "asc" } }]
    });
    return rows.map(mapInscripcionDetalle);
  }

  public async obtenerInscripcionDetalle(
    campamentoId: string,
    inscripcionId: string
  ): Promise<InscripcionDetallePersistida | null> {
    const row = await this.db.inscripcionCampamento.findFirst({
      where: { id: inscripcionId, campamentoId },
      include: {
        tarifaDiferenciada: {
          select: {
            nombre: true,
            monto: true,
            activa: true
          }
        },
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });
    return row ? mapInscripcionDetalle(row) : null;
  }

  public async existeInscripcion(
    campamentoId: string,
    personaId: string
  ): Promise<boolean> {
    const count = await this.db.inscripcionCampamento.count({
      where: { campamentoId, personaId }
    });
    return count > 0;
  }

  public async crearInscripcionYPersonaOpcional(params: {
    campamentoId: string;
    datos: CrearInscripcionFlexibleInputDto;
    actorUsuarioId: string;
  }): Promise<InscripcionDetallePersistida> {
    let personaId = params.datos.personaId ?? "";

    if (!personaId && params.datos.personaNueva) {
      const pn = params.datos.personaNueva;
      const dniLimpio = normalizarDni(pn.dni);
      if (dniLimpio) {
        const dup = await this.db.personaRecord.findUnique({
          where: { dni: dniLimpio },
          select: { id: true }
        });
        if (dup) {
          throw new DomainError(
            "INSCRIPCION_DUPLICADA",
            `Ya existe una persona registrada con el DNI ${dniLimpio}.`
          );
        }
      }

      const nueva = await this.db.personaRecord.create({
        data: {
          nombre: pn.nombre.trim(),
          apellido: pn.apellido.trim(),
          dni: dniLimpio,
          fechaNacimiento: pn.fechaNacimiento
            ? isoToDate(pn.fechaNacimiento)
            : null,
          sexo: normalizarSexoDb(pn.sexo),
          telefonoNormalizado: sanitizePhone(pn.telefono),
          domicilio: pn.domicilio?.trim() || null,
          tutorNombre: pn.tutorNombre?.trim() || null,
          telefonoEmergencia: sanitizePhone(pn.telefonoEmergencia),
          estado: "VISITANTE_NUEVO"
        },
        select: { id: true }
      });
      personaId = nueva.id;

      // Registro operativo RN-04 para seguimiento pastoral estándar (jamás RN-06)
      await this.db.seguimientoOperativo.create({
        data: {
          personaId,
          tipo: "SEGUIMIENTO_INICIAL",
          estadoTarea: "PENDIENTE",
          fecha: new Date(),
          autorId: params.actorUsuarioId,
          nota: "Alta originada desde inscripción a campamento."
        }
      });
    } else {
      const existe = await this.db.personaRecord.findFirst({
        where: { id: personaId, eliminado: false },
        select: { id: true }
      });
      if (!existe) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "La persona seleccionada no existe o fue dada de baja."
        );
      }
    }

    const created = await this.db.inscripcionCampamento.create({
      data: {
        campamentoId: params.campamentoId,
        personaId,
        rol: params.datos.rol,
        asiste: params.datos.asiste ?? true,
        costoPersonalizado:
          params.datos.costoPersonalizado !== undefined &&
          params.datos.costoPersonalizado !== null
            ? new Prisma.Decimal(params.datos.costoPersonalizado.toFixed(2))
            : null,
        habitacion: params.datos.habitacion ?? null,
        restriccionesAlimentarias:
          params.datos.restriccionesAlimentarias ?? null,
        menuEspecial: params.datos.menuEspecial ?? null,
        alergias: params.datos.alergias ?? null,
        medicacion: params.datos.medicacion ?? null,
        obraSocial: params.datos.obraSocial ?? null,
        grupoSanguineo: params.datos.grupoSanguineo ?? null,
        observacionesMedicas: params.datos.observacionesMedicas ?? null,
        contactoEmergenciaNombre:
          params.datos.contactoEmergenciaNombre ?? null,
        contactoEmergenciaTelefono: sanitizePhone(
          params.datos.contactoEmergenciaTelefono
        )
      },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });

    return mapInscripcionDetalle(created);
  }

  public async actualizarInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarInscripcionCampamentoInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const existing = await this.db.inscripcionCampamento.findFirst({
      where: { id: params.inscripcionId, campamentoId: params.campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "INSCRIPCION_NO_ENCONTRADA",
        "No se encontró la inscripción solicitada en este campamento."
      );
    }

    const updated = await this.db.inscripcionCampamento.update({
      where: { id: existing.id },
      data: {
        ...(params.datos.rol !== undefined ? { rol: params.datos.rol } : {}),
        ...(params.datos.asiste !== undefined
          ? { asiste: params.datos.asiste }
          : {}),
        ...(params.datos.planCuotasId !== undefined
          ? { planCuotasId: params.datos.planCuotasId }
          : {}),
        ...(params.datos.costoPersonalizado !== undefined
          ? {
              costoPersonalizado:
                params.datos.costoPersonalizado !== null
                  ? new Prisma.Decimal(
                      params.datos.costoPersonalizado.toFixed(2)
                    )
                  : null
            }
          : {}),
        ...(params.datos.habitacion !== undefined
          ? { habitacion: params.datos.habitacion }
          : {}),
        ...(params.datos.restriccionesAlimentarias !== undefined
          ? {
              restriccionesAlimentarias:
                params.datos.restriccionesAlimentarias
            }
          : {}),
        ...(params.datos.alergias !== undefined
          ? { alergias: params.datos.alergias }
          : {}),
        ...(params.datos.medicacion !== undefined
          ? { medicacion: params.datos.medicacion }
          : {}),
        ...(params.datos.obraSocial !== undefined
          ? { obraSocial: params.datos.obraSocial }
          : {}),
        ...(params.datos.grupoSanguineo !== undefined
          ? { grupoSanguineo: params.datos.grupoSanguineo }
          : {}),
        ...(params.datos.observacionesMedicas !== undefined
          ? { observacionesMedicas: params.datos.observacionesMedicas }
          : {}),
        ...(params.datos.contactoEmergenciaNombre !== undefined
          ? {
              contactoEmergenciaNombre:
                params.datos.contactoEmergenciaNombre
            }
          : {}),
        ...(params.datos.contactoEmergenciaTelefono !== undefined
          ? {
              contactoEmergenciaTelefono: sanitizePhone(
                params.datos.contactoEmergenciaTelefono
              )
            }
          : {})
      },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });

    return mapInscripcionDetalle(updated);
  }

  public async actualizarIdentidadPersonaDesdeInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarIdentidadInscripcionInputDto;
  }): Promise<{
    actualizada: InscripcionDetallePersistida;
    antes: Record<string, unknown>;
    despues: Record<string, unknown>;
  }> {
    const insc = await this.db.inscripcionCampamento.findFirst({
      where: { id: params.inscripcionId, campamentoId: params.campamentoId },
      include: { persona: true }
    });
    if (!insc) {
      throw new DomainError(
        "INSCRIPCION_NO_ENCONTRADA",
        "No se encontró la inscripción solicitada."
      );
    }

    const dniLimpio =
      params.datos.dni !== undefined ? normalizarDni(params.datos.dni) : undefined;

    if (dniLimpio) {
      const otro = await this.db.personaRecord.findFirst({
        where: { dni: dniLimpio, id: { not: insc.personaId } },
        select: { id: true }
      });
      if (otro) {
        throw new DomainError(
          "INSCRIPCION_DUPLICADA",
          `El DNI ${dniLimpio} ya pertenece a otra persona registrada.`
        );
      }
    }

    const antes = {
      nombre: insc.persona.nombre,
      apellido: insc.persona.apellido,
      dni: insc.persona.dni,
      fechaNacimiento: insc.persona.fechaNacimiento
        ? dateToIso(insc.persona.fechaNacimiento)
        : null,
      sexo: insc.persona.sexo,
      telefonoNormalizado: insc.persona.telefonoNormalizado,
      domicilio: insc.persona.domicilio,
      tutorNombre: insc.persona.tutorNombre,
      telefonoEmergencia: insc.persona.telefonoEmergencia
    };

    const updatedPersona = await this.db.personaRecord.update({
      where: { id: insc.personaId },
      data: {
        ...(params.datos.nombre !== undefined
          ? { nombre: params.datos.nombre.trim() }
          : {}),
        ...(params.datos.apellido !== undefined
          ? { apellido: params.datos.apellido.trim() }
          : {}),
        ...(dniLimpio !== undefined ? { dni: dniLimpio } : {}),
        ...(params.datos.fechaNacimiento !== undefined
          ? {
              fechaNacimiento: params.datos.fechaNacimiento
                ? isoToDate(params.datos.fechaNacimiento)
                : null
            }
          : {}),
        ...(params.datos.sexo !== undefined
          ? { sexo: normalizarSexoDb(params.datos.sexo) }
          : {}),
        // Protección explícita: solo actualiza telefonoNormalizado con telefono personal
        ...(params.datos.telefono !== undefined
          ? { telefonoNormalizado: sanitizePhone(params.datos.telefono) }
          : {}),
        ...(params.datos.domicilio !== undefined
          ? { domicilio: params.datos.domicilio?.trim() || null }
          : {}),
        ...(params.datos.tutorNombre !== undefined
          ? { tutorNombre: params.datos.tutorNombre?.trim() || null }
          : {}),
        ...(params.datos.telefonoEmergencia !== undefined
          ? {
              telefonoEmergencia: sanitizePhone(
                params.datos.telefonoEmergencia
              )
            }
          : {})
      }
    });

    const despues = {
      nombre: updatedPersona.nombre,
      apellido: updatedPersona.apellido,
      dni: updatedPersona.dni,
      fechaNacimiento: updatedPersona.fechaNacimiento
        ? dateToIso(updatedPersona.fechaNacimiento)
        : null,
      sexo: updatedPersona.sexo,
      telefonoNormalizado: updatedPersona.telefonoNormalizado,
      domicilio: updatedPersona.domicilio,
      tutorNombre: updatedPersona.tutorNombre,
      telefonoEmergencia: updatedPersona.telefonoEmergencia
    };

    const reloaded = await this.obtenerInscripcionDetalle(
      params.campamentoId,
      params.inscripcionId
    );
    return { actualizada: reloaded!, antes, despues };
  }

  public async actualizarSaludInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarSaludInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const existing = await this.db.inscripcionCampamento.findFirst({
      where: { id: params.inscripcionId, campamentoId: params.campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "INSCRIPCION_NO_ENCONTRADA",
        "No se encontró la inscripción solicitada."
      );
    }

    const updated = await this.db.inscripcionCampamento.update({
      where: { id: existing.id },
      data: {
        ...(params.datos.obraSocial !== undefined
          ? { obraSocial: params.datos.obraSocial }
          : {}),
        ...(params.datos.grupoSanguineo !== undefined
          ? { grupoSanguineo: params.datos.grupoSanguineo }
          : {}),
        ...(params.datos.alergias !== undefined
          ? { alergias: params.datos.alergias }
          : {}),
        ...(params.datos.restriccionesAlimentarias !== undefined
          ? {
              restriccionesAlimentarias:
                params.datos.restriccionesAlimentarias
            }
          : {}),
        ...(params.datos.menuEspecial !== undefined
          ? { menuEspecial: params.datos.menuEspecial }
          : {}),
        ...(params.datos.medicacion !== undefined
          ? { medicacion: params.datos.medicacion }
          : {}),
        ...(params.datos.observacionesMedicas !== undefined
          ? { observacionesMedicas: params.datos.observacionesMedicas }
          : {})
      },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });
    return mapInscripcionDetalle(updated);
  }

  public async actualizarHabitacionInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarHabitacionInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const existing = await this.db.inscripcionCampamento.findFirst({
      where: { id: params.inscripcionId, campamentoId: params.campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "INSCRIPCION_NO_ENCONTRADA",
        "No se encontró la inscripción solicitada."
      );
    }

    const updated = await this.db.inscripcionCampamento.update({
      where: { id: existing.id },
      data: { habitacion: params.datos.habitacion },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });
    return mapInscripcionDetalle(updated);
  }

  public async buscarPersonaMatchImportacion(params: {
    dni: string | null;
    nombre: string;
    apellido: string;
    fechaNacimiento: string | null;
  }): Promise<string | null> {
    const dniLimpio = normalizarDni(params.dni);
    if (dniLimpio) {
      const byDni = await this.db.personaRecord.findUnique({
        where: { dni: dniLimpio },
        select: { id: true }
      });
      if (byDni) return byDni.id;
    }

    const nombreNorm = normalizarTextoBusqueda(params.nombre);
    const apellidoNorm = normalizarTextoBusqueda(params.apellido);
    const candidatos = await this.db.personaRecord.findMany({
      where: {
        eliminado: false,
        ...(params.fechaNacimiento
          ? { fechaNacimiento: isoToDate(params.fechaNacimiento) }
          : {})
      },
      select: { id: true, nombre: true, apellido: true },
      take: 200
    });

    const match = candidatos.find(
      (c) =>
        normalizarTextoBusqueda(c.nombre) === nombreNorm &&
        normalizarTextoBusqueda(c.apellido) === apellidoNorm
    );
    return match ? match.id : null;
  }

  // --- Finanzas ---

  public async listarPagos(campamentoId: string): Promise<PagoPersistido[]> {
    const rows = await this.db.pagoCampamento.findMany({
      where: { campamentoId },
      orderBy: [{ fecha: "desc" }, { creadoEn: "desc" }]
    });
    return rows.map((r) => ({
      id: r.id,
      campamentoId: r.campamentoId,
      inscripcionId: r.inscripcionId,
      monto: r.monto.toFixed(2),
      fecha: dateToIso(r.fecha),
      medioPago: r.medioPago,
      concepto: r.concepto,
      cuotaNumero: r.cuotaNumero,
      comprobante: r.comprobante,
      registradoPorUsuarioId: r.registradoPorUsuarioId,
      legacySaacId: r.legacySaacId
    }));
  }

  public async obtenerPago(
    campamentoId: string,
    pagoId: string
  ): Promise<PagoPersistido | null> {
    const r = await this.db.pagoCampamento.findFirst({
      where: { id: pagoId, campamentoId }
    });
    if (!r) return null;
    return {
      id: r.id,
      campamentoId: r.campamentoId,
      inscripcionId: r.inscripcionId,
      monto: r.monto.toFixed(2),
      fecha: dateToIso(r.fecha),
      medioPago: r.medioPago,
      concepto: r.concepto,
      cuotaNumero: r.cuotaNumero,
      comprobante: r.comprobante,
      registradoPorUsuarioId: r.registradoPorUsuarioId,
      legacySaacId: r.legacySaacId
    };
  }

  public async crearPago(params: {
    campamentoId: string;
    datos: CrearPagoCampamentoInputDto;
    registradoPorUsuarioId: string;
  }): Promise<PagoCampamentoDto> {
    const insc = await this.db.inscripcionCampamento.findFirst({
      where: {
        id: params.datos.inscripcionId,
        campamentoId: params.campamentoId
      },
      select: { id: true }
    });
    if (!insc) {
      throw new DomainError(
        "INSCRIPCION_NO_ENCONTRADA",
        "No se encontró la inscripción para imputar el pago."
      );
    }

    const row = await this.db.pagoCampamento.create({
      data: {
        campamentoId: params.campamentoId,
        inscripcionId: params.datos.inscripcionId,
        monto: new Prisma.Decimal(params.datos.monto.toFixed(2)),
        fecha: params.datos.fecha ? isoToDate(params.datos.fecha) : new Date(),
        medioPago: params.datos.medioPago ?? null,
        concepto: params.datos.concepto ?? null,
        cuotaNumero: params.datos.cuotaNumero ?? null,
        comprobante: params.datos.comprobante ?? null,
        registradoPorUsuarioId: params.registradoPorUsuarioId
      }
    });
    return mapPagoDto(row);
  }

  public async eliminarPago(
    campamentoId: string,
    pagoId: string
  ): Promise<void> {
    await this.db.pagoCampamento.deleteMany({
      where: { id: pagoId, campamentoId }
    });
  }

  public async listarMovimientos(
    campamentoId: string
  ): Promise<MovimientoPersistido[]> {
    const rows = await this.db.movimientoCajaCampamento.findMany({
      where: { campamentoId },
      orderBy: [{ fecha: "desc" }, { creadoEn: "desc" }]
    });
    return rows.map((r) => ({
      id: r.id,
      campamentoId: r.campamentoId,
      inscripcionId: r.inscripcionId,
      tipo: r.tipo as TipoMovimientoCajaCampamentoDto,
      categoria: r.categoria,
      descripcion: r.descripcion,
      monto: r.monto.toFixed(2),
      fecha: dateToIso(r.fecha),
      medioPago: r.medioPago,
      registradoPorUsuarioId: r.registradoPorUsuarioId,
      legacyTabla: r.legacyTabla,
      legacySaacId: r.legacySaacId
    }));
  }

  public async obtenerMovimiento(
    campamentoId: string,
    movimientoId: string
  ): Promise<MovimientoPersistido | null> {
    const r = await this.db.movimientoCajaCampamento.findFirst({
      where: { id: movimientoId, campamentoId }
    });
    if (!r) return null;
    return {
      id: r.id,
      campamentoId: r.campamentoId,
      inscripcionId: r.inscripcionId,
      tipo: r.tipo as TipoMovimientoCajaCampamentoDto,
      categoria: r.categoria,
      descripcion: r.descripcion,
      monto: r.monto.toFixed(2),
      fecha: dateToIso(r.fecha),
      medioPago: r.medioPago,
      registradoPorUsuarioId: r.registradoPorUsuarioId,
      legacyTabla: r.legacyTabla,
      legacySaacId: r.legacySaacId
    };
  }

  public async crearMovimiento(params: {
    campamentoId: string;
    datos: CrearMovimientoCajaExtendidoInputDto;
    registradoPorUsuarioId: string;
  }): Promise<MovimientoCajaCampamentoDto> {
    if (params.datos.inscripcionId) {
      const insc = await this.db.inscripcionCampamento.findFirst({
        where: {
          id: params.datos.inscripcionId,
          campamentoId: params.campamentoId
        },
        select: { id: true }
      });
      if (!insc) {
        throw new DomainError(
          "INSCRIPCION_NO_ENCONTRADA",
          "La inscripción indicada no pertenece a este campamento."
        );
      }
    }

    const row = await this.db.movimientoCajaCampamento.create({
      data: {
        campamentoId: params.campamentoId,
        inscripcionId: params.datos.inscripcionId ?? null,
        tipo: params.datos.esSubsidioOfrenda ? "AJUSTE" : params.datos.tipo,
        categoria: params.datos.esSubsidioOfrenda
          ? "SUBSIDIO_OFRENDA"
          : (params.datos.categoria ?? null),
        descripcion: params.datos.descripcion,
        monto: new Prisma.Decimal(params.datos.monto.toFixed(2)),
        fecha: params.datos.fecha ? isoToDate(params.datos.fecha) : new Date(),
        medioPago: params.datos.medioPago ?? null,
        registradoPorUsuarioId: params.registradoPorUsuarioId
      }
    });
    return mapMovimientoDto(row);
  }

  public async eliminarMovimiento(
    campamentoId: string,
    movimientoId: string
  ): Promise<void> {
    await this.db.movimientoCajaCampamento.deleteMany({
      where: { id: movimientoId, campamentoId }
    });
  }

  public async listarPlanesCuotas(
    campamentoId: string
  ): Promise<PlanCuotasCampamentoDto[]> {
    const rows = await this.db.planCuotasCampamento.findMany({
      where: { campamentoId },
      orderBy: { creadoEn: "asc" }
    });
    return rows.map(mapPlanCuotasDto);
  }

  public async crearPlanCuotas(
    campamentoId: string,
    datos: CrearPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    const row = await this.db.planCuotasCampamento.create({
      data: {
        campamentoId,
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? "",
        cantidadCuotas: datos.cantidadCuotas,
        montoTotal: new Prisma.Decimal(datos.montoTotal.toFixed(2)),
        detalleCuotas: datos.detalleCuotas
          ? (datos.detalleCuotas as Prisma.InputJsonValue)
          : Prisma.DbNull,
        activo: datos.activo ?? true
      }
    });
    return mapPlanCuotasDto(row);
  }

  public async actualizarPlanCuotas(
    campamentoId: string,
    planId: string,
    datos: ActualizarPlanCuotasCampamentoInputDto
  ): Promise<PlanCuotasCampamentoDto> {
    const existing = await this.db.planCuotasCampamento.findFirst({
      where: { id: planId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el plan de cuotas solicitado."
      );
    }
    const row = await this.db.planCuotasCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
        ...(datos.descripcion !== undefined
          ? { descripcion: datos.descripcion }
          : {}),
        ...(datos.cantidadCuotas !== undefined
          ? { cantidadCuotas: datos.cantidadCuotas }
          : {}),
        ...(datos.montoTotal !== undefined
          ? { montoTotal: new Prisma.Decimal(datos.montoTotal.toFixed(2)) }
          : {}),
        ...(datos.detalleCuotas !== undefined
          ? {
              detalleCuotas: datos.detalleCuotas
                ? (datos.detalleCuotas as Prisma.InputJsonValue)
                : Prisma.DbNull
            }
          : {}),
        ...(datos.activo !== undefined ? { activo: datos.activo } : {})
      }
    });
    return mapPlanCuotasDto(row);
  }

  public async eliminarPlanCuotas(
    campamentoId: string,
    planId: string
  ): Promise<void> {
    await this.db.planCuotasCampamento.deleteMany({
      where: { id: planId, campamentoId }
    });
  }

  public async asignarPlanCuotasAInscripciones(params: {
    campamentoId: string;
    inscripcionIds: string[];
    planCuotasId: string | null;
  }): Promise<{ actualizadas: number }> {
    if (params.planCuotasId) {
      const plan = await this.db.planCuotasCampamento.findFirst({
        where: { id: params.planCuotasId, campamentoId: params.campamentoId },
        select: { id: true }
      });
      if (!plan) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "El plan de cuotas seleccionado no pertenece a este campamento."
        );
      }
    }
    const res = await this.db.inscripcionCampamento.updateMany({
      where: {
        campamentoId: params.campamentoId,
        id: { in: params.inscripcionIds }
      },
      data: { planCuotasId: params.planCuotasId }
    });
    return { actualizadas: res.count };
  }

  public async listarTarifasDiferenciadas(
    campamentoId: string
  ): Promise<TarifaDiferenciadaCampamentoDto[]> {
    const rows = await this.db.tarifaDiferenciadaCampamento.findMany({
      where: { campamentoId },
      orderBy: [{ nombre: "asc" }, { creadoEn: "asc" }],
      include: {
        _count: {
          select: { inscripciones: true }
        }
      }
    });
    return rows.map((row) => ({
      id: row.id,
      campamentoId: row.campamentoId,
      nombre: row.nombre,
      descripcion: row.descripcion,
      monto: row.monto.toFixed(2),
      activa: row.activa,
      cantidadInscriptos: row._count.inscripciones
    }));
  }

  public async crearTarifaDiferenciada(
    campamentoId: string,
    datos: CrearTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    const row = await this.db.tarifaDiferenciadaCampamento.create({
      data: {
        campamentoId,
        nombre: datos.nombre.trim(),
        descripcion: datos.descripcion ?? null,
        monto: new Prisma.Decimal(datos.monto.toFixed(2)),
        activa: datos.activa ?? true
      },
      include: {
        _count: { select: { inscripciones: true } }
      }
    });
    return {
      id: row.id,
      campamentoId: row.campamentoId,
      nombre: row.nombre,
      descripcion: row.descripcion,
      monto: row.monto.toFixed(2),
      activa: row.activa,
      cantidadInscriptos: row._count.inscripciones
    };
  }

  public async actualizarTarifaDiferenciada(
    campamentoId: string,
    tarifaId: string,
    datos: ActualizarTarifaDiferenciadaInputDto
  ): Promise<TarifaDiferenciadaCampamentoDto> {
    const existing = await this.db.tarifaDiferenciadaCampamento.findFirst({
      where: { id: tarifaId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la tarifa diferenciada solicitada."
      );
    }
    const row = await this.db.tarifaDiferenciadaCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre.trim() } : {}),
        ...(datos.descripcion !== undefined
          ? { descripcion: datos.descripcion }
          : {}),
        ...(datos.monto !== undefined
          ? { monto: new Prisma.Decimal(datos.monto.toFixed(2)) }
          : {}),
        ...(datos.activa !== undefined ? { activa: datos.activa } : {})
      },
      include: {
        _count: { select: { inscripciones: true } }
      }
    });
    return {
      id: row.id,
      campamentoId: row.campamentoId,
      nombre: row.nombre,
      descripcion: row.descripcion,
      monto: row.monto.toFixed(2),
      activa: row.activa,
      cantidadInscriptos: row._count.inscripciones
    };
  }

  public async eliminarTarifaDiferenciada(
    campamentoId: string,
    tarifaId: string
  ): Promise<void> {
    const existing = await this.db.tarifaDiferenciadaCampamento.findFirst({
      where: { id: tarifaId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la tarifa diferenciada solicitada."
      );
    }
    await this.db.inscripcionCampamento.updateMany({
      where: { campamentoId, tarifaDiferenciadaId: existing.id },
      data: { tarifaDiferenciadaId: null }
    });
    await this.db.tarifaDiferenciadaCampamento.delete({
      where: { id: existing.id }
    });
  }

  public async actualizarTarifaInscripcion(params: {
    campamentoId: string;
    inscripcionId: string;
    datos: ActualizarTarifaInscripcionInputDto;
  }): Promise<InscripcionDetallePersistida> {
    const existing = await this.db.inscripcionCampamento.findFirst({
      where: { id: params.inscripcionId, campamentoId: params.campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la inscripción solicitada."
      );
    }

    if (params.datos.modo === "CATALOGO") {
      const tarifa = await this.db.tarifaDiferenciadaCampamento.findFirst({
        where: {
          id: params.datos.tarifaDiferenciadaId ?? "",
          campamentoId: params.campamentoId
        },
        select: { id: true }
      });
      if (!tarifa) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "La tarifa diferenciada seleccionada no pertenece a este campamento."
        );
      }
      const updated = await this.db.inscripcionCampamento.update({
        where: { id: existing.id },
        data: {
          tarifaDiferenciadaId: tarifa.id,
          costoPersonalizado: null,
          motivoCostoPersonalizado: null
        },
        include: {
          tarifaDiferenciada: {
            select: { nombre: true, monto: true, activa: true }
          },
          persona: {
            select: {
              nombre: true,
              apellido: true,
              dni: true,
              fechaNacimiento: true,
              sexo: true,
              telefonoNormalizado: true,
              domicilio: true,
              tutorNombre: true,
              telefonoEmergencia: true
            }
          }
        }
      });
      return mapInscripcionDetalle(updated);
    }

    if (params.datos.modo === "MANUAL") {
      const updated = await this.db.inscripcionCampamento.update({
        where: { id: existing.id },
        data: {
          tarifaDiferenciadaId: null,
          costoPersonalizado: new Prisma.Decimal(
            (params.datos.costoPersonalizado ?? 0).toFixed(2)
          ),
          motivoCostoPersonalizado: (
            params.datos.motivoCostoPersonalizado ?? ""
          ).trim()
        },
        include: {
          tarifaDiferenciada: {
            select: { nombre: true, monto: true, activa: true }
          },
          persona: {
            select: {
              nombre: true,
              apellido: true,
              dni: true,
              fechaNacimiento: true,
              sexo: true,
              telefonoNormalizado: true,
              domicilio: true,
              tutorNombre: true,
              telefonoEmergencia: true
            }
          }
        }
      });
      return mapInscripcionDetalle(updated);
    }

    const updated = await this.db.inscripcionCampamento.update({
      where: { id: existing.id },
      data: {
        tarifaDiferenciadaId: null,
        costoPersonalizado: null,
        motivoCostoPersonalizado: null
      },
      include: {
        tarifaDiferenciada: {
          select: { nombre: true, monto: true, activa: true }
        },
        persona: {
          select: {
            nombre: true,
            apellido: true,
            dni: true,
            fechaNacimiento: true,
            sexo: true,
            telefonoNormalizado: true,
            domicilio: true,
            tutorNombre: true,
            telefonoEmergencia: true
          }
        }
      }
    });
    return mapInscripcionDetalle(updated);
  }

  public async asignarTarifaMasiva(params: {
    campamentoId: string;
    inscripcionIds: string[];
    tarifaDiferenciadaId: string | null;
  }): Promise<{ actualizadas: number }> {
    if (params.tarifaDiferenciadaId) {
      const tarifa = await this.db.tarifaDiferenciadaCampamento.findFirst({
        where: {
          id: params.tarifaDiferenciadaId,
          campamentoId: params.campamentoId
        },
        select: { id: true }
      });
      if (!tarifa) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "La tarifa diferenciada seleccionada no pertenece a este campamento."
        );
      }
    }
    const res = await this.db.inscripcionCampamento.updateMany({
      where: {
        campamentoId: params.campamentoId,
        id: { in: params.inscripcionIds }
      },
      data: {
        tarifaDiferenciadaId: params.tarifaDiferenciadaId,
        costoPersonalizado: null,
        motivoCostoPersonalizado: null
      }
    });
    return { actualizadas: res.count };
  }

  // --- Grupos y transporte ---

  public async listarGrupos(
    campamentoId: string
  ): Promise<Array<GrupoCampamentoDto & { integrantesIds: string[] }>> {
    const rows = await this.db.grupoCampamento.findMany({
      where: { campamentoId },
      include: {
        inscripciones: { select: { inscripcionId: true, esCapitan: true } }
      },
      orderBy: [{ tipo: "asc" }, { nombre: "asc" }]
    });
    return rows.map((r) => ({
      ...mapGrupoDto(r),
      integrantesIds: r.inscripciones.map((i) => i.inscripcionId),
      capitanesIds: r.inscripciones
        .filter((i) => i.esCapitan)
        .map((i) => i.inscripcionId)
    }));
  }

  public async crearGrupo(
    campamentoId: string,
    datos: CrearGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    const row = await this.db.grupoCampamento.create({
      data: {
        campamentoId,
        nombre: datos.nombre,
        tipo: datos.tipo,
        capacidad: datos.capacidad ?? null,
        restriccionSexo: datos.restriccionSexo ?? null,
        color: datos.color ?? null,
        descripcion: datos.descripcion ?? ""
      }
    });
    return mapGrupoDto(row);
  }

  public async actualizarGrupo(
    campamentoId: string,
    grupoId: string,
    datos: ActualizarGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    const existing = await this.db.grupoCampamento.findFirst({
      where: { id: grupoId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el grupo solicitado."
      );
    }
    const row = await this.db.grupoCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
        ...(datos.tipo !== undefined ? { tipo: datos.tipo } : {}),
        ...(datos.capacidad !== undefined
          ? { capacidad: datos.capacidad }
          : {}),
        ...(datos.restriccionSexo !== undefined
          ? { restriccionSexo: datos.restriccionSexo }
          : {}),
        ...(datos.color !== undefined ? { color: datos.color } : {}),
        ...(datos.descripcion !== undefined
          ? { descripcion: datos.descripcion }
          : {})
      }
    });
    return mapGrupoDto(row);
  }

  public async eliminarGrupo(
    campamentoId: string,
    grupoId: string
  ): Promise<void> {
    // Evita pines huérfanos en el mapa del predio al eliminar una habitación
    await this.db.campamentoMapaPin.deleteMany({
      where: { campamentoId, grupoId }
    });
    await this.db.grupoCampamento.deleteMany({
      where: { id: grupoId, campamentoId }
    });
  }

  public async asignarInscripcionAGrupo(
    campamentoId: string,
    datos: AsignarGrupoCampamentoInputDto
  ): Promise<void> {
    const [grupo, insc] = await Promise.all([
      this.db.grupoCampamento.findFirst({
        where: { id: datos.grupoId, campamentoId },
        select: { id: true }
      }),
      this.db.inscripcionCampamento.findFirst({
        where: { id: datos.inscripcionId, campamentoId },
        select: { id: true }
      })
    ]);
    if (!grupo || !insc) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "El grupo o la inscripción no pertenecen a este campamento."
      );
    }
    await this.db.inscripcionGrupoCampamento.upsert({
      where: {
        inscripcionId_grupoId: {
          inscripcionId: datos.inscripcionId,
          grupoId: datos.grupoId
        }
      },
      create: {
        inscripcionId: datos.inscripcionId,
        grupoId: datos.grupoId,
        esCapitan: datos.esCapitan ?? false
      },
      update: {
        esCapitan: datos.esCapitan ?? false
      }
    });
  }

  public async quitarInscripcionDeGrupo(
    campamentoId: string,
    grupoId: string,
    inscripcionId: string
  ): Promise<void> {
    const grupo = await this.db.grupoCampamento.findFirst({
      where: { id: grupoId, campamentoId },
      select: { id: true }
    });
    if (!grupo) return;
    await this.db.inscripcionGrupoCampamento.deleteMany({
      where: { grupoId, inscripcionId }
    });
  }

  public async listarVehiculos(campamentoId: string): Promise<
    Array<
      VehiculoCampamentoDto & {
        pasajeros: Array<{
          inscripcionId: string;
          viajaIda: boolean;
          viajaVuelta: boolean;
          presenteIda: boolean;
          presenteVuelta: boolean;
        }>;
      }
    >
  > {
    const rows = await this.db.vehiculoCampamento.findMany({
      where: { campamentoId },
      include: { pasajeros: true },
      orderBy: { nombre: "asc" }
    });
    return rows.map((r) => ({
      ...mapVehiculoDto(r),
      pasajeros: r.pasajeros.map((p) => ({
        inscripcionId: p.inscripcionId,
        viajaIda: p.viajaIda,
        viajaVuelta: p.viajaVuelta,
        presenteIda: p.presenteIda,
        presenteVuelta: p.presenteVuelta
      }))
    }));
  }

  public async obtenerVehiculo(
    campamentoId: string,
    vehiculoId: string
  ): Promise<
    | (VehiculoCampamentoDto & { ocupadosIda: number; ocupadosVuelta: number })
    | null
  > {
    const row = await this.db.vehiculoCampamento.findFirst({
      where: { id: vehiculoId, campamentoId },
      include: { pasajeros: true }
    });
    if (!row) return null;
    return {
      ...mapVehiculoDto(row),
      ocupadosIda: row.pasajeros.filter((p) => p.viajaIda).length,
      ocupadosVuelta: row.pasajeros.filter((p) => p.viajaVuelta).length
    };
  }

  public async crearVehiculo(
    campamentoId: string,
    datos: CrearVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto> {
    let responsableNombre = datos.responsableNombre ?? null;
    let responsableTelefono = sanitizePhone(datos.responsableTelefono);
    const responsableInscripcionId = datos.responsableInscripcionId ?? null;
    if (responsableInscripcionId) {
      const insc = await this.db.inscripcionCampamento.findFirst({
        where: { id: responsableInscripcionId, campamentoId },
        include: {
          persona: {
            select: {
              nombre: true,
              apellido: true,
              telefonoNormalizado: true,
              telefonoEmergencia: true
            }
          }
        }
      });
      if (!insc) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "El participante seleccionado como responsable no pertenece a este campamento."
        );
      }
      if (!responsableNombre) {
        responsableNombre = `${insc.persona.apellido} ${insc.persona.nombre}`.trim();
      }
      if (!responsableTelefono) {
        responsableTelefono = sanitizePhone(
          insc.persona.telefonoNormalizado ??
            insc.contactoEmergenciaTelefono ??
            insc.persona.telefonoEmergencia
        );
      }
    }
    const row = await this.db.vehiculoCampamento.create({
      data: {
        campamentoId,
        nombre: datos.nombre,
        tipo: datos.tipo,
        capacidadAsientos: datos.capacidadAsientos,
        patente: datos.patente ?? null,
        tramo: datos.tramo,
        responsableInscripcionId,
        responsableNombre,
        responsableTelefono,
        observaciones: datos.observaciones ?? null
      }
    });
    return mapVehiculoDto(row);
  }

  public async actualizarVehiculo(
    campamentoId: string,
    vehiculoId: string,
    datos: ActualizarVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto> {
    const existing = await this.db.vehiculoCampamento.findFirst({
      where: { id: vehiculoId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el vehículo solicitado."
      );
    }
    let responsableNombrePatch: { responsableNombre?: string | null } =
      datos.responsableNombre !== undefined
        ? { responsableNombre: datos.responsableNombre }
        : {};
    let responsableTelefonoPatch: { responsableTelefono?: string | null } =
      datos.responsableTelefono !== undefined
        ? { responsableTelefono: sanitizePhone(datos.responsableTelefono) }
        : {};
    if (datos.responsableInscripcionId) {
      const insc = await this.db.inscripcionCampamento.findFirst({
        where: { id: datos.responsableInscripcionId, campamentoId },
        include: {
          persona: {
            select: {
              nombre: true,
              apellido: true,
              telefonoNormalizado: true,
              telefonoEmergencia: true
            }
          }
        }
      });
      if (!insc) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "El participante seleccionado como responsable no pertenece a este campamento."
        );
      }
      if (datos.responsableNombre === undefined) {
        responsableNombrePatch = {
          responsableNombre: `${insc.persona.apellido} ${insc.persona.nombre}`.trim()
        };
      }
      if (datos.responsableTelefono === undefined) {
        responsableTelefonoPatch = {
          responsableTelefono: sanitizePhone(
            insc.persona.telefonoNormalizado ??
              insc.contactoEmergenciaTelefono ??
              insc.persona.telefonoEmergencia
          )
        };
      }
    }
    const row = await this.db.vehiculoCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
        ...(datos.tipo !== undefined ? { tipo: datos.tipo } : {}),
        ...(datos.capacidadAsientos !== undefined
          ? { capacidadAsientos: datos.capacidadAsientos }
          : {}),
        ...(datos.patente !== undefined ? { patente: datos.patente } : {}),
        ...(datos.tramo !== undefined ? { tramo: datos.tramo } : {}),
        ...(datos.responsableInscripcionId !== undefined
          ? { responsableInscripcionId: datos.responsableInscripcionId }
          : {}),
        ...responsableNombrePatch,
        ...responsableTelefonoPatch,
        ...(datos.observaciones !== undefined
          ? { observaciones: datos.observaciones }
          : {})
      }
    });
    return mapVehiculoDto(row);
  }

  public async eliminarVehiculo(
    campamentoId: string,
    vehiculoId: string
  ): Promise<void> {
    await this.db.vehiculoCampamento.deleteMany({
      where: { id: vehiculoId, campamentoId }
    });
  }

  public async asignarPasajeroVehiculo(
    campamentoId: string,
    datos: AsignarPasajeroVehiculoInputDto & {
      viajaIda: boolean;
      viajaVuelta: boolean;
    }
  ): Promise<void> {
    const [veh, insc] = await Promise.all([
      this.db.vehiculoCampamento.findFirst({
        where: { id: datos.vehiculoId, campamentoId },
        select: { id: true }
      }),
      this.db.inscripcionCampamento.findFirst({
        where: { id: datos.inscripcionId, campamentoId },
        select: { id: true }
      })
    ]);
    if (!veh || !insc) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "El vehículo o la inscripción no pertenecen a este campamento."
      );
    }
    const existing = await this.db.pasajeroVehiculoCampamento.findUnique({
      where: {
        vehiculoId_inscripcionId: {
          vehiculoId: datos.vehiculoId,
          inscripcionId: datos.inscripcionId
        }
      },
      select: { viajaIda: true, viajaVuelta: true }
    });
    const nextViajaIda = Boolean(existing?.viajaIda) || datos.viajaIda;
    const nextViajaVuelta = Boolean(existing?.viajaVuelta) || datos.viajaVuelta;

    await this.db.pasajeroVehiculoCampamento.upsert({
      where: {
        vehiculoId_inscripcionId: {
          vehiculoId: datos.vehiculoId,
          inscripcionId: datos.inscripcionId
        }
      },
      create: {
        vehiculoId: datos.vehiculoId,
        inscripcionId: datos.inscripcionId,
        viajaIda: datos.viajaIda,
        viajaVuelta: datos.viajaVuelta,
        presenteIda: datos.presenteIda ?? false,
        presenteVuelta: datos.presenteVuelta ?? false
      },
      update: {
        viajaIda: nextViajaIda,
        viajaVuelta: nextViajaVuelta,
        ...(datos.presenteIda !== undefined
          ? { presenteIda: datos.presenteIda }
          : {}),
        ...(datos.presenteVuelta !== undefined
          ? { presenteVuelta: datos.presenteVuelta }
          : {})
      }
    });
  }

  public async quitarPasajeroVehiculo(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string,
    tramo?: "IDA" | "VUELTA" | "AMBOS"
  ): Promise<void> {
    const veh = await this.db.vehiculoCampamento.findFirst({
      where: { id: vehiculoId, campamentoId },
      select: { id: true }
    });
    if (!veh) return;
    if (!tramo || tramo === "AMBOS") {
      await this.db.pasajeroVehiculoCampamento.deleteMany({
        where: { vehiculoId, inscripcionId }
      });
      return;
    }
    const existing = await this.db.pasajeroVehiculoCampamento.findUnique({
      where: { vehiculoId_inscripcionId: { vehiculoId, inscripcionId } },
      select: { id: true, viajaIda: true, viajaVuelta: true }
    });
    if (!existing) return;
    const nextIda = tramo === "IDA" ? false : existing.viajaIda;
    const nextVuelta = tramo === "VUELTA" ? false : existing.viajaVuelta;
    if (!nextIda && !nextVuelta) {
      await this.db.pasajeroVehiculoCampamento.delete({
        where: { id: existing.id }
      });
    } else {
      await this.db.pasajeroVehiculoCampamento.update({
        where: { id: existing.id },
        data: {
          viajaIda: nextIda,
          viajaVuelta: nextVuelta,
          ...(tramo === "IDA" ? { presenteIda: false } : {}),
          ...(tramo === "VUELTA" ? { presenteVuelta: false } : {})
        }
      });
    }
  }

  public async actualizarPaseLista(
    campamentoId: string,
    vehiculoId: string,
    datos: PaseListaVehiculoInputDto
  ): Promise<void> {
    const veh = await this.db.vehiculoCampamento.findFirst({
      where: { id: vehiculoId, campamentoId },
      select: { id: true }
    });
    if (!veh) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el vehículo solicitado."
      );
    }
    const existing = await this.db.pasajeroVehiculoCampamento.findUnique({
      where: {
        vehiculoId_inscripcionId: {
          vehiculoId,
          inscripcionId: datos.inscripcionId
        }
      },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "El pasajero no está asignado a este vehículo."
      );
    }
    await this.db.pasajeroVehiculoCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.presenteIda !== undefined
          ? { presenteIda: datos.presenteIda }
          : {}),
        ...(datos.presenteVuelta !== undefined
          ? { presenteVuelta: datos.presenteVuelta }
          : {})
      }
    });
  }

  // --- Cronograma ---

  public async listarCategoriasCronograma(
    campamentoId: string
  ): Promise<CategoriaActividadCampamentoDto[]> {
    const rows = await this.db.categoriaActividadCampamento.findMany({
      where: { campamentoId },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }]
    });
    return rows.map((r) => ({
      id: r.id,
      campamentoId: r.campamentoId,
      nombre: r.nombre,
      color: r.color,
      icono: r.icono,
      orden: r.orden
    }));
  }

  public async crearCategoriaCronograma(
    campamentoId: string,
    datos: CrearCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    const r = await this.db.categoriaActividadCampamento.create({
      data: {
        campamentoId,
        nombre: datos.nombre,
        color: datos.color ?? "#1F5E4B",
        icono: datos.icono ?? null,
        orden: datos.orden ?? 0
      }
    });
    return {
      id: r.id,
      campamentoId: r.campamentoId,
      nombre: r.nombre,
      color: r.color,
      icono: r.icono,
      orden: r.orden
    };
  }

  public async actualizarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string,
    datos: ActualizarCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    const existing = await this.db.categoriaActividadCampamento.findFirst({
      where: { id: categoriaId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la categoría solicitada."
      );
    }
    const r = await this.db.categoriaActividadCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
        ...(datos.color !== undefined ? { color: datos.color } : {}),
        ...(datos.icono !== undefined ? { icono: datos.icono } : {}),
        ...(datos.orden !== undefined ? { orden: datos.orden } : {})
      }
    });
    return {
      id: r.id,
      campamentoId: r.campamentoId,
      nombre: r.nombre,
      color: r.color,
      icono: r.icono,
      orden: r.orden
    };
  }

  public async eliminarCategoriaCronograma(
    campamentoId: string,
    categoriaId: string
  ): Promise<void> {
    await this.db.categoriaActividadCampamento.deleteMany({
      where: { id: categoriaId, campamentoId }
    });
  }

  public async listarActividadesCronograma(
    campamentoId: string,
    fecha?: string
  ): Promise<ActividadCronogramaCampamentoDto[]> {
    const rows = await this.db.actividadCronogramaCampamento.findMany({
      where: {
        campamentoId,
        ...(fecha ? { fecha: isoToDate(fecha) } : {})
      },
      orderBy: [{ fecha: "asc" }, { horaInicio: "asc" }]
    });
    return rows.map(mapActividadDto);
  }

  public async crearActividadCronograma(
    campamentoId: string,
    datos: CrearActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    const row = await this.db.actividadCronogramaCampamento.create({
      data: {
        campamentoId,
        categoriaId: datos.categoriaId ?? null,
        titulo: datos.titulo,
        descripcion: datos.descripcion ?? "",
        lugar: datos.lugar ?? "",
        fecha: isoToDate(datos.fecha),
        horaInicio: datos.horaInicio,
        horaFin: datos.horaFin,
        responsable: datos.responsable ?? null
      }
    });
    return mapActividadDto(row);
  }

  public async actualizarActividadCronograma(
    campamentoId: string,
    actividadId: string,
    datos: ActualizarActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    const existing = await this.db.actividadCronogramaCampamento.findFirst({
      where: { id: actividadId, campamentoId },
      select: { id: true }
    });
    if (!existing) {
      throw new DomainError(
        "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró la actividad solicitada."
      );
    }
    const row = await this.db.actividadCronogramaCampamento.update({
      where: { id: existing.id },
      data: {
        ...(datos.categoriaId !== undefined
          ? { categoriaId: datos.categoriaId }
          : {}),
        ...(datos.titulo !== undefined ? { titulo: datos.titulo } : {}),
        ...(datos.descripcion !== undefined
          ? { descripcion: datos.descripcion }
          : {}),
        ...(datos.lugar !== undefined ? { lugar: datos.lugar } : {}),
        ...(datos.fecha !== undefined ? { fecha: isoToDate(datos.fecha) } : {}),
        ...(datos.horaInicio !== undefined
          ? { horaInicio: datos.horaInicio }
          : {}),
        ...(datos.horaFin !== undefined ? { horaFin: datos.horaFin } : {}),
        ...(datos.responsable !== undefined
          ? { responsable: datos.responsable }
          : {})
      }
    });
    return mapActividadDto(row);
  }

  public async eliminarActividadCronograma(
    campamentoId: string,
    actividadId: string
  ): Promise<void> {
    await this.db.actividadCronogramaCampamento.deleteMany({
      where: { id: actividadId, campamentoId }
    });
  }

  public async actualizarConfigCronograma(
    campamentoId: string,
    datos: ActualizarConfigCronogramaInputDto
  ): Promise<CampamentoDto> {
    const row = await this.db.campamento.update({
      where: { id: campamentoId },
      data: {
        ...(datos.permitirSolapamientoCronograma !== undefined
          ? {
              permitirSolapamientoCronograma:
                datos.permitirSolapamientoCronograma
            }
          : {}),
        ...(datos.hitosCronogramaPorDia !== undefined
          ? {
              hitosCronogramaPorDia: toJsonInput(
                datos.hitosCronogramaPorDia as Record<string, unknown> | null
              )
            }
          : {})
      }
    });
    return mapCampamentoDto(row);
  }

  // --- Mapa interactivo del predio y clonado de estructura (v2.6.0 — Pasada A) ---

  private mapPinMapaDto(
    row: {
      id: string;
      campamentoId: string;
      tipo: string;
      grupoId: string | null;
      titulo: string;
      nota: string | null;
      iconoPersonalizado: string | null;
      colorHex: string | null;
      xPct: Prisma.Decimal;
      yPct: Prisma.Decimal;
      createdAt: Date;
      updatedAt: Date;
      grupo?: {
        id: string;
        nombre: string;
        capacidad: number | null;
        restriccionSexo: string | null;
        color: string | null;
        inscripciones: Array<{
          esCapitan: boolean;
          inscripcion: {
            id: string;
            rol: string;
            persona: { nombre: string; apellido: string };
          };
        }>;
      } | null;
    }
  ): MapaPredioPinDto {
    let habitacion: MapaPredioHabitacionResumenDto | null = null;
    if (row.tipo === "HABITACION" && row.grupo) {
      const integrantes = row.grupo.inscripciones
        .map((rel) => ({
          inscripcionId: rel.inscripcion.id,
          nombre: rel.inscripcion.persona.nombre,
          apellido: rel.inscripcion.persona.apellido,
          rol: rel.inscripcion.rol as RolParticipanteCampamentoDto,
          esEncargado: rel.esCapitan
        }))
        .sort((a, b) => {
          if (a.esEncargado !== b.esEncargado) return a.esEncargado ? -1 : 1;
          return `${a.apellido} ${a.nombre}`.localeCompare(
            `${b.apellido} ${b.nombre}`
          );
        });
      const encargados = integrantes
        .filter((i) => i.esEncargado)
        .map((i) => `${i.apellido} ${i.nombre}`.trim());
      habitacion = {
        id: row.grupo.id,
        nombre: row.grupo.nombre,
        capacidad: row.grupo.capacidad,
        ocupantesCount: integrantes.length,
        restriccionSexo: row.grupo.restriccionSexo,
        color: row.grupo.color,
        encargados,
        integrantes
      };
    }

    return {
      id: row.id,
      campamentoId: row.campamentoId,
      tipo: row.tipo as TipoPinMapaPredioDto,
      grupoId: row.grupoId,
      titulo: row.titulo,
      nota: row.nota,
      iconoPersonalizado: (row.iconoPersonalizado as IconoPinMapaDto | null) ?? null,
      colorHex: row.colorHex ?? null,
      xPct: Number(new Prisma.Decimal(row.xPct).toFixed(2)),
      yPct: Number(new Prisma.Decimal(row.yPct).toFixed(2)),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      habitacion
    };
  }

  public async obtenerMapaPredio(
    campamentoId: string
  ): Promise<MapaPredioPersistido> {
    const camp = await this.db.campamento.findUnique({
      where: { id: campamentoId },
      select: {
        mapaModo: true,
        mapaPredioUrl: true,
        mapaPredioPath: true,
        mapaPredioActualizadoEn: true,
        mapaElementosJson: true,
        mapaConfigJson: true
      }
    });
    if (!camp) {
      throw new DomainError(
        "CAMPAMENTO_NO_ENCONTRADO",
        "No se encontró el campamento solicitado."
      );
    }

    const pines = await this.db.campamentoMapaPin.findMany({
      where: { campamentoId },
      orderBy: [{ createdAt: "asc" }],
      include: {
        grupo: {
          select: {
            id: true,
            nombre: true,
            capacidad: true,
            restriccionSexo: true,
            color: true,
            inscripciones: {
              select: {
                esCapitan: true,
                inscripcion: {
                  select: {
                    id: true,
                    rol: true,
                    persona: {
                      select: { nombre: true, apellido: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    const mapaModo: ModoMapaPredioDto =
      camp.mapaModo === "LIENZO" ? "LIENZO" : "IMAGEN";
    const mapaElementos = Array.isArray(camp.mapaElementosJson)
      ? (camp.mapaElementosJson as unknown as MapElementDto[])
      : [];
    const mapaConfig = asRecord(camp.mapaConfigJson) as MapaConfigDto | null;

    return {
      mapaModo,
      mapaPredioUrl: camp.mapaPredioUrl ?? null,
      mapaPredioPath: camp.mapaPredioPath ?? null,
      mapaPredioActualizadoEn: camp.mapaPredioActualizadoEn
        ? camp.mapaPredioActualizadoEn.toISOString()
        : null,
      mapaElementos,
      mapaConfig,
      pines: pines.map((p) => this.mapPinMapaDto(p))
    };
  }

  public async actualizarMapaLienzo(
    campamentoId: string,
    params: {
      mapaModo?: ModoMapaPredioDto;
      mapaElementos?: MapElementDto[];
      mapaConfig?: MapaConfigDto | null;
    }
  ): Promise<void> {
    await this.db.campamento.update({
      where: { id: campamentoId },
      data: {
        ...(params.mapaModo !== undefined ? { mapaModo: params.mapaModo } : {}),
        ...(params.mapaElementos !== undefined
          ? {
              mapaElementosJson: params.mapaElementos as unknown as Prisma.InputJsonValue
            }
          : {}),
        ...(params.mapaConfig !== undefined
          ? {
              mapaConfigJson: toJsonInput(
                params.mapaConfig as Record<string, unknown> | null
              )
            }
          : {})
      }
    });
  }

  public async actualizarMapaImagen(
    campamentoId: string,
    params: {
      mapaPredioUrl: string | null;
      mapaPredioPath: string | null;
      mapaPredioActualizadoEn: Date | null;
      limpiarPines?: boolean;
    }
  ): Promise<void> {
    await this.db.campamento.update({
      where: { id: campamentoId },
      data: {
        mapaPredioUrl: params.mapaPredioUrl,
        mapaPredioPath: params.mapaPredioPath,
        mapaPredioActualizadoEn: params.mapaPredioActualizadoEn
      }
    });
    if (params.limpiarPines) {
      await this.db.campamentoMapaPin.deleteMany({
        where: { campamentoId }
      });
    }
  }

  public async crearPinMapa(
    campamentoId: string,
    datos: PinMapaPersistidoInput
  ): Promise<MapaPredioPinDto> {
    const row = await this.db.campamentoMapaPin.create({
      data: {
        campamentoId,
        tipo: datos.tipo,
        grupoId: datos.grupoId,
        titulo: datos.titulo,
        nota: datos.nota,
        iconoPersonalizado: datos.iconoPersonalizado,
        colorHex: datos.colorHex,
        xPct: new Prisma.Decimal(datos.xPct.toFixed(2)),
        yPct: new Prisma.Decimal(datos.yPct.toFixed(2))
      },
      include: {
        grupo: {
          select: {
            id: true,
            nombre: true,
            capacidad: true,
            restriccionSexo: true,
            color: true,
            inscripciones: {
              select: {
                esCapitan: true,
                inscripcion: {
                  select: {
                    id: true,
                    rol: true,
                    persona: {
                      select: { nombre: true, apellido: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
    return this.mapPinMapaDto(row);
  }

  public async actualizarPinMapa(
    campamentoId: string,
    pinId: string,
    datos: PinMapaPersistidoInput
  ): Promise<MapaPredioPinDto> {
    const row = await this.db.campamentoMapaPin.update({
      where: { id: pinId },
      data: {
        tipo: datos.tipo,
        grupoId: datos.grupoId,
        titulo: datos.titulo,
        nota: datos.nota,
        iconoPersonalizado: datos.iconoPersonalizado,
        colorHex: datos.colorHex,
        xPct: new Prisma.Decimal(datos.xPct.toFixed(2)),
        yPct: new Prisma.Decimal(datos.yPct.toFixed(2))
      },
      include: {
        grupo: {
          select: {
            id: true,
            nombre: true,
            capacidad: true,
            restriccionSexo: true,
            color: true,
            inscripciones: {
              select: {
                esCapitan: true,
                inscripcion: {
                  select: {
                    id: true,
                    rol: true,
                    persona: {
                      select: { nombre: true, apellido: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
    if (row.campamentoId !== campamentoId) {
      throw new DomainError(
        "PIN_MAPA_NO_ENCONTRADO",
        "No se encontró el pin solicitado en este campamento."
      );
    }
    return this.mapPinMapaDto(row);
  }

  public async eliminarPinMapa(
    campamentoId: string,
    pinId: string
  ): Promise<void> {
    await this.db.campamentoMapaPin.deleteMany({
      where: { id: pinId, campamentoId }
    });
  }

  public async marcarClonadoDesde(
    campamentoId: string,
    origenCampamentoId: string
  ): Promise<void> {
    await this.db.campamento.update({
      where: { id: campamentoId },
      data: { clonadoDesdeCampamentoId: origenCampamentoId }
    });
  }

  public async buscarUsuarioPorEmail(
    email: string
  ): Promise<{ id: string; email: string } | null> {
    return this.db.usuarioRecord.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true }
    });
  }
}
