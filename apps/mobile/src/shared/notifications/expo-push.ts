import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { AppTabKey } from "../../features/auth/permissions";
import { samiApi } from "../api/sami-api";

const STORAGE_EXPO_PUSH_TOKEN = "sami_expo_push_token";
let tokenEnMemoria: string | null = null;

try {
  if (typeof Notifications.setNotificationHandler === "function") {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false
      })
    });
  }
} catch {
  // En entornos de test/web sin módulo nativo ignoramos el handler global.
}

export async function obtenerExpoPushTokenGuardado(): Promise<string | null> {
  if (tokenEnMemoria) return tokenEnMemoria;
  try {
    const val = await SecureStore.getItemAsync(STORAGE_EXPO_PUSH_TOKEN);
    tokenEnMemoria = val ?? null;
    return tokenEnMemoria;
  } catch {
    return tokenEnMemoria;
  }
}

async function guardarExpoPushToken(token: string | null): Promise<void> {
  tokenEnMemoria = token;
  try {
    if (token) {
      await SecureStore.setItemAsync(STORAGE_EXPO_PUSH_TOKEN, token);
    } else {
      await SecureStore.deleteItemAsync(STORAGE_EXPO_PUSH_TOKEN);
    }
  } catch {
    // Respaldo en memoria si SecureStore no está disponible.
  }
}

export interface ResultadoActivacionPush {
  ok: boolean;
  token?: string;
  motivo?: "EMULADOR" | "PERMISO_DENEGADO" | "ERROR";
  mensaje: string;
}

export async function activarNotificacionesExpo(): Promise<ResultadoActivacionPush> {
  if (!Device.isDevice) {
    return {
      ok: false,
      motivo: "EMULADOR",
      mensaje:
        "Las notificaciones push nativas solo funcionan en un celular físico (no están disponibles en emulador)."
    };
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Notificaciones SAMI",
        importance: Notifications.AndroidImportance.DEFAULT
      });
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return {
        ok: false,
        motivo: "PERMISO_DENEGADO",
        mensaje:
          "No se otorgó permiso para recibir notificaciones en este dispositivo."
      };
    }

    const tokenRes = await Notifications.getExpoPushTokenAsync();
    const expoPushToken = tokenRes.data;

    await samiApi.suscribirPushExpo({
      expoPushToken,
      userAgent: `Expo Mobile (${Platform.OS})`
    });
    await guardarExpoPushToken(expoPushToken);

    return {
      ok: true,
      token: expoPushToken,
      mensaje: "Notificaciones activadas en este celular."
    };
  } catch (err) {
    return {
      ok: false,
      motivo: "ERROR",
      mensaje:
        err instanceof Error
          ? err.message
          : "No pudimos registrar el dispositivo para notificaciones."
    };
  }
}

export async function desactivarNotificacionesExpo(
  ignorarErroresRed = false
): Promise<void> {
  const token = await obtenerExpoPushTokenGuardado();
  if (!token) return;
  try {
    await samiApi.desuscribirPushExpo(token);
  } catch (err) {
    if (!ignorarErroresRed) {
      throw err;
    }
  } finally {
    await guardarExpoPushToken(null);
  }
}

export function resolverRutaDesdeNotificacion(
  data: Record<string, unknown> | undefined
): AppTabKey | null {
  if (!data) return null;
  const raw =
    typeof data.ruta === "string"
      ? data.ruta
      : typeof data.url === "string"
        ? data.url
        : "";
  const ruta = raw.trim().toLowerCase();
  if (!ruta) return null;

  if (ruta.includes("tarea") || ruta.includes("ministerio")) {
    return "tareas";
  }
  if (ruta.includes("agenda") || ruta.includes("calendario")) {
    return "agenda";
  }
  if (ruta.includes("celula")) {
    return "celulas";
  }
  if (ruta.includes("clase") || ruta.includes("subgrupo")) {
    return "clases";
  }
  if (ruta.includes("familia")) {
    return "familias";
  }
  if (ruta.includes("seguimiento") || ruta.includes("bandeja")) {
    return "bandeja";
  }
  return null;
}

export function suscribirListenerNotificaciones(
  onNavigate: (tab: AppTabKey) => void
): () => void {
  if (typeof Notifications.addNotificationResponseReceivedListener !== "function") {
    return () => undefined;
  }

  let activo = true;

  try {
    if (typeof Notifications.getLastNotificationResponseAsync === "function") {
      void Notifications.getLastNotificationResponseAsync()
        .then((res) => {
          if (!activo || !res) return;
          const tab = resolverRutaDesdeNotificacion(
            res.notification.request.content.data as
              | Record<string, unknown>
              | undefined
          );
          if (tab) {
            onNavigate(tab);
          }
        })
        .catch(() => undefined);
    }

    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const tab = resolverRutaDesdeNotificacion(
          response.notification.request.content.data as
            | Record<string, unknown>
            | undefined
        );
        if (tab) {
          onNavigate(tab);
        }
      }
    );

    return () => {
      activo = false;
      sub.remove();
    };
  } catch {
    return () => undefined;
  }
}
