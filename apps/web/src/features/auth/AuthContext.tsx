"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ApiClientError,
  guardarSesionWeb,
  limpiarSesionWeb,
  MENSAJE_SESION_VENCIDA,
  obtenerSesionWeb,
  registerWebSessionExpiredHandler
} from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { clearSamiQueryClient } from "../../shared/query/sami-query-client";
import {
  AuthResponseDto,
  LoginRequestSchema,
  UsuarioPerfilDto
} from "../../shared/contracts";

export interface WebAuthContextValue {
  usuario: UsuarioPerfilDto | null;
  cargando: boolean;
  avisoSesion: string | null;
  limpiarAvisoSesion: () => void;
  login: (email: string, password: string) => Promise<void>;
  aplicarSesionAuth: (respuesta: AuthResponseDto, redirigir?: boolean) => void;
  actualizarAvatarLocal: (avatarUrl: string | null) => void;
  logout: (aviso?: string) => void;
}

const WebAuthContext = createContext<WebAuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [usuario, setUsuario] = useState<UsuarioPerfilDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [avisoSesion, setAvisoSesion] = useState<string | null>(null);

  const logout = useCallback(
    (aviso?: string) => {
      limpiarSesionWeb();
      clearSamiQueryClient(queryClient);
      setUsuario(null);
      setAvisoSesion(aviso ?? null);
      router.replace("/login");
    },
    [queryClient, router]
  );

  useEffect(() => {
    registerWebSessionExpiredHandler((mensaje) => {
      logout(mensaje || MENSAJE_SESION_VENCIDA);
    });
    return () => {
      registerWebSessionExpiredHandler(null);
    };
  }, [logout]);

  useEffect(() => {
    let activo = true;

    async function hidratar() {
      const stored = obtenerSesionWeb();
      if (!stored) {
        if (activo) setCargando(false);
        return;
      }

      try {
        const perfil = await samiWebApi.obtenerPerfil();
        if (activo) {
          setUsuario(perfil);
        }
      } catch (error) {
        if (activo && error instanceof ApiClientError && error.statusCode === 401) {
          limpiarSesionWeb();
          clearSamiQueryClient(queryClient);
          setUsuario(null);
          setAvisoSesion(MENSAJE_SESION_VENCIDA);
        } else if (activo) {
          setUsuario(stored.usuario);
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    void hidratar();
    return () => {
      activo = false;
    };
  }, [queryClient]);

  const aplicarSesionAuth = useCallback(
    (respuesta: AuthResponseDto, redirigir = true) => {
      const prev = obtenerSesionWeb();
      if (
        prev &&
        (prev.usuario.id !== respuesta.usuario.id ||
          prev.usuario.iglesiaId !== respuesta.usuario.iglesiaId)
      ) {
        clearSamiQueryClient(queryClient);
      }
      guardarSesionWeb({
        accessToken: respuesta.accessToken,
        refreshToken: respuesta.refreshToken,
        usuario: respuesta.usuario
      });
      setAvisoSesion(null);
      setUsuario(respuesta.usuario);
      if (redirigir) {
        router.replace("/dashboard");
      }
    },
    [queryClient, router]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const validacion = LoginRequestSchema.safeParse({ email, password });
      if (!validacion.success) {
        throw new ApiClientError(
          400,
          validacion.error.issues[0]?.message ??
            "Por favor, revisá los datos ingresados."
        );
      }

      const respuesta = await samiWebApi.login(validacion.data);
      aplicarSesionAuth(respuesta, true);
    },
    [aplicarSesionAuth]
  );

  const limpiarAvisoSesion = useCallback(() => setAvisoSesion(null), []);

  const actualizarAvatarLocal = useCallback((avatarUrl: string | null) => {
    setUsuario((prev) => (prev ? { ...prev, avatarUrl } : prev));
    const stored = obtenerSesionWeb();
    if (stored) {
      guardarSesionWeb({
        ...stored,
        usuario: {
          ...stored.usuario,
          avatarUrl
        }
      });
    }
  }, []);

  const value = useMemo<WebAuthContextValue>(
    () => ({
      usuario,
      cargando,
      avisoSesion,
      limpiarAvisoSesion,
      login,
      aplicarSesionAuth,
      actualizarAvatarLocal,
      logout
    }),
    [
      usuario,
      cargando,
      avisoSesion,
      limpiarAvisoSesion,
      login,
      aplicarSesionAuth,
      actualizarAvatarLocal,
      logout
    ]
  );

  return (
    <WebAuthContext.Provider value={value}>{children}</WebAuthContext.Provider>
  );
}

export function useAuth(): WebAuthContextValue {
  const ctx = useContext(WebAuthContext);
  if (!ctx) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider.");
  }
  return ctx;
}
