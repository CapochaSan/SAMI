import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import * as webpush from "web-push";
import { PrismaService } from "../prisma/prisma.service";

export type CategoriaNotificacionPush =
  | "recordatoriosAsistencia"
  | "tareasAsignadas"
  | "reunionesGenerales"
  | "reunionesMinisterio";

export interface PreferenciasNotificacionesUsuario {
  recordatoriosAsistencia: boolean;
  tareasAsignadas: boolean;
  reunionesGenerales: boolean;
  reunionesMinisterio: boolean;
  anticipacionMinutos: 15 | 30 | 60 | 1440;
}

export const DEFAULT_PREFERENCIAS_NOTIFICACIONES: PreferenciasNotificacionesUsuario =
  {
    recordatoriosAsistencia: true,
    tareasAsignadas: true,
    reunionesGenerales: true,
    reunionesMinisterio: true,
    anticipacionMinutos: 30
  };

export function normalizarPreferenciasNotificaciones(
  raw: unknown
): PreferenciasNotificacionesUsuario {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_PREFERENCIAS_NOTIFICACIONES };
  }
  const obj = raw as Record<string, unknown>;
  const anticipacion = Number(obj.anticipacionMinutos);
  const anticipacionValida: 15 | 30 | 60 | 1440 =
    anticipacion === 15 ||
    anticipacion === 30 ||
    anticipacion === 60 ||
    anticipacion === 1440
      ? anticipacion
      : DEFAULT_PREFERENCIAS_NOTIFICACIONES.anticipacionMinutos;

  return {
    recordatoriosAsistencia:
      typeof obj.recordatoriosAsistencia === "boolean"
        ? obj.recordatoriosAsistencia
        : DEFAULT_PREFERENCIAS_NOTIFICACIONES.recordatoriosAsistencia,
    tareasAsignadas:
      typeof obj.tareasAsignadas === "boolean"
        ? obj.tareasAsignadas
        : DEFAULT_PREFERENCIAS_NOTIFICACIONES.tareasAsignadas,
    reunionesGenerales:
      typeof obj.reunionesGenerales === "boolean"
        ? obj.reunionesGenerales
        : DEFAULT_PREFERENCIAS_NOTIFICACIONES.reunionesGenerales,
    reunionesMinisterio:
      typeof obj.reunionesMinisterio === "boolean"
        ? obj.reunionesMinisterio
        : DEFAULT_PREFERENCIAS_NOTIFICACIONES.reunionesMinisterio,
    anticipacionMinutos: anticipacionValida
  };
}

export interface PushPayloadGenerico {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  categoria?: CategoriaNotificacionPush;
}

