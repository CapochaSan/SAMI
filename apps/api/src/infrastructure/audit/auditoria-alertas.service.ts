import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { INotificationStrategy } from "@sami/application";
import {
  ActualizarPreferenciasAlertasAuditoriaDto,
  CategoriaAlertaAuditoriaDto,
  ModoEntregaAlertaAuditoriaDto,
  PreferenciasAlertasAuditoriaDto
} from "@sami/contracts";
import { Prisma } from "@prisma/client";
import { NOTIFICATION_STRATEGY } from "../persistence/persistence.tokens";
import { PushNotificationService } from "../notifications/push-notification.service";
import { PrismaService } from "../prisma/prisma.service";

export const DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA: PreferenciasAlertasAuditoriaDto =
  {
    canalEmail: true,
    canalPush: true,
    categorias: {
      cambiosRolPermisos: "INMEDIATA",
      eliminacionPersonas: "INMEDIATA",
      reversionesAuditoria: "INMEDIATA",
      cambiosMinisteriosAgenda: "DIGEST",
      cambiosCelulasConfig: "DIGEST"
    }
  };

const MODOS_VALIDOS = new Set<ModoEntregaAlertaAuditoriaDto>([
  "INMEDIATA",
  "DIGEST",
  "DESACTIVADA"
]);

function esModoValido(v: unknown): v is ModoEntregaAlertaAuditoriaDto {
  return typeof v === "string" && MODOS_VALIDOS.has(v as ModoEntregaAlertaAuditoriaDto);
}

export function esContenidoRn06(texto?: string | null): boolean {
  if (!texto) return false;
  const lower = texto.toLowerCase();
  return (
    lower.includes("confidencial") ||
    lower.includes("disciplina") ||
    lower.includes("proceso") ||
    lower.includes("secreto") ||
    lower.includes("consejeria") ||
    lower.includes("consejería") ||
    lower.includes("nota_pastoral") ||
    lower.includes("notapastoral")
  );
}

export function normalizarPreferenciasAlertasAuditoria(
  raw: unknown
): PreferenciasAlertasAuditoriaDto {
  if (!raw || typeof raw !== "object") {
    return {
      canalEmail: DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.canalEmail,
      canalPush: DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.canalPush,
      categorias: { ...DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.categorias }
    };
  }
  const obj = raw as Record<string, unknown>;
  const catsRaw =
    obj.categorias && typeof obj.categorias === "object"
      ? (obj.categorias as Record<string, unknown>)
      : {};
  const defaults = DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.categorias;

  return {
    canalEmail:
      typeof obj.canalEmail === "boolean"
        ? obj.canalEmail
        : DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.canalEmail,
    canalPush:
      typeof obj.canalPush === "boolean"
        ? obj.canalPush
        : DEFAULT_PREFERENCIAS_ALERTAS_AUDITORIA.canalPush,
    categorias: {
      cambiosRolPermisos: esModoValido(catsRaw.cambiosRolPermisos)
        ? catsRaw.cambiosRolPermisos
        : defaults.cambiosRolPermisos,
      eliminacionPersonas: esModoValido(catsRaw.eliminacionPersonas)
        ? catsRaw.eliminacionPersonas
        : defaults.eliminacionPersonas,
      reversionesAuditoria: esModoValido(catsRaw.reversionesAuditoria)
        ? catsRaw.reversionesAuditoria
        : defaults.reversionesAuditoria,
      cambiosMinisteriosAgenda: esModoValido(catsRaw.cambiosMinisteriosAgenda)
        ? catsRaw.cambiosMinisteriosAgenda
        : defaults.cambiosMinisteriosAgenda,
      cambiosCelulasConfig: esModoValido(catsRaw.cambiosCelulasConfig)
        ? catsRaw.cambiosCelulasConfig
        : defaults.cambiosCelulasConfig
    }
  };
}

