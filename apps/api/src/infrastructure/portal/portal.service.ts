import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  ActualizarAnuncioIglesiaDto,
  ActualizarContactoIglesiaDto,
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  CrearAnuncioIglesiaDto,
  CrearContactoIglesiaDto,
  InfoPortalIglesiaDto,
  InfoPortalIglesiaSchema,
  MiProximoTurnoItemDto,
  PortalActividadPublicaDto,
  PortalAgendaResponseDto,
  PortalInfoResponseDto,
  PortalInicioResponseDto
} from "@sami/contracts";
import { esRutaInternaSegura, esUrlExternaSegura } from "@sami/domain";
import { Prisma } from "@prisma/client";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AgendaService } from "../agenda/agenda.service";
import { TurnosReunionService } from "../agenda/turnos-reunion.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";

const ZONA_CORDOBA = "America/Argentina/Cordoba";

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

function sumarDiasYmd(ymd: string, dias: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, (d ?? 1) + dias));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function normalizarInfoPortal(raw: unknown): InfoPortalIglesiaDto {
  const parsed = InfoPortalIglesiaSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return {
      direccion: null,
      mapaUrl: null,
      horariosHabituales: []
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
    }))
  };
}

function mapAnuncio(row: {
  id: string;
  iglesiaId: string;
  titulo: string;
  cuerpo: string;
  fijado: boolean;
  visible: boolean;
  expiraEn: Date | null;
  enlaceRuta: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AnuncioIglesiaDto {
  const enlace =
    row.enlaceRuta && esRutaInternaSegura(row.enlaceRuta)
      ? row.enlaceRuta
      : null;
  return {
    id: row.id,
    iglesiaId: row.iglesiaId,
    titulo: row.titulo,
    cuerpo: row.cuerpo,
    fijado: row.fijado,
    visible: row.visible,
    expiraEn: row.expiraEn ? row.expiraEn.toISOString() : null,
    enlaceRuta: enlace,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function mapContacto(row: {
  id: string;
  iglesiaId: string;
  area: string;
  nombre: string | null;
  telefono: string | null;
  whatsapp: string | null;
  email: string | null;
  descripcion: string | null;
  orden: number;
  visible: boolean;
  createdAt: Date;
  updatedAt: Date;
}): ContactoIglesiaDto {
  return {
    id: row.id,
    iglesiaId: row.iglesiaId,
    area: row.area,
    nombre: row.nombre,
    telefono: row.telefono,
    whatsapp: row.whatsapp,
    email: row.email,
    descripcion: row.descripcion,
    orden: row.orden,
    visible: row.visible,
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
    private readonly auditoria?: AuditoriaSistemaService
  ) {}

  private async proyectarActividadesPublicas(
    iglesiaId: string,
    desde: string,
    hasta: string
  ): Promise<PortalActividadPublicaDto[]> {
    try {
      const cal = await this.agendaService.obtenerCalendario({
        iglesiaId,
        desde,
        hasta
      });
      const ocurrencias = cal.ocurrencias ?? [];
      const filtradas = ocurrencias
        .filter(
          (o) =>
            o.visibilidad === "PUBLICO_CONGREGACION" &&
            o.estado !== "CANCELADA" &&
            o.estado !== "SUSPENDIDA" &&
            o.estadoEfectivo !== "CANCELADA" &&
            o.estadoEfectivo !== "FINALIZADA" &&
            !o.suspendido
        )
        .map((o) => {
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
            ministerioNombre: o.ministerioNombre ?? null,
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
            OR: [{ expiraEn: null }, { expiraEn: { gt: ahora } }]
          },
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
      proximasActividades: proximasActividades.slice(0, 12),
      misTurnos
    };
  }

  public async obtenerAgendaPublica(
    usuario: AuthenticatedUser,
    desde?: string,
    hasta?: string
  ): Promise<PortalAgendaResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const hoyYmd = formatearYmdCordoba(new Date());
    const regexYmd = /^\d{4}-\d{2}-\d{2}$/;
    const desdeVal = desde && regexYmd.test(desde) ? desde : hoyYmd;
    const hastaVal =
      hasta && regexYmd.test(hasta) ? hasta : sumarDiasYmd(desdeVal, 30);

    const actividades = await this.proyectarActividadesPublicas(
      iglesiaId,
      desdeVal,
      hastaVal
    );
    return {
      desde: desdeVal,
      hasta: hastaVal,
      actividades
    };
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
        orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
      })
    ]);

    return {
      iglesiaNombre: iglesia?.nombre ?? "Iglesia Río de Vida",
      infoPortal: normalizarInfoPortal(iglesia?.infoPortalJson),
      contactos: contactosRows.map(mapContacto)
    };
  }

  // ==================== ADMIN: ANUNCIOS ====================

  public async listarAnunciosAdmin(
    usuario: AuthenticatedUser
  ): Promise<AnuncioIglesiaDto[]> {
    const rows = await this.prisma.anuncioIglesiaRecord.findMany({
      where: { iglesiaId: usuario.iglesiaId! },
      orderBy: [{ fijado: "desc" }, { createdAt: "desc" }]
    });
    return rows.map(mapAnuncio);
  }

  public async crearAnuncio(
    usuario: AuthenticatedUser,
    dto: CrearAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    const enlace = dto.enlaceRuta?.trim() || null;
    if (enlace && !esRutaInternaSegura(enlace)) {
      throw new BadRequestException("El enlace interno del anuncio no es seguro.");
    }
    const expiraEn = dto.expiraEn?.trim() ? new Date(dto.expiraEn.trim()) : null;
    if (expiraEn && Number.isNaN(expiraEn.getTime())) {
      throw new BadRequestException("La fecha de expiración no es válida.");
    }

    const row = await this.prisma.anuncioIglesiaRecord.create({
      data: {
        iglesiaId: usuario.iglesiaId!,
        titulo: dto.titulo.trim(),
        cuerpo: dto.cuerpo.trim(),
        fijado: dto.fijado ?? false,
        visible: dto.visible ?? true,
        expiraEn,
        enlaceRuta: enlace,
        creadoPorUsuarioId: usuario.userId
      }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_CREADO",
      entidad: "AnuncioIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} publicó el anuncio "${row.titulo}" en el Portal de Miembros.`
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

    const row = await this.prisma.anuncioIglesiaRecord.update({
      where: { id: existente.id },
      data: {
        ...(dto.titulo !== undefined ? { titulo: dto.titulo.trim() } : {}),
        ...(dto.cuerpo !== undefined ? { cuerpo: dto.cuerpo.trim() } : {}),
        ...(dto.fijado !== undefined ? { fijado: dto.fijado } : {}),
        ...(dto.visible !== undefined ? { visible: dto.visible } : {}),
        ...(expiraEn !== undefined ? { expiraEn } : {}),
        ...(enlace !== undefined ? { enlaceRuta: enlace } : {})
      }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_ACTUALIZADO",
      entidad: "AnuncioIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} actualizó el anuncio "${row.titulo}" en el Portal de Miembros.`
    });

    return mapAnuncio(row);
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

    await this.prisma.anuncioIglesiaRecord.delete({
      where: { id: existente.id }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_ANUNCIO_ELIMINADO",
      entidad: "AnuncioIglesia",
      entidadId: existente.id,
      resumen: `${usuario.email} eliminó el anuncio "${existente.titulo}" del Portal de Miembros.`
    });

    return { ok: true };
  }

  // ==================== ADMIN: CONTACTOS ====================

  public async listarContactosAdmin(
    usuario: AuthenticatedUser
  ): Promise<ContactoIglesiaDto[]> {
    const rows = await this.prisma.contactoIglesiaRecord.findMany({
      where: { iglesiaId: usuario.iglesiaId! },
      orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
    });
    return rows.map(mapContacto);
  }

  public async crearContacto(
    usuario: AuthenticatedUser,
    dto: CrearContactoIglesiaDto
  ): Promise<ContactoIglesiaDto> {
    const row = await this.prisma.contactoIglesiaRecord.create({
      data: {
        iglesiaId: usuario.iglesiaId!,
        area: dto.area.trim(),
        nombre: dto.nombre?.trim() || null,
        telefono: dto.telefono?.trim() || null,
        whatsapp: dto.whatsapp?.trim() || null,
        email: dto.email?.trim() || null,
        descripcion: dto.descripcion?.trim() || null,
        orden: dto.orden ?? 0,
        visible: dto.visible ?? true
      }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_CONTACTO_CREADO",
      entidad: "ContactoIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} agregó el contacto "${row.area}" en el Portal de Miembros.`
    });

    return mapContacto(row);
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

    const row = await this.prisma.contactoIglesiaRecord.update({
      where: { id: existente.id },
      data: {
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
      }
    });

    void this.auditoria?.registrar({
      usuarioId: usuario.userId,
      modulo: "Portal",
      accion: "PORTAL_CONTACTO_ACTUALIZADO",
      entidad: "ContactoIglesia",
      entidadId: row.id,
      resumen: `${usuario.email} actualizó el contacto "${row.area}" en el Portal de Miembros.`
    });

    return mapContacto(row);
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
      }))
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
