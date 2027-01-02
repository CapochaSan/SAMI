"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Loader2,
  Megaphone,
  Pencil,
  Phone,
  Pin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Unlink
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  CtaTipoAnuncioDto,
  HorarioHabitualIglesiaDto,
  RolSistema,
  validarUrlHttpsSegura
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import { useAuth } from "../auth/AuthContext";

type SubtabAdmin = "anuncios" | "contactos" | "horarios";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api/v1"
).replace(/\/api\/v1\/?$/, "");

function resolverSrcImagen(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/")) {
    return `${API_BASE}${trimmed}`;
  }
  if (validarUrlHttpsSegura(trimmed)) {
    return trimmed;
  }
  return null;
}

const ETIQUETA_CTA: Record<CtaTipoAnuncioDto, string> = {
  NINGUNO: "Sin botón",
  LINK_EXTERNO: "Enlace externo (https://)",
  WHATSAPP: "WhatsApp",
  RUTA_INTERNA: "Sección interna de SAMI"
};

const MAX_IMAGEN_BYTES = 5 * 1024 * 1024;
const MIME_PERMITIDOS = ["image/png", "image/jpeg", "image/webp"];

function validarArchivoImagen(file: File): string | null {
  if (!MIME_PERMITIDOS.includes(file.type)) {
    return "Formato no permitido. Usá únicamente PNG, JPEG o WebP.";
  }
  if (file.size > MAX_IMAGEN_BYTES) {
    return "La imagen supera el máximo permitido de 5 MB.";
  }
  return null;
}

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
    window.setTimeout(() => setFeedback(null), 4000);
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

  const personasQuery = useQuery({
    queryKey: ["portal-admin", "personas"],
    queryFn: () => samiWebApi.listarPersonas(),
    enabled: autorizado
  });

  const ministeriosQuery = useQuery({
    queryKey: ["portal-admin", "ministerios"],
    queryFn: () => samiWebApi.listarMinisterios(),
    enabled: autorizado
  });

  const cronogramasPublicosQuery = useQuery({
    queryKey: samiQueryKeys.portalAdminCronogramasPublicos(),
    queryFn: () => samiWebApi.listarCronogramasPublicosPortalAdmin(),
    enabled: autorizado
  });

  const personasLista = useMemo(
    () => personasQuery.data?.items ?? [],
    [personasQuery.data]
  );

  const personasOptions = useMemo(
    () =>
      personasLista.map((p) => ({
        value: p.id,
        label: p.nombreCompleto,
        hint: [p.telefono, p.email].filter(Boolean).join(" · ") || undefined
      })),
    [personasLista]
  );

  const ministeriosLista = useMemo(
    () => ministeriosQuery.data?.items ?? [],
    [ministeriosQuery.data]
  );

  // ==================== ESTADO ANUNCIOS ====================
  const [editandoAnuncioId, setEditandoAnuncioId] = useState<string | null>(null);
  const [anuncioTitulo, setAnuncioTitulo] = useState("");
  const [anuncioCuerpo, setAnuncioCuerpo] = useState("");
  const [anuncioExpira, setAnuncioExpira] = useState("");
  const [anuncioEnlace, setAnuncioEnlace] = useState("");
  const [anuncioFijado, setAnuncioFijado] = useState(false);
  const [anuncioVisible, setAnuncioVisible] = useState(true);
  const [anuncioMinisterioId, setAnuncioMinisterioId] = useState("");
  const [anuncioMostrarEnPortal, setAnuncioMostrarEnPortal] = useState(true);
  const [anuncioCtaTipo, setAnuncioCtaTipo] = useState<CtaTipoAnuncioDto>("NINGUNO");
  const [anuncioCtaTexto, setAnuncioCtaTexto] = useState("");
  const [anuncioCtaUrl, setAnuncioCtaUrl] = useState("");
  const [anuncioImagenWebUrl, setAnuncioImagenWebUrl] = useState<string | null>(null);
  const [anuncioImagenMobileUrl, setAnuncioImagenMobileUrl] = useState<string | null>(null);
  const [pendingWebFile, setPendingWebFile] = useState<File | null>(null);
  const [pendingMobileFile, setPendingMobileFile] = useState<File | null>(null);
  const [pendingWebPreview, setPendingWebPreview] = useState<string | null>(null);
  const [pendingMobilePreview, setPendingMobilePreview] = useState<string | null>(null);
  const [subiendoVariante, setSubiendoVariante] = useState<"web" | "mobile" | null>(null);
  const [guardandoAnuncio, setGuardandoAnuncio] = useState(false);

  useEffect(() => {
    return () => {
      if (pendingWebPreview) URL.revokeObjectURL(pendingWebPreview);
      if (pendingMobilePreview) URL.revokeObjectURL(pendingMobilePreview);
    };
  }, [pendingWebPreview, pendingMobilePreview]);

  const invalidarAnuncios = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: samiQueryKeys.portalAdminAnuncios()
      }),
      queryClient.invalidateQueries({ queryKey: samiQueryKeys.portalInicio() }),
      queryClient.invalidateQueries({ queryKey: ["portal", "ministerio"] })
    ]);
  };

  const resetAnuncioForm = () => {
    setEditandoAnuncioId(null);
    setAnuncioTitulo("");
    setAnuncioCuerpo("");
    setAnuncioExpira("");
    setAnuncioEnlace("");
    setAnuncioFijado(false);
    setAnuncioVisible(true);
    setAnuncioMinisterioId("");
    setAnuncioMostrarEnPortal(true);
    setAnuncioCtaTipo("NINGUNO");
    setAnuncioCtaTexto("");
    setAnuncioCtaUrl("");
    setAnuncioImagenWebUrl(null);
    setAnuncioImagenMobileUrl(null);
    if (pendingWebPreview) URL.revokeObjectURL(pendingWebPreview);
    if (pendingMobilePreview) URL.revokeObjectURL(pendingMobilePreview);
    setPendingWebFile(null);
    setPendingMobileFile(null);
    setPendingWebPreview(null);
    setPendingMobilePreview(null);
  };

  const editarAnuncio = (a: AnuncioIglesiaDto) => {
    setEditandoAnuncioId(a.id);
    setAnuncioTitulo(a.titulo);
    setAnuncioCuerpo(a.cuerpo);
    setAnuncioExpira(a.expiraEn ? a.expiraEn.slice(0, 10) : "");
    setAnuncioEnlace(a.enlaceRuta ?? "");
    setAnuncioFijado(a.fijado);
    setAnuncioVisible(a.visible);
    setAnuncioMinisterioId(a.ministerioId ?? "");
    setAnuncioMostrarEnPortal(a.mostrarEnPortalMiembros ?? true);
    setAnuncioCtaTipo(a.ctaTipo ?? "NINGUNO");
    setAnuncioCtaTexto(a.ctaTexto ?? "");
    setAnuncioCtaUrl(a.ctaUrl ?? "");
    setAnuncioImagenWebUrl(a.imagenWebUrl ?? null);
    setAnuncioImagenMobileUrl(a.imagenMobileUrl ?? null);
    setPendingWebFile(null);
    setPendingMobileFile(null);
    setPendingWebPreview(null);
    setPendingMobilePreview(null);
  };

  const manejarSeleccionImagen = async (
    variante: "web" | "mobile",
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const err = validarArchivoImagen(file);
    if (err) {
      showToast("error", err);
      return;
    }

    if (editandoAnuncioId) {
      setSubiendoVariante(variante);
      try {
        const actualizado = await samiWebApi.subirImagenAnuncioPortalAdmin(
          editandoAnuncioId,
          variante,
          file
        );
        if (variante === "web") {
          setAnuncioImagenWebUrl(actualizado.imagenWebUrl ?? null);
        } else {
          setAnuncioImagenMobileUrl(actualizado.imagenMobileUrl ?? null);
        }
        showToast(
          "ok",
          variante === "web"
            ? "Imagen Web subida correctamente."
            : "Imagen Mobile subida correctamente."
        );
        await invalidarAnuncios();
      } catch (uploadErr) {
        showToast(
          "error",
          uploadErr instanceof ApiClientError
            ? uploadErr.message
            : "No se pudo subir la imagen."
        );
      } finally {
        setSubiendoVariante(null);
      }
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    if (variante === "web") {
      if (pendingWebPreview) URL.revokeObjectURL(pendingWebPreview);
      setPendingWebFile(file);
      setPendingWebPreview(previewUrl);
    } else {
      if (pendingMobilePreview) URL.revokeObjectURL(pendingMobilePreview);
      setPendingMobileFile(file);
      setPendingMobilePreview(previewUrl);
    }
  };

  const manejarEliminarImagen = async (variante: "web" | "mobile") => {
    if (!editandoAnuncioId) {
      if (variante === "web") {
        if (pendingWebPreview) URL.revokeObjectURL(pendingWebPreview);
        setPendingWebFile(null);
        setPendingWebPreview(null);
      } else {
        if (pendingMobilePreview) URL.revokeObjectURL(pendingMobilePreview);
        setPendingMobileFile(null);
        setPendingMobilePreview(null);
      }
      return;
    }

    setSubiendoVariante(variante);
    try {
      const actualizado = await samiWebApi.eliminarImagenAnuncioPortalAdmin(
        editandoAnuncioId,
        variante
      );
      if (variante === "web") {
        setAnuncioImagenWebUrl(actualizado.imagenWebUrl ?? null);
      } else {
        setAnuncioImagenMobileUrl(actualizado.imagenMobileUrl ?? null);
      }
      showToast("ok", "Imagen quitada.");
      await invalidarAnuncios();
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo quitar la imagen."
      );
    } finally {
      setSubiendoVariante(null);
    }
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
        enlaceRuta: anuncioEnlace.trim() || null,
        ministerioId: anuncioMinisterioId || null,
        mostrarEnPortalMiembros: anuncioMinisterioId
          ? anuncioMostrarEnPortal
          : true,
        ctaTipo: anuncioCtaTipo,
        ctaTexto:
          anuncioCtaTipo === "NINGUNO" ? null : anuncioCtaTexto.trim() || null,
        ctaUrl:
          anuncioCtaTipo === "NINGUNO" ? null : anuncioCtaUrl.trim() || null
      };

      if (editandoAnuncioId) {
        await samiWebApi.actualizarAnuncioPortalAdmin(editandoAnuncioId, payload);
        showToast("ok", "Anuncio actualizado.");
      } else {
        const creado = await samiWebApi.crearAnuncioPortalAdmin(payload);
        if (pendingWebFile) {
          await samiWebApi.subirImagenAnuncioPortalAdmin(
            creado.id,
            "web",
            pendingWebFile
          );
        }
        if (pendingMobileFile) {
          await samiWebApi.subirImagenAnuncioPortalAdmin(
            creado.id,
            "mobile",
            pendingMobileFile
          );
        }
        showToast("ok", "Anuncio publicado.");
      }
      resetAnuncioForm();
      await invalidarAnuncios();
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
      await invalidarAnuncios();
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
      if (editandoAnuncioId === a.id) resetAnuncioForm();
      showToast("ok", "Anuncio eliminado.");
      await invalidarAnuncios();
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
  const [cPersonaId, setCPersonaId] = useState("");
  const [cSincronizar, setCSincronizar] = useState(true);
  const [cArea, setCArea] = useState("");
  const [cNombre, setCNombre] = useState("");
  const [cTelefono, setCTelefono] = useState("");
  const [cWhatsapp, setCWhatsapp] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [cOrden, setCOrden] = useState("0");
  const [cVisible, setCVisible] = useState(true);
  const [guardandoContacto, setGuardandoContacto] = useState(false);

  const seleccionarPersonaContacto = (personaId: string) => {
    setCPersonaId(personaId);
    if (!personaId) return;
    const found = personasLista.find((p) => p.id === personaId);
    if (!found) return;
    setCNombre((prev) => (prev.trim() ? prev : found.nombreCompleto));
    setCTelefono(found.telefono ?? "");
    setCWhatsapp(found.telefono ?? "");
    setCEmail(found.email ?? "");
    setCSincronizar(true);
  };

  const desvincularPersonaContacto = () => {
    setCPersonaId("");
    setCSincronizar(true);
  };

  const resetContactoForm = () => {
    setEditandoContactoId(null);
    setCPersonaId("");
    setCSincronizar(true);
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
    setCPersonaId(c.personaId ?? "");
    setCSincronizar(c.sincronizarConPersona ?? true);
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
        visible: cVisible,
        personaId: cPersonaId || null,
        sincronizarConPersona: cPersonaId ? cSincronizar : false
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
      if (editandoContactoId === c.id) resetContactoForm();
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
  const [cronogramasPortalIds, setCronogramasPortalIds] = useState<string[]>([]);
  const [guardandoInfo, setGuardandoInfo] = useState(false);

  useEffect(() => {
    const info = infoQuery.data?.infoPortal;
    if (!info) return;
    setDireccion(info.direccion ?? "");
    setMapaUrl(info.mapaUrl ?? "");
    setHorarios(info.horariosHabituales ?? []);
    setCronogramasPortalIds(info.cronogramasPortalIds ?? []);
  }, [infoQuery.data]);

  const toggleCronogramaPortal = (id: string) => {
    setCronogramasPortalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const moverCronograma = (id: string, delta: -1 | 1) => {
    setCronogramasPortalIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const current = copy[idx];
      const target = copy[nextIdx];
      if (current === undefined || target === undefined) return prev;
      copy[idx] = target;
      copy[nextIdx] = current;
      return copy;
    });
  };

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
          })),
        cronogramasPortalIds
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

  const webPreviewSrc = pendingWebPreview ?? resolverSrcImagen(anuncioImagenWebUrl);
  const mobilePreviewSrc =
    pendingMobilePreview ?? resolverSrcImagen(anuncioImagenMobileUrl);
  const cronogramasPublicos = cronogramasPublicosQuery.data ?? [];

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
            Administrá anuncios con carrusel, contactos vinculados y horarios sincronizados desde Agenda.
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
              : "border-[#F4C2C2] bg-[#FDECEC] text-[#991B1B] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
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
                ? "bg-[var(--surface)] text-[#005A70] dark:text-[#7DD3DF]"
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
            className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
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
                  Destino del anuncio
                </span>
                <select
                  value={anuncioMinisterioId}
                  onChange={(e) => setAnuncioMinisterioId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                >
                  <option value="">Toda la iglesia (Portal de Miembros)</option>
                  {ministeriosLista.map((m) => (
                    <option key={m.id} value={m.id}>
                      Ministerio: {m.nombre}
                    </option>
                  ))}
                </select>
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

              {anuncioMinisterioId ? (
                <div className="sm:col-span-2">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={anuncioMostrarEnPortal}
                      onChange={(e) => setAnuncioMostrarEnPortal(e.target.checked)}
                      className="h-4 w-4 accent-[#005A70]"
                    />
                    <span>Mostrar también en Portal de Miembros</span>
                  </label>
                </div>
              ) : null}
            </div>

            {/* Imágenes Web / Mobile */}
            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3.5">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Imágenes del carrusel (opcionales)
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  PNG, JPEG o WebP hasta 5 MB. Si subís una sola imagen, se adapta en ambos dispositivos.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Web */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text)]">
                        Imagen Web (opcional)
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Ideal horizontal 21:9 o 16:9
                      </p>
                    </div>
                    {webPreviewSrc ? (
                      <button
                        type="button"
                        disabled={subiendoVariante === "web"}
                        onClick={() => void manejarEliminarImagen("web")}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F4C2C2] px-2.5 text-xs font-semibold text-[#A82020]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Quitar</span>
                      </button>
                    ) : null}
                  </div>
                  {webPreviewSrc ? (
                    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-soft)]">
                      <img
                        src={webPreviewSrc}
                        alt="Vista previa web"
                        className="aspect-[16/7] w-full object-cover"
                      />
                    </div>
                  ) : null}
                  <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[#005A70] hover:border-[#005A70] dark:text-[#7DD3DF]">
                    {subiendoVariante === "web" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    <span>
                      {webPreviewSrc ? "Reemplazar imagen Web" : "Subir imagen Web"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={subiendoVariante === "web"}
                      onChange={(e) => void manejarSeleccionImagen("web", e)}
                    />
                  </label>
                </div>

                {/* Mobile */}
                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text)]">
                        Imagen Mobile (opcional)
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Ideal vertical 4:5 o cuadrada 1:1
                      </p>
                    </div>
                    {mobilePreviewSrc ? (
                      <button
                        type="button"
                        disabled={subiendoVariante === "mobile"}
                        onClick={() => void manejarEliminarImagen("mobile")}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F4C2C2] px-2.5 text-xs font-semibold text-[#A82020]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Quitar</span>
                      </button>
                    ) : null}
                  </div>
                  {mobilePreviewSrc ? (
                    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-soft)]">
                      <img
                        src={mobilePreviewSrc}
                        alt="Vista previa mobile"
                        className="aspect-[16/7] w-full object-contain"
                      />
                    </div>
                  ) : null}
                  <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[#005A70] hover:border-[#005A70] dark:text-[#7DD3DF]">
                    {subiendoVariante === "mobile" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    <span>
                      {mobilePreviewSrc
                        ? "Reemplazar imagen Mobile"
                        : "Subir imagen Mobile"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={subiendoVariante === "mobile"}
                      onChange={(e) => void manejarSeleccionImagen("mobile", e)}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Botón de acción (CTA) */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3.5 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Botón de acción (CTA)
                </span>
                <select
                  value={anuncioCtaTipo}
                  onChange={(e) =>
                    setAnuncioCtaTipo(e.target.value as CtaTipoAnuncioDto)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                >
                  {(Object.keys(ETIQUETA_CTA) as CtaTipoAnuncioDto[]).map(
                    (tipo) => (
                      <option key={tipo} value={tipo}>
                        {ETIQUETA_CTA[tipo]}
                      </option>
                    )
                  )}
                </select>
              </label>

              {anuncioCtaTipo !== "NINGUNO" ? (
                <>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      Texto del botón
                    </span>
                    <input
                      type="text"
                      value={anuncioCtaTexto}
                      onChange={(e) => setAnuncioCtaTexto(e.target.value)}
                      placeholder={
                        anuncioCtaTipo === "WHATSAPP"
                          ? "Inscribirme por WhatsApp"
                          : "Ver más"
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {anuncioCtaTipo === "WHATSAPP"
                        ? "Número o enlace wa.me *"
                        : anuncioCtaTipo === "RUTA_INTERNA"
                          ? "Ruta interna (ej. /portal/agenda) *"
                          : "URL https:// *"}
                    </span>
                    <input
                      type="text"
                      required
                      value={anuncioCtaUrl}
                      onChange={(e) => setAnuncioCtaUrl(e.target.value)}
                      placeholder={
                        anuncioCtaTipo === "WHATSAPP"
                          ? "5493572..."
                          : anuncioCtaTipo === "RUTA_INTERNA"
                            ? "/portal/agenda"
                            : "https://..."
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                    />
                  </label>
                </>
              ) : (
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    Enlace interno rápido (opcional, heredado)
                  </span>
                  <input
                    type="text"
                    value={anuncioEnlace}
                    onChange={(e) => setAnuncioEnlace(e.target.value)}
                    placeholder="/portal/agenda"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                  />
                </label>
              )}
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
                disabled={guardandoAnuncio || subiendoVariante !== null}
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
              (anunciosQuery.data ?? []).map((a) => {
                const thumb = resolverSrcImagen(
                  a.imagenWebUrl ?? a.imagenMobileUrl
                );
                return (
                  <div
                    key={a.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex min-w-0 gap-3">
                      {thumb ? (
                        <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-soft)]">
                          <img
                            src={thumb}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[15px] font-semibold text-[var(--text)]">
                            {a.titulo}
                          </h3>
                          {a.fijado ? (
                            <span className="rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                              Fijado
                            </span>
                          ) : null}
                          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            {a.ministerioNombre
                              ? a.ministerioNombre
                              : "Toda la iglesia"}
                          </span>
                          {a.ministerioId && !a.mostrarEnPortalMiembros ? (
                            <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                              Solo ministerio
                            </span>
                          ) : null}
                          {!a.visible ? (
                            <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                              Oculto
                            </span>
                          ) : null}
                        </div>
                        <p className="line-clamp-2 text-sm text-[var(--text-muted)]">
                          {a.cuerpo}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          {a.expiraEn ? (
                            <span className="tabular-nums">
                              Expira: {a.expiraEn.slice(0, 10)}
                            </span>
                          ) : null}
                          {a.imagenWebUrl ? <span>· Img Web</span> : null}
                          {a.imagenMobileUrl ? <span>· Img Mobile</span> : null}
                          {a.ctaTipo !== "NINGUNO" ? (
                            <span>· CTA: {a.ctaTexto || a.ctaTipo}</span>
                          ) : null}
                        </div>
                      </div>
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
                );
              })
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

            {/* Vinculación opcional con Persona de SAMI */}
            <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3.5">
              <SearchableCombobox
                id="contacto-persona-sami"
                label="Vincular con una persona de SAMI (opcional)"
                options={personasOptions}
                value={cPersonaId}
                onChange={seleccionarPersonaContacto}
                placeholder="Buscar persona por nombre, teléfono o correo..."
                emptyMessage="No se encontraron personas"
              />
              {cPersonaId ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text)] sm:text-sm">
                    <input
                      type="checkbox"
                      checked={cSincronizar}
                      onChange={(e) => setCSincronizar(e.target.checked)}
                      className="h-4 w-4 accent-[#005A70]"
                    />
                    <span>Mantener datos sincronizados con su ficha en SAMI</span>
                  </label>
                  <button
                    type="button"
                    onClick={desvincularPersonaContacto}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>Desvincular persona</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Si vinculás a alguien, su teléfono y correo se completan y actualizan solos cuando cambien en su ficha.
                </p>
              )}
            </div>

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
                  Nombre visible (editable)
                </span>
                <input
                  type="text"
                  value={cNombre}
                  onChange={(e) => setCNombre(e.target.value)}
                  placeholder="Ej. Secretaría · Pr. Roberto"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] sm:text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Teléfono
                  {cPersonaId && cSincronizar ? " (referencia sincronizada)" : ""}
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
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[15px] font-semibold text-[var(--text)]">
                        {c.area}
                        {c.nombre ? ` · ${c.nombre}` : ""}
                      </p>
                      {!c.visible ? (
                        <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          Oculto
                        </span>
                      ) : null}
                      {c.requiereRevision ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#F3D7B3] bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]">
                          <AlertTriangle className="h-3 w-3" />
                          Requiere revisión
                        </span>
                      ) : c.sincronizadoEfectivo ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                          <RefreshCw className="h-3 w-3" />
                          Sincronizado automáticamente
                        </span>
                      ) : c.personaId ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          <Link2 className="h-3 w-3" />
                          Vinculado (manual)
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {[c.telefono, c.whatsapp, c.email]
                        .filter(Boolean)
                        .join(" · ") || "Sin vías de contacto"}
                    </p>
                    {c.requiereRevision ? (
                      <p className="text-xs text-[#92400E] dark:text-[#FCD39D]">
                        Revisá el vínculo de este contacto antes de mantenerlo publicado.
                      </p>
                    ) : null}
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
          className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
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

          {/* Rutinas sincronizadas desde Agenda */}
          <div className="space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  Rutinas sincronizadas desde Agenda
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Elegí qué reuniones públicas mostrar automáticamente en el Portal (con estado de receso o cancelación en vivo).
                </p>
              </div>
              <Link
                href="/agenda"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[#005A70] hover:opacity-90 dark:text-[#7DD3DF]"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Editar rutinas en Agenda</span>
              </Link>
            </div>

            {cronogramasPublicosQuery.isLoading ? (
              <p className="text-xs text-[var(--text-muted)]">
                Cargando rutinas públicas de Agenda...
              </p>
            ) : cronogramasPublicos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
                No hay rutinas públicas configuradas en Agenda. Podés usar los horarios manuales de abajo.
              </p>
            ) : (
              <div className="space-y-2">
                {cronogramasPublicos.map((c) => {
                  const pos = cronogramasPortalIds.indexOf(c.id);
                  const seleccionado = pos !== -1;
                  return (
                    <div
                      key={c.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                        seleccionado
                          ? "border-[#005A70]/40 bg-[#E6F2F4]/50 dark:border-[#67C6D4]/40 dark:bg-[#0F2A30]/60"
                          : "border-[var(--border)] bg-[var(--surface-soft)]"
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={seleccionado}
                          onChange={() => toggleCronogramaPortal(c.id)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#005A70]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-[var(--text)]">
                              {c.titulo}
                            </span>
                            {c.ministerioNombre ? (
                              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                                {c.ministerioNombre}
                              </span>
                            ) : null}
                            {c.enRecesoHoy ? (
                              <span className="rounded-full border border-[#F3D7B3] bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]">
                                En receso
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--text-muted)] tabular-nums">
                            {c.frecuenciaTexto} · {c.horarioTexto}
                            {c.lugar ? ` · ${c.lugar}` : ""}
                          </p>
                        </div>
                      </label>

                      {seleccionado ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={pos === 0}
                            onClick={() => moverCronograma(c.id, -1)}
                            aria-label="Subir orden"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={pos === cronogramasPortalIds.length - 1}
                            onClick={() => moverCronograma(c.id, 1)}
                            aria-label="Bajar orden"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Horarios habituales manuales (fallback / complemento) */}
          <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  Horarios habituales manuales (respaldo)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Se muestran solo si no seleccionaste rutinas sincronizadas arriba.
                </p>
              </div>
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
                Aún no agregaste horarios manuales.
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
