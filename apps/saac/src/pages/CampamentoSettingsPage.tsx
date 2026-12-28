import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  Copy,
  FileSpreadsheet,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  Upload
} from "lucide-react";
import { calcCampDurationDaysNights } from "@/adapters/campamentos-view.adapter";
import { TarifasCatalogoSection } from "@/components/finance/TarifasCatalogoSection";
import { Card } from "@/components/ui/Card";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { useEmergenciaQuery } from "@/hooks/useCampamentosQueries";
import { formatDateAR } from "@/lib/format";
import { campPermisos, esAdminIglesia } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ESTADO_CAMPAMENTO_LABELS,
  type CampamentoListItem,
  type EmergenciaContacto,
  type EmergenciaHospital,
  type EstadoCampamentoDto,
  type ImportarLoteResultado
} from "@/types/campamentos";

const TRANSICIONES: Record<EstadoCampamentoDto, EstadoCampamentoDto[]> = {
  BORRADOR: ["ACTIVO", "ARCHIVADO"],
  ACTIVO: ["FINALIZADO", "ARCHIVADO"],
  FINALIZADO: ["ACTIVO", "ARCHIVADO"],
  ARCHIVADO: []
};

export function CampamentoSettingsPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const { setActiveCampamentoId, setActiveSection } = useAppStore();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isArchived = activeCampamento.estado === "ARCHIVADO";
  const canEdit =
    campPermisos.gestionarCampamento(rol, accesoTotal) && !isArchived;
  const canEmergencia =
    campPermisos.editarEmergencia(rol, accesoTotal) && !isArchived;
  const canImport = campPermisos.importarLote(rol, accesoTotal) && !isArchived;
  const canSeeDanger = campPermisos.gestionarCampamento(rol, accesoTotal);

  const [tab, setTab] = useState<
    "general" | "tarifas" | "emergencia" | "importacion" | "peligro"
  >("general");

  // General form
  const [nombre, setNombre] = useState(activeCampamento.nombre);
  const [descripcion, setDescripcion] = useState(activeCampamento.descripcion);
  const [lugar, setLugar] = useState(activeCampamento.lugar);
  const [ubicacionUrl, setUbicacionUrl] = useState(
    activeCampamento.ubicacionUrl ?? ""
  );
  const [coordenadas, setCoordenadas] = useState(
    activeCampamento.coordenadas ?? ""
  );
  const [fechaInicio, setFechaInicio] = useState(activeCampamento.fechaInicio);
  const [fechaFin, setFechaFin] = useState(activeCampamento.fechaFin);
  const [horaInicio, setHoraInicio] = useState(
    activeCampamento.horaInicio ?? "09:00"
  );
  const [horaFin, setHoraFin] = useState(activeCampamento.horaFin ?? "18:00");
  const [costoBase, setCostoBase] = useState(String(activeCampamento.costoBase));
  const [costoProfe, setCostoProfe] = useState(
    String(activeCampamento.costoProfe)
  );
  const [sincronizarAgendaSami, setSincronizarAgendaSami] = useState(
    activeCampamento.sincronizarAgendaSami
  );
  const [esGeneralIglesia, setEsGeneralIglesia] = useState(
    activeCampamento.esGeneralIglesia
  );
  const [saving, setSaving] = useState(false);

  // Danger zone delete confirmation
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // Emergencia form
  const { data: emergenciaData } = useEmergenciaQuery(activeCampamento.id, true);
  const [hospitalCercano, setHospitalCercano] = useState("");
  const [direccionPredio, setDireccionPredio] = useState("");
  const [emCoords, setEmCoords] = useState("");
  const [emNotas, setEmNotas] = useState("");
  const [contactos, setContactos] = useState<EmergenciaContacto[]>([]);
  const [hospitales, setHospitales] = useState<EmergenciaHospital[]>([]);
  const [savingEm, setSavingEm] = useState(false);

  // Excel import
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] =
    useState<ImportarLoteResultado | null>(null);

  useEffect(() => {
    setNombre(activeCampamento.nombre);
    setDescripcion(activeCampamento.descripcion);
    setLugar(activeCampamento.lugar);
    setUbicacionUrl(activeCampamento.ubicacionUrl ?? "");
    setCoordenadas(activeCampamento.coordenadas ?? "");
    setFechaInicio(activeCampamento.fechaInicio);
    setFechaFin(activeCampamento.fechaFin);
    setHoraInicio(activeCampamento.horaInicio ?? "09:00");
    setHoraFin(activeCampamento.horaFin ?? "18:00");
    setCostoBase(String(activeCampamento.costoBase));
    setCostoProfe(String(activeCampamento.costoProfe));
    setSincronizarAgendaSami(activeCampamento.sincronizarAgendaSami);
    setEsGeneralIglesia(activeCampamento.esGeneralIglesia);
    setDeleteConfirmText("");
  }, [activeCampamento]);

  useEffect(() => {
    if (!emergenciaData) return;
    setHospitalCercano(emergenciaData.hospitalCercano ?? "");
    setDireccionPredio(emergenciaData.direccionPredio ?? "");
    setEmCoords(emergenciaData.coordenadas ?? "");
    setEmNotas(emergenciaData.notas ?? "");
    setContactos(
      Array.isArray(emergenciaData.contactos) ? emergenciaData.contactos : []
    );
    setHospitales(
      Array.isArray(emergenciaData.hospitales) ? emergenciaData.hospitales : []
    );
  }, [emergenciaData]);

  const duration = useMemo(
    () => calcCampDurationDaysNights(fechaInicio, fechaFin),
    [fechaFin, fechaInicio]
  );

  const handleCopyWhatsAppInfo = async () => {
    const lines = [
      `${nombre.trim() || activeCampamento.nombre}`,
      `Fechas: ${formatDateAR(fechaInicio)} (${horaInicio || "09:00"} hs) al ${formatDateAR(fechaFin)} (${horaFin || "18:00"} hs) — ${duration.days} días · ${duration.nights} ${duration.nights === 1 ? "noche" : "noches"}`
    ];
    if (lugar.trim()) lines.push(`Predio / Lugar: ${lugar.trim()}`);
    if (ubicacionUrl.trim()) lines.push(`Ubicación Maps: ${ubicacionUrl.trim()}`);
    if (coordenadas.trim()) lines.push(`Coordenadas GPS: ${coordenadas.trim()}`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showSnackbar({
        message: "Información del campamento copiada para WhatsApp.",
        tone: "success"
      });
    } catch {
      showSnackbar({
        message: "No se pudo copiar al portapapeles.",
        tone: "warning"
      });
    }
  };

  const handleSaveGeneral = async (e: FormEvent) => {
    e.preventDefault();
    if (fechaFin < fechaInicio) {
      showSnackbar({
        message: "La fecha de fin no puede ser anterior a la de inicio.",
        tone: "error"
      });
      return;
    }
    setSaving(true);
    try {
      await campamentosAdapter.actualizar(activeCampamento.id, {
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        lugar: lugar.trim(),
        ubicacionUrl: ubicacionUrl.trim() || null,
        coordenadas: coordenadas.trim() || null,
        fechaInicio,
        fechaFin,
        horaInicio: horaInicio || null,
        horaFin: horaFin || null,
        costoBase: Number(costoBase || 0),
        costoProfe: Number(costoProfe || 0),
        sincronizarAgendaSami,
        esGeneralIglesia
      });
      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      showSnackbar({
        message: "Configuración guardada y Agenda de SAMI actualizada.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar.",
        tone: "error"
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangeEstado = async (next: EstadoCampamentoDto) => {
    const confirmMsg =
      next === "ARCHIVADO"
        ? "¿Archivar este campamento? Quedará en modo solo lectura y se cancelará en Agenda si estaba sincronizado."
        : `¿Cambiar el estado a "${ESTADO_CAMPAMENTO_LABELS[next]}"?`;
    if (!window.confirm(confirmMsg)) return;
    try {
      await campamentosAdapter.cambiarEstado(activeCampamento.id, next);
      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      showSnackbar({
        message: `Estado actualizado a ${ESTADO_CAMPAMENTO_LABELS[next]}.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo cambiar el estado.",
        tone: "error"
      });
    }
  };

  const handleDeleteCamp = async () => {
    if (deleteConfirmText.trim() !== activeCampamento.nombre.trim()) {
      showSnackbar({
        message: "Escribí el nombre exacto del campamento para confirmar.",
        tone: "warning"
      });
      return;
    }
    try {
      await campamentosAdapter.eliminar(activeCampamento.id);
      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      setActiveCampamentoId(null);
      setActiveSection("dashboard");
      showSnackbar({ message: "Campamento eliminado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const handleSaveEmergencia = async (e: FormEvent) => {
    e.preventDefault();
    setSavingEm(true);
    try {
      await campamentosAdapter.actualizarEmergencia(activeCampamento.id, {
        hospitalCercano: hospitalCercano.trim() || null,
        direccionPredio: direccionPredio.trim() || null,
        coordenadas: emCoords.trim() || null,
        notas: emNotas.trim() || null,
        contactos: contactos
          .filter((c) => c.nombre.trim())
          .map((c) => ({
            nombre: c.nombre.trim(),
            rol: c.rol?.trim() || "",
            telefono: c.telefono?.trim() || null
          })),
        hospitales: hospitales
          .filter((h) => h.nombre.trim())
          .map((h) => ({
            nombre: h.nombre.trim(),
            direccion: h.direccion?.trim() || "",
            telefono: h.telefono?.trim() || null,
            coordenadas: h.coordenadas?.trim() || null,
            notas: h.notas?.trim() || ""
          }))
      });
      await queryClient.invalidateQueries({
        queryKey: ["emergencia", activeCampamento.id]
      });
      showSnackbar({ message: "Ficha de emergencia guardada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar.",
        tone: "error"
      });
    } finally {
      setSavingEm(false);
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]!];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: ""
      });

      const filas = rows
        .map((r) => {
          const val = (...keys: string[]) => {
            for (const k of keys) {
              for (const [rk, rv] of Object.entries(r)) {
                if (rk.trim().toLowerCase() === k.toLowerCase()) {
                  return String(rv ?? "").trim();
                }
              }
            }
            return "";
          };
          const full = val("nombre_completo", "nombre completo", "persona");
          let apellido = val("apellido", "apellidos");
          let nombreFila = val("nombre", "nombres");
          if ((!apellido || !nombreFila) && full) {
            if (full.includes(",")) {
              const [ap, no] = full.split(",");
              apellido = apellido || (ap ?? "").trim();
              nombreFila = nombreFila || (no ?? "").trim();
            } else {
              const parts = full.split(/\s+/);
              nombreFila = nombreFila || parts[0] || "";
              apellido = apellido || parts.slice(1).join(" ") || "Sin Apellido";
            }
          }
          if (!nombreFila && !apellido) return null;
          const rolRaw = val("rol", "rol_evento").toUpperCase();
          const rol = (
            ["ACAMPANTE", "PROFE", "COCINA", "ORGANIZADOR", "INVITADO"].includes(
              rolRaw
            )
              ? rolRaw
              : "ACAMPANTE"
          ) as "ACAMPANTE" | "PROFE" | "COCINA" | "ORGANIZADOR" | "INVITADO";
          const sexoRaw = val("sexo", "genero").toUpperCase();
          const sexo = sexoRaw.startsWith("F")
            ? "FEMENINO"
            : sexoRaw.startsWith("M")
              ? "MASCULINO"
              : null;

          return {
            nombre: nombreFila || "Sin Nombre",
            apellido: apellido || "Sin Apellido",
            dni: val("dni", "documento") || null,
            fechaNacimiento: /^\d{4}-\d{2}-\d{2}$/.test(
              val("fecha_nacimiento", "nacimiento")
            )
              ? val("fecha_nacimiento", "nacimiento")
              : null,
            sexo: sexo as "MASCULINO" | "FEMENINO" | null,
            telefono: val("telefono", "celular") || null,
            domicilio: val("domicilio", "direccion") || null,
            tutorNombre: val("tutor_nombre", "tutor") || null,
            telefonoEmergencia:
              val("telefono_emergencia", "tutor_telefono", "emergencia") || null,
            rol,
            obraSocial: val("obra_social", "obra social") || null,
            grupoSanguineo: val("grupo_sanguineo", "grupo sanguineo") || null,
            alergias: val("alergias") || null,
            restriccionesAlimentarias:
              val("restricciones_alimentarias", "dieta", "restricciones") || null,
            menuEspecial: val("menu_especial", "menu") || null,
            medicacion: val("medicacion") || null
          };
        })
        .filter((f): f is NonNullable<typeof f> => f !== null);

      if (filas.length === 0) {
        showSnackbar({
          message: "No se encontraron filas válidas en la planilla.",
          tone: "warning"
        });
        return;
      }

      const res = await campamentosAdapter.importarLote(activeCampamento.id, {
        filas
      });
      setImportResult(res);
      await queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      });
      await queryClient.invalidateQueries({
        queryKey: ["finanzas-resumen", activeCampamento.id]
      });
      showSnackbar({
        message: `Importación finalizada: ${res.creadas} creadas, ${res.yaInscriptas} ya inscriptas.`,
        tone: res.errores.length > 0 ? "warning" : "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "Error al procesar la planilla.",
        tone: "error"
      });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
          Configuración del campamento
        </h1>
        <p className="text-[13px] text-[var(--text-muted)]">
          {activeCampamento.nombre} · Estado:{" "}
          <strong className="text-[var(--text)]">
            {ESTADO_CAMPAMENTO_LABELS[activeCampamento.estado]}
          </strong>
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
        {[
          { id: "general" as const, label: "General" },
          { id: "tarifas" as const, label: "Tarifas" },
          { id: "emergencia" as const, label: "Ficha de Emergencia" },
          { id: "importacion" as const, label: "Importar Planilla" },
          ...(canSeeDanger
            ? [{ id: "peligro" as const, label: "Zona de Peligro" }]
            : [])
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] shrink-0 border-b-2 px-4 text-[14px] font-semibold transition ${
              tab === t.id
                ? t.id === "peligro"
                  ? "border-red-600 text-red-600"
                  : "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "general" && (
        <form onSubmit={handleSaveGeneral} className="space-y-4">
          {/* Identidad y Fechas */}
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-[var(--text)]">
                Identidad y Fechas
              </h2>
              <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-[12px] font-bold tabular-nums text-[var(--primary)]">
                {duration.days} {duration.days === 1 ? "día" : "días"} ·{" "}
                {duration.nights} {duration.nights === 1 ? "noche" : "noches"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Nombre del campamento
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Ámbito del campamento
                </label>
                <select
                  disabled={!canEdit}
                  value={esGeneralIglesia ? "GENERAL" : "MINISTERIO"}
                  onChange={(e) =>
                    setEsGeneralIglesia(e.target.value === "GENERAL")
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
                >
                  <option value="GENERAL">Retiro General de la Iglesia</option>
                  <option value="MINISTERIO">Campamento de Ministerio</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Fechas y horarios
              </label>
              <DateRangePicker
                startDate={fechaInicio}
                endDate={fechaFin}
                startTime={horaInicio}
                endTime={horaFin}
                disabled={!canEdit}
                onChange={(v) => {
                  setFechaInicio(v.startDate);
                  setFechaFin(v.endDate);
                  setHoraInicio(v.startTime);
                  setHoraFin(v.endTime);
                }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Descripción
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px] disabled:opacity-60"
              />
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-2.5">
              <span className="flex items-center gap-2.5">
                <CalendarDays className="h-5 w-5 shrink-0 text-[var(--primary)]" />
                <span>
                  <strong className="block text-[14px] text-[var(--text)]">
                    Publicar en la Agenda de SAMI como Actividad Especial
                  </strong>
                  <span className="block text-[12px] text-[var(--text-muted)]">
                    Sincronización nativa 1:1 en el calendario de la iglesia
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={sincronizarAgendaSami}
                onChange={(e) => setSincronizarAgendaSami(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--primary)]"
              />
            </label>
          </Card>

          {/* Ubicación y WhatsApp */}
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--text)]">
                <MapPin className="h-4 w-4 text-[var(--primary)]" />
                <span>Ubicación y WhatsApp</span>
              </h2>
              <button
                type="button"
                onClick={() => void handleCopyWhatsAppInfo()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold hover:border-[var(--primary)]/50"
              >
                <Copy className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Copiar info para WhatsApp</span>
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Predio / Lugar
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                placeholder="Ej. Predio Río de Vida, Anisacate"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Link de Google Maps
                </label>
                <input
                  type="url"
                  disabled={!canEdit}
                  value={ubicacionUrl}
                  onChange={(e) => setUbicacionUrl(e.target.value)}
                  placeholder="https://maps.google.com/..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Coordenadas GPS
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={coordenadas}
                  onChange={(e) => setCoordenadas(e.target.value)}
                  placeholder="-31.73, -64.43"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums disabled:opacity-60"
                />
              </div>
            </div>
          </Card>

          {/* Tarifas Base */}
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <h2 className="text-[15px] font-bold text-[var(--text)]">
              Tarifas Base
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Tarifa Acampante (ARS)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!canEdit}
                  value={costoBase}
                  onChange={(e) => setCostoBase(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Tarifa Profe / Staff (ARS)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!canEdit}
                  value={costoProfe}
                  onChange={(e) => setCostoProfe(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums disabled:opacity-60"
                />
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end border-t border-[var(--border)] pt-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? "Guardando..." : "Guardar cambios"}</span>
                </button>
              </div>
            )}
          </Card>
        </form>
      )}

      {tab === "tarifas" && (
        <TarifasCatalogoSection campamento={activeCampamento} canEdit={canEdit} />
      )}

      {tab === "emergencia" && (
        <Card className="border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
          <form onSubmit={handleSaveEmergencia} className="space-y-4">
            <div className="flex items-center gap-2 text-[16px] font-bold">
              <ShieldAlert className="h-5 w-5 text-red-600" />
              <span>Información de emergencia del predio</span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Hospital más cercano
                </label>
                <input
                  type="text"
                  disabled={!canEmergencia}
                  value={hospitalCercano}
                  onChange={(e) => setHospitalCercano(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Dirección del predio
                </label>
                <input
                  type="text"
                  disabled={!canEmergencia}
                  value={direccionPredio}
                  onChange={(e) => setDireccionPredio(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Coordenadas GPS
              </label>
              <input
                type="text"
                disabled={!canEmergencia}
                value={emCoords}
                onChange={(e) => setEmCoords(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums disabled:opacity-60"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[13px] font-semibold">
                  Contactos de emergencia
                </label>
                {canEmergencia && (
                  <button
                    type="button"
                    onClick={() =>
                      setContactos((prev) => [
                        ...prev,
                        { nombre: "", rol: "", telefono: "" }
                      ])
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] px-3 text-[12px] font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar contacto
                  </button>
                )}
              </div>
              {contactos.map((c, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] p-3 sm:grid-cols-3"
                >
                  <input
                    type="text"
                    disabled={!canEmergencia}
                    placeholder="Nombre"
                    value={c.nombre}
                    onChange={(e) =>
                      setContactos((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, nombre: e.target.value } : x
                        )
                      )
                    }
                    className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[15px]"
                  />
                  <input
                    type="text"
                    disabled={!canEmergencia}
                    placeholder="Rol / función"
                    value={c.rol ?? ""}
                    onChange={(e) =>
                      setContactos((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, rol: e.target.value } : x
                        )
                      )
                    }
                    className="min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[15px]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      disabled={!canEmergencia}
                      placeholder="Teléfono"
                      value={c.telefono ?? ""}
                      onChange={(e) =>
                        setContactos((p) =>
                          p.map((x, i) =>
                            i === idx ? { ...x, telefono: e.target.value } : x
                          )
                        )
                      }
                      className="min-h-[40px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[15px] tabular-nums"
                    />
                    {canEmergencia && (
                      <button
                        type="button"
                        onClick={() =>
                          setContactos((p) => p.filter((_, i) => i !== idx))
                        }
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border)] text-red-600"
                        aria-label="Quitar contacto"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Notas / protocolo
              </label>
              <textarea
                rows={3}
                disabled={!canEmergencia}
                value={emNotas}
                onChange={(e) => setEmNotas(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px] disabled:opacity-60"
              />
            </div>

            {canEmergencia && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingEm}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-[14px] font-semibold text-white"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingEm ? "Guardando..." : "Guardar ficha"}</span>
                </button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === "importacion" && (
        <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]" />
            <div>
              <h2 className="text-[16px] font-bold">
                Importación masiva desde planilla
              </h2>
              <p className="mt-1 text-[14px] text-[var(--text-muted)]">
                Subí un archivo <strong>.xlsx</strong> o <strong>.csv</strong>{" "}
                con columnas como <code>nombre</code>, <code>apellido</code>,{" "}
                <code>dni</code>, <code>fecha_nacimiento</code>,{" "}
                <code>sexo</code>, <code>telefono</code>,{" "}
                <code>tutor_nombre</code>, <code>telefono_emergencia</code>,{" "}
                <code>rol</code>, <code>obra_social</code>,{" "}
                <code>alergias</code>, <code>restricciones_alimentarias</code>.
                Las personas se vinculan automáticamente con la base unificada
                sin duplicarse.
              </p>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
          />

          <button
            type="button"
            disabled={!canImport || importing}
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[56px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--primary)] bg-[var(--primary-soft)] px-4 py-6 text-[var(--primary)] transition hover:opacity-90 disabled:opacity-50"
          >
            <Upload className="h-6 w-6" />
            <span className="text-[15px] font-semibold">
              {importing
                ? "Importando lote..."
                : "Seleccionar archivo Excel o CSV"}
            </span>
          </button>

          {importResult && (
            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-[14px]">
              <p className="font-semibold text-[var(--text)]">
                Resultado:{" "}
                <span className="tabular-nums text-[var(--primary)]">
                  {importResult.creadas}
                </span>{" "}
                creadas ·{" "}
                <span className="tabular-nums">{importResult.yaInscriptas}</span>{" "}
                ya inscriptas ·{" "}
                <span className="tabular-nums text-red-600">
                  {importResult.errores.length}
                </span>{" "}
                errores
              </p>
              {importResult.errores.length > 0 && (
                <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-[13px] text-red-700 dark:text-red-300">
                  {importResult.errores.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>
      )}

      {tab === "peligro" && canSeeDanger && (
        <div className="space-y-4">
          <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--text)]">
              <Archive className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Ciclo de vida y estado</span>
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">
              Estado actual:{" "}
              <strong className="text-[var(--text)]">
                {ESTADO_CAMPAMENTO_LABELS[activeCampamento.estado]}
              </strong>
              . Al archivar, el campamento queda en modo solo lectura de forma
              permanente.
            </p>
            <div className="flex flex-wrap gap-2">
              {TRANSICIONES[activeCampamento.estado].length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Este campamento ya está archivado.
                </p>
              ) : (
                TRANSICIONES[activeCampamento.estado].map((next) => (
                  <button
                    key={next}
                    type="button"
                    onClick={() => void handleChangeEstado(next)}
                    className={
                      next === "ARCHIVADO"
                        ? "inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-[14px] font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                        : "inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-[14px] font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                    }
                  >
                    {next === "ARCHIVADO" && (
                      <AlertTriangle className="h-4 w-4" />
                    )}
                    <span>Pasar a {ESTADO_CAMPAMENTO_LABELS[next]}</span>
                  </button>
                ))
              )}
            </div>
          </Card>

          {esAdminIglesia(user) && (
            <Card className="space-y-3 border-red-300 bg-red-50/40 p-5 shadow-none dark:border-red-900/70 dark:bg-red-950/20">
              <div className="flex items-center gap-2 text-[15px] font-bold text-red-700 dark:text-red-300">
                <Trash2 className="h-4 w-4" />
                <span>Eliminar campamento definitivamente</span>
              </div>
              <p className="text-[13px] text-red-700/90 dark:text-red-300/90">
                Esta acción elimina el campamento y sus inscripciones, pagos,
                grupos y vehículos asociados. Para confirmar, escribí{" "}
                <strong>{activeCampamento.nombre}</strong>.
              </p>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={activeCampamento.nombre}
                className="min-h-[44px] w-full rounded-xl border border-red-300 bg-[var(--surface)] px-3 text-[16px] dark:border-red-800"
              />
              <button
                type="button"
                disabled={
                  deleteConfirmText.trim() !== activeCampamento.nombre.trim()
                }
                onClick={() => void handleDeleteCamp()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-[14px] font-semibold text-white disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
                <span>Eliminar campamento</span>
              </button>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
