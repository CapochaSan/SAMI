"use client";

import { Building2, Camera, Check, Mail } from "lucide-react";
import {
  createContext,
  FormEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { useRouter } from "next/navigation";
import {
  ApiClientError,
  limpiarCacheYAlmacenamientoDemo
} from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  InicializarIglesiaSchema,
  InvitacionResumenDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";
import { QrCameraScanner } from "../../shared/ui/QrCameraScanner";
import { useAuth } from "../auth/AuthContext";

export interface DemoModeContextValue {
  isDemoMode: boolean;
  pasosCompletados: number[];
  marcarPaso: (paso: number) => void;
  abrirModalInvitacion: () => void;
  abrirModalNuevaIglesia: () => void;
}

const DemoModeContext = createContext<DemoModeContextValue | null>(null);

const PASOS_TUTORIAL = [
  {
    numero: 1,
    titulo: "1. Recepción rápida",
    descripcion: "Alta rápida de visitante en recepción",
    href: "/dashboard"
  },
  {
    numero: 2,
    titulo: "2. Seguimiento pastoral",
    descripcion: "Contactar pendientes y saludar cumpleaños",
    href: "/dashboard#seguimientos"
  },
  {
    numero: 3,
    titulo: "3. Ministerios y Equipos",
    descripcion: "Organizar equipos y roles de servicio",
    href: "/ministerios"
  },
  {
    numero: 4,
    titulo: "4. Consejería y reportes",
    descripcion: "Conocé los indicadores y reportes oficiales",
    href: "/reportes"
  }
] as const;

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const { usuario, aplicarSesionAuth } = useAuth();
  const isDemoMode = Boolean(
    usuario && usuario.estadoVinculacion === "SIN_IGLESIA"
  );

  const [pasosCompletados, setPasosCompletados] = useState<number[]>([1]);
  const [modalInvitacion, setModalInvitacion] = useState(false);
  const [modalIglesia, setModalIglesia] = useState(false);

  // Estado modal invitación
  const [invitacionesMias, setInvitacionesMias] = useState<
    InvitacionResumenDto[]
  >([]);
  const [cargandoInvitaciones, setCargandoInvitaciones] = useState(false);
  const [tokenManual, setTokenManual] = useState("");
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [errorInvitacion, setErrorInvitacion] = useState<string | null>(null);
  const [procesandoInvitacion, setProcesandoInvitacion] = useState(false);

  // Estado modal nueva iglesia
  const [nombreIglesia, setNombreIglesia] = useState("");
  const [localidadIglesia, setLocalidadIglesia] = useState("");
  const [errorIglesia, setErrorIglesia] = useState<string | null>(null);
  const [creandoIglesia, setCreandoIglesia] = useState(false);

  const [celebracion, setCelebracion] = useState<string | null>(null);

  useEffect(() => {
    if (!modalInvitacion) {
      setEscanerAbierto(false);
      return;
    }
    if (!isDemoMode) return;
    setCargandoInvitaciones(true);
    setErrorInvitacion(null);
    void samiWebApi
      .listarMisInvitacionesPendientes()
      .then((lista) => setInvitacionesMias(lista))
      .catch(() => setInvitacionesMias([]))
      .finally(() => setCargandoInvitaciones(false));
  }, [modalInvitacion, isDemoMode]);

  function extraerCodigoOInvitacion(raw: string): {
    tipo: "invitacion" | "taller";
    valor: string;
  } {
    let limpio = raw.trim();
    if (
      limpio.includes("codigo=") ||
      limpio.includes("invitacion=") ||
      limpio.startsWith("http://") ||
      limpio.startsWith("https://") ||
      limpio.startsWith("/")
    ) {
      try {
        const parsed = new URL(limpio, "https://sami.local");
        const paramCodigo = parsed.searchParams.get("codigo");
        if (paramCodigo?.trim()) {
          return { tipo: "taller", valor: paramCodigo.trim().toUpperCase() };
        }
        const paramInv = parsed.searchParams.get("invitacion");
        if (paramInv?.trim()) {
          limpio = paramInv.trim();
        }
      } catch {
        // Ignorar si no es URL parseable
      }
    }

    if (limpio.toLowerCase().startsWith("inv-") || limpio.length > 20) {
      return { tipo: "invitacion", valor: limpio };
    }
    return { tipo: "taller", valor: limpio.toUpperCase() };
  }

  const aceptarPorToken = useCallback(
    async (rawInput: string) => {
      const { tipo, valor } = extraerCodigoOInvitacion(rawInput);
      if (!valor) {
        setErrorInvitacion("Ingresá o escaneá un código válido.");
        return;
      }

      setErrorInvitacion(null);
      setProcesandoInvitacion(true);
      try {
        if (tipo === "invitacion") {
          const authRes = await samiWebApi.aceptarInvitacion(valor);
          await limpiarCacheYAlmacenamientoDemo();
          setEscanerAbierto(false);
          setModalInvitacion(false);
          setTokenManual("");
          setCelebracion("¡Bienvenido! Tu cuenta ya está vinculada a tu iglesia.");
          aplicarSesionAuth(authRes, true);
        } else {
          const res = await samiWebApi.unirsePorCodigo({ codigo: valor });
          if (res.accessToken && res.refreshToken && res.usuario) {
            aplicarSesionAuth(
              {
                accessToken: res.accessToken,
                refreshToken: res.refreshToken,
                expiresIn: res.expiresIn ?? 900,
                usuario: res.usuario
              },
              false
            );
          }
          await limpiarCacheYAlmacenamientoDemo();
          setEscanerAbierto(false);
          setModalInvitacion(false);
          setTokenManual("");
          setCelebracion(res.mensaje);
          window.location.assign("/dashboard");
        }
      } catch (err) {
        setErrorInvitacion(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos validar ese código o invitación."
        );
      } finally {
        setProcesandoInvitacion(false);
      }
    },
    [aplicarSesionAuth]
  );

  const manejarQrDetectado = useCallback(
    (rawData: string) => {
      const { valor } = extraerCodigoOInvitacion(rawData);
      setEscanerAbierto(false);
      setTokenManual(valor);
      void aceptarPorToken(rawData);
    },
    [aceptarPorToken]
  );

  async function manejarCrearIglesia(e: FormEvent) {
    e.preventDefault();
    setErrorIglesia(null);

    const validacion = InicializarIglesiaSchema.safeParse({
      nombre: nombreIglesia,
      localidad: localidadIglesia
    });
    if (!validacion.success) {
      setErrorIglesia(
        validacion.error.issues[0]?.message ??
          "Revisá los datos de tu iglesia."
      );
      return;
    }

    setCreandoIglesia(true);
    try {
      const res = await samiWebApi.inicializarIglesia(validacion.data);
      setModalIglesia(false);
      setNombreIglesia("");
      setLocalidadIglesia("");
      setCelebracion(
        `¡Congregación creada! Ya administrás "${res.iglesia.nombre}".`
      );
      aplicarSesionAuth(res, true);
    } catch (err) {
      setErrorIglesia(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar la iglesia en este momento."
      );
    } finally {
      setCreandoIglesia(false);
    }
  }

  const value = useMemo<DemoModeContextValue>(
    () => ({
      isDemoMode,
      pasosCompletados,
      marcarPaso: (paso: number) =>
        setPasosCompletados((prev) =>
          prev.includes(paso) ? prev : [...prev, paso]
        ),
      abrirModalInvitacion: () => setModalInvitacion(true),
      abrirModalNuevaIglesia: () => setModalIglesia(true)
    }),
    [isDemoMode, pasosCompletados]
  );

  return (
    <DemoModeContext.Provider value={value}>
      <CelebrationFeedback
        visible={Boolean(celebracion)}
        message={celebracion ?? ""}
        onComplete={() => setCelebracion(null)}
      />

      {children}

      {/* BottomSheet: Tengo una invitación */}
      <BottomSheet
        open={modalInvitacion}
        title="Aceptar invitación a una iglesia"
        subtitle="Ingresá una invitación personal, un código temporal de taller (ej. RIO-BEE5) o escaneá el QR."
        onClose={() => {
          setEscanerAbierto(false);
          setModalInvitacion(false);
        }}
      >
        <div className="space-y-4">
          {errorInvitacion ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
            >
              {errorInvitacion}
            </div>
          ) : null}

          {cargandoInvitaciones ? (
            <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
              Buscando invitaciones pendientes para tu correo...
            </p>
          ) : invitacionesMias.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#005A70] dark:text-[#67C6D4]">
                Invitaciones encontradas para tu correo
              </p>
              {invitacionesMias.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/60 p-4 dark:border-[#1E4B55] dark:bg-[#0F2A30]"
                >
                  <div>
                    <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {inv.iglesiaNombre ?? "Iglesia en SAMI"}
                    </p>
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Rol asignado: {inv.rolAsignado}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={procesandoInvitacion}
                    onClick={() => void aceptarPorToken(inv.token)}
                    className="min-h-[44px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                  >
                    Aceptar ahora
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-[#F7F5F0] p-4 text-sm text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
              No detectamos invitaciones automáticas todavía. Si te pasaron un
              código, ingresalo aquí abajo:
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void aceptarPorToken(tokenManual);
            }}
            className="space-y-3 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]"
          >
            <label
              htmlFor="demo-token-inv"
              className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Código de invitación o taller
            </label>
            <input
              id="demo-token-inv"
              type="text"
              required
              value={tokenManual}
              onChange={(e) => setTokenManual(e.target.value)}
              placeholder="Ej. inv-a1b2c3d4e5... o RIO-BEE5"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />

            {escanerAbierto ? (
              <QrCameraScanner
                onScan={manejarQrDetectado}
                onClose={() => setEscanerAbierto(false)}
              />
            ) : (
              <button
                type="button"
                disabled={procesandoInvitacion}
                onClick={() => {
                  setErrorInvitacion(null);
                  setEscanerAbierto(true);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EFECE6] disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Camera className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                <span>Escanear QR con la cámara</span>
              </button>
            )}

            <button
              type="submit"
              disabled={procesandoInvitacion || tokenManual.trim().length < 4}
              className="min-h-[48px] w-full rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {procesandoInvitacion ? "Vinculando..." : "Confirmar código"}
            </button>
          </form>
        </div>
      </BottomSheet>

      {/* BottomSheet: Registrar una nueva iglesia */}
      <BottomSheet
        open={modalIglesia}
        title="Registrar una nueva iglesia"
        subtitle="Creá el espacio de tu congregación y quedá asignado como Pastor/Administrador inicial."
        onClose={() => setModalIglesia(false)}
      >
        <form
          onSubmit={(e) => void manejarCrearIglesia(e)}
          className="space-y-4"
        >
          {errorIglesia ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
            >
              {errorIglesia}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="nueva-iglesia-nombre"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre de la iglesia *
            </label>
            <input
              id="nueva-iglesia-nombre"
              type="text"
              required
              value={nombreIglesia}
              onChange={(e) => setNombreIglesia(e.target.value)}
              placeholder="Ej. Iglesia Cristiana Río de Vida"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="nueva-iglesia-loc"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Localidad / Ciudad
            </label>
            <input
              id="nueva-iglesia-loc"
              type="text"
              value={localidadIglesia}
              onChange={(e) => setLocalidadIglesia(e.target.value)}
              placeholder="Ej. Río Segundo, Córdoba"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <button
            type="submit"
            disabled={creandoIglesia}
            className="min-h-[48px] w-full rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
          >
            {creandoIglesia
              ? "Creando iglesia..."
              : "Crear Iglesia y Comenzar"}
          </button>
        </form>
      </BottomSheet>
    </DemoModeContext.Provider>
  );
}

export function useDemoMode(): DemoModeContextValue {
  const ctx = useContext(DemoModeContext);
  if (!ctx) {
    return {
      isDemoMode: false,
      pasosCompletados: [],
      marcarPaso: () => undefined,
      abrirModalInvitacion: () => undefined,
      abrirModalNuevaIglesia: () => undefined
    };
  }
  return ctx;
}

export function DemoTutorialBanner() {
  const router = useRouter();
  const {
    isDemoMode,
    pasosCompletados,
    marcarPaso,
    abrirModalInvitacion,
    abrirModalNuevaIglesia
  } = useDemoMode();

  if (!isDemoMode) return null;

  return (
    <section
      aria-label="Modo Demostración Guiado"
      className="mb-6 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
              Modo Demostración Guiado
            </span>
            <span className="text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
              {pasosCompletados.length}/4 pasos explorados
            </span>
          </div>
          <p className="mt-2 text-base text-[#1C1B18] dark:text-[#F3F2EE]">
            Estás explorando SAMI con{" "}
            <strong>datos ficticios locales</strong> sin modificar ninguna
            iglesia real. Cuando estés listo, vinculate con una invitación o
            creá tu congregación:
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5">
          <button
            type="button"
            onClick={abrirModalInvitacion}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <Mail aria-hidden="true" className="h-4 w-4" />
            <span>Tengo una invitación</span>
          </button>
          <button
            type="button"
            onClick={abrirModalNuevaIglesia}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
          >
            <Building2 aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
            <span>Registrar una nueva iglesia</span>
          </button>
        </div>
      </div>

      {/* Recorrido guiado en 4 pasos */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {PASOS_TUTORIAL.map((paso) => {
          const listo = pasosCompletados.includes(paso.numero);
          return (
            <button
              key={paso.numero}
              type="button"
              onClick={() => {
                marcarPaso(paso.numero);
                router.push(paso.href);
              }}
              className={`flex flex-col rounded-xl border p-3 text-left transition ${
                listo
                  ? "border-[#B7DDE3] bg-[#E6F2F4]/60 dark:border-[#1E4B55] dark:bg-[#0F2A30]"
                  : "border-[#EFECE6] bg-[#F7F5F0]/70 hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725]/70"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {paso.titulo}
                </span>
                {listo ? (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                  />
                ) : null}
              </div>
              <span className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {paso.descripcion}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
