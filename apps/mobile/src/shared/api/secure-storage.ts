import * as SecureStore from "expo-secure-store";
import { UsuarioPerfilDto } from "../contracts";

const SESSION_KEY = "sami_mobile_auth_session_v1";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  usuario: UsuarioPerfilDto;
}

export async function guardarSesionSegura(
  session: StoredSession
): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function obtenerSesionSegura(): Promise<StoredSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.accessToken || !parsed.usuario?.id || !parsed.usuario?.rol) {
      return null;
    }
    return parsed as StoredSession;
  } catch {
    return null;
  }
}

export async function limpiarSesionSegura(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch {
    // Ignorar error de limpieza si la clave ya no existe
  }
}