export function mapearAccionACategoriaAlerta(
  accion: string,
  entidad?: string | null
): CategoriaAlertaAuditoriaDto | null {
  if (esContenidoRn06(accion) || esContenidoRn06(entidad)) {
    return null;
  }

  const acc = accion.toUpperCase();
  const ent = (entidad ?? "").toUpperCase();

  if (acc === "EVENTO_REVERTIDO") {
    return "reversionesAuditoria";
  }
  if (acc === "PERSONA_ELIMINADA_LOGICA") {
    return "eliminacionPersonas";
  }
  if (
    acc.includes("ROL_") ||
    acc.includes("PERMISOS") ||
    acc.includes("USUARIO_ESTADO") ||
    acc.includes("USUARIO_ELIMINADO") ||
    acc === "INVITACION_REVOCADA" ||
    acc === "CODIGO_TEMPORAL_REVOCADO"
  ) {
    return "cambiosRolPermisos";
  }
  if (
    ent === "MINISTERIO" ||
    ent === "AGENDA" ||
    acc.startsWith("MINISTERIO_") ||
    acc.startsWith("HORARIO_MINISTERIO_") ||
    acc.startsWith("REUNION_GENERAL_") ||
    acc.startsWith("EVENTO_AGENDA_")
  ) {
    return "cambiosMinisteriosAgenda";
  }
  if (
    ent === "CELULA" ||
    ent === "CONFIGURACION" ||
    ent === "IGLESIA" ||
    acc.startsWith("CELULA_") ||
    acc.startsWith("CONFIG_IGLESIA_")
  ) {
    return "cambiosCelulasConfig";
  }

  return null;
}

const ETIQUETA_CATEGORIA: Record<CategoriaAlertaAuditoriaDto, string> = {
  cambiosRolPermisos: "Cambios de rol y permisos",
  eliminacionPersonas: "Eliminación lógica de personas",
  reversionesAuditoria: "Reversiones de auditoría",
  cambiosMinisteriosAgenda: "Cambios en ministerios y agenda",
  cambiosCelulasConfig: "Cambios en células y configuración"
};

export interface EventoAlertaAuditoriaInput {
  id: string;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  resumen: string;
  actorUsuarioId?: string | null;
  createdAt?: Date;
}

@Injectable()
export class AuditoriaAlertasService {
  private readonly logger = new Logger(AuditoriaAlertasService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(NOTIFICATION_STRATEGY)
    private readonly notificationStrategy?: INotificationStrategy,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService
  ) {}

  public async obtenerPreferencias(
    usuarioId: string
  ): Promise<PreferenciasAlertasAuditoriaDto> {
    const row = await this.prisma.preferenciaNotificacionAdmin.findUnique({
      where: { usuarioId },
      select: { reglasAuditoria: true }
    });
    return normalizarPreferenciasAlertasAuditoria(row?.reglasAuditoria);
  }

  public async actualizarPreferencias(
    usuarioId: string,
    parcial: ActualizarPreferenciasAlertasAuditoriaDto
  ): Promise<PreferenciasAlertasAuditoriaDto> {
    const actual = await this.obtenerPreferencias(usuarioId);
    const next: PreferenciasAlertasAuditoriaDto = {
      canalEmail:
        typeof parcial.canalEmail === "boolean"
          ? parcial.canalEmail
          : actual.canalEmail,
      canalPush:
        typeof parcial.canalPush === "boolean"
          ? parcial.canalPush
          : actual.canalPush,
      categorias: {
        cambiosRolPermisos:
          parcial.categorias?.cambiosRolPermisos ??
          actual.categorias.cambiosRolPermisos,
        eliminacionPersonas:
          parcial.categorias?.eliminacionPersonas ??
          actual.categorias.eliminacionPersonas,
        reversionesAuditoria:
          parcial.categorias?.reversionesAuditoria ??
          actual.categorias.reversionesAuditoria,
        cambiosMinisteriosAgenda:
          parcial.categorias?.cambiosMinisteriosAgenda ??
          actual.categorias.cambiosMinisteriosAgenda,
        cambiosCelulasConfig:
          parcial.categorias?.cambiosCelulasConfig ??
          actual.categorias.cambiosCelulasConfig
      }
    };

    await this.prisma.preferenciaNotificacionAdmin.upsert({
      where: { usuarioId },
      create: {
        usuarioId,
        reglasAuditoria: next as unknown as Prisma.InputJsonValue
      },
      update: {
        reglasAuditoria: next as unknown as Prisma.InputJsonValue
      }
    });

    return next;
  }

  public despacharEnSegundoPlano(evento: EventoAlertaAuditoriaInput): void {
    const categoria = mapearAccionACategoriaAlerta(
      evento.accion,
      evento.entidad
    );
    if (!categoria) return;

    void this.ejecutarDespacho(evento, categoria).catch((err) => {
      this.logger.warn(
        `No se pudo despachar alerta de auditoría (${evento.accion}): ${err instanceof Error ? err.message : String(err)}`
      );
    });
  }

