"use client";

import {
  BarChart3,
  Check,
  Lock,
  PhoneCall,
  Plus,
  Settings
} from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  RegistrarVisitanteSchema,
  RolSistema,
  UsuarioPerfilDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";

export interface QuickActionsSheetProps {
  open: boolean;
  usuario: UsuarioPerfilDto;
  initialMode?: "menu" | "visitante";
  onClose: () => void;
}

export function QuickActionsSheet({
  open,
  usuario,
  initialMode = "menu",
  onClose
}: QuickActionsSheetProps) {
  const router = useRouter();
  const [modo, setModo] = useState<"menu" | "visitante">(initialMode);
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [mostrarOpcional, setMostrarOpcional] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [celebracion, setCelebracion] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setModo(initialMode);
      setErrorForm(null);
    }
  }, [open, initialMode]);

  const esLiderOPastor =
    usuario.rol === RolSistema.ADMIN_PASTOR ||
    usuario.rol === RolSistema.LIDER_MINISTERIO;

  function cerrarYResetear() {
    setModo("menu");
    setErrorForm(null);
    onClose();
  }

  async function manejarAltaVisitante(event: FormEvent) {
    event.preventDefault();
    setErrorForm(null);

    const payload = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      telefono: telefono.trim(),
      fechaVisita: new Date().toISOString(),
      email: email.trim().length > 0 ? email.trim() : null,
      autorId: usuario.id
    };

    const validacion = RegistrarVisitanteSchema.safeParse(payload);
    if (!validacion.success) {
      setErrorForm(
        validacion.error.issues[0]?.message ??
          "Revisá los datos ingresados del visitante."
      );
      return;
    }

    setEnviando(true);
    try {
      const resultado = await samiWebApi.registrarVisitante({
        nombre: validacion.data.nombre,
        apellido: validacion.data.apellido,
        telefono: validacion.data.telefono,
        fechaVisita: validacion.data.fechaVisita.toISOString(),
        email: validacion.data.email ?? null
      });

      const mensaje = resultado.esReingresoOExistente
        ? `¡Qué alegría! ${resultado.nombreCompleto} ya estaba registrado. Sumamos su visita de hoy.`
        : `¡Listo! Registramos a ${resultado.nombreCompleto} y avisamos al equipo de bienvenida.`;

      setNombre("");
      setApellido("");
      setTelefono("");
      setEmail("");
      setMostrarOpcional(false);
      setModo("menu");
      onClose();
      setCelebracion(mensaje);
      router.refresh();
    } catch (error) {
      setErrorForm(
        error instanceof ApiClientError
          ? error.message
          : "No pudimos registrar el visitante en este momento."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <CelebrationFeedback
        visible={Boolean(celebracion)}
        message={celebracion ?? ""}
        onComplete={() => setCelebracion(null)}
      />

      <BottomSheet
        open={open}
        title={
          modo === "menu" ? "Acciones rápidas" : "Registrar Visitante Nuevo"
        }
        subtitle={
          modo === "menu"
            ? "Elegí la tarea pastoral que querés realizar ahora."
            : "Solo nombre, apellido y teléfono para una recepción ágil."
        }
        onClose={cerrarYResetear}
      >
        {modo === "menu" ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setModo("visitante")}
              className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725] dark:hover:border-[#33A1A6]"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#005A70] text-white"
              >
                <Plus className="h-5 w-5" />
              </span>
              <div>
                <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Nuevo Visitante
                </p>
                <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  Alta rápida de bienvenida en recepción
                </p>
              </div>
            </button>

            {esLiderOPastor ? (
              <button
                type="button"
                onClick={() => {
                  cerrarYResetear();
                  router.push("/dashboard#seguimientos");
                }}
                className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725] dark:hover:border-[#33A1A6]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]"
                >
                  <PhoneCall className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Registrar Contacto
                  </p>
                  <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Ir a los seguimientos operativos pendientes
                  </p>
                </div>
              </button>
            ) : null}

            {esLiderOPastor ? (
              <button
                type="button"
                onClick={() => {
                  cerrarYResetear();
                  router.push("/reportes");
                }}
                className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725] dark:hover:border-[#33A1A6]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                >
                  <BarChart3 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Reportes y Exportación
                  </p>
                  <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Indicadores pastorales y descargas CSV / PDF
                  </p>
                </div>
              </button>
            ) : null}

            {usuario.esAncianoOPastor ? (
              <button
                type="button"
                onClick={() => {
                  cerrarYResetear();
                  router.push("/consejeria");
                }}
                className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725] dark:hover:border-[#33A1A6]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                >
                  <Lock className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Nueva Nota Confidencial
                  </p>
                  <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Abrir módulo de consejería cifrada
                  </p>
                </div>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                cerrarYResetear();
                router.push("/configuracion");
              }}
              className="flex min-h-[56px] w-full items-center gap-3.5 rounded-2xl border border-[#E6E3DC] bg-white px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <Settings className="h-5 w-5" />
              </span>
              <div>
                <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Configuración y Tema
                </p>
                <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  Tema claro/oscuro e instalación de la app
                </p>
              </div>
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => void manejarAltaVisitante(e)}
            className="space-y-4"
          >
            {errorForm ? (
              <div
                role="alert"
                className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
              >
                {errorForm}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="quick-nombre"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Nombre *
              </label>
              <input
                id="quick-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. María"
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-apellido"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Apellido *
              </label>
              <input
                id="quick-apellido"
                type="text"
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                placeholder="Ej. Fernández"
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-telefono"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Teléfono celular *
              </label>
              <input
                id="quick-telefono"
                type="tel"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej. +54 9 351 555-1234"
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            <button
              type="button"
              onClick={() => setMostrarOpcional((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
            >
              <span>
                {mostrarOpcional
                  ? "− Ocultar correo opcional"
                  : "+ Agregar correo electrónico (opcional)"}
              </span>
            </button>

            {mostrarOpcional ? (
              <div>
                <label
                  htmlFor="quick-email"
                  className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Correo electrónico (opcional)
                </label>
                <input
                  id="quick-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maria@ejemplo.com"
                  className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
                />
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() =>
                  initialMode === "visitante"
                    ? cerrarYResetear()
                    : setModo("menu")
                }
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
              >
                {initialMode === "visitante" ? "Cancelar" : "Volver"}
              </button>
              <button
                type="submit"
                disabled={enviando}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
              >
                <Check aria-hidden="true" className="h-4 w-4" />
                <span>
                  {enviando ? "Guardando..." : "Registrar Visitante"}
                </span>
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
