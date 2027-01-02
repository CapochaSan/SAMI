import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  ActualizarAnuncioIglesiaDto,
  ActualizarContactoIglesiaDto,
  ActualizarSuscripcionAgendaPortalDto,
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  CrearAnuncioIglesiaDto,
  CrearContactoIglesiaDto,
  CronogramaPublicoPortalDto,
  CtaTipoAnuncioDto,
  HorarioSincronizadoPortalDto,
  InfoPortalIglesiaDto,
  InfoPortalIglesiaSchema,
  MiProximoTurnoItemDto,
  ObjetivoSuscripcionAgendaPortalDto,
  PortalActividadPublicaDto,
  PortalAgendaResponseDto,
  PortalInfoResponseDto,
  PortalInicioResponseDto,
  PortalSuscripcionesResponseDto,
  RolSistema
} from "@sami/contracts";
import {
  esRutaInternaSegura,
  esUrlExternaSegura,
  evaluarEstadoHorarioPortal,
  resolverContactoPortalEfectivo
} from "@sami/domain";
import { Prisma } from "@prisma/client";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AgendaService } from "../agenda/agenda.service";
import { TurnosReunionService } from "../agenda/turnos-reunion.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  AnuncioImagenStorageAdapter,
  ArchivoAnuncioSubido,
  validarArchivoImagenAnuncio
} from "./anuncio-imagen-storage.adapter";

const ZONA_CORDOBA = "America/Argentina/Cordoba";
const DIAS_SEMANA_PLURAL = [
  "Domingos",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábados"
];
const DIAS_SEMANA_SINGULAR = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado"
];
const ORDINAL_TEXTO: Record<number, string> = {
  1: "1.º",
  2: "2.º",
  3: "3.º",
  4: "4.º",
  5: "Último"
};

function formatearYmdCordoba(dt: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_CORDOBA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === "year")?.value ?? "2027";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function formatearYmdUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sumarDiasYmd(ymd: string, dias: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, (d ?? 1) + dias));
  return formatearYmdUtc(dt);
}

function rangoMes(mes: string): { desde: string; hasta: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(mes.trim());
  if (!match) {
    throw new BadRequestException("Formato de mes inválido. Usá AAAA-MM.");
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) {
    throw new BadRequestException("Mes inválido. Debe estar entre 01 y 12.");
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    desde: `${y}-${String(m).padStart(2, "0")}-01`,
    hasta: `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`
  };
}

function describirFrecuenciaCronograma(cron: {
  frecuencia: string;
  diaSemana: number;
  semanaDelMes: number | null;
}): string {
  if (cron.frecuencia === "MENSUAL_ORDINAL" && cron.semanaDelMes) {
    const ord = ORDINAL_TEXTO[cron.semanaDelMes] ?? `${cron.semanaDelMes}.º`;
    const dia = DIAS_SEMANA_SINGULAR[cron.diaSemana] ?? "día";
    return `${ord} ${dia} de cada mes`;
  }
  return DIAS_SEMANA_PLURAL[cron.diaSemana] ?? "Semanal";
}

function proximaOcurrenciaYmd(
  hoyYmd: string,
  cron: { frecuencia: string; diaSemana: number; semanaDelMes: number | null }
): string {
  const [y, m, d] = hoyYmd.split("-").map(Number);
  const base = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1));
  for (let offset = 0; offset <= 35; offset++) {
    const cand = new Date(base.getTime() + offset * 86_400_000);
    if (cand.getUTCDay() !== cron.diaSemana) continue;
    if (cron.frecuencia === "MENSUAL_ORDINAL" && cron.semanaDelMes) {
      const diaMes = cand.getUTCDate();
      const ordinal = Math.floor((diaMes - 1) / 7) + 1;
      const ultimoDiaMes = new Date(
        Date.UTC(cand.getUTCFullYear(), cand.getUTCMonth() + 1, 0)
      ).getUTCDate();
      const esUltima = diaMes + 7 > ultimoDiaMes;
      if (cron.semanaDelMes === 5 ? esUltima : ordinal === cron.semanaDelMes) {
        return formatearYmdUtc(cand);
      }
      continue;
    }
    return formatearYmdUtc(cand);
  }
  return hoyYmd;
}

function normalizarInfoPortal(raw: unknown): InfoPortalIglesiaDto {
  const parsed = InfoPortalIglesiaSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return {
      direccion: null,
      mapaUrl: null,
      horariosHabituales: [],
      cronogramasPortalIds: []
    };
  }
  const mapaLimpio = parsed.data.mapaUrl?.trim() || null;
  return {
    direccion: parsed.data.direccion?.trim() || null,
    mapaUrl: mapaLimpio && esUrlExternaSegura(mapaLimpio) ? mapaLimpio : null,
    horariosHabituales: parsed.data.horariosHabituales.map((h) => ({
      dia: h.dia.trim(),
      horario: h.horario.trim(),
      titulo: h.titulo.trim(),
      lugar: h.lugar?.trim() || null
    })),
    cronogramasPortalIds: parsed.data.cronogramasPortalIds ?? []
  };
}

function validarCtaSegura(
  ctaTipo?: CtaTipoAnuncioDto,
  ctaUrl?: string | null
): string | null {
  const tipo = ctaTipo ?? "NINGUNO";
  const url = ctaUrl?.trim() || null;
  if (tipo === "NINGUNO" || !url) return null;

  if (tipo === "LINK_EXTERNO") {
    if (!esUrlExternaSegura(url)) {
      throw new BadRequestException(
        "El enlace externo del botón debe comenzar con https:// y ser válido."
      );
    }
    return url;
  }

  if (tipo === "RUTA_INTERNA") {
    if (!esRutaInternaSegura(url)) {
      throw new BadRequestException(
        "La ruta interna del botón no es válida o apunta a una sección restringida."
      );
    }
    return url;
  }

  if (tipo === "WHATSAPP") {
    const esWaHttps = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(url);
    if (esWaHttps) {
      if (!esUrlExternaSegura(url)) {
        throw new BadRequestException("Enlace de WhatsApp inválido.");
      }
      return url;
    }
    const digitos = url.replace(/\D/g, "");
    if (digitos.length < 8) {
      throw new BadRequestException(
        "Ingresá un número de WhatsApp válido o un enlace https://wa.me/..."
      );
    }
    return digitos;
  }

  return null;
}

