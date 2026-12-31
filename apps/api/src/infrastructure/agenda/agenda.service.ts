import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  ActualizarCronogramaDto,
  ActualizarEspacioComunDto,
  ActualizarNotaReunionDto,
  ActualizarPeriodoRecesoDto,
  ActualizarReunionAgendaDto,
  CalendarioAgendaResponseDto,
  CrearCronogramaDto,
  CrearEspacioComunDto,
  CrearNotaReunionDto,
  CrearPeriodoRecesoDto,
  CrearReunionAgendaDto,
  CronogramaActividadDto,
  EspacioComunDto,
  EstadoEventoAgendaDto,
  FrecuenciaCronogramaDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  PeriodoRecesoDto,
  ReunionAgendaDto,
  RolSistema,
  SuscribirMinisterioCronogramaDto,
  SuscripcionCronogramaDto,
  TipoEventoAgendaDto,
  VisibilidadAgendaDto
} from "@sami/contracts";
import {
  calcularDuracionDesdeHoras,
  obtenerFechaHoyArgentina,
  resolverEstadoEfectivoReunion,
  sumarMinutosAHora
} from "@sami/domain";
import { PrismaService } from "../prisma/prisma.service";
import { NotificacionesUsuarioService } from "../notifications/bandeja/notificaciones-usuario.service";

interface CronogramaRow {
  id: string;
  iglesia_id: string;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  ministerio_color: string | null;
  titulo: string;
  descripcion: string;
  frecuencia: FrecuenciaCronogramaDto;
  dia_semana: number;
  semana_del_mes: number | null;
  semanas_excluidas: string;
  hora_inicio: string;
  hora_fin?: string | null;
  duracion_minutos: number;
  lugar: string;
  espacio_comun_id: string | null;
  espacio_comun_nombre: string | null;
  lugar_libre: string;
  visibilidad: VisibilidadAgendaDto;
  activo: boolean;
}

interface SuscripcionRow {
  id: string;
  cronograma_id: string;
  ministerio_id: string;
  ministerio_nombre: string;
  ministerio_color: string | null;
  rol_servicio: string;
}

interface ReunionRow {
  id: string;
  iglesia_id: string;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  ministerio_color: string | null;
  cronograma_origen_id: string | null;
  fecha_ocurrencia_original: Date | null;
  tipo: TipoEventoAgendaDto;
  estado: EstadoEventoAgendaDto;
  titulo: string;
  descripcion: string;
  fecha_inicio: Date;
  fecha_fin: Date | null;
  lugar: string;
  espacio_comun_id: string | null;
  espacio_comun_nombre: string | null;
  lugar_libre: string;
  visibilidad: VisibilidadAgendaDto;
  motivo_cambio: string | null;
  saac_event_id: string | null;
  solo_turnos?: boolean;
}

interface NotaRow {
  id: string;
  reunion_id: string;
  autor_usuario_id: string;
  autor_email: string;
  titulo: string;
  contenido: string;
  creado_en: Date;
  actualizado_en: Date;
}

const APP_TIMEZONE =
  process.env["APP_TIMEZONE"]?.trim() || "America/Argentina/Cordoba";

const FMT_FECHA_ZONA = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

const FMT_HORA_ZONA = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false
});

function formatearFechaLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatearFechaEnZona(d: Date): string {
  return FMT_FECHA_ZONA.format(d);
}

function formatearFechaUtcDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatearHoraEnZona(d: Date): string {
  const raw = FMT_HORA_ZONA.format(d);
  // Algunos entornos devuelven "24:00" para medianoche
  return raw.startsWith("24:") ? `00:${raw.slice(3)}` : raw;
}

function parsearFechaIsoSimple(yyyyMmDd: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) {
    throw new BadRequestException({
      statusCode: 400,
      message: "Usá formato de fecha válido AAAA-MM-DD."
    });
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function parsearFechaHora(raw: string): Date {
  const limpio = raw.trim();
  // Si viene desde un input datetime-local sin zona horaria (ej. 2026-12-15T20:00),
  // interpretarlo en hora de Argentina (-03:00) y no en UTC del servidor.
  const sinZona = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(limpio);
  const d = new Date(sinZona ? `${limpio}-03:00` : limpio);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException({
      statusCode: 400,
      message: "La fecha y horario ingresados no son válidos."
    });
  }
  return d;
}

function parsearSemanasExcluidas(raw?: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
}

function serializarSemanasExcluidas(arr?: number[]): string {
  if (!arr || arr.length === 0) return "";
  return Array.from(new Set(arr.filter((n) => n >= 1 && n <= 5)))
    .sort((a, b) => a - b)
    .join(",");
}

function horaAMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function minutosAHora(min: number): string {
  const norm = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function coincideFechaConCronograma(
  fecha: Date,
  cron: Pick<
    CronogramaActividadDto,
    "diaSemana" | "frecuencia" | "semanaDelMes" | "semanasExcluidas"
  >
): boolean {
  if (fecha.getDay() !== cron.diaSemana) {
    return false;
  }
  const diaMes = fecha.getDate();
  const ordinal = Math.floor((diaMes - 1) / 7) + 1;
  const diasEnMes = new Date(
    fecha.getFullYear(),
    fecha.getMonth() + 1,
    0
  ).getDate();
  const esUltima = diaMes + 7 > diasEnMes;

  const excluidas = cron.semanasExcluidas ?? [];
  if (excluidas.includes(ordinal) || (esUltima && excluidas.includes(5))) {
    return false;
  }

  if (cron.frecuencia === "SEMANAL") {
    return true;
  }
  if (cron.semanaDelMes === 5) {
    return esUltima;
  }
  return cron.semanaDelMes === ordinal;
}

@Injectable()
export class AgendaService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(NotificacionesUsuarioService)
    private readonly notificacionesUsuarioService?: NotificacionesUsuarioService
  ) {}

  public async obtenerCalendario(params: {
    iglesiaId: string;
    desde?: string;
    hasta?: string;
    ministerioId?: string;
    ministeriosVisiblesIds?: string[] | null;
  }): Promise<CalendarioAgendaResponseDto> {
    const hoyAr = obtenerFechaHoyArgentina();
    const desdeDate = params.desde
      ? parsearFechaIsoSimple(params.desde)
      : new Date(hoyAr.anio, hoyAr.mesIndice, 1);
    const hastaDate = params.hasta
      ? parsearFechaIsoSimple(params.hasta)
      : new Date(hoyAr.anio, hoyAr.mesIndice + 1, 0);

    const desdeStr = formatearFechaLocal(desdeDate);
    const hastaStr = formatearFechaLocal(hastaDate);

    // Ampliar el rango SQL en +-1 día para cubrir husos horarios al buscar reuniones
    const rangoInicioSql = new Date(
      desdeDate.getFullYear(),
      desdeDate.getMonth(),
      desdeDate.getDate() - 1,
      0,
      0,
      0
    );
    const rangoFinSql = new Date(
      hastaDate.getFullYear(),
      hastaDate.getMonth(),
      hastaDate.getDate() + 1,
      23,
      59,
      59
    );

    const cronogramaRows = await this.prisma.$queryRaw<CronogramaRow[]>`
      SELECT
        c.id,
        c.iglesia_id,
        c.ministerio_id,
        m.nombre AS ministerio_nombre,
        m.color_acento AS ministerio_color,
        c.titulo,
        c.descripcion,
        c.frecuencia,
        c.dia_semana,
        c.semana_del_mes,
        c.semanas_excluidas,
        c.hora_inicio,
        c.hora_fin,
        c.duracion_minutos,
        c.lugar,
        c.espacio_comun_id,
        ec.nombre AS espacio_comun_nombre,
        c.lugar_libre,
        c.visibilidad,
        c.activo
      FROM cronogramas_actividad c
      LEFT JOIN ministerios m ON m.id = c.ministerio_id
      LEFT JOIN espacios_comunes ec ON ec.id = c.espacio_comun_id
      WHERE c.iglesia_id = ${params.iglesiaId}
        AND c.activo = true
      ORDER BY c.ministerio_id IS NOT NULL, c.dia_semana ASC, c.hora_inicio ASC
    `;

    const suscripcionRows = await this.prisma.$queryRaw<SuscripcionRow[]>`
      SELECT
        s.id,
        s.cronograma_id,
        s.ministerio_id,
        m.nombre AS ministerio_nombre,
        m.color_acento AS ministerio_color,
        s.rol_servicio
      FROM suscripciones_ministerio_cronograma s
      INNER JOIN cronogramas_actividad c ON c.id = s.cronograma_id
      INNER JOIN ministerios m ON m.id = s.ministerio_id
      WHERE c.iglesia_id = ${params.iglesiaId}
        AND c.activo = true
      ORDER BY m.nombre ASC
    `;

    const suscripcionesPorCron = new Map<string, SuscripcionCronogramaDto[]>();
    for (const s of suscripcionRows) {
      const lista = suscripcionesPorCron.get(s.cronograma_id) ?? [];
      lista.push({
        id: s.id,
        cronogramaId: s.cronograma_id,
        ministerioId: s.ministerio_id,
        ministerioNombre: s.ministerio_nombre,
        ministerioColor: s.ministerio_color ?? "#005A70",
        rolServicio: s.rol_servicio
      });
      suscripcionesPorCron.set(s.cronograma_id, lista);
    }

    const visiblesSet = params.ministeriosVisiblesIds
      ? new Set(params.ministeriosVisiblesIds)
      : null;
    const esVisiblePorPrivacidad = (
      vis: VisibilidadAgendaDto | undefined,
      itemMinId: string | null
    ): boolean => {
      if (vis !== "SOLO_MINISTERIO") return true;
      if (!itemMinId) return true;
      if (visiblesSet === null) return true;
      return visiblesSet.has(itemMinId);
    };

    const todosCronogramas: CronogramaActividadDto[] = cronogramaRows
      .filter((c) => esVisiblePorPrivacidad(c.visibilidad, c.ministerio_id))
      .map((c) => ({
        id: c.id,
        ministerioId: c.ministerio_id,
        ministerioNombre: c.ministerio_nombre,
        ministerioColor: c.ministerio_color ?? "#005A70",
        titulo: c.titulo,
        descripcion: c.descripcion,
        frecuencia: c.frecuencia,
        diaSemana: c.dia_semana,
        semanaDelMes: c.semana_del_mes,
        semanasExcluidas: parsearSemanasExcluidas(c.semanas_excluidas),
        horaInicio: c.hora_inicio,
        horaFin:
          c.hora_fin ?? sumarMinutosAHora(c.hora_inicio, c.duracion_minutos),
        duracionMinutos: c.duracion_minutos,
        lugar: c.espacio_comun_nombre || c.lugar_libre || c.lugar,
        espacioComunId: c.espacio_comun_id,
        espacioComunNombre: c.espacio_comun_nombre,
        lugarLibre: c.lugar_libre || "",
        visibilidad: c.visibilidad ?? "PUBLICO_CONGREGACION",
        activo: c.activo,
        suscripciones: suscripcionesPorCron.get(c.id) ?? []
      }));

    const cronogramasGenerales = todosCronogramas.filter(
      (c) => c.ministerioId === null
    );

    const reunionRows = await this.prisma.$queryRaw<ReunionRow[]>`
      SELECT
        r.id,
        r.iglesia_id,
        r.ministerio_id,
        m.nombre AS ministerio_nombre,
        m.color_acento AS ministerio_color,
        r.cronograma_origen_id,
        r.fecha_ocurrencia_original,
        r.tipo,
        r.estado,
        r.titulo,
        r.descripcion,
        r.fecha_inicio,
        r.fecha_fin,
        r.lugar,
        r.espacio_comun_id,
        ec.nombre AS espacio_comun_nombre,
        r.lugar_libre,
        r.visibilidad,
        r.motivo_cambio,
        r.saac_event_id,
        r.solo_turnos
      FROM reuniones_agenda r
      LEFT JOIN ministerios m ON m.id = r.ministerio_id
      LEFT JOIN espacios_comunes ec ON ec.id = r.espacio_comun_id
      WHERE r.iglesia_id = ${params.iglesiaId}
        AND (
          (r.fecha_inicio >= ${rangoInicioSql} AND r.fecha_inicio <= ${rangoFinSql})
          OR (r.fecha_fin IS NOT NULL AND r.fecha_fin >= ${rangoInicioSql} AND r.fecha_inicio <= ${rangoFinSql})
          OR (r.fecha_ocurrencia_original >= ${desdeDate}::date AND r.fecha_ocurrencia_original <= ${hastaDate}::date)
        )
      ORDER BY r.fecha_inicio ASC
    `;

    const reunionIds = reunionRows.map((r) => r.id);
    const notasPorReunion = new Map<string, NotaReunionDto[]>();
    if (reunionIds.length > 0) {
      const notaRows = await this.prisma.$queryRaw<NotaRow[]>`
        SELECT
          id,
          reunion_id,
          autor_usuario_id,
          autor_email,
          titulo,
          contenido,
          creado_en,
          actualizado_en
        FROM notas_reunion
        WHERE reunion_id = ANY(${reunionIds}::text[])
        ORDER BY creado_en DESC
      `;
      for (const n of notaRows) {
        const lista = notasPorReunion.get(n.reunion_id) ?? [];
        lista.push({
          id: n.id,
          reunionId: n.reunion_id,
          autorUsuarioId: n.autor_usuario_id,
          autorEmail: n.autor_email,
          titulo: n.titulo,
          contenido: n.contenido,
          creadoEn: n.creado_en.toISOString(),
          actualizadoEn: n.actualizado_en.toISOString()
        });
        notasPorReunion.set(n.reunion_id, lista);
      }
    }

    const ahora = new Date();
    const todasReuniones: Array<ReunionAgendaDto & { soloTurnos?: boolean }> =
      reunionRows
      .filter((r) => esVisiblePorPrivacidad(r.visibilidad, r.ministerio_id))
      .map((r) => {
        const eff = resolverEstadoEfectivoReunion({
          estadoPersistido: r.estado,
          fechaHoraInicio: r.fecha_inicio,
          fechaHoraFin: r.fecha_fin,
          ahora
        });
        return {
          id: r.id,
          ministerioId: r.ministerio_id,
          ministerioNombre: r.ministerio_nombre,
          ministerioColor: r.ministerio_color ?? "#005A70",
          cronogramaOrigenId: r.cronograma_origen_id,
          fechaOcurrenciaOriginal: r.fecha_ocurrencia_original
            ? formatearFechaUtcDate(r.fecha_ocurrencia_original)
            : null,
          tipo: r.tipo,
          estado: r.estado,
          estadoEfectivo: eff.estadoEfectivo,
          autoFinalizada: eff.autoFinalizada,
          enCurso: eff.enCurso,
          titulo: r.titulo,
          descripcion: r.descripcion,
          fechaInicio: r.fecha_inicio.toISOString(),
          fechaFin: r.fecha_fin ? r.fecha_fin.toISOString() : null,
          fechaHoraFin: eff.fechaHoraFinEfectiva.toISOString(),
          lugar: r.espacio_comun_nombre || r.lugar_libre || r.lugar,
          espacioComunId: r.espacio_comun_id,
          espacioComunNombre: r.espacio_comun_nombre,
          lugarLibre: r.lugar_libre || "",
          visibilidad: r.visibilidad ?? "PUBLICO_CONGREGACION",
          motivoCambio: r.motivo_cambio,
          saacEventId: r.saac_event_id ?? null,
          soloTurnos: Boolean(r.solo_turnos),
          notas: notasPorReunion.get(r.id) ?? []
        };
      });

    // Índices de excepciones, suspensiones globales y ocurrencias materializadas solo para turnos
    const suspensionesGlobales = todasReuniones.filter(
      (r) => r.tipo === "SUSPENSION_GLOBAL" && r.estado !== "CANCELADA"
    );
    const excepcionesPorClave = new Map<string, ReunionAgendaDto>();
    const materializadasSoloTurnosPorClave = new Map<string, ReunionAgendaDto>();
    for (const r of todasReuniones) {
      if (r.cronogramaOrigenId && r.fechaOcurrenciaOriginal) {
        const clave = `${r.cronogramaOrigenId}:${r.fechaOcurrenciaOriginal}`;
        if (r.soloTurnos) {
          materializadasSoloTurnosPorClave.set(clave, r);
        } else if (r.estado !== "CANCELADA") {
          excepcionesPorClave.set(clave, r);
        }
      }
    }

    // Filtrar qué cronogramas y reuniones corresponden al alcance solicitado
    const minFiltro = params.ministerioId?.trim() || null;
    const cronogramasDelAlcance = minFiltro
      ? todosCronogramas.filter((c) => c.ministerioId === minFiltro)
      : todosCronogramas;

    const suscripcionesDelMinisterio = minFiltro
      ? cronogramasGenerales
          .map((cg) => ({
            cronograma: cg,
            suscripcion: cg.suscripciones.find(
              (s) => s.ministerioId === minFiltro
            )
          }))
          .filter(
            (x): x is {
              cronograma: CronogramaActividadDto;
              suscripcion: SuscripcionCronogramaDto;
            } => Boolean(x.suscripcion)
          )
      : [];

    const reunionesDelAlcance = minFiltro
      ? todasReuniones.filter(
          (r) =>
            !r.soloTurnos &&
            (r.ministerioId === minFiltro || r.tipo === "SUSPENSION_GLOBAL")
        )
      : todasReuniones.filter((r) => !r.soloTurnos);

    const [espaciosComunes, periodosReceso] = await Promise.all([
      this.listarEspaciosComunes(params.iglesiaId),
      this.listarPeriodosReceso(params.iglesiaId)
    ]);

    const estaEnReceso = (
      fechaStr: string,
      ministerioIdItem: string | null
    ): boolean =>
      periodosReceso.some((pr) => {
        if (fechaStr < pr.fechaInicio || fechaStr > pr.fechaFin) return false;
        if (pr.ministerioId === null && pr.celulaId === null) return true;
        return Boolean(ministerioIdItem && pr.ministerioId === ministerioIdItem);
      });

    // Expandir cronogramas día a día en el rango [desdeDate..hastaDate]
    const ocurrencias: OcurrenciaCalendarioDto[] = [];
    const cursor = new Date(
      desdeDate.getFullYear(),
      desdeDate.getMonth(),
      desdeDate.getDate()
    );

    const buscarSuspensionGlobalEnFecha = (
      fechaStr: string
    ): ReunionAgendaDto | undefined =>
      suspensionesGlobales.find((sg) => {
        const ini = formatearFechaEnZona(new Date(sg.fechaInicio));
        const fin = sg.fechaFin
          ? formatearFechaEnZona(new Date(sg.fechaFin))
          : ini;
        return fechaStr >= ini && fechaStr <= fin;
      });

    while (cursor <= hastaDate) {
      const fechaStr = formatearFechaLocal(cursor);
      const suspGlobal = buscarSuspensionGlobalEnFecha(fechaStr);

      // 1. Cronogramas propios del alcance
      for (const cron of cronogramasDelAlcance) {
        if (!coincideFechaConCronograma(cursor, cron)) continue;
        if (estaEnReceso(fechaStr, cron.ministerioId)) continue;

        const exc = excepcionesPorClave.get(`${cron.id}:${fechaStr}`);
        // Si fue reprogramada a otro día/hora, no duplicar en la fecha original
        if (exc && exc.tipo === "REPROGRAMACION") {
          continue;
        }

        const esGeneral = cron.ministerioId === null;
        const suspIndividual = exc && exc.tipo === "SUSPENSION" ? exc : null;
        const suspendidaPorGlobal = !esGeneral && Boolean(suspGlobal);
        const suspendido = Boolean(suspIndividual) || suspendidaPorGlobal;

        const horaFinCron =
          cron.horaFin ?? sumarMinutosAHora(cron.horaInicio, cron.duracionMinutos);
        const effCron = resolverEstadoEfectivoReunion({
          estadoPersistido: suspendido ? "CANCELADA" : "PROGRAMADA",
          fechaHoraInicio: parsearFechaHora(`${fechaStr}T${cron.horaInicio}`),
          fechaHoraFin: parsearFechaHora(`${fechaStr}T${horaFinCron}`),
          duracionDefaultMinutos: cron.duracionMinutos || 120,
          ahora
        });

        ocurrencias.push({
          clave: `cron:${cron.id}:${fechaStr}`,
          origen: "CRONOGRAMA",
          fecha: fechaStr,
          horaInicio: cron.horaInicio,
          horaFin: horaFinCron,
          fechaHoraFin: effCron.fechaHoraFinEfectiva.toISOString(),
          titulo: cron.titulo,
          descripcion: cron.descripcion,
          lugar: cron.lugar,
          tipo: esGeneral ? "REUNION_GENERAL" : "ACTIVIDAD_REGULAR",
          estado: suspendido ? "SUSPENDIDA" : "PROGRAMADA",
          estadoEfectivo: effCron.estadoEfectivo,
          autoFinalizada: effCron.autoFinalizada,
          enCurso: effCron.enCurso,
          suspendido,
          motivoEstado: suspIndividual
            ? suspIndividual.motivoCambio || suspIndividual.titulo
            : suspendidaPorGlobal && suspGlobal
              ? suspGlobal.motivoCambio || suspGlobal.titulo
              : null,
          ministerioId: cron.ministerioId,
          ministerioNombre: cron.ministerioNombre,
          colorAcento: cron.ministerioColor,
          espacioComunId: cron.espacioComunId,
          espacioComunNombre: cron.espacioComunNombre,
          lugarLibre: cron.lugarLibre,
          visibilidad: cron.visibilidad,
          cronogramaId: cron.id,
          reunionId:
            suspIndividual?.id ??
            materializadasSoloTurnosPorClave.get(`${cron.id}:${fechaStr}`)?.id ??
            null,
          rolServicio: null,
          cantidadNotas: suspIndividual?.notas.length ?? 0,
          ministeriosSuscriptos: cron.suscripciones.map((s) => ({
            ministerioId: s.ministerioId,
            nombre: s.ministerioNombre,
            color: s.ministerioColor,
            rolServicio: s.rolServicio
          }))
        });
      }

      // 2. Si estamos dentro de un Ministerio, proyectar sus servicios generales suscriptos
      for (const { cronograma, suscripcion } of suscripcionesDelMinisterio) {
        if (!coincideFechaConCronograma(cursor, cronograma)) continue;
        if (estaEnReceso(fechaStr, suscripcion.ministerioId)) continue;

        const exc = excepcionesPorClave.get(`${cronograma.id}:${fechaStr}`);
        if (exc && exc.tipo === "REPROGRAMACION") continue;
        const suspIndividual = exc && exc.tipo === "SUSPENSION" ? exc : null;

        const horaFinSub =
          cronograma.horaFin ??
          sumarMinutosAHora(cronograma.horaInicio, cronograma.duracionMinutos);
        const effSub = resolverEstadoEfectivoReunion({
          estadoPersistido: suspIndividual ? "CANCELADA" : "PROGRAMADA",
          fechaHoraInicio: parsearFechaHora(`${fechaStr}T${cronograma.horaInicio}`),
          fechaHoraFin: parsearFechaHora(`${fechaStr}T${horaFinSub}`),
          duracionDefaultMinutos: cronograma.duracionMinutos || 120,
          ahora
        });

        ocurrencias.push({
          clave: `sub:${cronograma.id}:${fechaStr}`,
          origen: "SUSCRIPCION_GENERAL",
          fecha: fechaStr,
          horaInicio: cronograma.horaInicio,
          horaFin: horaFinSub,
          fechaHoraFin: effSub.fechaHoraFinEfectiva.toISOString(),
          titulo: cronograma.titulo,
          descripcion: cronograma.descripcion,
          lugar: cronograma.lugar,
          tipo: "SERVICIO_SUSCRIPTO",
          estado: suspIndividual ? "SUSPENDIDA" : "PROGRAMADA",
          estadoEfectivo: effSub.estadoEfectivo,
          autoFinalizada: effSub.autoFinalizada,
          enCurso: effSub.enCurso,
          suspendido: Boolean(suspIndividual),
          motivoEstado: suspIndividual
            ? suspIndividual.motivoCambio || suspIndividual.titulo
            : null,
          ministerioId: suscripcion.ministerioId,
          ministerioNombre: suscripcion.ministerioNombre,
          colorAcento: suscripcion.ministerioColor,
          cronogramaId: cronograma.id,
          reunionId: null,
          rolServicio: suscripcion.rolServicio || "Servicio en reunión general",
          cantidadNotas: 0,
          ministeriosSuscriptos: []
        });
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    // 3. Eventos concretos (Reuniones de Equipo, Especiales, Reprogramaciones y Suspensiones Globales)
    for (const r of reunionesDelAlcance) {
      // Las suspensiones individuales vinculadas a cronograma ya se proyectaron sobre su ocurrencia
      if (r.tipo === "SUSPENSION" && r.cronogramaOrigenId) {
        continue;
      }
      const fechaIni = new Date(r.fechaInicio);
      const fechaIniStr = formatearFechaEnZona(fechaIni);
      const horaIniStr = formatearHoraEnZona(fechaIni);
      const fechaFinObj = r.fechaFin ? new Date(r.fechaFin) : null;
      const fechaFinStr =
        fechaFinObj && !Number.isNaN(fechaFinObj.getTime())
          ? formatearFechaEnZona(fechaFinObj)
          : fechaIniStr;
      const horaFinStr =
        fechaFinObj && !Number.isNaN(fechaFinObj.getTime())
          ? formatearHoraEnZona(fechaFinObj)
          : null;

      if (fechaFinStr > fechaIniStr) {
        const inicioLoop = parsearFechaIsoSimple(fechaIniStr);
        const finLoop = parsearFechaIsoSimple(fechaFinStr);
        const diasTotales = Math.min(
          60,
          Math.max(
            1,
            Math.round(
              (finLoop.getTime() - inicioLoop.getTime()) / (24 * 60 * 60 * 1000)
            ) + 1
          )
        );
        const cursorEvt = new Date(inicioLoop);
        for (let idx = 0; idx < diasTotales; idx++) {
          const diaStr = formatearFechaLocal(cursorEvt);
          if (diaStr >= desdeStr && diaStr <= hastaStr) {
            ocurrencias.push({
              clave: `evt:${r.id}:${diaStr}`,
              origen: "EVENTO",
              fecha: diaStr,
              horaInicio: idx === 0 ? horaIniStr : "00:00",
              fechaFin: r.fechaFin,
              horaFin: idx === diasTotales - 1 ? horaFinStr : null,
              saacEventId: r.saacEventId ?? null,
              esMultidia: true,
              diaIndice: idx + 1,
              totalDias: diasTotales,
              titulo: r.titulo,
              descripcion: r.descripcion,
              lugar: r.lugar,
              tipo: r.tipo,
              estado: r.estado,
              estadoEfectivo: r.estadoEfectivo,
              autoFinalizada: r.autoFinalizada,
              enCurso: r.enCurso,
              fechaHoraFin: r.fechaHoraFin,
              suspendido:
                r.estado === "CANCELADA" ||
                r.tipo === "SUSPENSION" ||
                r.tipo === "SUSPENSION_GLOBAL",
              motivoEstado: r.motivoCambio,
              ministerioId: r.ministerioId,
              ministerioNombre: r.ministerioNombre,
              colorAcento: r.ministerioColor,
              espacioComunId: r.espacioComunId,
              espacioComunNombre: r.espacioComunNombre,
              lugarLibre: r.lugarLibre,
              visibilidad: r.visibilidad,
              cronogramaId: r.cronogramaOrigenId,
              reunionId: r.id,
              rolServicio: null,
              cantidadNotas: r.notas.length,
              ministeriosSuscriptos: []
            });
          }
          cursorEvt.setDate(cursorEvt.getDate() + 1);
        }
        continue;
      }

      if (fechaIniStr < desdeStr || fechaIniStr > hastaStr) {
        continue;
      }

      ocurrencias.push({
        clave: `evt:${r.id}`,
        origen: "EVENTO",
        fecha: fechaIniStr,
        horaInicio: horaIniStr,
        fechaFin: r.fechaFin,
        horaFin: horaFinStr,
        saacEventId: r.saacEventId ?? null,
        titulo: r.titulo,
        descripcion: r.descripcion,
        lugar: r.lugar,
        tipo: r.tipo,
        estado: r.estado,
        estadoEfectivo: r.estadoEfectivo,
        autoFinalizada: r.autoFinalizada,
        enCurso: r.enCurso,
        fechaHoraFin: r.fechaHoraFin,
        suspendido:
          r.estado === "CANCELADA" ||
          r.tipo === "SUSPENSION" ||
          r.tipo === "SUSPENSION_GLOBAL",
        motivoEstado: r.motivoCambio,
        ministerioId: r.ministerioId,
        ministerioNombre: r.ministerioNombre,
        colorAcento: r.ministerioColor,
        espacioComunId: r.espacioComunId,
        espacioComunNombre: r.espacioComunNombre,
        lugarLibre: r.lugarLibre,
        visibilidad: r.visibilidad,
        cronogramaId: r.cronogramaOrigenId,
        reunionId: r.id,
        rolServicio: null,
        cantidadNotas: r.notas.length,
        ministeriosSuscriptos: []
      });
    }

    ocurrencias.sort((a, b) =>
      `${a.fecha} ${a.horaInicio}`.localeCompare(`${b.fecha} ${b.horaInicio}`)
    );

    const recesosVisibles =
      visiblesSet === null
        ? periodosReceso
        : periodosReceso.filter(
            (pr) => pr.ministerioId !== null && visiblesSet.has(pr.ministerioId)
          );

    return {
      desde: desdeStr,
      hasta: hastaStr,
      ocurrencias,
      cronogramas: cronogramasDelAlcance,
      cronogramasGenerales,
      reuniones: reunionesDelAlcance,
      espaciosComunes,
      periodosReceso: recesosVisibles
    };
  }

  public async crearCronograma(params: {
    iglesiaId: string;
    actorId: string;
    actorRol: RolSistema;
    datos: CrearCronogramaDto;
  }): Promise<{ id: string; mensaje: string }> {
    const ministerioId = params.datos.ministerioId ?? null;
    if (!ministerioId && params.actorRol !== RolSistema.ADMIN_PASTOR) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede crear reuniones generales de toda la iglesia."
      });
    }

    const id = randomUUID();
    const semanaDelMes =
      params.datos.frecuencia === "MENSUAL_ORDINAL"
        ? (params.datos.semanaDelMes ?? 1)
        : null;
    const semanasExcluidasStr = serializarSemanasExcluidas(
      params.datos.semanasExcluidas
    );
    const espacioComunId = params.datos.espacioComunId?.trim() || null;
    const lugarLibre = espacioComunId
      ? ""
      : (params.datos.lugarLibre ?? params.datos.lugar ?? "").trim();

    const duracionCalculada = params.datos.horaFin
      ? calcularDuracionDesdeHoras(params.datos.horaInicio, params.datos.horaFin)
      : null;
    const duracionFinal = duracionCalculada ?? params.datos.duracionMinutos ?? 90;
    const horaFinFinal =
      params.datos.horaFin ??
      sumarMinutosAHora(params.datos.horaInicio, duracionFinal);

    await this.validarSuperposicionCronograma({
      iglesiaId: params.iglesiaId,
      espacioComunId,
      diaSemana: params.datos.diaSemana,
      frecuencia: params.datos.frecuencia,
      semanaDelMes,
      semanasExcluidas: params.datos.semanasExcluidas ?? [],
      horaInicio: params.datos.horaInicio,
      duracionMinutos: duracionFinal
    });

    await this.prisma.$executeRaw`
      INSERT INTO cronogramas_actividad (
        id, iglesia_id, ministerio_id, titulo, descripcion, frecuencia,
        dia_semana, semana_del_mes, semanas_excluidas, hora_inicio, hora_fin,
        duracion_minutos, lugar, espacio_comun_id, lugar_libre,
        visibilidad, activo, creado_por_id, creado_en, actualizado_en
      ) VALUES (
        ${id},
        ${params.iglesiaId},
        ${ministerioId},
        ${params.datos.titulo},
        ${params.datos.descripcion ?? ""},
        ${params.datos.frecuencia}::"FrecuenciaCronogramaDb",
        ${params.datos.diaSemana},
        ${semanaDelMes},
        ${semanasExcluidasStr},
        ${params.datos.horaInicio},
        ${horaFinFinal},
        ${duracionFinal},
        ${lugarLibre || params.datos.lugar || ""},
        ${espacioComunId},
        ${lugarLibre},
        ${params.datos.visibilidad ?? "PUBLICO_CONGREGACION"}::"VisibilidadAgendaDb",
        true,
        ${params.actorId},
        NOW(),
        NOW()
      )
    `;

    return {
      id,
      mensaje: `Horario fijo "${params.datos.titulo}" guardado correctamente.`
    };
  }

  public async actualizarCronograma(params: {
    id: string;
    iglesiaId: string;
    actorRol: RolSistema;
    datos: ActualizarCronogramaDto;
  }): Promise<{ id: string; mensaje: string }> {
    const existentes = await this.prisma.$queryRaw<
      Array<{
        id: string;
        ministerio_id: string | null;
        titulo: string;
        descripcion: string;
        frecuencia: FrecuenciaCronogramaDto;
        dia_semana: number;
        semana_del_mes: number | null;
        semanas_excluidas: string;
        hora_inicio: string;
        hora_fin?: string | null;
        duracion_minutos: number;
        lugar: string;
        espacio_comun_id: string | null;
        lugar_libre: string;
        visibilidad: VisibilidadAgendaDto;
        activo: boolean;
      }>
    >`
      SELECT id, ministerio_id, titulo, descripcion, frecuencia, dia_semana,
             semana_del_mes, semanas_excluidas, hora_inicio, hora_fin, duracion_minutos,
             lugar, espacio_comun_id, lugar_libre, visibilidad, activo
      FROM cronogramas_actividad
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = existentes[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos el horario fijo solicitado."
      });
    }
    if (!actual.ministerio_id && params.actorRol !== RolSistema.ADMIN_PASTOR) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede modificar reuniones generales de la iglesia."
      });
    }

    const nextFrec = params.datos.frecuencia ?? actual.frecuencia;
    const nextSemana =
      nextFrec === "MENSUAL_ORDINAL"
        ? (params.datos.semanaDelMes ?? actual.semana_del_mes ?? 1)
        : null;
    const nextSemanasExcluidas =
      params.datos.semanasExcluidas !== undefined
        ? params.datos.semanasExcluidas
        : parsearSemanasExcluidas(actual.semanas_excluidas);
    const nextEspacioComunId =
      params.datos.espacioComunId !== undefined
        ? params.datos.espacioComunId?.trim() || null
        : actual.espacio_comun_id;
    const nextLugarLibre = nextEspacioComunId
      ? ""
      : (params.datos.lugarLibre ?? params.datos.lugar ?? actual.lugar_libre).trim();

    const nextHoraInicio = params.datos.horaInicio ?? actual.hora_inicio;
    const nextHoraFin =
      params.datos.horaFin !== undefined
        ? params.datos.horaFin
        : actual.hora_fin ?? null;
    const nextDuracion = nextHoraFin
      ? (calcularDuracionDesdeHoras(nextHoraInicio, nextHoraFin) ??
        params.datos.duracionMinutos ??
        actual.duracion_minutos)
      : (params.datos.duracionMinutos ?? actual.duracion_minutos);
    const nextHoraFinPersist =
      nextHoraFin ?? sumarMinutosAHora(nextHoraInicio, nextDuracion);

    if (params.datos.activo !== false) {
      await this.validarSuperposicionCronograma({
        iglesiaId: params.iglesiaId,
        excludeCronogramaId: params.id,
        espacioComunId: nextEspacioComunId,
        diaSemana: params.datos.diaSemana ?? actual.dia_semana,
        frecuencia: nextFrec,
        semanaDelMes: nextSemana,
        semanasExcluidas: nextSemanasExcluidas,
        horaInicio: nextHoraInicio,
        duracionMinutos: nextDuracion
      });
    }

    await this.prisma.$executeRaw`
      UPDATE cronogramas_actividad
      SET
        titulo = ${params.datos.titulo ?? actual.titulo},
        descripcion = ${params.datos.descripcion ?? actual.descripcion},
        frecuencia = ${nextFrec}::"FrecuenciaCronogramaDb",
        dia_semana = ${params.datos.diaSemana ?? actual.dia_semana},
        semana_del_mes = ${nextSemana},
        semanas_excluidas = ${serializarSemanasExcluidas(nextSemanasExcluidas)},
        hora_inicio = ${nextHoraInicio},
        hora_fin = ${nextHoraFinPersist},
        duracion_minutos = ${nextDuracion},
        lugar = ${nextLugarLibre || params.datos.lugar || actual.lugar},
        espacio_comun_id = ${nextEspacioComunId},
        lugar_libre = ${nextLugarLibre},
        visibilidad = ${params.datos.visibilidad ?? actual.visibilidad}::"VisibilidadAgendaDb",
        activo = ${params.datos.activo ?? actual.activo},
        actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;

    return {
      id: params.id,
      mensaje: "Horario fijo actualizado correctamente."
    };
  }

  public async eliminarCronograma(params: {
    id: string;
    iglesiaId: string;
    actorRol: RolSistema;
  }): Promise<{ mensaje: string }> {
    const existentes = await this.prisma.$queryRaw<
      Array<{ id: string; ministerio_id: string | null }>
    >`
      SELECT id, ministerio_id FROM cronogramas_actividad
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = existentes[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos el horario fijo solicitado."
      });
    }
    if (!actual.ministerio_id && params.actorRol !== RolSistema.ADMIN_PASTOR) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede quitar reuniones generales de la iglesia."
      });
    }

    await this.prisma.$executeRaw`
      UPDATE cronogramas_actividad
      SET activo = false, actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;

    return { mensaje: "Horario fijo quitado del cronograma." };
  }

  public async suscribirMinisterio(params: {
    cronogramaId: string;
    iglesiaId: string;
    actorId: string;
    datos: SuscribirMinisterioCronogramaDto;
  }): Promise<{ id: string; mensaje: string }> {
    const crons = await this.prisma.$queryRaw<
      Array<{ id: string; ministerio_id: string | null; titulo: string }>
    >`
      SELECT id, ministerio_id, titulo FROM cronogramas_actividad
      WHERE id = ${params.cronogramaId} AND iglesia_id = ${params.iglesiaId} AND activo = true
      LIMIT 1
    `;
    const cron = crons[0];
    if (!cron) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos la reunión general indicada."
      });
    }
    if (cron.ministerio_id !== null) {
      throw new BadRequestException({
        statusCode: 400,
        message:
          "Solo es posible suscribir ministerios a reuniones generales de la iglesia."
      });
    }

    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO suscripciones_ministerio_cronograma (
        id, cronograma_id, ministerio_id, rol_servicio, creado_por_id, creado_en
      ) VALUES (
        ${id},
        ${params.cronogramaId},
        ${params.datos.ministerioId},
        ${params.datos.rolServicio ?? ""},
        ${params.actorId},
        NOW()
      )
      ON CONFLICT (cronograma_id, ministerio_id)
      DO UPDATE SET rol_servicio = EXCLUDED.rol_servicio
    `;

    return {
      id,
      mensaje: `Ministerio suscripto correctamente a "${cron.titulo}".`
    };
  }

  public async desuscribirMinisterio(params: {
    cronogramaId: string;
    ministerioId: string;
    iglesiaId: string;
  }): Promise<{ mensaje: string }> {
    await this.prisma.$executeRaw`
      DELETE FROM suscripciones_ministerio_cronograma s
      USING cronogramas_actividad c
      WHERE s.cronograma_id = c.id
        AND s.cronograma_id = ${params.cronogramaId}
        AND s.ministerio_id = ${params.ministerioId}
        AND c.iglesia_id = ${params.iglesiaId}
    `;
    return { mensaje: "Se quitó la suscripción del ministerio a este servicio." };
  }

  public async crearReunion(params: {
    iglesiaId: string;
    actorId: string;
    actorRol: RolSistema;
    datos: CrearReunionAgendaDto;
  }): Promise<{ id: string; mensaje: string }> {
    if (
      params.datos.tipo === "SUSPENSION_GLOBAL" &&
      params.actorRol !== RolSistema.ADMIN_PASTOR
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede suspender actividades para toda la iglesia."
      });
    }

    const fechaInicio = parsearFechaHora(params.datos.fechaInicio);
    const finRaw = params.datos.fechaFin ?? params.datos.fechaHoraFin;
    const fechaFin = finRaw ? parsearFechaHora(finRaw) : null;
    const fechaOrig = params.datos.fechaOcurrenciaOriginal
      ? parsearFechaIsoSimple(params.datos.fechaOcurrenciaOriginal)
      : null;

    const estadoInicial: EstadoEventoAgendaDto =
      params.datos.tipo === "REPROGRAMACION"
        ? "REPROGRAMADA"
        : params.datos.tipo === "SUSPENSION" ||
            params.datos.tipo === "SUSPENSION_GLOBAL"
          ? "CANCELADA"
          : "PROGRAMADA";

    const espacioComunId = params.datos.espacioComunId?.trim() || null;
    const lugarLibre = espacioComunId
      ? ""
      : (params.datos.lugarLibre ?? params.datos.lugar ?? "").trim();

    if (estadoInicial !== "CANCELADA") {
      await this.validarSuperposicionReunion({
        iglesiaId: params.iglesiaId,
        espacioComunId,
        fechaInicio,
        fechaFin
      });
    }

    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO reuniones_agenda (
        id, iglesia_id, ministerio_id, cronograma_origen_id,
        fecha_ocurrencia_original, tipo, estado, titulo, descripcion,
        fecha_inicio, fecha_fin, lugar, espacio_comun_id, lugar_libre,
        visibilidad, motivo_cambio,
        creado_por_id, creado_en, actualizado_en
      ) VALUES (
        ${id},
        ${params.iglesiaId},
        ${params.datos.ministerioId ?? null},
        ${params.datos.cronogramaOrigenId ?? null},
        ${fechaOrig},
        ${params.datos.tipo}::"TipoEventoAgendaDb",
        ${estadoInicial}::"EstadoEventoAgendaDb",
        ${params.datos.titulo},
        ${params.datos.descripcion ?? ""},
        ${fechaInicio},
        ${fechaFin},
        ${lugarLibre || params.datos.lugar || ""},
        ${espacioComunId},
        ${lugarLibre},
        ${params.datos.visibilidad ?? "PUBLICO_CONGREGACION"}::"VisibilidadAgendaDb",
        ${params.datos.motivoCambio ?? null},
        ${params.actorId},
        NOW(),
        NOW()
      )
    `;

    return {
      id,
      mensaje: `Evento "${params.datos.titulo}" registrado en la agenda.`
    };
  }

  public async actualizarReunion(params: {
    id: string;
    iglesiaId: string;
    actorRol: RolSistema;
    datos: ActualizarReunionAgendaDto;
  }): Promise<{ id: string; mensaje: string }> {
    const rows = await this.prisma.$queryRaw<ReunionRow[]>`
      SELECT id, iglesia_id, ministerio_id, NULL::text AS ministerio_nombre,
             NULL::text AS ministerio_color, cronograma_origen_id,
             fecha_ocurrencia_original, tipo, estado, titulo, descripcion,
             fecha_inicio, fecha_fin, lugar, espacio_comun_id,
             NULL::text AS espacio_comun_nombre, lugar_libre, visibilidad, motivo_cambio
      FROM reuniones_agenda
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos la reunión o evento solicitado."
      });
    }
    if (
      actual.tipo === "SUSPENSION_GLOBAL" &&
      params.actorRol !== RolSistema.ADMIN_PASTOR
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede modificar una suspensión global."
      });
    }

    const nextFechaInicio = params.datos.fechaInicio
      ? parsearFechaHora(params.datos.fechaInicio)
      : actual.fecha_inicio;
    const finPatchRaw =
      params.datos.fechaFin !== undefined
        ? params.datos.fechaFin
        : params.datos.fechaHoraFin;
    const nextFechaFin =
      finPatchRaw === undefined
        ? actual.fecha_fin
        : finPatchRaw
          ? parsearFechaHora(finPatchRaw)
          : null;

    // Permitir reprogramar reuniones finalizadas/auto-finalizadas:
    // si la nueva fecha/hora fin queda en el futuro, volver a REPROGRAMADA (o PROGRAMADA)
    let nextEstado: EstadoEventoAgendaDto =
      params.datos.estado ?? actual.estado;
    const seReprogramo =
      Boolean(params.datos.fechaInicio || finPatchRaw !== undefined) &&
      (nextFechaInicio.getTime() !== actual.fecha_inicio.getTime() ||
        (nextFechaFin?.getTime() ?? null) !== (actual.fecha_fin?.getTime() ?? null));
    if (!params.datos.estado && seReprogramo) {
      const finEfectiva =
        nextFechaFin ?? new Date(nextFechaInicio.getTime() + 120 * 60_000);
      if (
        actual.estado === "PROGRAMADA" ||
        (actual.estado === "REALIZADA" && finEfectiva.getTime() > Date.now())
      ) {
        nextEstado = "REPROGRAMADA";
      }
    }

    const nextEspacioComunId =
      params.datos.espacioComunId !== undefined
        ? params.datos.espacioComunId?.trim() || null
        : actual.espacio_comun_id;
    const nextLugarLibre = nextEspacioComunId
      ? ""
      : (params.datos.lugarLibre ?? params.datos.lugar ?? actual.lugar_libre).trim();

    if (nextEstado !== "CANCELADA") {
      await this.validarSuperposicionReunion({
        iglesiaId: params.iglesiaId,
        excludeReunionId: params.id,
        espacioComunId: nextEspacioComunId,
        fechaInicio: nextFechaInicio,
        fechaFin: nextFechaFin
      });
    }

    await this.prisma.$executeRaw`
      UPDATE reuniones_agenda
      SET
        titulo = ${params.datos.titulo ?? actual.titulo},
        descripcion = ${params.datos.descripcion ?? actual.descripcion},
        fecha_inicio = ${nextFechaInicio},
        fecha_fin = ${nextFechaFin},
        lugar = ${nextLugarLibre || params.datos.lugar || actual.lugar},
        espacio_comun_id = ${nextEspacioComunId},
        lugar_libre = ${nextLugarLibre},
        visibilidad = ${params.datos.visibilidad ?? actual.visibilidad}::"VisibilidadAgendaDb",
        estado = ${nextEstado}::"EstadoEventoAgendaDb",
        motivo_cambio = ${
          params.datos.motivoCambio !== undefined
            ? params.datos.motivoCambio
            : actual.motivo_cambio
        },
        solo_turnos = false,
        actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;

    if (
      this.notificacionesUsuarioService &&
      (nextEstado === "CANCELADA" || seReprogramo)
    ) {
      void this.notificacionesUsuarioService
        .notificarReunionActualizada({
          iglesiaId: params.iglesiaId,
          reunionAgendaId: params.id,
          reunionTitulo: params.datos.titulo ?? actual.titulo,
          estado: nextEstado,
          fechaInicio: nextFechaInicio,
          motivoCambio:
            params.datos.motivoCambio !== undefined
              ? params.datos.motivoCambio
              : actual.motivo_cambio
        })
        .catch(() => undefined);
    }

    return {
      id: params.id,
      mensaje:
        nextEstado === "CANCELADA"
          ? "La reunión fue cancelada."
          : nextEstado === "REPROGRAMADA"
            ? "Fecha y horario reprogramados correctamente."
            : "Reunión actualizada correctamente."
    };
  }

  public async eliminarReunion(params: {
    id: string;
    iglesiaId: string;
    actorRol: RolSistema;
  }): Promise<{ mensaje: string }> {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; tipo: TipoEventoAgendaDto }>
    >`
      SELECT id, tipo FROM reuniones_agenda
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos el evento solicitado."
      });
    }
    if (
      actual.tipo === "SUSPENSION_GLOBAL" &&
      params.actorRol !== RolSistema.ADMIN_PASTOR
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo un Pastor o Administrador puede eliminar una suspensión global."
      });
    }

    await this.prisma.$executeRaw`
      DELETE FROM reuniones_agenda
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;
    return { mensaje: "Evento eliminado de la agenda." };
  }

  public async agregarNota(params: {
    reunionId: string;
    iglesiaId: string;
    actorId: string;
    actorEmail: string;
    datos: CrearNotaReunionDto;
  }): Promise<NotaReunionDto> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM reuniones_agenda
      WHERE id = ${params.reunionId} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    if (!rows[0]) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos la reunión donde querés agregar la nota."
      });
    }

    const id = randomUUID();
    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO notas_reunion (
        id, reunion_id, autor_usuario_id, autor_email,
        titulo, contenido, creado_en, actualizado_en
      ) VALUES (
        ${id},
        ${params.reunionId},
        ${params.actorId},
        ${params.actorEmail},
        ${params.datos.titulo ?? ""},
        ${params.datos.contenido},
        ${ahora},
        ${ahora}
      )
    `;

    // Al guardar una nota/acta, la reunión deja de ser soloTurnos y aparece en el listado inferior
    await this.prisma.$executeRaw`
      UPDATE reuniones_agenda
      SET solo_turnos = false, actualizado_en = ${ahora}
      WHERE id = ${params.reunionId} AND solo_turnos = true
    `;

    return {
      id,
      reunionId: params.reunionId,
      autorUsuarioId: params.actorId,
      autorEmail: params.actorEmail,
      titulo: params.datos.titulo ?? "",
      contenido: params.datos.contenido,
      creadoEn: ahora.toISOString(),
      actualizadoEn: ahora.toISOString()
    };
  }

  public async actualizarNota(params: {
    notaId: string;
    iglesiaId: string;
    datos: ActualizarNotaReunionDto;
  }): Promise<{ id: string; mensaje: string }> {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; titulo: string }>
    >`
      SELECT n.id, n.titulo
      FROM notas_reunion n
      INNER JOIN reuniones_agenda r ON r.id = n.reunion_id
      WHERE n.id = ${params.notaId} AND r.iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos la nota solicitada."
      });
    }

    await this.prisma.$executeRaw`
      UPDATE notas_reunion
      SET
        titulo = ${params.datos.titulo !== undefined ? params.datos.titulo : actual.titulo},
        contenido = ${params.datos.contenido},
        actualizado_en = NOW()
      WHERE id = ${params.notaId}
    `;

    return { id: params.notaId, mensaje: "Nota actualizada correctamente." };
  }

  public async eliminarNota(params: {
    notaId: string;
    iglesiaId: string;
  }): Promise<{ mensaje: string }> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT n.id
      FROM notas_reunion n
      INNER JOIN reuniones_agenda r ON r.id = n.reunion_id
      WHERE n.id = ${params.notaId} AND r.iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    if (!rows[0]) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos la nota solicitada."
      });
    }

    await this.prisma.$executeRaw`
      DELETE FROM notas_reunion WHERE id = ${params.notaId}
    `;

    return { mensaje: "Nota eliminada correctamente." };
  }

  // =========================================================================
  // ESPACIOS COMUNES Y VALIDACIÓN DE SUPERPOSICIÓN
  // =========================================================================

  public async listarEspaciosComunes(
    iglesiaId: string
  ): Promise<EspacioComunDto[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        nombre: string;
        capacidad: number | null;
        activo: boolean;
      }>
    >`
      SELECT id, nombre, capacidad, activo
      FROM espacios_comunes
      WHERE iglesia_id = ${iglesiaId} AND activo = true
      ORDER BY nombre ASC
    `;
    return rows.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      capacidad: r.capacidad,
      activo: r.activo
    }));
  }

  public async crearEspacioComun(params: {
    iglesiaId: string;
    datos: CrearEspacioComunDto;
  }): Promise<EspacioComunDto> {
    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO espacios_comunes (
        id, iglesia_id, nombre, capacidad, activo, creado_en, actualizado_en
      ) VALUES (
        ${id}, ${params.iglesiaId}, ${params.datos.nombre},
        ${params.datos.capacidad ?? null}, true, NOW(), NOW()
      )
    `;
    return {
      id,
      nombre: params.datos.nombre,
      capacidad: params.datos.capacidad ?? null,
      activo: true
    };
  }

  public async actualizarEspacioComun(params: {
    id: string;
    iglesiaId: string;
    datos: ActualizarEspacioComunDto;
  }): Promise<EspacioComunDto> {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; nombre: string; capacidad: number | null; activo: boolean }>
    >`
      SELECT id, nombre, capacidad, activo
      FROM espacios_comunes
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos el espacio común solicitado."
      });
    }
    const nextNombre = params.datos.nombre ?? actual.nombre;
    const nextCap =
      params.datos.capacidad !== undefined
        ? params.datos.capacidad
        : actual.capacidad;
    const nextActivo = params.datos.activo ?? actual.activo;

    await this.prisma.$executeRaw`
      UPDATE espacios_comunes
      SET nombre = ${nextNombre}, capacidad = ${nextCap}, activo = ${nextActivo}, actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;
    return {
      id: params.id,
      nombre: nextNombre,
      capacidad: nextCap,
      activo: nextActivo
    };
  }

  public async eliminarEspacioComun(params: {
    id: string;
    iglesiaId: string;
  }): Promise<{ mensaje: string }> {
    await this.prisma.$executeRaw`
      UPDATE espacios_comunes
      SET activo = false, actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;
    return { mensaje: "Espacio común desactivado." };
  }

  private async obtenerNombreEspacio(espacioComunId: string): Promise<string> {
    const rows = await this.prisma.$queryRaw<Array<{ nombre: string }>>`
      SELECT nombre FROM espacios_comunes WHERE id = ${espacioComunId} LIMIT 1
    `;
    return rows[0]?.nombre ?? "Espacio seleccionado";
  }

  private async validarSuperposicionCronograma(params: {
    iglesiaId: string;
    excludeCronogramaId?: string;
    espacioComunId: string | null;
    diaSemana: number;
    frecuencia: FrecuenciaCronogramaDto;
    semanaDelMes: number | null;
    semanasExcluidas: number[];
    horaInicio: string;
    duracionMinutos: number;
  }): Promise<void> {
    if (!params.espacioComunId) return;

    const iniA = horaAMinutos(params.horaInicio);
    const finA = iniA + params.duracionMinutos;
    const nombreEspacio = await this.obtenerNombreEspacio(params.espacioComunId);

    const existentes = await this.prisma.$queryRaw<
      Array<{
        id: string;
        titulo: string;
        frecuencia: FrecuenciaCronogramaDto;
        semana_del_mes: number | null;
        semanas_excluidas: string;
        hora_inicio: string;
        hora_fin?: string | null;
        duracion_minutos: number;
      }>
    >`
      SELECT id, titulo, frecuencia, semana_del_mes, semanas_excluidas, hora_inicio, duracion_minutos
      FROM cronogramas_actividad
      WHERE iglesia_id = ${params.iglesiaId}
        AND espacio_comun_id = ${params.espacioComunId}
        AND dia_semana = ${params.diaSemana}
        AND activo = true
    `;

    for (const ex of existentes) {
      if (params.excludeCronogramaId && ex.id === params.excludeCronogramaId) {
        continue;
      }
      const iniB = horaAMinutos(ex.hora_inicio);
      const finB = iniB + ex.duracion_minutos;
      if (!(iniA < finB && iniB < finA)) continue;

      // Verificar si comparten al menos una semana ordinal del mes (1..5)
      const exclA = new Set(params.semanasExcluidas);
      const exclB = new Set(parsearSemanasExcluidas(ex.semanas_excluidas));
      const semanasA =
        params.frecuencia === "SEMANAL"
          ? [1, 2, 3, 4, 5].filter((s) => !exclA.has(s))
          : params.semanaDelMes && !exclA.has(params.semanaDelMes)
            ? [params.semanaDelMes]
            : [];
      const semanasB =
        ex.frecuencia === "SEMANAL"
          ? [1, 2, 3, 4, 5].filter((s) => !exclB.has(s))
          : ex.semana_del_mes && !exclB.has(ex.semana_del_mes)
            ? [ex.semana_del_mes]
            : [];

      const colisionaSemana = semanasA.some((s) => semanasB.includes(s));
      if (colisionaSemana) {
        throw new BadRequestException({
          statusCode: 400,
          message: `El espacio "${nombreEspacio}" ya está ocupado por "${ex.titulo}" en la franja ${ex.hora_inicio}–${minutosAHora(finB)} hs.`
        });
      }
    }
  }

  private async validarSuperposicionReunion(params: {
    iglesiaId: string;
    excludeReunionId?: string;
    espacioComunId: string | null;
    fechaInicio: Date;
    fechaFin: Date | null;
  }): Promise<void> {
    if (!params.espacioComunId) return;

    const fechaStr = formatearFechaEnZona(params.fechaInicio);
    const horaStr = formatearHoraEnZona(params.fechaInicio);
    const iniA = horaAMinutos(horaStr);
    const finA = params.fechaFin
      ? Math.max(iniA + 15, horaAMinutos(formatearHoraEnZona(params.fechaFin)))
      : iniA + 90;

    const nombreEspacio = await this.obtenerNombreEspacio(params.espacioComunId);

    // 1. Verificar contra otras reuniones concretas en el mismo espacio y día
    const reuniones = await this.prisma.$queryRaw<
      Array<{ id: string; titulo: string; fecha_inicio: Date; fecha_fin: Date | null }>
    >`
      SELECT id, titulo, fecha_inicio, fecha_fin
      FROM reuniones_agenda
      WHERE iglesia_id = ${params.iglesiaId}
        AND espacio_comun_id = ${params.espacioComunId}
        AND estado <> 'CANCELADA'
    `;

    for (const r of reuniones) {
      if (params.excludeReunionId && r.id === params.excludeReunionId) continue;
      if (formatearFechaEnZona(r.fecha_inicio) !== fechaStr) continue;
      const horaB = formatearHoraEnZona(r.fecha_inicio);
      const iniB = horaAMinutos(horaB);
      const finB = r.fecha_fin
        ? Math.max(iniB + 15, horaAMinutos(formatearHoraEnZona(r.fecha_fin)))
        : iniB + 90;
      if (iniA < finB && iniB < finA) {
        throw new BadRequestException({
          statusCode: 400,
          message: `El espacio "${nombreEspacio}" ya está ocupado el ${fechaStr} por "${r.titulo}" en la franja ${horaB}–${minutosAHora(finB)} hs.`
        });
      }
    }

    // 2. Verificar contra horarios fijos en ese espacio para esa fecha
    const fechaLocal = parsearFechaIsoSimple(fechaStr);
    const cronogramas = await this.prisma.$queryRaw<
      Array<{
        id: string;
        titulo: string;
        frecuencia: FrecuenciaCronogramaDto;
        dia_semana: number;
        semana_del_mes: number | null;
        semanas_excluidas: string;
        hora_inicio: string;
        hora_fin?: string | null;
        duracion_minutos: number;
      }>
    >`
      SELECT id, titulo, frecuencia, dia_semana, semana_del_mes, semanas_excluidas, hora_inicio, duracion_minutos
      FROM cronogramas_actividad
      WHERE iglesia_id = ${params.iglesiaId}
        AND espacio_comun_id = ${params.espacioComunId}
        AND activo = true
    `;

    for (const c of cronogramas) {
      const coincide = coincideFechaConCronograma(fechaLocal, {
        diaSemana: c.dia_semana,
        frecuencia: c.frecuencia,
        semanaDelMes: c.semana_del_mes,
        semanasExcluidas: parsearSemanasExcluidas(c.semanas_excluidas)
      });
      if (!coincide) continue;
      const iniB = horaAMinutos(c.hora_inicio);
      const finB = iniB + c.duracion_minutos;
      if (iniA < finB && iniB < finA) {
        throw new BadRequestException({
          statusCode: 400,
          message: `El espacio "${nombreEspacio}" ya está ocupado por el horario fijo "${c.titulo}" en la franja ${c.hora_inicio}–${minutosAHora(finB)} hs.`
        });
      }
    }
  }

  // =========================================================================
  // PERÍODOS DE RECESO / VACACIONES
  // =========================================================================

  public async listarPeriodosReceso(
    iglesiaId: string
  ): Promise<PeriodoRecesoDto[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        ministerio_id: string | null;
        ministerio_nombre: string | null;
        celula_id: string | null;
        titulo: string;
        fecha_inicio: Date;
        fecha_fin: Date;
      }>
    >`
      SELECT pr.id, pr.ministerio_id, m.nombre AS ministerio_nombre,
             pr.celula_id, pr.titulo, pr.fecha_inicio, pr.fecha_fin
      FROM periodos_receso pr
      LEFT JOIN ministerios m ON m.id = pr.ministerio_id
      WHERE pr.iglesia_id = ${iglesiaId}
      ORDER BY pr.fecha_inicio DESC
    `;
    return rows.map((r) => ({
      id: r.id,
      ministerioId: r.ministerio_id,
      ministerioNombre: r.ministerio_nombre,
      celulaId: r.celula_id,
      titulo: r.titulo,
      fechaInicio: formatearFechaUtcDate(r.fecha_inicio),
      fechaFin: formatearFechaUtcDate(r.fecha_fin)
    }));
  }

  public async crearPeriodoReceso(params: {
    iglesiaId: string;
    actorId: string;
    datos: CrearPeriodoRecesoDto;
  }): Promise<PeriodoRecesoDto> {
    const id = randomUUID();
    const fIni = parsearFechaIsoSimple(params.datos.fechaInicio);
    const fFin = parsearFechaIsoSimple(params.datos.fechaFin);

    await this.prisma.$executeRaw`
      INSERT INTO periodos_receso (
        id, iglesia_id, ministerio_id, celula_id, titulo,
        fecha_inicio, fecha_fin, creado_por_id, creado_en
      ) VALUES (
        ${id},
        ${params.iglesiaId},
        ${params.datos.ministerioId ?? null},
        ${params.datos.celulaId ?? null},
        ${params.datos.titulo},
        ${fIni}::date,
        ${fFin}::date,
        ${params.actorId},
        NOW()
      )
    `;

    return {
      id,
      ministerioId: params.datos.ministerioId ?? null,
      ministerioNombre: null,
      celulaId: params.datos.celulaId ?? null,
      titulo: params.datos.titulo,
      fechaInicio: params.datos.fechaInicio,
      fechaFin: params.datos.fechaFin
    };
  }

  public async actualizarPeriodoReceso(params: {
    id: string;
    iglesiaId: string;
    datos: ActualizarPeriodoRecesoDto;
  }): Promise<PeriodoRecesoDto> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        ministerio_id: string | null;
        ministerio_nombre: string | null;
        celula_id: string | null;
        titulo: string;
        fecha_inicio: Date;
        fecha_fin: Date;
      }>
    >`
      SELECT pr.id, pr.ministerio_id, m.nombre AS ministerio_nombre,
             pr.celula_id, pr.titulo, pr.fecha_inicio, pr.fecha_fin
      FROM periodos_receso pr
      LEFT JOIN ministerios m ON m.id = pr.ministerio_id
      WHERE pr.id = ${params.id} AND pr.iglesia_id = ${params.iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No encontramos el período de receso solicitado."
      });
    }

    const nextTitulo = params.datos.titulo ?? actual.titulo;
    const nextIniStr =
      params.datos.fechaInicio ?? formatearFechaUtcDate(actual.fecha_inicio);
    const nextFinStr =
      params.datos.fechaFin ?? formatearFechaUtcDate(actual.fecha_fin);

    if (nextFinStr < nextIniStr) {
      throw new BadRequestException({
        statusCode: 400,
        message: "La fecha de fin debe ser igual o posterior al inicio."
      });
    }

    const fIni = parsearFechaIsoSimple(nextIniStr);
    const fFin = parsearFechaIsoSimple(nextFinStr);

    await this.prisma.$executeRaw`
      UPDATE periodos_receso
      SET titulo = ${nextTitulo},
          fecha_inicio = ${fIni}::date,
          fecha_fin = ${fFin}::date
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;

    return {
      id: actual.id,
      ministerioId: actual.ministerio_id,
      ministerioNombre: actual.ministerio_nombre,
      celulaId: actual.celula_id,
      titulo: nextTitulo,
      fechaInicio: nextIniStr,
      fechaFin: nextFinStr
    };
  }

  public async eliminarPeriodoReceso(params: {
    id: string;
    iglesiaId: string;
  }): Promise<{ mensaje: string }> {
    await this.prisma.$executeRaw`
      DELETE FROM periodos_receso
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;
    return { mensaje: "Período de receso eliminado." };
  }
}
