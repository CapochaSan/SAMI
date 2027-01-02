"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Pencil,
  Phone,
  Pin,
  Plus,
  Save,
  Trash2
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  HorarioHabitualIglesiaDto,
  RolSistema
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { useAuth } from "../auth/AuthContext";

type SubtabAdmin = "anuncios" | "contactos" | "horarios";

export function PortalAdminView() {
  const { usuario, cargando } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const autorizado = Boolean(
    usuario &&
      (usuario.rol === RolSistema.ADMIN_PASTOR ||
        usuario.rol === RolSistema.ADMIN_SISTEMA ||
        usuario.rol === RolSistema.PASTOR_ANCIANO ||
        usuario.esSuperAdmin === true)
  );

  useEffect(() => {
    if (!cargando && usuario && !autorizado) {
      router.replace("/dashboard");
    }
  }, [cargando, usuario, autorizado, router]);

  const [tab, setTab] = useState<SubtabAdmin>("anuncios");
  const [feedback, setFeedback] = useState<{
    tipo: "ok" | "error";
    texto: string;
  } | null>(null);

  const showToast = (tipo: "ok" | "error", texto: string) => {
    setFeedback({ tipo, texto });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  // ==================== QUERIES ====================
  const anunciosQuery = useQuery({
    queryKey: samiQueryKeys.portalAdminAnuncios(),
    queryFn: () => samiWebApi.listarAnunciosPortalAdmin(),
    enabled: autorizado
  });

  const contactosQuery = useQuery({
    queryKey: samiQueryKeys.portalAdminContactos(),
    queryFn: () => samiWebApi.listarContactosPortalAdmin(),
    enabled: autorizado
  });

  const infoQuery = useQuery({
    queryKey: samiQueryKeys.portalInfo(),
    queryFn: () => samiWebApi.obtenerPortalInfo(),
    enabled: autorizado
  });

  // ==================== ESTADO ANUNCIOS ====================
  const [editandoAnuncioId, setEditandoAnuncioId] = useState<string | null>(null);
  const [anuncioTitulo, setAnuncioTitulo] = useState("");
  const [anuncioCuerpo, setAnuncioCuerpo] = useState("");
  const [anuncioExpira, setAnuncioExpira] = useState("");
  const [anuncioEnlace, setAnuncioEnlace] = useState("");
  const [anuncioFijado, setAnuncioFijado] = useState(false);
  const [anuncioVisible, setAnuncioVisible] = useState(true);
  const [guardandoAnuncio, setGuardandoAnuncio] = useState(false);

  const resetAnuncioForm = () => {
    setEditandoAnuncioId(null);
    setAnuncioTitulo("");
    setAnuncioCuerpo("");
    setAnuncioExpira("");
    setAnuncioEnlace("");
    setAnuncioFijado(false);
    setAnuncioVisible(true);
  };

  const editarAnuncio = (a: AnuncioIglesiaDto) => {
    setEditandoAnuncioId(a.id);
    setAnuncioTitulo(a.titulo);
    setAnuncioCuerpo(a.cuerpo);
    setAnuncioExpira(a.expiraEn ? a.expiraEn.slice(0, 10) : "");
    setAnuncioEnlace(a.enlaceRuta ?? "");
    setAnuncioFijado(a.fijado);
    setAnuncioVisible(a.visible);
  };

  const guardarAnuncio = async (e: FormEvent) => {
    e.preventDefault();
    setGuardandoAnuncio(true);
    try {
      const payload = {
        titulo: anuncioTitulo.trim(),
        cuerpo: anuncioCuerpo.trim(),
        fijado: anuncioFijado,
        visible: anuncioVisible,
        expiraEn: anuncioExpira ? `${anuncioExpira}T23:59:59-03:00` : null,
        enlaceRuta: anuncioEnlace.trim() || null
      };
      if (editandoAnuncioId) {
        await samiWebApi.actualizarAnuncioPortalAdmin(editandoAnuncioId, payload);
        showToast("ok", "Anuncio actualizado.");
      } else {
        await samiWebApi.crearAnuncioPortalAdmin(payload);
        showToast("ok", "Anuncio publicado.");
      }
      resetAnuncioForm();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAdminAnuncios()
        }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInicio() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo guardar el anuncio."
      );
    } finally {
      setGuardandoAnuncio(false);
    }
  };

  const toggleAnuncioFlag = async (
    a: AnuncioIglesiaDto,
    campo: "fijado" | "visible"
  ) => {
    try {
      await samiWebApi.actualizarAnuncioPortalAdmin(a.id, {
        [campo]: !a[campo]
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAdminAnuncios()
        }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInicio() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo actualizar el anuncio."
      );
    }
  };

  const eliminarAnuncio = async (a: AnuncioIglesiaDto) => {
    if (!window.confirm(`¿Eliminar el anuncio "${a.titulo}"?`)) return;
    try {
      await samiWebApi.eliminarAnuncioPortalAdmin(a.id);
      showToast("ok", "Anuncio eliminado.");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAdminAnuncios()
        }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInicio() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar el anuncio."
      );
    }
  };

  // ==================== ESTADO CONTACTOS ====================
  const [editandoContactoId, setEditandoContactoId] = useState<string | null>(
    null
  );
  const [cArea, setCArea] = useState("");
  const [cNombre, setCNombre] = useState("");
  const [cTelefono, setCTelefono] = useState("");
  const [cWhatsapp, setCWhatsapp] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [cOrden, setCOrden] = useState("0");
  const [cVisible, setCVisible] = useState(true);
  const [guardandoContacto, setGuardandoContacto] = useState(false);

  const resetContactoForm = () => {
    setEditandoContactoId(null);
    setCArea("");
    setCNombre("");
    setCTelefono("");
    setCWhatsapp("");
    setCEmail("");
    setCDesc("");
    setCOrden("0");
    setCVisible(true);
  };

  const editarContacto = (c: ContactoIglesiaDto) => {
    setEditandoContactoId(c.id);
    setCArea(c.area);
    setCNombre(c.nombre ?? "");
    setCTelefono(c.telefono ?? "");
    setCWhatsapp(c.whatsapp ?? "");
    setCEmail(c.email ?? "");
    setCDesc(c.descripcion ?? "");
    setCOrden(String(c.orden));
    setCVisible(c.visible);
  };

  const guardarContacto = async (e: FormEvent) => {
    e.preventDefault();
    setGuardandoContacto(true);
    try {
      const payload = {
        area: cArea.trim(),
        nombre: cNombre.trim() || null,
        telefono: cTelefono.trim() || null,
        whatsapp: cWhatsapp.trim() || null,
        email: cEmail.trim() || null,
        descripcion: cDesc.trim() || null,
        orden: Math.max(0, Number.parseInt(cOrden, 10) || 0),
        visible: cVisible
      };
      if (editandoContactoId) {
        await samiWebApi.actualizarContactoPortalAdmin(
          editandoContactoId,
          payload
        );
        showToast("ok", "Contacto actualizado.");
      } else {
        await samiWebApi.crearContactoPortalAdmin(payload);
        showToast("ok", "Contacto agregado.");
      }
      resetContactoForm();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAdminContactos()
        }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInfo() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo guardar el contacto."
      );
    } finally {
      setGuardandoContacto(false);
    }
  };

  const eliminarContacto = async (c: ContactoIglesiaDto) => {
    if (!window.confirm(`¿Eliminar el contacto "${c.area}"?`)) return;
    try {
      await samiWebApi.eliminarContactoPortalAdmin(c.id);
      showToast("ok", "Contacto eliminado.");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAdminContactos()
        }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInfo() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar el contacto."
      );
    }
  };

  // ==================== ESTADO HORARIOS Y UBICACIÓN ====================
  const [direccion, setDireccion] = useState("");
  const [mapaUrl, setMapaUrl] = useState("");
  const [horarios, setHorarios] = useState<HorarioHabitualIglesiaDto[]>([]);
  const [guardandoInfo, setGuardandoInfo] = useState(false);

  useEffect(() => {
    const info = infoQuery.data?.infoPortal;
    if (!info) return;
    setDireccion(info.direccion ?? "");
    setMapaUrl(info.mapaUrl ?? "");
    setHorarios(info.horariosHabituales ?? []);
  }, [infoQuery.data]);

  const agregarHorario = () => {
    setHorarios((prev) => [
      ...prev,
      { dia: "Domingo", horario: "19:00", titulo: "", lugar: "" }
    ]);
  };

  const guardarInfo = async (e: FormEvent) => {
    e.preventDefault();
    setGuardandoInfo(true);
    try {
      await samiWebApi.actualizarInfoPortalAdmin({
        direccion: direccion.trim() || null,
        mapaUrl: mapaUrl.trim() || null,
        horariosHabituales: horarios
          .filter((h) => h.dia.trim() && h.horario.trim() && h.titulo.trim())
          .map((h) => ({
            dia: h.dia.trim(),
            horario: h.horario.trim(),
            titulo: h.titulo.trim(),
            lugar: h.lugar?.trim() || null
          }))
      });
      showToast("ok", "Horarios y ubicación actualizados.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInfo() }),
        queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInicio() })
      ]);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "Revisá el enlace de Google Maps (debe comenzar con https://)."
      );
    } finally {
      setGuardandoInfo(false);
    }
  };

  if (!autorizado) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/configuracion"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#7DD3DF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Volver a Configuración</span>
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
            Portal de Miembros
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Administrá los anuncios, contactos útiles, horarios y ubicación que ven los miembros.
          </p>
        </div>

        <Link
          href="/portal"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 text-xs font-semibold text-[#005A70] transition hover:opacity-90 dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <span>Ver vista previa del Portal</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${
            feedback.tipo === "ok"
              ? "border-[#BBE0C9] bg-[#E6F4EC] text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
              : "border-[#F4C2C2] bg-[#FDECEC] text-[#991B1B]"
          }`}
        >
          {feedback.texto}
        </div>
      ) : null}

      {/* 3 Subpestañas sobrias */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1">
        {(
          [
            { id: "anuncios", label: "Anuncios", Icon: Megaphone },
            { id: "contactos", label: "Contactos", Icon: Phone },
            { id: "horarios", label: "Horarios y Ubicación", Icon: Clock }
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
              tab === id
                ? "bg-[var(--surface)] text-[#005A70] shadow-sm dark:text-[#7DD3DF]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SUBTAB: ANUNCIOS */}
      {tab === "anuncios" ? (
        <div className="space-y-4">
          <form
            onSubmit={guardarAnuncio}
            className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <h2 className="text-[15px] font-semibold text-[var(--text)]">
              {editandoAnuncioId ? "Editar anuncio" : "Nuevo anuncio"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Título *
                </span>
                <input
                  type="text"
                  required
                  value={anuncioTitulo}
                  onChange={(e) => setAnuncioTitulo(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Mensaje *
                </span>
                <textarea
                  rows={3}
                  required
                  value={anuncioCuerpo}
                  onChange={(e) => setAnuncioCuerpo(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Expira el (opcional)
                </span>
                <input
                  type="date"
                  value={anuncioExpira}
                  onChange={(e) => setAnuncioExpira(e.target.value)}
                  className="box-border block min-h-[44px] w-full min-w-0 max-w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Enlace interno (opcional)
                </span>
                <input
                  type="text"
                  value={anuncioEnlace}
                  onChange={(e) => setAnuncioEnlace(e.target.value)}
                  placeholder="/portal/agenda"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={anuncioFijado}
                  onChange={(e) => setAnuncioFijado(e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Fijar arriba</span>
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={anuncioVisible}
                  onChange={(e) => setAnuncioVisible(e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Visible</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={guardandoAnuncio}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {guardandoAnuncio ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>
                  {editandoAnuncioId ? "Guardar cambios" : "Publicar anuncio"}
                </span>
              </button>
              {editandoAnuncioId ? (
                <button
                  type="button"
                  onClick={resetAnuncioForm}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-muted)]"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            {anunciosQuery.isLoading ? (
              <p className="p-5 text-center text-sm text-[var(--text-muted)]">
                Cargando anuncios...
              </p>
            ) : (anunciosQuery.data ?? []).length === 0 ? (
              <p className="p-5 text-center text-sm text-[var(--text-muted)]">
                Todavía no hay anuncios creados.
              </p>
            ) : (
              (anunciosQuery.data ?? []).map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[var(--text)]">
                        {a.titulo}
                      </h3>
                      {a.fijado ? (
                        <span className="rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                          Fijado
                        </span>
                      ) : null}
                      {!a.visible ? (
                        <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          Oculto
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-[var(--text-muted)]">{a.cuerpo}</p>
                    {a.expiraEn ? (
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        Expira: {a.expiraEn.slice(0, 10)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleAnuncioFlag(a, "fijado")}
                      aria-label={a.fijado ? "Desfijar" : "Fijar"}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-soft)]"
                    >
                      <Pin className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleAnuncioFlag(a, "visible")}
                      aria-label={a.visible ? "Ocultar" : "Mostrar"}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-soft)]"
                    >
                      {a.visible ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => editarAnuncio(a)}
                      aria-label="Editar anuncio"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[#005A70] hover:bg-[var(--surface-soft)] dark:text-[#7DD3DF]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void eliminarAnuncio(a)}
                      aria-label="Eliminar anuncio"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4C2C2] text-[#A82020] hover:bg-[#FDECEC]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* SUBTAB: CONTACTOS */}
      {tab === "contactos" ? (
        <div className="space-y-4">
          <form
            onSubmit={guardarContacto}
            className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <h2 className="text-[15px] font-semibold text-[var(--text)]">
              {editandoContactoId ? "Editar contacto" : "Nuevo contacto"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Área / Ministerio *
                </span>
                <input
                  type="text"
                  required
                  value={cArea}
                  onChange={(e) => setCArea(e.target.value)}
                  placeholder="Ej. Secretaría"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Nombre (opcional)
                </span>
                <input
                  type="text"
                  value={cNombre}
                  onChange={(e) => setCNombre(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Teléfono
                </span>
                <input
                  type="text"
                  value={cTelefono}
                  onChange={(e) => setCTelefono(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  WhatsApp
                </span>
                <input
                  type="text"
                  value={cWhatsapp}
                  onChange={(e) => setCWhatsapp(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Email
                </span>
                <input
                  type="email"
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Orden
                </span>
                <input
                  type="number"
                  min={0}
                  value={cOrden}
                  onChange={(e) => setCOrden(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] tabular-nums sm:text-sm"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Descripción breve
                </span>
                <input
                  type="text"
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  placeholder="Ej. Lunes a viernes de 9 a 13 hs"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
            </div>

            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
              <input
                type="checkbox"
                checked={cVisible}
                onChange={(e) => setCVisible(e.target.checked)}
                className="h-4 w-4 accent-[#005A70]"
              />
              <span>Visible en el Portal</span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={guardandoContacto}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>
                  {editandoContactoId ? "Guardar contacto" : "Agregar contacto"}
                </span>
              </button>
              {editandoContactoId ? (
                <button
                  type="button"
                  onClick={resetContactoForm}
                  className="min-h-[44px] rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-muted)]"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            {(contactosQuery.data ?? []).length === 0 ? (
              <p className="p-5 text-center text-sm text-[var(--text-muted)]">
                Todavía no hay contactos cargados.
              </p>
            ) : (
              (contactosQuery.data ?? []).map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--text)]">
                      {c.area}
                      {c.nombre ? ` · ${c.nombre}` : ""}
                      {!c.visible ? (
                        <span className="ml-2 rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          Oculto
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {[c.telefono, c.whatsapp, c.email]
                        .filter(Boolean)
                        .join(" · ") || "Sin vías de contacto"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => editarContacto(c)}
                      aria-label="Editar contacto"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] text-[#005A70] hover:bg-[var(--surface-soft)] dark:text-[#7DD3DF]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void eliminarContacto(c)}
                      aria-label="Eliminar contacto"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4C2C2] text-[#A82020] hover:bg-[#FDECEC]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* SUBTAB: HORARIOS Y UBICACIÓN */}
      {tab === "horarios" ? (
        <form
          onSubmit={guardarInfo}
          className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Dirección del templo
              </span>
              <input
                type="text"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Ej. Av. San Martín 123, Río Segundo"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Enlace de Google Maps (solo https://)
              </span>
              <input
                type="url"
                value={mapaUrl}
                onChange={(e) => setMapaUrl(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text)]">
                Horarios habituales de reunión
              </h2>
              <button
                type="button"
                onClick={agregarHorario}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[var(--text)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar horario</span>
              </button>
            </div>

            {horarios.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
                Aún no agregaste horarios habituales.
              </p>
            ) : (
              <div className="space-y-2.5">
                {horarios.map((h, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={h.dia}
                      onChange={(e) =>
                        setHorarios((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, dia: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Día"
                      className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] sm:col-span-3 sm:text-sm"
                    />
                    <input
                      type="text"
                      value={h.horario}
                      onChange={(e) =>
                        setHorarios((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, horario: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="19:00"
                      className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums sm:col-span-2 sm:text-sm"
                    />
                    <input
                      type="text"
                      value={h.titulo}
                      onChange={(e) =>
                        setHorarios((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, titulo: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Reunión General"
                      className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] sm:col-span-4 sm:text-sm"
                    />
                    <div className="flex items-center gap-1.5 sm:col-span-3">
                      <input
                        type="text"
                        value={h.lugar ?? ""}
                        onChange={(e) =>
                          setHorarios((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, lugar: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Lugar"
                        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setHorarios((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Quitar horario"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#F4C2C2] text-[#A82020] hover:bg-[#FDECEC]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={guardandoInfo}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{guardandoInfo ? "Guardando..." : "Guardar información"}</span>
          </button>
        </form>
      ) : null}
    </div>
  );
}