interface AnuncioRowLike {
  id: string;
  iglesiaId: string;
  ministerioId: string | null;
  ministerio?: { nombre: string } | null;
  mostrarEnPortalMiembros: boolean;
  titulo: string;
  cuerpo: string;
  fijado: boolean;
  visible: boolean;
  expiraEn: Date | null;
  enlaceRuta: string | null;
  imagenWebUrl: string | null;
  imagenMobileUrl: string | null;
  ctaTipo: string;
  ctaTexto: string | null;
  ctaUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapAnuncio(row: AnuncioRowLike): AnuncioIglesiaDto {
  const enlace =
    row.enlaceRuta && esRutaInternaSegura(row.enlaceRuta)
      ? row.enlaceRuta
      : null;
  const ctaTipo =
    row.ctaTipo === "LINK_EXTERNO" ||
    row.ctaTipo === "WHATSAPP" ||
    row.ctaTipo === "RUTA_INTERNA"
      ? row.ctaTipo
      : "NINGUNO";

  return {
    id: row.id,
    iglesiaId: row.iglesiaId,
    ministerioId: row.ministerioId,
    ministerioNombre: row.ministerio?.nombre ?? null,
    mostrarEnPortalMiembros: row.mostrarEnPortalMiembros,
    titulo: row.titulo,
    cuerpo: row.cuerpo,
    fijado: row.fijado,
    visible: row.visible,
    expiraEn: row.expiraEn ? row.expiraEn.toISOString() : null,
    enlaceRuta: enlace,
    imagenWebUrl: row.imagenWebUrl,
    imagenMobileUrl: row.imagenMobileUrl,
    ctaTipo,
    ctaTexto: row.ctaTexto,
    ctaUrl: row.ctaUrl,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

@Injectable()
export class PortalService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Inject(TurnosReunionService)
    private readonly turnosService: TurnosReunionService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoria?: AuditoriaSistemaService,
    @Optional()
    @Inject(AnuncioImagenStorageAdapter)
    private readonly imagenStorage?: AnuncioImagenStorageAdapter,
    @Optional()
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterio?: PermisosMinisterioService
  ) {}

  private esAdminGlobalPortal(usuario: AuthenticatedUser): boolean {
    return (
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.esSuperAdmin === true
    );
  }

  private async proyectarActividadesPublicas(
    iglesiaId: string,
    desde: string,
    hasta: string,
    suscripcionesClaves?: Set<string>
  ): Promise<PortalActividadPublicaDto[]> {
    try {
      const cal = await this.agendaService.obtenerCalendario({
        iglesiaId,
        desde,
        hasta
      });
      const ocurrencias = cal.ocurrencias ?? [];
      const filtradas = ocurrencias
        .filter((o) => o.visibilidad === "PUBLICO_CONGREGACION")
        .map((o) => {
          const claveObjetivo = o.cronogramaId
            ? `CRON:${o.cronogramaId}`
            : o.ministerioId
              ? `MIN:${o.ministerioId}`
              : "GENERAL";
          const suscripto = suscripcionesClaves
            ? suscripcionesClaves.has(claveObjetivo) ||
              (o.ministerioId
                ? suscripcionesClaves.has(`MIN:${o.ministerioId}`)
                : suscripcionesClaves.has("GENERAL"))
            : false;

          const estadoReceso = o.estado === "SUSPENDIDA" || o.suspendido;
          const estadoExcepcion: "REPROGRAMADA" | "CANCELADA" | null =
            o.estadoEfectivo === "CANCELADA" || o.estado === "CANCELADA"
              ? "CANCELADA"
              : o.estadoEfectivo === "REPROGRAMADA" ||
                  o.estado === "REPROGRAMADA"
                ? "REPROGRAMADA"
                : null;

          const fechaHora = `${o.fecha}T${o.horaInicio || "00:00"}:00-03:00`;
          return {
            id: o.reunionId ?? `${o.cronogramaId ?? "evt"}-${o.fecha}`,
            titulo: o.titulo,
            descripcion: o.descripcion?.trim() || null,
            fecha: o.fecha,
            fechaHora,
            horaInicio: o.horaInicio,
            horaFin: o.horaFin ?? null,
            lugar: o.lugar?.trim() || null,
            tipo: o.tipo,
            ministerioId: o.ministerioId ?? null,
            ministerioNombre: o.ministerioNombre ?? null,
            cronogramaId: o.cronogramaId ?? null,
            colorAcento: o.colorAcento || "#005A70",
            claveObjetivo,
            suscripto,
            estadoReceso,
            estadoExcepcion,
            avisoEstado: o.motivoEstado ?? null,
            esEspecial: Boolean(o.reunionId && !o.cronogramaId)
          };
        });
      filtradas.sort((a, b) => a.fechaHora.localeCompare(b.fechaHora));
      return filtradas;
    } catch {
      return [];
    }
  }

  public async obtenerInicio(
    usuario: AuthenticatedUser
  ): Promise<PortalInicioResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const ahora = new Date();
    const hoyYmd = formatearYmdCordoba(ahora);
    const en14DiasYmd = sumarDiasYmd(hoyYmd, 14);

    const [iglesia, anunciosRows, proximasActividades, personaElegible] =
      await Promise.all([
        this.prisma.iglesiaRecord.findUnique({
          where: { id: iglesiaId },
          select: { nombre: true, infoPortalJson: true }
        }),
        this.prisma.anuncioIglesiaRecord.findMany({
          where: {
            iglesiaId,
            visible: true,
            mostrarEnPortalMiembros: true,
            OR: [{ expiraEn: null }, { expiraEn: { gt: ahora } }]
          },
          include: { ministerio: { select: { nombre: true } } },
          orderBy: [{ fijado: "desc" }, { createdAt: "desc" }],
          take: 15
        }),
        this.proyectarActividadesPublicas(iglesiaId, hoyYmd, en14DiasYmd),
        usuario.personaId
          ? this.prisma.personaRecord.findUnique({
              where: { id: usuario.personaId },
              select: { eliminado: true, enDisciplina: true }
            })
          : Promise.resolve(null)
      ]);

    const actividadesVigentes = proximasActividades.filter(
      (a) => !a.estadoReceso && a.estadoExcepcion !== "CANCELADA"
    );

    let misTurnos: MiProximoTurnoItemDto[] = [];
    if (
      personaElegible &&
      !personaElegible.eliminado &&
      !personaElegible.enDisciplina
    ) {
      try {
        const todos = await this.turnosService.listarMisTurnos(usuario);
        misTurnos = todos
          .filter((t) => t.estado === "PENDIENTE" || t.estado === "CONFIRMADO")
          .slice(0, 6);
      } catch {
        misTurnos = [];
      }
    }

    return {
      iglesia: {
        nombre: iglesia?.nombre ?? "Iglesia Río de Vida",
        infoPortal: normalizarInfoPortal(iglesia?.infoPortalJson)
      },
      anuncios: anunciosRows.map(mapAnuncio),
      proximasActividades: actividadesVigentes.slice(0, 12),
      misTurnos
    };
  }

