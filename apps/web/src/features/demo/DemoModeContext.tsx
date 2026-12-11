"use client";

import {
  createContext,
  FormEvent,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { useRouter } from "next/navigation";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  InicializarIglesiaSchema,
  InvitacionResumenDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";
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
    descripcion: "Alta de visitante en 20 segundos (RN-01)",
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
    titulo: "3. Ministerios Drag & Drop",
    descripcion: "Organizar equipos respetando RN-03",
    href: "/ministerios"
  },
  {
    numero: 4,
    titulo: "4. Consejería confidencial",
    descripcion: "Conocé la ficha pastoral y reportes",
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
  const [errorInvitacion, setErrorInvitacion] = useState<string | null>(null);
  const [procesandoInvitacion, setProcesandoInvitacion] = useState(false);

  // Estado modal nueva iglesia
  const [nombreIglesia, setNombreIglesia] = useState("");
  const [localidadIglesia, setLocalidadIglesia] = useState("");
  const [errorIglesia, setErrorIglesia] = useState<string | null>(null);
  const [creandoIglesia, setCreandoIglesia] = useState(false);

  const [celebracion, setCelebracion] = useState<string | null>(null);

  useEffect(() => {
    if (!modalInvitacion || !isDemoMode) return;
    setCargandoInvitaciones(true);
    setErrorInvitacion(null);
    void samiWebApi
      .listarMisInvitacionesPendientes()
      .then((lista) => setInvitacionesMias(lista))
      .catch(() => setInvitacionesMias([]))
      .finally(() => setCargandoInvitaciones(false));
  }, [modalInvitacion, isDemoMode]);

  async function aceptarPorToken(token: string) {
    setErrorInvitacion(null);
    setProcesandoInvitacion(true);
    try {
      const authRes = await samiWebApi.aceptarInvitacion(token.trim());
      setModalInvitacion(false);
      setTokenManual("");
      setCelebracion("¡Bienvenido! Tu cuenta ya está vinculada a tu iglesia.");
      aplicarSesionAuth(authRes, true);
    } catch (err) {
      setErrorInvitacion(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos aceptar esa invitación."
      );
    } finally {
      setProcesandoInvitacion(false);
    }
  }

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
        subtitle="Si un Pastor o Administrador te invitó, aceptá con un clic o pegá tu código."
        onClose={() => setModalInvitacion(false)}
      >
        <div className="space-y-5">
          {errorInvitacion ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorInvitacion}
            </div>
          ) : null}

          {cargandoInvitaciones ? (
            <p className="text-base text-[#57534E]">
              Buscando invitaciones pendientes para tu correo...
            </p>
          ) : invitacionesMias.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
                Invitaciones encontradas para tu correo
              </p>
              {invitacionesMias.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-teal bg-brand-teal/10 p-4"
                >
                  <div>
                    <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                      {inv.iglesiaNombre ?? "Iglesia en SAMI"}
                    </p>
                    <p className="text-sm text-[#57534E] dark:text-stone-300">
                      Rol asignado: {inv.rolAsignado}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={procesandoInvitacion}
                    onClick={() => void aceptarPorToken(inv.token)}
                    className="min-h-[48px] rounded-xl bg-brand-petrol px-5 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
                  >
                    Aceptar ahora
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-[#F9F7F3] p-4 text-base text-[#57534E] dark:bg-[#141615] dark:text-stone-300">
              No detectamos invitaciones automáticas todavía. Si te pasaron un
              código, ingresalo aquí abajo:
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void aceptarPorToken(tokenManual);
            }}
            className="space-y-3 border-t border-[#E7E5E0] pt-4 dark:border-[#2E3331]"
          >
            <label
              htmlFor="demo-token-inv"
              className="block text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Código de invitación
            </label>
            <input
              id="demo-token-inv"
              type="text"
              required
              value={tokenManual}
              onChange={(e) => setTokenManual(e.target.value)}
              placeholder="Ej. inv-a1b2c3d4e5..."
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
            <button
              type="submit"
              disabled={procesandoInvitacion || tokenManual.trim().length < 8}
              className="min-h-[48px] w-full rounded-xl bg-brand-petrol px-5 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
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
              className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorIglesia}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="nueva-iglesia-nombre"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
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
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <div>
            <label
              htmlFor="nueva-iglesia-loc"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Localidad / Ciudad
            </label>
            <input
              id="nueva-iglesia-loc"
              type="text"
              value={localidadIglesia}
              onChange={(e) => setLocalidadIglesia(e.target.value)}
              placeholder="Ej. Río Segundo, Córdoba"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <button
            type="submit"
            disabled={creandoIglesia}
            className="min-h-[52px] w-full rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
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
      className="mb-6 rounded-2xl border-2 border-brand-amber bg-white p-5 dark:border-brand-amber dark:bg-[#1E2120]"
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-amber px-3 py-0.5 text-sm font-bold text-white">
              Modo Demostración Guiado
            </span>
            <span className="text-sm font-semibold text-brand-petrol dark:text-brand-teal">
              {pasosCompletados.length}/4 pasos explorados
            </span>
          </div>
          <p className="mt-2 text-base text-[#18181B] dark:text-[#F4F4F5]">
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
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-4 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
          >
            <span aria-hidden="true">✉</span>
            <span>Tengo una invitación</span>
          </button>
          <button
            type="button"
            onClick={abrirModalNuevaIglesia}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-[#F9F7F3] px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/10 dark:border-brand-teal dark:bg-[#141615] dark:text-brand-teal"
          >
            <span aria-hidden="true">⛪</span>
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
                  ? "border-brand-teal bg-brand-teal/10"
                  : "border-[#E7E5E0] bg-[#F9F7F3] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  {paso.titulo}
                </span>
                {listo ? (
                  <span className="text-xs font-bold text-brand-petrol dark:text-brand-teal">
                    ✓
                  </span>
                ) : null}
              </div>
              <span className="mt-0.5 text-xs text-[#57534E] dark:text-stone-300">
                {paso.descripcion}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
