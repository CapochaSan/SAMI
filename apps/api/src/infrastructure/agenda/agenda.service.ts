import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  ActualizarCronogramaDto,
  ActualizarNotaReunionDto,
  ActualizarReunionAgendaDto,
  CalendarioAgendaResponseDto,
  CrearCronogramaDto,
  CrearNotaReunionDto,
  CrearReunionAgendaDto,
  CronogramaActividadDto,
  EstadoEventoAgendaDto,
  FrecuenciaCronogramaDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  ReunionAgendaDto,
  RolSistema,
  SuscribirMinisterioCronogramaDto,
  SuscripcionCronogramaDto,
  TipoEventoAgendaDto,
  VisibilidadAgendaDto
} from "@sami/contracts";
import { PrismaService } from "../prisma/prisma.service";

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
  hora_inicio: string;
  duracion_minutos: number;
  lugar: string;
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
  visibilidad: VisibilidadAgendaDto;
  motivo_cambio: string | null;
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
  process.env["APP_TIMEZONE"]?.trim() || "America/Argentina/Buenos_Aires";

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

function coincideFechaConCronograma(
  fecha: Date,
  cron: CronogramaActividadDto
): boolean {
  if (fecha.getDay() !== cron.diaSemana) {
    return false;
  }
  if (cron.frecuencia === "SEMANAL") {
    return true;
  }
  const diaMes = fecha.getDate();
  const ordinal = Math.floor((diaMes - 1) / 7) + 1;
  if (cron.semanaDelMes === 5) {
    const diasEnMes = new Date(
      fecha.getFullYear(),
      fecha.getMonth() + 1,
      0
    ).getDate();
    return diaMes + 7 > diasEnMes;
  }
  return cron.semanaDelMes === ordinal;
}