  public async obtenerAgendaPublica(
    usuario: AuthenticatedUser,
    desde?: string,
    hasta?: string,
    mes?: string,
    soloSuscripciones?: boolean
  ): Promise<PortalAgendaResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const hoyYmd = formatearYmdCordoba(new Date());
    const regexYmd = /^\d{4}-\d{2}-\d{2}$/;

    let desdeVal = hoyYmd;
    let hastaVal = sumarDiasYmd(desdeVal, 30);
    if (mes && mes.trim()) {
      const r = rangoMes(mes);
      desdeVal = r.desde;
      hastaVal = r.hasta;
    } else {
      desdeVal = desde && regexYmd.test(desde) ? desde : hoyYmd;
      hastaVal =
        hasta && regexYmd.test(hasta) ? hasta : sumarDiasYmd(desdeVal, 30);
    }

    let clavesSet = new Set<string>();
    if (this.prisma.suscripcionAgendaPortalRecord?.findMany) {
      const subs = await this.prisma.suscripcionAgendaPortalRecord.findMany({
        where: { iglesiaId, usuarioId: usuario.userId },
        select: { claveObjetivo: true }
      });
      clavesSet = new Set(subs.map((s) => s.claveObjetivo));
    }

    const actividades = await this.proyectarActividadesPublicas(
      iglesiaId,
      desdeVal,
      hastaVal,
      clavesSet
    );

    const salida = soloSuscripciones
      ? actividades.filter((a) => a.suscripto)
      : actividades;

