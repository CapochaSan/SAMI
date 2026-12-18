import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import {
  ApiClientError,
  MENSAJE_SESION_VENCIDA,
  registerSessionExpiredListener,
  setAuthTokenCache
} from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  guardarSesionSegura,
  limpiarSesionSegura,
  obtenerSesionSegura
} from "../../shared/api/secure-storage";
import { LoginRequestSchema, UsuarioPerfilDto } from "../../shared/contracts";
import { desactivarNotificacionesExpo } from "../../shared/notifications/expo-push";

export interface AuthContextValue {
  usuario: UsuarioPerfilDto | null;
  cargandoSesion: boolean;
  avisoSesion: string | null;
  limpiarAvisoSesion: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: (aviso?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [usuario, setUsuario] = useState<UsuarioPerfilDto | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [avisoSesion, setAvisoSesion] = useState<string | null>(null);

  const cerrarSesionInterno = useCallback(async (aviso?: string) => {
    await desactivarNotificacionesExpo(true);
    setAuthTokenCache(null);
    await limpiarSesionSegura();
    setUsuario(null);
    setAvisoSesion(aviso ?? null);
  }, []);

  useEffect(() => {
    registerSessionExpiredListener((mensaje) => {
      void cerrarSesionInterno(mensaje || MENSAJE_SESION_VENCIDA);
    });

    return () => {
      registerSessionExpiredListener(null);
    };
  }, [cerrarSesionInterno]);

  useEffect(() => {
    let activo = true;

    async function hidratarSesion() {
      try {
        const stored = await obtenerSesionSegura();
        if (!stored) {
          return;
        }
        setAuthTokenCache(stored.accessToken);
        const perfilActualizado = await samiApi.obtenerPerfil();
        if (activo) {
          setUsuario(perfilActualizado);
        }
      } catch (error) {
        if (activo && error instanceof ApiClientError && error.statusCode === 401) {
          await cerrarSesionInterno(MENSAJE_SESION_VENCIDA);
        }
      } finally {
        if (activo) {
          setCargandoSesion(false);
        }
      }
    }

    void hidratarSesion();
    return () => {
      activo = false;
    };
  }, [cerrarSesionInterno]);

  const login = useCallback(async (email: string, password: string) => {
    const validacion = LoginRequestSchema.safeParse({ email, password });
    if (!validacion.success) {
      const primerMensaje =
        validacion.error.issues[0]?.message ??
        "Por favor, revisá el correo y la contraseña ingresados.";
      throw new ApiClientError(400, primerMensaje);
    }

    const respuesta = await samiApi.login(validacion.data);
    setAuthTokenCache(respuesta.accessToken);
    await guardarSesionSegura({
      accessToken: respuesta.accessToken,
      refreshToken: respuesta.refreshToken,
      usuario: respuesta.usuario
    });
    setAvisoSesion(null);
    setUsuario(respuesta.usuario);
  }, []);

  const limpiarAvisoSesion = useCallback(() => {
    setAvisoSesion(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      usuario,
      cargandoSesion,
      avisoSesion,
      limpiarAvisoSesion,
      login,
      logout: cerrarSesionInterno
    }),
    [
      usuario,
      cargandoSesion,
      avisoSesion,
      limpiarAvisoSesion,
      login,
      cerrarSesionInterno
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider.");
  }
  return ctx;
}