@Injectable()
export class AgendaService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  public async obtenerCalendario(params: {
    iglesiaId: string;
    desde?: string;
    hasta?: string;
    ministerioId?: string;
    ministeriosVisiblesIds?: string[] | null;
  }): Promise<CalendarioAgendaResponseDto> {
    const ahora = new Date();
    const desdeDate = params.desde
      ? parsearFechaIsoSimple(params.desde)
      : new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const hastaDate = params.hasta
      ? parsearFechaIsoSimple(params.hasta)
      : new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0);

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
        c.hora_inicio,
        c.duracion_minutos,
        c.lugar,
        c.visibilidad,
        c.activo
      FROM cronogramas_actividad c
      LEFT JOIN ministerios m ON m.id = c.ministerio_id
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
        horaInicio: c.hora_inicio,
        duracionMinutos: c.duracion_minutos,
        lugar: c.lugar,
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
        r.visibilidad,
        r.motivo_cambio
      FROM reuniones_agenda r
      LEFT JOIN ministerios m ON m.id = r.ministerio_id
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

    const todasReuniones: ReunionAgendaDto[] = reunionRows
      .filter((r) => esVisiblePorPrivacidad(r.visibilidad, r.ministerio_id))
      .map((r) => ({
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
        titulo: r.titulo,
        descripcion: r.descripcion,
        fechaInicio: r.fecha_inicio.toISOString(),
        fechaFin: r.fecha_fin ? r.fecha_fin.toISOString() : null,
        lugar: r.lugar,
        visibilidad: r.visibilidad ?? "PUBLICO_CONGREGACION",
        motivoCambio: r.motivo_cambio,
        notas: notasPorReunion.get(r.id) ?? []
      }));

    // Índices de excepciones y suspensiones globales
    const suspensionesGlobales = todasReuniones.filter(
      (r) => r.tipo === "SUSPENSION_GLOBAL" && r.estado !== "CANCELADA"
    );
    const excepcionesPorClave = new Map<string, ReunionAgendaDto>();
    for (const r of todasReuniones) {
      if (
        r.cronogramaOrigenId &&
        r.fechaOcurrenciaOriginal &&
        r.estado !== "CANCELADA"
      ) {
        excepcionesPorClave.set(
          `${r.cronogramaOrigenId}:${r.fechaOcurrenciaOriginal}`,
          r
        );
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
            r.ministerioId === minFiltro || r.tipo === "SUSPENSION_GLOBAL"
        )
      : todasReuniones;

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

        const exc = excepcionesPorClave.get(`${cron.id}:${fechaStr}`);
        // Si fue reprogramada a otro día/hora, no duplicar en la fecha original
        if (exc && exc.tipo === "REPROGRAMACION") {
          continue;
        }

        const esGeneral = cron.ministerioId === null;
        const suspIndividual = exc && exc.tipo === "SUSPENSION" ? exc : null;
        const suspendidaPorGlobal = !esGeneral && Boolean(suspGlobal);
        const suspendido = Boolean(suspIndividual) || suspendidaPorGlobal;

        ocurrencias.push({
          clave: `cron:${cron.id}:${fechaStr}`,
          origen: "CRONOGRAMA",
          fecha: fechaStr,
          horaInicio: cron.horaInicio,
          titulo: cron.titulo,
          descripcion: cron.descripcion,
          lugar: cron.lugar,
          tipo: esGeneral ? "REUNION_GENERAL" : "ACTIVIDAD_REGULAR",
          estado: suspendido ? "SUSPENDIDA" : "PROGRAMADA",
          suspendido,
          motivoEstado: suspIndividual
            ? suspIndividual.motivoCambio || suspIndividual.titulo
            : suspendidaPorGlobal && suspGlobal
              ? suspGlobal.motivoCambio || suspGlobal.titulo
              : null,
          ministerioId: cron.ministerioId,
          ministerioNombre: cron.ministerioNombre,
          colorAcento: cron.ministerioColor,
          visibilidad: cron.visibilidad,
          cronogramaId: cron.id,
          reunionId: suspIndividual?.id ?? null,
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

        const exc = excepcionesPorClave.get(`${cronograma.id}:${fechaStr}`);
        if (exc && exc.tipo === "REPROGRAMACION") continue;
        const suspIndividual = exc && exc.tipo === "SUSPENSION" ? exc : null;

        ocurrencias.push({
          clave: `sub:${cronograma.id}:${fechaStr}`,
          origen: "SUSCRIPCION_GENERAL",
          fecha: fechaStr,
          horaInicio: cronograma.horaInicio,
          titulo: cronograma.titulo,
          descripcion: cronograma.descripcion,
          lugar: cronograma.lugar,
          tipo: "SERVICIO_SUSCRIPTO",
          estado: suspIndividual ? "SUSPENDIDA" : "PROGRAMADA",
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
      const fechaStr = formatearFechaEnZona(fechaIni);
      if (fechaStr < desdeStr || fechaStr > hastaStr) {
        continue;
      }

      ocurrencias.push({
        clave: `evt:${r.id}`,
        origen: "EVENTO",
        fecha: fechaStr,
        horaInicio: formatearHoraEnZona(fechaIni),
        titulo: r.titulo,
        descripcion: r.descripcion,
        lugar: r.lugar,
        tipo: r.tipo,
        estado: r.estado,
        suspendido:
          r.estado === "CANCELADA" ||
          r.tipo === "SUSPENSION" ||
          r.tipo === "SUSPENSION_GLOBAL",
        motivoEstado: r.motivoCambio,
        ministerioId: r.ministerioId,
        ministerioNombre: r.ministerioNombre,
        colorAcento: r.ministerioColor,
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

    return {
      desde: desdeStr,
      hasta: hastaStr,
      ocurrencias,
      cronogramas: cronogramasDelAlcance,
      cronogramasGenerales,
      reuniones: reunionesDelAlcance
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

    await this.prisma.$executeRaw`
      INSERT INTO cronogramas_actividad (
        id, iglesia_id, ministerio_id, titulo, descripcion, frecuencia,
        dia_semana, semana_del_mes, hora_inicio, duracion_minutos, lugar,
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
        ${params.datos.horaInicio},
        ${params.datos.duracionMinutos ?? 90},
        ${params.datos.lugar ?? ""},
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
        hora_inicio: string;
        duracion_minutos: number;
        lugar: string;
        visibilidad: VisibilidadAgendaDto;
        activo: boolean;
      }>
    >`
      SELECT id, ministerio_id, titulo, descripcion, frecuencia, dia_semana,
             semana_del_mes, hora_inicio, duracion_minutos, lugar, visibilidad, activo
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

    await this.prisma.$executeRaw`
      UPDATE cronogramas_actividad
      SET
        titulo = ${params.datos.titulo ?? actual.titulo},
        descripcion = ${params.datos.descripcion ?? actual.descripcion},
        frecuencia = ${nextFrec}::"FrecuenciaCronogramaDb",
        dia_semana = ${params.datos.diaSemana ?? actual.dia_semana},
        semana_del_mes = ${nextSemana},
        hora_inicio = ${params.datos.horaInicio ?? actual.hora_inicio},
        duracion_minutos = ${params.datos.duracionMinutos ?? actual.duracion_minutos},
        lugar = ${params.datos.lugar ?? actual.lugar},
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
    const fechaFin = params.datos.fechaFin
      ? parsearFechaHora(params.datos.fechaFin)
      : null;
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

    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO reuniones_agenda (
        id, iglesia_id, ministerio_id, cronograma_origen_id,
        fecha_ocurrencia_original, tipo, estado, titulo, descripcion,
        fecha_inicio, fecha_fin, lugar, visibilidad, motivo_cambio,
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
        ${params.datos.lugar ?? ""},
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
             fecha_inicio, fecha_fin, lugar, visibilidad, motivo_cambio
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
    const nextFechaFin =
      params.datos.fechaFin === undefined
        ? actual.fecha_fin
        : params.datos.fechaFin
          ? parsearFechaHora(params.datos.fechaFin)
          : null;

    // Si se movió la fecha/hora sin especificar estado explícito, marcar como REPROGRAMADA
    let nextEstado: EstadoEventoAgendaDto =
      params.datos.estado ?? actual.estado;
    if (
      !params.datos.estado &&
      params.datos.fechaInicio &&
      nextFechaInicio.getTime() !== actual.fecha_inicio.getTime() &&
      actual.estado === "PROGRAMADA"
    ) {
      nextEstado = "REPROGRAMADA";
    }

    await this.prisma.$executeRaw`
      UPDATE reuniones_agenda
      SET
        titulo = ${params.datos.titulo ?? actual.titulo},
        descripcion = ${params.datos.descripcion ?? actual.descripcion},
        fecha_inicio = ${nextFechaInicio},
        fecha_fin = ${nextFechaFin},
        lugar = ${params.datos.lugar ?? actual.lugar},
        visibilidad = ${params.datos.visibilidad ?? actual.visibilidad}::"VisibilidadAgendaDb",
        estado = ${nextEstado}::"EstadoEventoAgendaDb",
        motivo_cambio = ${
          params.datos.motivoCambio !== undefined
            ? params.datos.motivoCambio
            : actual.motivo_cambio
        },
        actualizado_en = NOW()
      WHERE id = ${params.id} AND iglesia_id = ${params.iglesiaId}
    `;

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
}
