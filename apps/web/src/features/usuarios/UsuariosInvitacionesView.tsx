"use client";

import {
  CheckCircle2,
  Mail,
  Search,
  ShieldCheck,
  UserPlus,
  X
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CrearInvitacionSchema,
  InvitacionResumenDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

const ETIQUETA_ROL: Record<string, string> = {
  ADMIN_PASTOR: "Pastor / Administrador",
  LIDER_MINISTERIO: "Líder de Ministerio",
  SERVIDOR: "Servidor",
  MIEMBRO: "Miembro"
};

function badgeRolEstilo(rol: string): string {
  switch (rol) {
    case "ADMIN_PASTOR":
      return "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]";
    case "LIDER_MINISTERIO":
      return "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]";
    case "SERVIDOR":
      return "bg-[#F2EFE9] text-[#57534E] dark:bg-[#2A2D2B] dark:text-[#C8C4BC]";
    default:
      return "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#2A2D2B] dark:text-[#9E9B93]";
  }
}

function badgeEstadoInvitacion(estado: string): string {
  switch (estado) {
    case "PENDIENTE":
      return "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]";
    case "ACEPTADA":
      return "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]";
    case "REVOCADA":
      return "bg-[#FDECEC] text-[#B91C1C] dark:bg-[#B91C1C]/25 dark:text-[#FCA5A5]";
    default:
      return "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#2A2D2B] dark:text-[#9E9B93]";
  }
}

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

  // Filtros de tabla
  const [busqueda, setBusqueda] = useState("");
  const [rolFiltro, setRolFiltro] = useState("");

  // BottomSheet / Formulario de invitación
  const [modalInvitarAbierto, setModalInvitarAbierto] = useState(false);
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

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (rolFiltro && u.rol !== rolFiltro) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (ETIQUETA_ROL[u.rol] ?? u.rol).toLowerCase().includes(q)
      );
    });
  }, [usuarios, busqueda, rolFiltro]);

  const invitacionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return invitaciones.filter((inv) => {
      if (rolFiltro && inv.rolAsignado !== rolFiltro) return false;
      if (!q) return true;
      return (
        inv.emailInvitado.toLowerCase().includes(q) ||
        inv.token.toLowerCase().includes(q)
      );
    });
  }, [invitaciones, busqueda, rolFiltro]);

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
      setModalInvitarAbierto(false);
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
    <div className="space-y-5">
      {/* Encabezado estilo SAAC */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Administración de Usuarios e Invitaciones
          </h1>
          <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
            {iglesiaNombre} · Gestión de cuentas activas, matriz de permisos
            RBAC e invitaciones.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorForm(null);
            setModalInvitarAbierto(true);
          }}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657]"
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          <span>Nuevo Usuario / Invitar</span>
        </button>
      </header>

      {errorGeneral ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {errorGeneral}
        </div>
      ) : null}

      {confirmacion ? (
        <div
          role="status"
          className="space-y-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-sm text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 text-base font-semibold">
              <CheckCircle2
                aria-hidden="true"
                className="h-5 w-5 shrink-0"
              />
              <span>{confirmacion.mensaje}</span>
            </p>
            <button
              type="button"
              onClick={() => setConfirmacion(null)}
              className="rounded-lg px-2 py-1 text-xs font-semibold hover:bg-white/50 dark:hover:bg-white/10"
            >
              Cerrar
            </button>
          </div>
          {confirmacion.token ? (
            <p className="break-all">
              <strong>Código:</strong> <code>{confirmacion.token}</code>
            </p>
          ) : null}
          {confirmacion.enlace ? (
            <p className="break-all">
              <strong>Enlace directo:</strong> <code>{confirmacion.enlace}</code>
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Barra de filtros estilo SAAC */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C] dark:text-[#9E9B93]"
              />
              <label htmlFor="usuarios-busqueda" className="sr-only">
                Buscar usuario por correo o rol
              </label>
              <input
                id="usuarios-busqueda"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar usuario o invitación por correo..."
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#8E8A82] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            {busqueda.length > 0 ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-base font-medium text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>

          <div className="shrink-0">
            <label htmlFor="usuarios-filtro-rol" className="sr-only">
              Filtrar por rol
            </label>
            <select
              id="usuarios-filtro-rol"
              value={rolFiltro}
              onChange={(e) => setRolFiltro(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-base font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] focus:border-[#005A70] focus:bg-white focus:outline-none md:w-56 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Todos los roles</option>
              <option value={RolSistema.ADMIN_PASTOR}>
                Pastor / Administrador
              </option>
              <option value={RolSistema.LIDER_MINISTERIO}>
                Líder de Ministerio
              </option>
              <option value={RolSistema.SERVIDOR}>Servidor</option>
              <option value={RolSistema.MIEMBRO}>Miembro</option>
            </select>
          </div>
        </div>
      </section>

      {/* Tabla principal de Usuarios Activos estilo SAAC */}
      <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-center justify-between border-b border-[#EFECE6] px-5 py-4 dark:border-[#2B2E2C]">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Usuarios Activos ({usuariosFiltrados.length})
            </h2>
            <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
              Cuentas habilitadas con acceso vigente a {iglesiaNombre}.
            </p>
          </div>
        </div>

        {cargando ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Cargando usuarios...
          </p>
        ) : usuariosFiltrados.length === 0 ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            No hay usuarios que coincidan con el filtro actual.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                  <th
                    scope="col"
                    className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Usuario
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Permisos / Roles
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Acceso
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {usuariosFiltrados.map((u) => (
                  <tr
                    key={u.id}
                    className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <td className="px-5 py-3.5">
                      <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeRolEstilo(u.rol)}`}
                        >
                          {ETIQUETA_ROL[u.rol] ?? u.rol}
                        </span>
                        {u.esAncianoOPastor ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                            <ShieldCheck
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            <span>Consejería RN-06</span>
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      {u.proveedorAuth === "GOOGLE"
                        ? "Google OAuth"
                        : "Correo y contraseña"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#005A70] dark:bg-[#7DD3DF]"
                        />
                        <span>Activo</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Tabla de Invitaciones */}
      <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="border-b border-[#EFECE6] px-5 py-4 dark:border-[#2B2E2C]">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Invitaciones ({invitacionesFiltradas.length})
          </h2>
          <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
            Historial de invitaciones emitidas y control inmediato de
            revocación.
          </p>
        </div>

        {cargando ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Cargando invitaciones...
          </p>
        ) : invitacionesFiltradas.length === 0 ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Aún no hay invitaciones registradas para este criterio.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                  <th
                    scope="col"
                    className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Correo Invitado
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Rol Asignado
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Código
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Estado
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {invitacionesFiltradas.map((inv) => (
                  <tr
                    key={inv.id}
                    className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <td className="px-5 py-3.5 text-base font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {inv.emailInvitado}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeRolEstilo(inv.rolAsignado)}`}
                      >
                        {ETIQUETA_ROL[inv.rolAsignado] ?? inv.rolAsignado}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <code className="rounded-lg bg-[#F2EFE9] px-2 py-1 text-xs text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                        {inv.token}
                      </code>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeEstadoInvitacion(inv.estado)}`}
                      >
                        {inv.estado}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {inv.estado === "PENDIENTE" ? (
                        <button
                          type="button"
                          disabled={revocandoId === inv.id}
                          onClick={() => void manejarRevocar(inv)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                          <span>
                            {revocandoId === inv.id
                              ? "Revocando..."
                              : "Revocar"}
                          </span>
                        </button>
                      ) : (
                        <span className="text-sm text-[#78746C] dark:text-[#9E9B93]">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* BottomSheet: Invitar miembro o líder */}
      <BottomSheet
        open={modalInvitarAbierto}
        title="Invitar miembro o líder"
        subtitle="Enviá una invitación por correo electrónico con enlace directo de acceso."
        onClose={() => setModalInvitarAbierto(false)}
      >
        {errorForm ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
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
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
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
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div>
            <label
              htmlFor="inv-rol"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Rol en el sistema *
            </label>
            <select
              id="inv-rol"
              value={rolAsignado}
              onChange={(e) => setRolAsignado(e.target.value as RolSistema)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            >
              <option value={RolSistema.LIDER_MINISTERIO}>
                Líder de Ministerio
              </option>
              <option value={RolSistema.SERVIDOR}>Servidor de Recepción</option>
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
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Vincular con ficha del directorio (opcional)
            </label>
            <select
              id="inv-persona"
              value={personaIdOpcional}
              onChange={(e) => setPersonaIdOpcional(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            >
              <option value="">-- Sin vincular a una ficha --</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombreCompleto} ({p.telefono})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalInvitarAbierto(false)}
              className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              <Mail aria-hidden="true" className="h-4 w-4" />
              <span>{enviando ? "Enviando..." : "Enviar Invitación"}</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
