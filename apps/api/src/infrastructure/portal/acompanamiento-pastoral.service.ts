import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import { ICipherService } from "@sami/application";
import {
  CrearSolicitudAcompanamientoDto,
  EstadoSolicitudAcompanamientoDto,
  MiSolicitudAcompanamientoDto,
  RolSistema,
  SolicitudAcompanamientoPastoralDto
} from "@sami/contracts";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PushNotificationService } from "../notifications/push-notification.service";
import { CIPHER_SERVICE } from "../persistence/persistence.tokens";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Módulo confidencial RN-06: Solicitudes de Acompañamiento Pastoral.
 * - `mensaje` se cifra con AES-256-GCM antes de persistir (`mensaje_cifrado`).
 * - Las notificaciones / Push hacia pastores son estrictamente neutras y NUNCA
 *   contienen el texto ni el motivo de la solicitud.
 * - No registra contenido sensible en `AuditoriaSistema` ni logs.
 */
@Injectable()
export class AcompanamientoPastoralService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CIPHER_SERVICE) private readonly cipher: ICipherService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService
  ) {}

  public async assertPastoralRn06(usuario: AuthenticatedUser): Promise<void> {
    if (
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.esSuperAdmin === true
    ) {
      return;
    }

    if (usuario.rol === RolSistema.MIEMBRO || usuario.rol === RolSistema.SERVIDOR || usuario.rol === RolSistema.LIDER_MINISTERIO) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "No tenés permisos para acceder a la bandeja pastoral confidencial."
      });
    }

    // Verificar en BD el flag esAncianoOPastor para PASTOR_ANCIANO o ADMIN_SISTEMA
    const record = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuario.userId },
      select: { activo: true, esAncianoOPastor: true, esSuperAdmin: true }
    });
    if (
      record &&
      record.activo &&
      (record.esAncianoOPastor || record.esSuperAdmin)
    ) {
      return;
    }

    throw new ForbiddenException({
      statusCode: 403,
      message: "Esta bandeja está reservada exclusivamente para Pastores y Ancianos autorizados."
    });
  }

  public async crearSolicitudMiembro(
    usuario: AuthenticatedUser,
    dto: CrearSolicitudAcompanamientoDto
  ): Promise<MiSolicitudAcompanamientoDto> {
    const iglesiaId = usuario.iglesiaId!;
    const mensajePlano = dto.mensaje?.trim() || "";
    const mensajeCifrado = mensajePlano
      ? await this.cipher.encrypt(mensajePlano)
      : null;

    const creada = await this.prisma.solicitudAcompanamientoRecord.create({
      data: {
        iglesiaId,
        usuarioId: usuario.userId,
        personaId: usuario.personaId ?? null,
        tipo: dto.tipo,
        mensajeCifrado,
        preferenciaContacto: dto.preferenciaContacto,
        disponibilidadHoraria: dto.disponibilidadHoraria?.trim() || null,
        estado: "PENDIENTE"
      }
    });

    // Notificación estrictamente neutra a pastores activos de la iglesia (sin mensaje ni motivo)
    void this.notificarEquipoPastoralNeutro(iglesiaId).catch(() => undefined);

    return {
      id: creada.id,
      tipo: creada.tipo as MiSolicitudAcompanamientoDto["tipo"],
      preferenciaContacto:
        creada.preferenciaContacto as MiSolicitudAcompanamientoDto["preferenciaContacto"],
      estado: creada.estado as MiSolicitudAcompanamientoDto["estado"],
      createdAt: creada.createdAt.toISOString()
    };
  }

  private async notificarEquipoPastoralNeutro(iglesiaId: string): Promise<void> {
    const destinatarios = await this.prisma.usuarioRecord.findMany({
      where: {
        iglesiaId,
        activo: true,
        estadoVinculacion: "ACTIVO_EN_IGLESIA",
        OR: [
          { rol: "ADMIN_PASTOR" },
          { esAncianoOPastor: true },
          { esSuperAdmin: true }
        ]
      },
      select: { id: true }
    });

    if (destinatarios.length === 0) return;

    const titulo = "Nueva solicitud de acompañamiento";
    const cuerpo =
      "Un miembro solicitó acompañamiento pastoral. Abrí la bandeja confidencial para ver el detalle.";
    const enlaceRuta = "/consejeria?tab=solicitudes";

    if (typeof this.prisma.notificacionUsuarioRecord?.createMany === "function") {
      await this.prisma.notificacionUsuarioRecord.createMany({
        data: destinatarios.map((d) => ({
          iglesiaId,
          destinatarioUsuarioId: d.id,
          emisorUsuarioId: null,
          tipo: "RECORDATORIO_SISTEMA",
          titulo,
          cuerpo,
          enlaceRuta
        }))
      });
    }

    if (this.pushService) {
      await Promise.allSettled(
        destinatarios.map((d) =>
          this.pushService!.enviarAUsuario(d.id, {
            title: titulo,
            body: cuerpo,
            url: enlaceRuta
          })
        )
      );
    }
  }

  public async listarMisSolicitudes(
    usuario: AuthenticatedUser
  ): Promise<MiSolicitudAcompanamientoDto[]> {
    const rows = await this.prisma.solicitudAcompanamientoRecord.findMany({
      where: {
        iglesiaId: usuario.iglesiaId!,
        usuarioId: usuario.userId
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        tipo: true,
        preferenciaContacto: true,
        estado: true,
        createdAt: true
      }
    });

    return rows.map((r) => ({
      id: r.id,
      tipo: r.tipo as MiSolicitudAcompanamientoDto["tipo"],
      preferenciaContacto:
        r.preferenciaContacto as MiSolicitudAcompanamientoDto["preferenciaContacto"],
      estado: r.estado as MiSolicitudAcompanamientoDto["estado"],
      createdAt: r.createdAt.toISOString()
    }));
  }

  public async listarSolicitudesPastorales(
    usuario: AuthenticatedUser,
    estado?: EstadoSolicitudAcompanamientoDto
  ): Promise<SolicitudAcompanamientoPastoralDto[]> {
    await this.assertPastoralRn06(usuario);

    const rows = await this.prisma.solicitudAcompanamientoRecord.findMany({
      where: {
        iglesiaId: usuario.iglesiaId!,
        ...(estado ? { estado } : {})
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        usuario: {
          select: {
            email: true,
            persona: {
              select: {
                nombre: true,
                apellido: true,
                telefonoNormalizado: true
              }
            }
          }
        },
        persona: {
          select: {
            nombre: true,
            apellido: true,
            telefonoNormalizado: true
          }
        },
        atendidaPor: {
          select: { email: true }
        }
      }
    });

    const salida: SolicitudAcompanamientoPastoralDto[] = [];
    for (const r of rows) {
      let mensajeDescifrado: string | null = null;
      if (r.mensajeCifrado) {
        try {
          mensajeDescifrado = await this.cipher.decrypt(r.mensajeCifrado);
        } catch {
          mensajeDescifrado = "[No se pudo descifrar el mensaje]";
        }
      }

      const persona = r.persona ?? r.usuario.persona ?? null;
      const nombreCompleto = persona
        ? `${persona.nombre} ${persona.apellido}`.trim()
        : r.usuario.email.split("@")[0] ?? r.usuario.email;

      salida.push({
        id: r.id,
        usuarioId: r.usuarioId,
        personaId: r.personaId,
        solicitanteNombre: nombreCompleto,
        solicitanteEmail: r.usuario.email,
        solicitanteTelefono: persona?.telefonoNormalizado ?? null,
        tipo: r.tipo as SolicitudAcompanamientoPastoralDto["tipo"],
        mensaje: mensajeDescifrado,
        preferenciaContacto:
          r.preferenciaContacto as SolicitudAcompanamientoPastoralDto["preferenciaContacto"],
        disponibilidadHoraria: r.disponibilidadHoraria,
        estado: r.estado as SolicitudAcompanamientoPastoralDto["estado"],
        atendidaPorEmail: r.atendidaPor?.email ?? null,
        atendidaEn: r.atendidaEn ? r.atendidaEn.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString()
      });
    }

    return salida;
  }

  public async actualizarEstadoSolicitud(
    usuario: AuthenticatedUser,
    id: string,
    estado: EstadoSolicitudAcompanamientoDto
  ): Promise<{ id: string; estado: EstadoSolicitudAcompanamientoDto; atendidaEn: string | null }> {
    await this.assertPastoralRn06(usuario);

    const existente = await this.prisma.solicitudAcompanamientoRecord.findFirst({
      where: { id, iglesiaId: usuario.iglesiaId! },
      select: { id: true }
    });
    if (!existente) {
      throw new NotFoundException("No se encontró la solicitud.");
    }

    const ahora = new Date();
    const esAtendida = estado === "ATENDIDA" || estado === "EN_CONTACTO";

    const actualizada = await this.prisma.solicitudAcompanamientoRecord.update({
      where: { id: existente.id },
      data: {
        estado,
        ...(esAtendida
          ? {
              atendidaPorUsuarioId: usuario.userId,
              atendidaEn: ahora
            }
          : {})
      },
      select: { id: true, estado: true, atendidaEn: true }
    });

    return {
      id: actualizada.id,
      estado: actualizada.estado as EstadoSolicitudAcompanamientoDto,
      atendidaEn: actualizada.atendidaEn
        ? actualizada.atendidaEn.toISOString()
        : null
    };
  }
}
