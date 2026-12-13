"use client";

import {
  Award,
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
  EstadoCivilDto,
  RegistrarMiembroDirectoSchema,
  RegistrarVisitanteSchema,
  RolSistema,
  SexoDto,
  TipoIncorporacionDto,
  UsuarioPerfilDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";

export interface QuickActionsSheetProps {
  open: boolean;
  usuario: UsuarioPerfilDto;
  initialMode?: "menu" | "visitante" | "miembro";
  onClose: () => void;
}

export function QuickActionsSheet({
  open,
  usuario,
  initialMode = "menu",
  onClose
}: QuickActionsSheetProps) {
  const router = useRouter();
  const [modo, setModo] = useState<"menu" | "visitante" | "miembro">(
    initialMode
  );
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [mostrarOpcional, setMostrarOpcional] = useState(false);

  // Campos extra para alta directa de Miembro Bautizado
  const [fechaVisitaMiembro, setFechaVisitaMiembro] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [sexo, setSexo] = useState<SexoDto | "">("");
  const [estadoCivil, setEstadoCivil] = useState<EstadoCivilDto | "">("");
  const [tipoIncorporacion, setTipoIncorporacion] =
    useState<TipoIncorporacionDto>("BAUTISMO_LOCAL");
  const [fechaBautismo, setFechaBautismo] = useState("");
  const [iglesiaOrigen, setIglesiaOrigen] = useState("");
  const [notaPastoral, setNotaPastoral] = useState("");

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

  function limpiarCampos() {
    setNombre("");
    setApellido("");
    setTelefono("");
    setEmail("");
    setMostrarOpcional(false);
    setFechaVisitaMiembro("");
    setFechaNacimiento("");
    setSexo("");
    setEstadoCivil("");
    setTipoIncorporacion("BAUTISMO_LOCAL");
    setFechaBautismo("");
    setIglesiaOrigen("");
    setNotaPastoral("");
    setErrorForm(null);
  }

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
      telefono: telefono.trim().length > 0 ? telefono.trim() : null,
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
        telefono: validacion.data.telefono ?? null,
        fechaVisita: validacion.data.fechaVisita.toISOString(),
        email: validacion.data.email ?? null
      });

      const mensaje = resultado.esReingresoOExistente
        ? `¡Qué alegría! ${resultado.nombreCompleto} ya estaba registrado. Sumamos su visita de hoy.`
        : `¡Listo! Registramos a ${resultado.nombreCompleto} y avisamos al equipo de bienvenida.`;

      limpiarCampos();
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

  async function manejarAltaMiembroDirecto(event: FormEvent) {
    event.preventDefault();
    setErrorForm(null);

    const payload = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      telefono: telefono.trim().length > 0 ? telefono.trim() : null,
      email: email.trim().length > 0 ? email.trim() : null,
      fechaVisita: fechaVisitaMiembro
        ? new Date(`${fechaVisitaMiembro}T12:00:00.000Z`)
        : null,
      fechaNacimiento: fechaNacimiento
        ? new Date(`${fechaNacimiento}T12:00:00.000Z`)
        : null,
      sexo: sexo || null,
      estadoCivil: estadoCivil || null,
      tipoIncorporacion,
      fechaBautismo: fechaBautismo
        ? new Date(`${fechaBautismo}T12:00:00.000Z`)
        : null,
      iglesiaOrigen:
        iglesiaOrigen.trim().length > 0 ? iglesiaOrigen.trim() : null,
      notaPastoral:
        notaPastoral.trim() ||
        "Miembro bautizado cargado directamente en el sistema.",
      aprobadorUsuarioId: usuario.id
    };

    const validacion = RegistrarMiembroDirectoSchema.safeParse(payload);
    if (!validacion.success) {
      setErrorForm(
        validacion.error.issues[0]?.message ??
          "Revisá los datos ingresados del miembro."
      );
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.registrarMiembroDirecto({
        nombre: validacion.data.nombre,
        apellido: validacion.data.apellido,
        telefono: validacion.data.telefono ?? null,
        email: validacion.data.email ?? null,
        fechaVisita: validacion.data.fechaVisita
          ? validacion.data.fechaVisita.toISOString()
          : null,
        fechaNacimiento: validacion.data.fechaNacimiento
          ? validacion.data.fechaNacimiento.toISOString()
          : null,
        sexo: validacion.data.sexo ?? null,
        estadoCivil: validacion.data.estadoCivil ?? null,
        tipoIncorporacion: validacion.data.tipoIncorporacion,
        fechaBautismo: validacion.data.fechaBautismo
          ? validacion.data.fechaBautismo.toISOString()
          : null,
        iglesiaOrigen: validacion.data.iglesiaOrigen ?? null,
        notaPastoral: validacion.data.notaPastoral
      });

      limpiarCampos();
      setModo("menu");
      onClose();
      setCelebracion(res.mensaje);
      router.refresh();
    } catch (error) {
      setErrorForm(
        error instanceof ApiClientError
          ? error.message
          : "No pudimos registrar el miembro en este momento."
      );
    } finally {
      setEnviando(false);
    }
  }

  const tituloSheet =
    modo === "menu"
      ? "Acciones rápidas"
      : modo === "visitante"
        ? "Registrar Visitante Nuevo"
        : "Registrar Miembro Bautizado";

  const subtituloSheet =
    modo === "menu"
      ? "Elegí la tarea pastoral que querés realizar ahora."
      : modo === "visitante"
        ? "Solo nombre, apellido y teléfono para una recepción ágil."
        : "Cargá directamente a un miembro ya bautizado que aún no figuraba en SAMI.";

  return (
    <>
      <CelebrationFeedback
        visible={Boolean(celebracion)}
        message={celebracion ?? ""}
        onComplete={() => setCelebracion(null)}
      />

      <BottomSheet
        open={open}
        title={tituloSheet}
        subtitle={subtituloSheet}
        onClose={cerrarYResetear}
        closeOnBackdropClick={modo === "menu"}
      >
        {modo === "menu" ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setErrorForm(null);
                setModo("visitante");
              }}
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
                  setErrorForm(null);
                  setModo("miembro");
                }}
                className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 text-left transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725] dark:hover:border-[#33A1A6]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                >
                  <Award className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Registrar Miembro
                  </p>
                  <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Alta directa como Miembro Bautizado (fecha de bautismo
                    opcional)
                  </p>
                </div>
              </button>
            ) : null}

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
        ) : modo === "visitante" ? (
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
                placeholder="Ingresá el nombre"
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
                placeholder="Ingresá el apellido"
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-telefono"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Teléfono celular (opcional)
              </label>
              <input
                id="quick-telefono"
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej. +54 9 351 555-1234 (dejalo vacío si no tiene)"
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

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
              {initialMode === "visitante" && esLiderOPastor ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorForm(null);
                    setModo("menu");
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/70 dark:text-[#7DD3DF] dark:hover:bg-[#005A70]/25"
                >
                  Más acciones (Miembro, reportes...)
                </button>
              ) : (
                <span className="hidden sm:inline" />
              )}

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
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
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => void manejarAltaMiembroDirecto(e)}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="miembro-nombre"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Nombre *
                </label>
                <input
                  id="miembro-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ingresá el nombre"
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div>
                <label
                  htmlFor="miembro-apellido"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Apellido *
                </label>
                <input
                  id="miembro-apellido"
                  type="text"
                  required
                  value={apellido}
                  onChange={(e) => setApellido(e.target.value)}
                  placeholder="Ingresá el apellido"
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="miembro-telefono"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Teléfono celular (opcional)
                </label>
                <input
                  id="miembro-telefono"
                  type="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="+54 9 351 555-1234 (opcional)"
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div>
                <label
                  htmlFor="miembro-email"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Correo electrónico (opcional)
                </label>
                <input
                  id="miembro-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="roberto@ejemplo.com"
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="miembro-nac"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Nacimiento
                </label>
                <input
                  id="miembro-nac"
                  type="date"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div>
                <label
                  htmlFor="miembro-sexo"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Sexo
                </label>
                <select
                  id="miembro-sexo"
                  value={sexo}
                  onChange={(e) => setSexo(e.target.value as SexoDto | "")}
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Sin especificar</option>
                  <option value="MASCULINO">Masculino</option>
                  <option value="FEMENINO">Femenino</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="miembro-ec"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Estado Civil
                </label>
                <select
                  id="miembro-ec"
                  value={estadoCivil}
                  onChange={(e) =>
                    setEstadoCivil(e.target.value as EstadoCivilDto | "")
                  }
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Sin especificar</option>
                  <option value="SOLTERO">Soltero/a</option>
                  <option value="CASADO">Casado/a</option>
                  <option value="UNION_DE_HECHO">Unión de hecho</option>
                  <option value="DIVORCIADO">Divorciado/a</option>
                  <option value="VIUDO">Viudo/a</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="miembro-tipo"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Tipo de incorporación *
                </label>
                <select
                  id="miembro-tipo"
                  value={tipoIncorporacion}
                  onChange={(e) =>
                    setTipoIncorporacion(e.target.value as TipoIncorporacionDto)
                  }
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="BAUTISMO_LOCAL">Bautismo Local</option>
                  <option value="TRASLADO_CERTIFICADO">
                    Traslado Certificado
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="miembro-bautismo"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Fecha de bautismo (opcional)
                </label>
                <input
                  id="miembro-bautismo"
                  type="date"
                  value={fechaBautismo}
                  onChange={(e) => setFechaBautismo(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Dejalo vacío si no recuerda la fecha exacta.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
              <div className="flex flex-col">
                <label
                  htmlFor="miembro-primera-visita"
                  className="mb-1 block truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Primera visita (opcional)
                </label>
                <input
                  id="miembro-primera-visita"
                  type="date"
                  value={fechaVisitaMiembro}
                  onChange={(e) => setFechaVisitaMiembro(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Dejalo vacío si es miembro antiguo y no se conoce la fecha.
                </p>
              </div>

              <div className="flex flex-col">
                <label
                  htmlFor="miembro-iglesia-origen"
                  className="mb-1 block truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Iglesia de bautismo (opcional)
                </label>
                <input
                  id="miembro-iglesia-origen"
                  type="text"
                  value={iglesiaOrigen}
                  onChange={(e) => setIglesiaOrigen(e.target.value)}
                  placeholder="Ej. Iglesia Evangélica Central"
                  className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Podés agregarla después desde la ficha.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="miembro-nota"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Nota pastoral (opcional)
              </label>
              <input
                id="miembro-nota"
                type="text"
                value={notaPastoral}
                onChange={(e) => setNotaPastoral(e.target.value)}
                placeholder="Ej. Miembro histórico de la congregación"
                className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModo("menu")}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={enviando}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
              >
                <Award aria-hidden="true" className="h-4 w-4" />
                <span>
                  {enviando ? "Registrando..." : "Registrar Miembro"}
                </span>
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </>
  );
}