    return {
      mes: mes?.trim() || undefined,
      desde: desdeVal,
      hasta: hastaVal,
      soloSuscripciones: Boolean(soloSuscripciones),
      actividades: salida
    };
  }

  // ==================== SUSCRIPCIONES PÚBLICAS AGENDA ====================

  public async listarSuscripcionesAgenda(
    usuario: AuthenticatedUser
  ): Promise<PortalSuscripcionesResponseDto> {
    const iglesiaId = usuario.iglesiaId!;

    const [cronogramas, subs] = await Promise.all([
      this.prisma.cronogramaActividadRecord.findMany({
        where: {
          iglesiaId,
          activo: true,
          visibilidad: "PUBLICO_CONGREGACION"
        },
        include: {
          ministerio: { select: { id: true, nombre: true, colorAcento: true, activo: true } }
        },
        orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }]
      }),
      this.prisma.suscripcionAgendaPortalRecord.findMany({
        where: { iglesiaId, usuarioId: usuario.userId },
        select: { claveObjetivo: true, recibirPush: true }
      })
    ]);

    const subMap = new Map(subs.map((s) => [s.claveObjetivo, s.recibirPush]));
    const objetivos: ObjetivoSuscripcionAgendaPortalDto[] = [
      {
        claveObjetivo: "GENERAL",
        tipoObjetivo: "REUNIONES_GENERALES",
        objetivoId: null,
        titulo: "Reuniones Generales de la Iglesia",
        subtitulo: "Cultos y eventos abiertos a toda la congregación",
        colorAcento: "#005A70",
        suscripto: subMap.has("GENERAL"),
        recibirPush: subMap.get("GENERAL") ?? true
      }
    ];

    const ministeriosVistos = new Map<
      string,
      { id: string; nombre: string; color: string }
    >();
    for (const c of cronogramas) {
      if (c.ministerio && c.ministerio.activo) {
        ministeriosVistos.set(c.ministerio.id, {
          id: c.ministerio.id,
          nombre: c.ministerio.nombre,
          color: c.ministerio.colorAcento || "#005A70"
        });
      }
    }

    for (const min of ministeriosVistos.values()) {
      const clave = `MIN:${min.id}`;
      objetivos.push({
        claveObjetivo: clave,
        tipoObjetivo: "MINISTERIO",
        objetivoId: min.id,
        titulo: min.nombre,
        subtitulo: "Actividades públicas de este ministerio",
        colorAcento: min.color,
        suscripto: subMap.has(clave),
        recibirPush: subMap.get(clave) ?? true
      });
    }

    for (const c of cronogramas) {
      const clave = `CRON:${c.id}`;
      objetivos.push({
        claveObjetivo: clave,
        tipoObjetivo: "CRONOGRAMA",
        objetivoId: c.id,
        titulo: c.titulo,
        subtitulo: `${describirFrecuenciaCronograma(c)} · ${c.horaInicio} hs`,
        colorAcento: c.ministerio?.colorAcento || "#2F6B5D",
        suscripto: subMap.has(clave),
        recibirPush: subMap.get(clave) ?? true
      });
    }

    return { objetivos };
  }

  public async actualizarSuscripcionAgenda(
    usuario: AuthenticatedUser,
    dto: ActualizarSuscripcionAgendaPortalDto
  ): Promise<{ claveObjetivo: string; suscripto: boolean; recibirPush: boolean }> {
    const iglesiaId = usuario.iglesiaId!;
    let claveObjetivo = "GENERAL";
    let objetivoId: string | null = null;

    if (dto.tipoObjetivo === "CRONOGRAMA") {
      if (!dto.objetivoId) {
        throw new BadRequestException("Falta el ID de la rutina.");
      }
      const cron = await this.prisma.cronogramaActividadRecord.findFirst({
        where: { id: dto.objetivoId, iglesiaId, activo: true },
        select: { id: true, visibilidad: true }
      });
      if (!cron) {
        throw new NotFoundException("No se encontró la actividad.");
      }
      if (cron.visibilidad !== "PUBLICO_CONGREGACION") {
        throw new ForbiddenException(
          "No podés suscribirte a una rutina privada o interna de ministerio."
        );
      }
      objetivoId = cron.id;
      claveObjetivo = `CRON:${cron.id}`;
    } else if (dto.tipoObjetivo === "MINISTERIO") {
      if (!dto.objetivoId) {
        throw new BadRequestException("Falta el ID del ministerio.");
      }
      const tienePublico = await this.prisma.cronogramaActividadRecord.findFirst({
        where: {
          iglesiaId,
          ministerioId: dto.objetivoId,
          activo: true,
          visibilidad: "PUBLICO_CONGREGACION"
        },
        select: { id: true }
      });
      const tieneEventoPublico =
        !tienePublico &&
        (await this.prisma.reunionAgendaRecord.findFirst({
          where: {
            iglesiaId,
            ministerioId: dto.objetivoId,
            visibilidad: "PUBLICO_CONGREGACION"
          },
          select: { id: true }
        }));
      if (!tienePublico && !tieneEventoPublico) {
        throw new ForbiddenException(
          "Este ministerio no tiene actividades públicas disponibles para suscripción."
        );
      }
      objetivoId = dto.objetivoId;
      claveObjetivo = `MIN:${dto.objetivoId}`;
    }

    if (!dto.suscripto) {
      await this.prisma.suscripcionAgendaPortalRecord.deleteMany({
        where: { usuarioId: usuario.userId, claveObjetivo }
      });
      return {
        claveObjetivo,
        suscripto: false,
        recibirPush: false
      };
    }

    const row = await this.prisma.suscripcionAgendaPortalRecord.upsert({
      where: {
        usuarioId_claveObjetivo: {
          usuarioId: usuario.userId,
          claveObjetivo
        }
      },
      create: {
        iglesiaId,
        usuarioId: usuario.userId,
        tipoObjetivo: dto.tipoObjetivo,
        objetivoId,
        claveObjetivo,
        recibirPush: dto.recibirPush ?? true
      },
      update: {
        recibirPush: dto.recibirPush ?? true
      }
    });

    return {
      claveObjetivo: row.claveObjetivo,
      suscripto: true,
      recibirPush: row.recibirPush
    };
  }

  // ==================== INFO + HORARIOS SINCRONIZADOS + CONTACTOS ====================

  private async resolverHorariosSincronizados(
    iglesiaId: string,
    cronogramasPortalIds: string[]
  ): Promise<HorarioSincronizadoPortalDto[]> {
    if (!cronogramasPortalIds || cronogramasPortalIds.length === 0) return [];
    if (!this.prisma.cronogramaActividadRecord?.findMany) return [];

    const hoyYmd = formatearYmdCordoba(new Date());
    const en40Dias = new Date(`${sumarDiasYmd(hoyYmd, 40)}T23:59:59-03:00`);
    const inicioHoy = new Date(`${hoyYmd}T00:00:00-03:00`);

    const [cronogramas, recesos, excepciones] = await Promise.all([
      this.prisma.cronogramaActividadRecord.findMany({
        where: {
          id: { in: cronogramasPortalIds },
          iglesiaId,
          activo: true,
          visibilidad: "PUBLICO_CONGREGACION"
        },
        include: { ministerio: { select: { id: true, nombre: true } } }
      }),
      this.prisma.periodoRecesoRecord.findMany({
        where: {
          iglesiaId,
          celulaId: null,
          fechaFin: { gte: new Date(`${hoyYmd}T00:00:00.000Z`) }
        },
        select: {
          ministerioId: true,
          celulaId: true,
          titulo: true,
          fechaInicio: true,
          fechaFin: true
        }
      }),
      this.prisma.reunionAgendaRecord.findMany({
        where: {
          iglesiaId,
          cronogramaOrigenId: { in: cronogramasPortalIds },
          estado: { in: ["REPROGRAMADA", "CANCELADA"] },
          fechaInicio: { gte: inicioHoy, lte: en40Dias }
        },
        orderBy: { fechaInicio: "asc" },
        select: {
          cronogramaOrigenId: true,
          estado: true,
          fechaInicio: true,
          motivoCambio: true
        }
      })
    ]);

    const recesosNorm = recesos.map((r) => ({
      ministerioId: r.ministerioId,
      celulaId: r.celulaId,
      titulo: r.titulo,
      fechaInicioYmd: formatearYmdUtc(r.fechaInicio),
      fechaFinYmd: formatearYmdUtc(r.fechaFin)
    }));

    const porId = new Map(cronogramas.map((c) => [c.id, c]));
    const salida: HorarioSincronizadoPortalDto[] = [];

    for (const id of cronogramasPortalIds) {
      const c = porId.get(id);
      if (!c) continue;
      const proxYmd = proximaOcurrenciaYmd(hoyYmd, c);
      const exc = excepciones.find((e) => e.cronogramaOrigenId === c.id) ?? null;

      let fechaExcTexto: string | null = null;
      let horaExcTexto: string | null = null;
      if (exc) {
        fechaExcTexto = new Intl.DateTimeFormat("es-AR", {
          timeZone: ZONA_CORDOBA,
          weekday: "short",
          day: "numeric",
          month: "short"
        }).format(exc.fechaInicio);
        horaExcTexto = `${new Intl.DateTimeFormat("es-AR", {
          timeZone: ZONA_CORDOBA,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(exc.fechaInicio)} hs`;
      }

      const evalEstado = evaluarEstadoHorarioPortal(
        { id: c.id, ministerioId: c.ministerioId, fechaProximaYmd: proxYmd },
        recesosNorm,
        exc
          ? {
              estado:
                exc.estado === "REALIZADA" ? "FINALIZADA" : exc.estado,
              fechaInicioTexto: fechaExcTexto,
              horaTexto: horaExcTexto,
              motivoCambio: exc.motivoCambio
            }
          : null
      );

      salida.push({
        cronogramaId: c.id,
        titulo: c.titulo,
        ministerioId: c.ministerioId,
        ministerioNombre: c.ministerio?.nombre ?? null,
        frecuenciaTexto: describirFrecuenciaCronograma(c),
        horarioTexto: c.horaFin
          ? `${c.horaInicio}–${c.horaFin} hs`
          : `${c.horaInicio} hs`,
        lugar: c.lugarLibre?.trim() || c.lugar?.trim() || null,
        estado: evalEstado.estado,
        avisoEstado: evalEstado.avisoEstado,
        proximaFechaIso: proxYmd
      });
    }

    return salida;
  }

  public async obtenerInfo(
    usuario: AuthenticatedUser
  ): Promise<PortalInfoResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const [iglesia, contactosRows] = await Promise.all([
      this.prisma.iglesiaRecord.findUnique({
        where: { id: iglesiaId },
        select: { nombre: true, infoPortalJson: true }
      }),
      this.prisma.contactoIglesiaRecord.findMany({
        where: { iglesiaId, visible: true },
        include: {
          persona: {
            select: {
              id: true,
              nombre: true,
              apellido: true,
              telefonoNormalizado: true,
              email: true,
              eliminado: true,
              enDisciplina: true
            }
          }
        },
        orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
      })
    ]);

    const infoPortal = normalizarInfoPortal(iglesia?.infoPortalJson);
    const horariosSincronizados = await this.resolverHorariosSincronizados(
      iglesiaId,
      infoPortal.cronogramasPortalIds
    );

    const contactos: ContactoIglesiaDto[] = contactosRows.map((row) => {
      const efectivo = resolverContactoPortalEfectivo(
        {
          nombre: row.nombre,
          telefono: row.telefono,
          whatsapp: row.whatsapp,
          email: row.email,
          personaId: row.personaId,
          sincronizarConPersona: row.sincronizarConPersona
        },
        row.persona
      );
      return {
        id: row.id,
        iglesiaId: row.iglesiaId,
        area: row.area,
        nombre: efectivo.nombre,
        telefono: efectivo.telefono,
        whatsapp: efectivo.whatsapp,
        email: efectivo.email,
        descripcion: row.descripcion,
        orden: row.orden,
        visible: row.visible,
        personaId: row.sincronizarConPersona && efectivo.requiereRevision ? null : row.personaId,
        sincronizarConPersona: row.sincronizarConPersona,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString()
      };
    });

    return {
      iglesiaNombre: iglesia?.nombre ?? "Iglesia Río de Vida",
      infoPortal,
      horariosSincronizados,
      contactos
    };
  }

  public async listarCronogramasPublicosAdmin(
    usuario: AuthenticatedUser
  ): Promise<CronogramaPublicoPortalDto[]> {
    const iglesiaId = usuario.iglesiaId!;
    const hoyYmd = formatearYmdCordoba(new Date());

    const [cronogramas, recesos] = await Promise.all([
      this.prisma.cronogramaActividadRecord.findMany({
        where: {
          iglesiaId,
          activo: true,
          visibilidad: "PUBLICO_CONGREGACION"
        },
        include: { ministerio: { select: { id: true, nombre: true } } },
        orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }]
      }),
      this.prisma.periodoRecesoRecord.findMany({
        where: {
          iglesiaId,
          celulaId: null,
          fechaFin: { gte: new Date(`${hoyYmd}T00:00:00.000Z`) }
        },
        select: {
          ministerioId: true,
          celulaId: true,
          titulo: true,
          fechaInicio: true,
          fechaFin: true
        }
      })
    ]);

    const recesosNorm = recesos.map((r) => ({
      ministerioId: r.ministerioId,
      celulaId: r.celulaId,
      titulo: r.titulo,
      fechaInicioYmd: formatearYmdUtc(r.fechaInicio),
      fechaFinYmd: formatearYmdUtc(r.fechaFin)
    }));

    return cronogramas.map((c) => {
      const evalHoy = evaluarEstadoHorarioPortal(
        { id: c.id, ministerioId: c.ministerioId, fechaProximaYmd: hoyYmd },
        recesosNorm,
        null
      );
      return {
        id: c.id,
        titulo: c.titulo,
        ministerioId: c.ministerioId,
        ministerioNombre: c.ministerio?.nombre ?? null,
        frecuenciaTexto: describirFrecuenciaCronograma(c),
        horarioTexto: c.horaFin
          ? `${c.horaInicio}–${c.horaFin} hs`
          : `${c.horaInicio} hs`,
        lugar: c.lugarLibre?.trim() || c.lugar?.trim() || null,
        enRecesoHoy: evalHoy.estado === "EN_RECESO",
        avisoRecesoHoy: evalHoy.avisoEstado
      };
    });
  }

  // ==================== ANUNCIOS (ADMIN + MINISTERIO + IMÁGENES) ====================

  private async asegurarPermisoGestionAnuncio(
    usuario: AuthenticatedUser,
    ministerioId?: string | null
  ): Promise<void> {
    if (this.esAdminGlobalPortal(usuario)) return;
    if (usuario.rol === RolSistema.LIDER_MINISTERIO && ministerioId && this.permisosMinisterio) {
      const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(usuario);
      if (alcance.puedeGestionar(ministerioId)) return;
    }
    throw new ForbiddenException(
      "No tenés permisos para gestionar anuncios en este ámbito."
    );
  }

  public async listarAnunciosAdmin(
    usuario: AuthenticatedUser
  ): Promise<AnuncioIglesiaDto[]> {
    const rows = await this.prisma.anuncioIglesiaRecord.findMany({
      where: { iglesiaId: usuario.iglesiaId! },
      include: { ministerio: { select: { nombre: true } } },
      orderBy: [{ fijado: "desc" }, { createdAt: "desc" }]
    });
    return rows.map(mapAnuncio);
  }

  public async listarAnunciosMinisterio(
    usuario: AuthenticatedUser,
    ministerioId: string
  ): Promise<AnuncioIglesiaDto[]> {
    if (!this.esAdminGlobalPortal(usuario) && this.permisosMinisterio) {
      const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(usuario);
      if (!alcance.puedeVer(ministerioId) && !alcance.puedeGestionar(ministerioId)) {
        throw new ForbiddenException(
          "No tenés acceso a los anuncios de este ministerio."
        );
      }
    }

    const ahora = new Date();
    const rows = await this.prisma.anuncioIglesiaRecord.findMany({
      where: {
        iglesiaId: usuario.iglesiaId!,
        visible: true,
        AND: [
          { OR: [{ expiraEn: null }, { expiraEn: { gt: ahora } }] },
          {
            OR: [
              { ministerioId },
              { ministerioId: null, fijado: true }
            ]
          }
        ]
      },
      include: { ministerio: { select: { nombre: true } } },
      orderBy: [{ fijado: "desc" }, { createdAt: "desc" }],
      take: 15
    });

    return rows.map(mapAnuncio);
  }

  public async crearAnuncio(
    usuario: AuthenticatedUser,
    dto: CrearAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    const ministerioId = dto.ministerioId?.trim() || null;
    await this.asegurarPermisoGestionAnuncio(usuario, ministerioId);

    const enlace = dto.enlaceRuta?.trim() || null;
    if (enlace && !esRutaInternaSegura(enlace)) {
      throw new BadRequestException("El enlace interno del anuncio no es seguro.");
    }
    const expiraEn = dto.expiraEn?.trim() ? new Date(dto.expiraEn.trim()) : null;
    if (expiraEn && Number.isNaN(expiraEn.getTime())) {
      throw new BadRequestException("La fecha de expiración no es válida.");
    }

    const ctaTipo = dto.ctaTipo ?? "NINGUNO";
    const ctaUrl = validarCtaSegura(ctaTipo, dto.ctaUrl);
    const ctaTexto = ctaTipo !== "NINGUNO" ? dto.ctaTexto?.trim() || null : null;

    const row = await this.prisma.anuncioIglesiaRecord.create({
      data: {
        iglesiaId: usuario.iglesiaId!,
        ministerioId,
        mostrarEnPortalMiembros: dto.mostrarEnPortalMiembros ?? true,
        titulo: dto.titulo.trim(),
        cuerpo: dto.cuerpo.trim(),
        fijado: dto.fijado ?? false,
        visible: dto.visible ?? true,
        expiraEn,
        enlaceRuta: enlace,
        ctaTipo,
        ctaTexto,
        ctaUrl,
        creadoPorUsuarioId: usuario.userId
      },
      include: { ministerio: { select: { nombre: true } } }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_CREADO",
      entidad: "AnuncioIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} publicó el anuncio "${row.titulo}".`
    });

    return mapAnuncio(row);
  }

  public async actualizarAnuncio(
    usuario: AuthenticatedUser,
    id: string,
    dto: ActualizarAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    const existente = await this.prisma.anuncioIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el anuncio.");
    }
    await this.asegurarPermisoGestionAnuncio(usuario, existente.ministerioId);

    let enlace: string | null | undefined = undefined;
    if (dto.enlaceRuta !== undefined) {
      const limpio = dto.enlaceRuta?.trim() || null;
      if (limpio && !esRutaInternaSegura(limpio)) {
        throw new BadRequestException("El enlace interno del anuncio no es seguro.");
      }
      enlace = limpio;
    }

    let expiraEn: Date | null | undefined = undefined;
    if (dto.expiraEn !== undefined) {
      if (!dto.expiraEn || !dto.expiraEn.trim()) {
        expiraEn = null;
      } else {
        const dt = new Date(dto.expiraEn.trim());
        if (Number.isNaN(dt.getTime())) {
          throw new BadRequestException("La fecha de expiración no es válida.");
        }
        expiraEn = dt;
      }
    }

    let ctaData: { ctaTipo?: string; ctaTexto?: string | null; ctaUrl?: string | null } = {};
    if (dto.ctaTipo !== undefined || dto.ctaUrl !== undefined || dto.ctaTexto !== undefined) {
      const nextTipo = (dto.ctaTipo ?? existente.ctaTipo) as CtaTipoAnuncioDto;
      const nextUrlRaw = dto.ctaUrl !== undefined ? dto.ctaUrl : existente.ctaUrl;
      const nextUrl = validarCtaSegura(nextTipo, nextUrlRaw);
      ctaData = {
        ctaTipo: nextTipo,
        ctaUrl: nextUrl,
        ctaTexto:
          nextTipo === "NINGUNO"
            ? null
            : dto.ctaTexto !== undefined
              ? dto.ctaTexto?.trim() || null
              : existente.ctaTexto
      };
    }

    const row = await this.prisma.anuncioIglesiaRecord.update({
      where: { id: existente.id },
      data: {
        ...(dto.ministerioId !== undefined
          ? { ministerioId: dto.ministerioId?.trim() || null }
          : {}),
        ...(dto.mostrarEnPortalMiembros !== undefined
          ? { mostrarEnPortalMiembros: dto.mostrarEnPortalMiembros }
          : {}),
        ...(dto.titulo !== undefined ? { titulo: dto.titulo.trim() } : {}),
        ...(dto.cuerpo !== undefined ? { cuerpo: dto.cuerpo.trim() } : {}),
        ...(dto.fijado !== undefined ? { fijado: dto.fijado } : {}),
        ...(dto.visible !== undefined ? { visible: dto.visible } : {}),
        ...(expiraEn !== undefined ? { expiraEn } : {}),
        ...(enlace !== undefined ? { enlaceRuta: enlace } : {}),
        ...ctaData
      },
      include: { ministerio: { select: { nombre: true } } }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_ACTUALIZADO",
      entidad: "AnuncioIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} actualizó el anuncio "${row.titulo}".`
    });

    return mapAnuncio(row);
  }

  public async subirImagenAnuncio(
    usuario: AuthenticatedUser,
    id: string,
    variante: "web" | "mobile",
    file?: ArchivoAnuncioSubido
  ): Promise<AnuncioIglesiaDto> {
    if (!this.imagenStorage) {
      throw new BadRequestException("Servicio de almacenamiento no disponible.");
    }
    const existente = await this.prisma.anuncioIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el anuncio.");
    }
    await this.asegurarPermisoGestionAnuncio(usuario, existente.ministerioId);

    const validada = validarArchivoImagenAnuncio(file);
    const subida = await this.imagenStorage.subirImagen({
      anuncioId: existente.id,
      variante,
      buffer: validada.buffer,
      contentType: validada.contentType,
      extension: validada.extension
    });

    const pathAnterior =
      variante === "web" ? existente.imagenWebPath : existente.imagenMobilePath;

    const actualizada = await this.prisma.anuncioIglesiaRecord.update({
      where: { id: existente.id },
      data:
        variante === "web"
          ? { imagenWebUrl: subida.url, imagenWebPath: subida.path }
          : { imagenMobileUrl: subida.url, imagenMobilePath: subida.path },
      include: { ministerio: { select: { nombre: true } } }
    });

    if (pathAnterior) {
      void this.imagenStorage.eliminarImagen(pathAnterior);
    }

    return mapAnuncio(actualizada);
  }

  public async eliminarImagenAnuncio(
    usuario: AuthenticatedUser,
    id: string,
    variante: "web" | "mobile"
  ): Promise<AnuncioIglesiaDto> {
    const existente = await this.prisma.anuncioIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el anuncio.");
    }
    await this.asegurarPermisoGestionAnuncio(usuario, existente.ministerioId);

    const pathAnterior =
      variante === "web" ? existente.imagenWebPath : existente.imagenMobilePath;

    const actualizada = await this.prisma.anuncioIglesiaRecord.update({
      where: { id: existente.id },
      data:
        variante === "web"
          ? { imagenWebUrl: null, imagenWebPath: null }
          : { imagenMobileUrl: null, imagenMobilePath: null },
      include: { ministerio: { select: { nombre: true } } }
    });

    if (pathAnterior && this.imagenStorage) {
      void this.imagenStorage.eliminarImagen(pathAnterior);
    }

    return mapAnuncio(actualizada);
  }

  public async eliminarAnuncio(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<{ ok: true }> {
    const existente = await this.prisma.anuncioIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el anuncio.");
    }
    await this.asegurarPermisoGestionAnuncio(usuario, existente.ministerioId);

    await this.prisma.anuncioIglesiaRecord.delete({
      where: { id: existente.id }
    });

    if (this.imagenStorage) {
      void this.imagenStorage.eliminarImagen(existente.imagenWebPath);
      void this.imagenStorage.eliminarImagen(existente.imagenMobilePath);
    }

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_ELIMINADO",
      entidad: "AnuncioIglesia",
      entidadId: existente.id,
      resumen: `${usuario.email} eliminó el anuncio "${existente.titulo}".`
    });

    return { ok: true };
  }

  // ==================== ADMIN: CONTACTOS (VINCULADOS A PERSONA) ====================

  public async listarContactosAdmin(
    usuario: AuthenticatedUser
  ): Promise<ContactoIglesiaDto[]> {
    const rows = await this.prisma.contactoIglesiaRecord.findMany({
      where: { iglesiaId: usuario.iglesiaId! },
      include: {
        persona: {
          select: {
            id: true,
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            email: true,
            eliminado: true,
            enDisciplina: true
          }
        }
      },
      orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
    });

    return rows.map((row) => {
      const efectivo = resolverContactoPortalEfectivo(
        {
          nombre: row.nombre,
          telefono: row.telefono,
          whatsapp: row.whatsapp,
          email: row.email,
          personaId: row.personaId,
          sincronizarConPersona: row.sincronizarConPersona
        },
        row.persona
      );
      return {
        id: row.id,
        iglesiaId: row.iglesiaId,
        area: row.area,
        nombre: row.nombre ?? efectivo.nombre,
        telefono: efectivo.telefono,
        whatsapp: efectivo.whatsapp,
        email: efectivo.email,
        descripcion: row.descripcion,
        orden: row.orden,
        visible: row.visible,
        personaId: row.personaId,
        sincronizarConPersona: row.sincronizarConPersona,
        personaNombreCompleto:
          row.persona && !row.persona.eliminado && !row.persona.enDisciplina
            ? `${row.persona.nombre} ${row.persona.apellido}`.trim()
            : null,
        sincronizadoEfectivo: efectivo.sincronizadoEfectivo,
        requiereRevision: efectivo.requiereRevision,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString()
      };
    });
  }

  private async validarPersonaParaContacto(personaId: string): Promise<void> {
    const persona = await this.prisma.personaRecord.findUnique({
      where: { id: personaId },
      select: { id: true, eliminado: true }
    });
    if (!persona || persona.eliminado) {
      throw new NotFoundException(
        "No se encontró la persona activa indicada en el directorio."
      );
    }
  }

  public async crearContacto(
    usuario: AuthenticatedUser,
    dto: CrearContactoIglesiaDto
  ): Promise<ContactoIglesiaDto> {
    const personaId = dto.personaId?.trim() || null;
    if (personaId) {
      await this.validarPersonaParaContacto(personaId);
    }

    const row = await this.prisma.contactoIglesiaRecord.create({
      data: {
        iglesiaId: usuario.iglesiaId!,
        personaId,
        sincronizarConPersona: dto.sincronizarConPersona ?? true,
        area: dto.area.trim(),
        nombre: dto.nombre?.trim() || null,
        telefono: dto.telefono?.trim() || null,
        whatsapp: dto.whatsapp?.trim() || null,
        email: dto.email?.trim() || null,
        descripcion: dto.descripcion?.trim() || null,
        orden: dto.orden ?? 0,
        visible: dto.visible ?? true
      },
      include: {
        persona: {
          select: {
            id: true,
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            email: true,
            eliminado: true,
            enDisciplina: true
          }
        }
      }
    });

    const efectivo = resolverContactoPortalEfectivo(row, row.persona);

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_CONTACTO_CREADO",
      entidad: "ContactoIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} agregó el contacto "${row.area}" en el Portal de Miembros.`
    });

    return {
      id: row.id,
      iglesiaId: row.iglesiaId,
      area: row.area,
      nombre: row.nombre ?? efectivo.nombre,
      telefono: efectivo.telefono,
      whatsapp: efectivo.whatsapp,
      email: efectivo.email,
      descripcion: row.descripcion,
      orden: row.orden,
      visible: row.visible,
      personaId: row.personaId,
      sincronizarConPersona: row.sincronizarConPersona,
      personaNombreCompleto:
        row.persona && !row.persona.eliminado && !row.persona.enDisciplina
          ? `${row.persona.nombre} ${row.persona.apellido}`.trim()
          : null,
      sincronizadoEfectivo: efectivo.sincronizadoEfectivo,
      requiereRevision: efectivo.requiereRevision,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    };
  }

  public async actualizarContacto(
    usuario: AuthenticatedUser,
    id: string,
    dto: ActualizarContactoIglesiaDto
  ): Promise<ContactoIglesiaDto> {
    const existente = await this.prisma.contactoIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el contacto.");
    }

    if (dto.personaId !== undefined && dto.personaId) {
      await this.validarPersonaParaContacto(dto.personaId);
    }

    const row = await this.prisma.contactoIglesiaRecord.update({
      where: { id: existente.id },
      data: {
        ...(dto.personaId !== undefined
          ? { personaId: dto.personaId?.trim() || null }
          : {}),
        ...(dto.sincronizarConPersona !== undefined
          ? { sincronizarConPersona: dto.sincronizarConPersona }
          : {}),
        ...(dto.area !== undefined ? { area: dto.area.trim() } : {}),
        ...(dto.nombre !== undefined
          ? { nombre: dto.nombre?.trim() || null }
          : {}),
        ...(dto.telefono !== undefined
          ? { telefono: dto.telefono?.trim() || null }
          : {}),
        ...(dto.whatsapp !== undefined
          ? { whatsapp: dto.whatsapp?.trim() || null }
          : {}),
        ...(dto.email !== undefined
          ? { email: dto.email?.trim() || null }
          : {}),
        ...(dto.descripcion !== undefined
          ? { descripcion: dto.descripcion?.trim() || null }
          : {}),
        ...(dto.orden !== undefined ? { orden: dto.orden } : {}),
        ...(dto.visible !== undefined ? { visible: dto.visible } : {})
      },
      include: {
        persona: {
          select: {
            id: true,
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            email: true,
            eliminado: true,
            enDisciplina: true
          }
        }
      }
    });

    const efectivo = resolverContactoPortalEfectivo(row, row.persona);

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_CONTACTO_ACTUALIZADO",
      entidad: "ContactoIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} actualizó el contacto "${row.area}" en el Portal de Miembros.`
    });

    return {
      id: row.id,
      iglesiaId: row.iglesiaId,
      area: row.area,
      nombre: row.nombre ?? efectivo.nombre,
      telefono: efectivo.telefono,
      whatsapp: efectivo.whatsapp,
      email: efectivo.email,
      descripcion: row.descripcion,
      orden: row.orden,
      visible: row.visible,
      personaId: row.personaId,
      sincronizarConPersona: row.sincronizarConPersona,
      personaNombreCompleto:
        row.persona && !row.persona.eliminado && !row.persona.enDisciplina
          ? `${row.persona.nombre} ${row.persona.apellido}`.trim()
          : null,
      sincronizadoEfectivo: efectivo.sincronizadoEfectivo,
      requiereRevision: efectivo.requiereRevision,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    };
  }

  public async eliminarContacto(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<{ ok: true }> {
    const existente = await this.prisma.contactoIglesiaRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró el contacto.");
    }

    await this.prisma.contactoIglesiaRecord.delete({
      where: { id: existente.id }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_CONTACTO_ELIMINADO",
      entidad: "ContactoIglesia",
      entidadId: existente.id,
      resumen: `${usuario.email} eliminó el contacto "${existente.area}" del Portal de Miembros.`
    });

    return { ok: true };
  }

  // ==================== ADMIN: INFO PORTAL ====================

  public async actualizarInfoPortal(
    usuario: AuthenticatedUser,
    dto: InfoPortalIglesiaDto
  ): Promise<InfoPortalIglesiaDto> {
    const mapaLimpio = dto.mapaUrl?.trim() || null;
    if (mapaLimpio && !esUrlExternaSegura(mapaLimpio)) {
      throw new BadRequestException(
        "El enlace de Google Maps debe ser una URL válida que comience con https://."
      );
    }

    const limpio: InfoPortalIglesiaDto = {
      direccion: dto.direccion?.trim() || null,
      mapaUrl: mapaLimpio,
      horariosHabituales: (dto.horariosHabituales ?? []).map((h) => ({
        dia: h.dia.trim(),
        horario: h.horario.trim(),
        titulo: h.titulo.trim(),
        lugar: h.lugar?.trim() || null
      })),
      cronogramasPortalIds: Array.from(new Set(dto.cronogramasPortalIds ?? []))
    };

    await this.prisma.iglesiaRecord.update({
      where: { id: usuario.iglesiaId! },
      data: { infoPortalJson: limpio as unknown as Prisma.InputJsonValue }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_INFO_ACTUALIZADA",
      entidad: "Iglesia",
      entidadId: usuario.iglesiaId!,
      resumen: `${usuario.email} actualizó los horarios y la ubicación del Portal de Miembros.`
    });

    return limpio;
  }
}
