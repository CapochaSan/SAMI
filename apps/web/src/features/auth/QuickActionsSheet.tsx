"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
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
  onClose: () => void;
}

export function QuickActionsSheet({
  open,
  usuario,
  onClose
}: QuickActionsSheetProps) {
  const router = useRouter();
  const [modo, setModo] = useState<"menu" | "visitante">("menu");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [mostrarOpcional, setMostrarOpcional] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [celebracion, setCelebracion] = useState<string | null>(null);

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
      email: email.trim().length > 0 ? email.trim() : null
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
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setModo("visitante")}
              className="flex min-h-[60px] w-full items-center gap-4 rounded-2xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 py-3 text-left transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:hover:border-brand-teal"
            >
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-petrol text-xl font-bold text-white"
              >
                +
              </span>
              <div>
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  Nuevo Visitante
                </p>
                <p className="text-sm text-[#57534E] dark:text-stone-300">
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
                className="flex min-h-[60px] w-full items-center gap-4 rounded-2xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 py-3 text-left transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:hover:border-brand-teal"
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-amber text-xl font-bold text-white"
                >
                  ☎
                </span>
                <div>
                  <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    Registrar Contacto
                  </p>
                  <p className="text-sm text-[#57534E] dark:text-stone-300">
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
                className="flex min-h-[60px] w-full items-center gap-4 rounded-2xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 py-3 text-left transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:hover:border-brand-teal"
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-petrol text-xl font-bold text-white"
                >
                  📊
                </span>
                <div>
                  <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    Reportes y Exportación
                  </p>
                  <p className="text-sm text-[#57534E] dark:text-stone-300">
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
                className="flex min-h-[60px] w-full items-center gap-4 rounded-2xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 py-3 text-left transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:hover:border-brand-teal"
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-teal text-xl font-bold text-white"
                >
                  🔒
                </span>
                <div>
                  <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    Nueva Nota Confidencial
                  </p>
                  <p className="text-sm text-[#57534E] dark:text-stone-300">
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
              className="flex min-h-[56px] w-full items-center gap-4 rounded-2xl border border-[#E7E5E0] bg-white px-4 py-3 text-left transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120]"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-200 text-lg text-[#18181B] dark:bg-stone-800 dark:text-[#F4F4F5]"
              >
                ⚙
              </span>
              <div>
                <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  Configuración y Tema
                </p>
                <p className="text-sm text-[#57534E] dark:text-stone-300">
                  Tema claro/oscuro e instalación de la app
                </p>
              </div>
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void manejarAltaVisitante(e)} className="space-y-4">
            {errorForm ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
              >
                {errorForm}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="quick-nombre"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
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
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-apellido"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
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
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-telefono"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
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
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <button
              type="button"
              onClick={() => setMostrarOpcional((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-2 text-base font-semibold text-brand-petrol hover:underline dark:text-brand-teal"
            >
              <span>{mostrarOpcional ? "− Ocultar correo opcional" : "+ Agregar correo electrónico (opcional)"}</span>
            </button>

            {mostrarOpcional ? (
              <div>
                <label
                  htmlFor="quick-email"
                  className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Correo electrónico (opcional)
                </label>
                <input
                  id="quick-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maria@ejemplo.com"
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
                />
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModo("menu")}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#E7E5E0] px-5 text-base font-semibold text-[#57534E] hover:bg-stone-100 dark:border-[#2E3331] dark:text-stone-200 dark:hover:bg-stone-800"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={enviando}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-base font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
              >
                <span aria-hidden="true">✓</span>
                <span>{enviando ? "Guardando..." : "Registrar Visitante"}</span>
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