@Injectable()
export class PushNotificationService implements OnModuleInit {
  private readonly logger = new Logger(PushNotificationService.name);
  private vapidHabilitado = false;
  private publicKey = "";

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public onModuleInit(): void {
    const publicKey = (process.env.VAPID_PUBLIC_KEY ?? "").trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
    const subject =
      (process.env.VAPID_SUBJECT ?? "").trim() ||
      "mailto:contacto@iglesiariodevida.org";

    if (!publicKey || !privateKey) {
      this.logger.warn(
        "VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY no configuradas. Las notificaciones Web Push degradarán a log en consola."
      );
      this.vapidHabilitado = false;
      this.publicKey = "";
      return;
    }

    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.publicKey = publicKey;
      this.vapidHabilitado = true;
    } catch (err) {
      this.logger.warn(
        `No se pudieron inicializar las llaves VAPID (${err instanceof Error ? err.message : "error"}). Se degradará a log en consola.`
      );
      this.vapidHabilitado = false;
      this.publicKey = "";
    }
  }

  public obtenerPublicKey(): { publicKey: string; habilitado: boolean } {
    return {
      publicKey: this.publicKey,
      habilitado: this.vapidHabilitado
    };
  }

  public async suscribir(params: {
    usuarioId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string | null;
  }): Promise<{ ok: boolean }> {
    await this.prisma.suscripcionPushRecord.upsert({
      where: { endpoint: params.endpoint },
      create: {
        usuarioId: params.usuarioId,
        endpoint: params.endpoint,
        p256dh: params.p256dh,
        auth: params.auth,
        userAgent: params.userAgent ? params.userAgent.slice(0, 480) : null
      },
      update: {
        usuarioId: params.usuarioId,
        p256dh: params.p256dh,
        auth: params.auth,
        userAgent: params.userAgent ? params.userAgent.slice(0, 480) : null
      }
    });
    return { ok: true };
  }

  public async desuscribir(params: {
    usuarioId: string;
    endpoint: string;
  }): Promise<{ ok: boolean }> {
    await this.prisma.suscripcionPushRecord.deleteMany({
      where: {
        usuarioId: params.usuarioId,
        endpoint: params.endpoint
      }
    });
    return { ok: true };
  }

  public async enviarAUsuario(
    usuarioId: string,
    payload: PushPayloadGenerico
  ): Promise<void> {
    if (payload.categoria) {
      const user = await this.prisma.usuarioRecord.findUnique({
        where: { id: usuarioId },
        select: { preferenciasNotificaciones: true }
      });
      const prefs = normalizarPreferenciasNotificaciones(
        user?.preferenciasNotificaciones
      );
      if (!prefs[payload.categoria]) {
        return;
      }
    }

    const suscripciones = await this.prisma.suscripcionPushRecord.findMany({
      where: { usuarioId }
    });
    if (suscripciones.length === 0) return;

    const esExpoSub = (endpoint: string, p256dh: string) =>
      p256dh === "EXPO" ||
      endpoint.startsWith("ExponentPushToken[") ||
      endpoint.startsWith("ExpoPushToken[");

    const expoSubs = suscripciones.filter((s) =>
      esExpoSub(s.endpoint, s.p256dh)
    );
    const webSubs = suscripciones.filter(
      (s) => !esExpoSub(s.endpoint, s.p256dh)
    );

    if (expoSubs.length > 0) {
      const rutaDestino = payload.url ?? "/dashboard";
      await Promise.all(
        expoSubs.map(async (sub) => {
          try {
            const response = await fetch(
              "https://exp.host/--/api/v2/push/send",
              {
                method: "POST",
                headers: {
                  Accept: "application/json",
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({
                  to: sub.endpoint,
                  sound: "default",
                  title: payload.title,
                  body: payload.body,
                  data: {
                    url: rutaDestino,
                    ruta: rutaDestino
                  }
                })
              }
            );
            if (response.ok) {
              const json = (await response.json().catch(() => null)) as {
                data?: { details?: { error?: string } };
              } | null;
              if (json?.data?.details?.error === "DeviceNotRegistered") {
                await this.prisma.suscripcionPushRecord
                  .delete({ where: { id: sub.id } })
                  .catch(() => undefined);
              }
            }
          } catch (err: unknown) {
            this.logger.warn(
              `Error enviando Expo Push a ${sub.id}: ${err instanceof Error ? err.message : "desconocido"}`
            );
          }
        })
      );
    }

    if (webSubs.length === 0) return;

    if (!this.vapidHabilitado) {
      this.logger.log(
        `[Push Preview -> usuario ${usuarioId}] ${payload.title}: ${payload.body} (${payload.url ?? "/"})`
      );
      return;
    }

    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon ?? "/icons/icon-192x192.png",
      data: {
        url: payload.url ?? "/dashboard"
      }
    });

    await Promise.all(
      webSubs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            jsonPayload
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: unknown }).statusCode)
              : 0;
          if (statusCode === 410 || statusCode === 404) {
            await this.prisma.suscripcionPushRecord
              .delete({ where: { id: sub.id } })
              .catch(() => undefined);
          } else {
            this.logger.warn(
              `Error enviando Web Push a ${sub.id}: ${err instanceof Error ? err.message : "desconocido"}`
            );
          }
        }
      })
    );
  }

  public async enviarAPersona(
    personaId: string,
    payload: PushPayloadGenerico
  ): Promise<void> {
    const usuario = await this.prisma.usuarioRecord.findUnique({
      where: { personaId },
      select: { id: true, activo: true }
    });
    if (!usuario || !usuario.activo) return;
    await this.enviarAUsuario(usuario.id, payload);
  }
}
