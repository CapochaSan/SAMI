"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CrearInvitacionSchema,
  InvitacionResumenDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";

const ETIQUETA_ROL: Record<string, string> = {
  ADMIN_PASTOR: "Pastor / Administrador",
  LIDER_MINISTERIO: "Líder de Ministerio",
  SERVIDOR: "Servidor",
  MIEMBRO: "Miembro"
};

export function UsuariosInvitacionesView() {
  const [iglesiaNombre, setIglesiaNombre] = useState("Iglesia Río de Vida");
  const [usuarios, setUsuarios] = useState<
    Array<{
      id: string;
      email: string;
      rol: string;
      esAncianoOPastor: boolean;
      proveedorAuth: string;
      personaId: string | null;
      creadoEn: string;
    }>
  >([]);
  const [invitaciones, setInvitaciones] = useState<InvitacionResumenDto[]>([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);

  const [cargando, setCargando] = useState(true);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  // Formulario de invitación
  const [emailInvitado, setEmailInvitado] = useState("");
  const [rolAsignado, setRolAsignado] = useState<RolSistema>(
    RolSistema.LIDER_MINISTERIO
  );
  const [personaIdOpcional, setPersonaIdOpcional] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<{
    mensaje: string;
    enlace?: string;
    token?: string;
  } | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [revocandoId, setRevocandoId] = useState<string | null>(null);

  const cargarPanel = useCallback(async () => {
    setCargando(true);
    setErrorGeneral(null);
    try {
      const [panel, resPersonas] = await Promise.all([
        samiWebApi.obtenerPanelUsuariosEInvitaciones(),
        samiWebApi.listarPersonas().catch(() => ({ total: 0, items: [] }))
      ]);
      if (panel.iglesia?.nombre) {
        setIglesiaNombre(panel.iglesia.nombre);
      }
      setUsuarios(panel.usuarios);
      setInvitaciones(panel.invitaciones);
      setPersonas(resPersonas.items);
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el panel de usuarios e invitaciones."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarPanel();
  }, [cargarPanel]);

  async function manejarCrearInvitacion(e: FormEvent) {
    e.preventDefault();
    setErrorForm(null);
    setConfirmacion(null);

    const validacion = CrearInvitacionSchema.safeParse({
      emailInvitado,
      rolAsignado,
      personaIdOpcional: personaIdOpcional || null
    });

    if (!validacion.success) {
      setErrorForm(
        validacion.error.issues[0]?.message ??
          "Revisá los datos de la invitación."
      );
      return;
    }

    setEnviando(true);
    try {
      const creada = await samiWebApi.crearInvitacion(validacion.data);
      setEmailInvitado("");
      setPersonaIdOpcional("");
      setConfirmacion({
        mensaje: `¡Invitación enviada a ${creada.emailInvitado}! También podés compartirle el enlace directo o el código.`,
        enlace: creada.enlaceAceptacion,
        token: creada.token
      });
      await cargarPanel();
    } catch (err) {
      setErrorForm(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la invitación."
      );
    } finally {
      setEnviando(false);
    }
  }

  async function manejarRevocar(inv: InvitacionResumenDto) {
    setRevocandoId(inv.id);
    try {
      await samiWebApi.revocarInvitacion(inv.id);
      await cargarPanel();
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar la invitación."
      );
    } finally {
      setRevocandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
          Administración de Accesos · RBAC
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
          Usuarios e Invitaciones
        </h1>
        <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
          {iglesiaNombre} · Controlá quién tiene acceso a los datos reales de tu
          congregación.
        </p>
      </header>

      {errorGeneral ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {errorGeneral}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Formulario Invitar miembro o líder */}
        <BentoCard
          className="lg:col-span-5"
          accent="petrol"
          title="Invitar miembro o líder"
          subtitle="Enviá una invitación por correo electrónico con enlace directo."
        >
          {confirmacion ? (
            <div
              role="status"
              className="mb-4 space-y-2 rounded-xl border border-emerald-500 bg-emerald-50 p-4 text-sm text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <p className="text-base font-bold">✓ {confirmacion.mensaje}</p>
              {confirmacion.token ? (
                <p className="break-all">
                  <strong>Código:</strong> <code>{confirmacion.token}</code>
                </p>
              ) : null}
              {confirmacion.enlace ? (
                <p className="break-all">
                  <strong>Enlace:</strong> <code>{confirmacion.enlace}</code>
                </p>
              ) : null}
            </div>
          ) : null}

          {errorForm ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorForm}
            </div>
          ) : null}

          <form
            onSubmit={(e) => void manejarCrearInvitacion(e)}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="inv-email"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Correo electrónico *
              </label>
              <input
                id="inv-email"
                type="email"
                required
                value={emailInvitado}
                onChange={(e) => setEmailInvitado(e.target.value)}
                placeholder="lider@ejemplo.com"
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <div>
              <label
                htmlFor="inv-rol"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Rol en el sistema *
              </label>
              <select
                id="inv-rol"
                value={rolAsignado}
                onChange={(e) => setRolAsignado(e.target.value as RolSistema)}
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              >
                <option value={RolSistema.LIDER_MINISTERIO}>
                  Líder de Ministerio
                </option>
                <option value={RolSistema.SERVIDOR}>
                  Servidor de Recepción
                </option>
                <option value={RolSistema.ADMIN_PASTOR}>
                  Pastor / Administrador
                </option>
                <option value={RolSistema.MIEMBRO}>
                  Miembro (solo directorio)
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="inv-persona"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Vincular con ficha del directorio (opcional)
              </label>
              <select
                id="inv-persona"
                value={personaIdOpcional}
                onChange={(e) => setPersonaIdOpcional(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-base text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              >
                <option value="">-- Sin vincular a una ficha --</option>
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombreCompleto} ({p.telefono})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={enviando}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              <span aria-hidden="true">✉</span>
              <span>{enviando ? "Enviando..." : "Enviar Invitación"}</span>
            </button>
          </form>
        </BentoCard>

        {/* Listados de Usuarios Activos e Invitaciones */}
        <div className="space-y-6 lg:col-span-7">
          <BentoCard
            accent="teal"
            title={`Usuarios Activos (${usuarios.length})`}
            subtitle="Cuentas con acceso vigente a esta iglesia."
          >
            {cargando ? (
              <p className="text-base text-[#57534E]">Cargando usuarios...</p>
            ) : usuarios.length === 0 ? (
              <p className="text-base text-[#57534E]">
                No hay usuarios vinculados todavía.
              </p>
            ) : (
              <div className="space-y-2.5">
                {usuarios.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 py-3 dark:border-[#2E3331] dark:bg-[#141615]"
                  >
                    <div>
                      <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        {u.email}
                      </p>
                      <p className="text-sm text-[#57534E] dark:text-stone-300">
                        {ETIQUETA_ROL[u.rol] ?? u.rol} · Acceso{" "}
                        {u.proveedorAuth === "GOOGLE" ? "Google" : "Correo"}
                      </p>
                    </div>
                    {u.esAncianoOPastor ? (
                      <span className="rounded-full bg-brand-teal/20 px-3 py-1 text-xs font-bold text-brand-petrol dark:text-brand-teal">
                        🔒 Consejería RN-06
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </BentoCard>

          <BentoCard
            accent="amber"
            title={`Invitaciones (${invitaciones.length})`}
            subtitle="Historial de invitaciones enviadas y control de revocación."
          >
            {cargando ? (
              <p className="text-base text-[#57534E]">
                Cargando invitaciones...
              </p>
            ) : invitaciones.length === 0 ? (
              <p className="text-base text-[#57534E] dark:text-stone-300">
                Aún no se enviaron invitaciones.
              </p>
            ) : (
              <div className="space-y-3">
                {invitaciones.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 sm:flex-row sm:items-center dark:border-[#2E3331] dark:bg-[#141615]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        {inv.emailInvitado}
                      </p>
                      <p className="text-sm text-[#57534E] dark:text-stone-300">
                        Rol: {ETIQUETA_ROL[inv.rolAsignado] ?? inv.rolAsignado}{" "}
                        · Código: <code>{inv.token}</code>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          inv.estado === "PENDIENTE"
                            ? "bg-brand-amber text-white"
                            : inv.estado === "ACEPTADA"
                              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                        }`}
                      >
                        {inv.estado}
                      </span>

                      {inv.estado === "PENDIENTE" ? (
                        <button
                          type="button"
                          disabled={revocandoId === inv.id}
                          onClick={() => void manejarRevocar(inv)}
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-red-300 bg-red-50 px-3 text-sm font-bold text-red-900 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                        >
                          <span aria-hidden="true">✕</span>
                          <span>
                            {revocandoId === inv.id ? "Revocando..." : "Revocar"}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