  public async ejecutarDespacho(
    evento: EventoAlertaAuditoriaInput,
    categoriaForzada?: CategoriaAlertaAuditoriaDto
  ): Promise<{ emailsEnviados: number; pushEnviados: number }> {
    const categoria =
      categoriaForzada ??
      mapearAccionACategoriaAlerta(evento.accion, evento.entidad);
    if (!categoria) {
      return { emailsEnviados: 0, pushEnviados: 0 };
    }

    const admins = await this.prisma.usuarioRecord.findMany({
      where: {
        activo: true,
        OR: [
          { esSuperAdmin: true },
          { rol: { in: ["ADMIN_PASTOR", "ADMIN_SISTEMA"] } }
        ]
      },
      select: {
        id: true,
        email: true,
        preferenciaNotificacionAdmin: {
          select: { reglasAuditoria: true }
        }
      }
    });

    if (admins.length === 0) {
      return { emailsEnviados: 0, pushEnviados: 0 };
    }

    const fechaStr = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Cordoba",
      dateStyle: "short",
      timeStyle: "short"
    }).format(evento.createdAt ?? new Date());

    const tituloCategoria = ETIQUETA_CATEGORIA[categoria];
    const asunto = `SAMI · Auditoría: ${tituloCategoria}`;
    const cuerpoTexto = [
      `Se registró un evento crítico en Auditoría del Sistema (${tituloCategoria}):`,
      "",
      `• Acción: ${evento.accion}`,
      `• Resumen: ${evento.resumen}`,
      `• Fecha y hora (AR): ${fechaStr}`,
      "",
      "Revisá el detalle completo en /admin/auditoria."
    ].join("\n");

    let emailsEnviados = 0;
    let pushEnviados = 0;

    await Promise.all(
      admins.map(async (admin) => {
        const prefs = normalizarPreferenciasAlertasAuditoria(
          admin.preferenciaNotificacionAdmin?.reglasAuditoria
        );
        if (prefs.categorias[categoria] !== "INMEDIATA") {
          return;
        }

        if (
          prefs.canalEmail &&
          typeof this.notificationStrategy?.enviarAlertaAuditoria === "function"
        ) {
          try {
            await this.notificationStrategy.enviarAlertaAuditoria({
              emailDestino: admin.email,
              asunto,
              cuerpoTexto
            });
            emailsEnviados += 1;
          } catch (err) {
            this.logger.warn(
              `Error email alerta auditoría (${admin.email}): ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }

        if (
          prefs.canalPush &&
          typeof this.pushService?.enviarAUsuario === "function"
        ) {
          try {
            await this.pushService.enviarAUsuario(admin.id, {
              title: `Auditoría · ${tituloCategoria}`,
              body: `${evento.resumen} (${fechaStr})`,
              url: "/admin/auditoria"
            });
            pushEnviados += 1;
          } catch (err) {
            this.logger.warn(
              `Error push alerta auditoría (${admin.id}): ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
      })
    );

    return { emailsEnviados, pushEnviados };
  }

  public async obtenerEventosParaDigest(
    usuarioId: string,
    desde: Date
  ): Promise<
    Array<{
      id: string;
      accion: string;
      resumen: string;
      createdAt: string;
      categoria: CategoriaAlertaAuditoriaDto;
    }>
  > {
    const prefs = await this.obtenerPreferencias(usuarioId);
    const categoriasDigest = (
      Object.entries(prefs.categorias) as Array<
        [CategoriaAlertaAuditoriaDto, ModoEntregaAlertaAuditoriaDto]
      >
    )
      .filter(([, modo]) => modo === "DIGEST")
      .map(([cat]) => cat);

    if (categoriasDigest.length === 0) return [];

    const setDigest = new Set<CategoriaAlertaAuditoriaDto>(categoriasDigest);
    const rows = await this.prisma.auditoriaSistemaRecord.findMany({
      where: { createdAt: { gte: desde } },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        accion: true,
        entidad: true,
        resumen: true,
        createdAt: true
      }
    });

    const out: Array<{
      id: string;
      accion: string;
      resumen: string;
      createdAt: string;
      categoria: CategoriaAlertaAuditoriaDto;
    }> = [];

    for (const r of rows) {
      const cat = mapearAccionACategoriaAlerta(r.accion, r.entidad);
      if (cat && setDigest.has(cat)) {
        out.push({
          id: r.id,
          accion: r.accion,
          resumen: r.resumen,
          createdAt: r.createdAt.toISOString(),
          categoria: cat
        });
      }
      if (out.length >= 20) break;
    }
    return out;
  }
}
