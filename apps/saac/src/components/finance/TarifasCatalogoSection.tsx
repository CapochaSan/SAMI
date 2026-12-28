import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Search, Tag, Trash2, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import {
  useInscripcionesQuery,
  useTarifasDiferenciadasQuery
} from "@/hooks/useCampamentosQueries";
import { formatARS, formatDNI, normalizeSearch } from "@/lib/format";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type RolParticipanteCampamentoDto,
  type TarifaDiferenciadaCampamentoDto
} from "@/types/campamentos";

export function TarifasCatalogoSection({
  campamento,
  canEdit
}: {
  campamento: CampamentoListItem;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const { data: tarifas = [], isLoading } = useTarifasDiferenciadasQuery(
    campamento.id
  );
  const { data: inscripciones = [] } = useInscripcionesQuery(campamento.id);

  // Form modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TarifaDiferenciadaCampamentoDto | null>(
    null
  );
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [activa, setActiva] = useState(true);
  const [saving, setSaving] = useState(false);

  // Bulk assign modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTarifa, setBulkTarifa] =
    useState<TarifaDiferenciadaCampamentoDto | null>(null);
  const [bulkSearch, setBulkSearch] = useState("");
  const [bulkRol, setBulkRol] = useState<"ALL" | RolParticipanteCampamentoDto>(
    "ALL"
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [savingBulk, setSavingBulk] = useState(false);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tarifas", campamento.id] }),
      queryClient.invalidateQueries({
        queryKey: ["inscripciones", campamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["finanzas-resumen", campamento.id]
      })
    ]);
  };

  const openCreate = () => {
    setEditing(null);
    setNombre("");
    setDescripcion("");
    setMonto("");
    setActiva(true);
    setFormOpen(true);
  };

  const openEdit = (t: TarifaDiferenciadaCampamentoDto) => {
    setEditing(t);
    setNombre(t.nombre);
    setDescripcion(t.descripcion ?? "");
    setMonto(String(t.monto));
    setActiva(t.activa);
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const montoNum = Number(monto);
    if (!nombre.trim() || !Number.isFinite(montoNum) || montoNum < 0) {
      showSnackbar({
        message: "Ingresá un nombre y un monto válido.",
        tone: "error"
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        monto: montoNum,
        activa
      };
      if (editing) {
        await campamentosAdapter.actualizarTarifa(
          campamento.id,
          editing.id,
          payload
        );
        showSnackbar({ message: "Tarifa actualizada.", tone: "success" });
      } else {
        await campamentosAdapter.crearTarifa(campamento.id, payload);
        showSnackbar({ message: "Tarifa creada.", tone: "success" });
      }
      await invalidateAll();
      setFormOpen(false);
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar.",
        tone: "error"
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t: TarifaDiferenciadaCampamentoDto) => {
    if (
      !window.confirm(
        `¿Eliminar la tarifa "${t.nombre}"? Los participantes asignados volverán a la tarifa base.`
      )
    ) {
      return;
    }
    try {
      await campamentosAdapter.eliminarTarifa(campamento.id, t.id);
      await invalidateAll();
      showSnackbar({ message: "Tarifa eliminada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const openBulk = (t: TarifaDiferenciadaCampamentoDto | null) => {
    setBulkTarifa(t);
    setBulkSearch("");
    setBulkRol("ALL");
    setSelectedIds([]);
    setBulkOpen(true);
  };

  const bulkCandidates = useMemo(() => {
    const q = normalizeSearch(bulkSearch);
    return [...inscripciones]
      .filter((i) => (bulkRol === "ALL" ? true : i.rol === bulkRol))
      .filter((i) => {
        if (!q) return true;
        return normalizeSearch(`${i.apellido} ${i.nombre} ${i.dni ?? ""}`).includes(
          q
        );
      })
      .sort((a, b) =>
        `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
      );
  }, [bulkRol, bulkSearch, inscripciones]);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = bulkCandidates.map((c) => c.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleAssignBulk = async () => {
    if (selectedIds.length === 0) return;
    setSavingBulk(true);
    try {
      const res = await campamentosAdapter.asignarTarifaMasiva(campamento.id, {
        inscripcionIds: selectedIds,
        tarifaDiferenciadaId: bulkTarifa?.id ?? null
      });
      await invalidateAll();
      setBulkOpen(false);
      showSnackbar({
        message: bulkTarifa
          ? `Se asignó "${bulkTarifa.nombre}" a ${res.actualizadas} participante(s).`
          : `Se restauró tarifa base en ${res.actualizadas} participante(s).`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo asignar la tarifa.",
        tone: "error"
      });
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-bold text-[var(--text)]">
            Tarifas Diferenciadas
          </h3>
          <p className="text-[13px] text-[var(--text-muted)]">
            Plantillas reutilizables (ej. Hermanos, Beca 50%, Preventa). Base: Acampante{" "}
            <strong className="tabular-nums text-[var(--text)]">
              {formatARS(campamento.costoBase)}
            </strong>{" "}
            · Profe{" "}
            <strong className="tabular-nums text-[var(--text)]">
              {formatARS(campamento.costoProfe)}
            </strong>
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openBulk(null)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold"
            >
              <Users className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Restaurar base masivo</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva tarifa</span>
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <Card className="p-6 text-center text-[13px] text-[var(--text-muted)] shadow-none">
          Cargando tarifas...
        </Card>
      ) : tarifas.length === 0 ? (
        <Card className="border-dashed p-8 text-center shadow-none">
          <Tag className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
          <p className="mt-2 text-[14px] font-semibold">
            Sin tarifas diferenciadas configuradas
          </p>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Creá categorías reutilizables para aplicar descuentos o aranceles especiales sin cargar montos manuales uno por uno.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {tarifas.map((t) => (
            <Card
              key={t.id}
              className="flex flex-col justify-between gap-3 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15px] font-bold text-[var(--text)]">
                      {t.nombre}
                    </p>
                    {!t.activa && (
                      <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                        Inactiva
                      </span>
                    )}
                  </div>
                  {t.descripcion && (
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      {t.descripcion}
                    </p>
                  )}
                </div>
                <p className="shrink-0 text-[18px] font-extrabold tabular-nums text-[var(--primary)]">
                  {formatARS(t.monto)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[12px]">
                <span className="tabular-nums text-[var(--text-muted)]">
                  {t.cantidadInscriptos ?? 0} participante
                  {(t.cantidadInscriptos ?? 0) === 1 ? "" : "s"}
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openBulk(t)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--primary-soft)] px-2.5 font-semibold text-[var(--primary)]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Asignar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      aria-label={`Editar ${t.nombre}`}
                      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(t)}
                      aria-label={`Eliminar ${t.nombre}`}
                      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border)] text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Crear / Editar Tarifa */}
      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Editar tarifa diferenciada" : "Nueva tarifa diferenciada"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Nombre</label>
            <input
              type="text"
              required
              minLength={2}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Hermanos, Beca 50%, Preventa"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Monto (ARS)</label>
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="Ej. 60000"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">
              Descripción (opcional)
            </label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Condiciones o criterio de aplicación"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              checked={activa}
              onChange={(e) => setActiva(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            <span>Tarifa activa para nuevas asignaciones</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Guardando..." : editing ? "Guardar cambios" : "Crear tarifa"}
          </button>
        </form>
      </BottomSheet>

      {/* Modal Asignación Masiva */}
      <BottomSheet
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={
          bulkTarifa
            ? `Asignar "${bulkTarifa.nombre}" (${formatARS(bulkTarifa.monto)})`
            : "Restaurar tarifa base masivamente"
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={bulkSearch}
                onChange={(e) => setBulkSearch(e.target.value)}
                placeholder="Buscar por nombre o DNI..."
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[15px]"
              />
            </div>
            <select
              value={bulkRol}
              onChange={(e) =>
                setBulkRol(e.target.value as "ALL" | RolParticipanteCampamentoDto)
              }
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px]"
            >
              <option value="ALL">Todos los roles</option>
              {(Object.keys(ROL_PARTICIPANTE_LABELS) as RolParticipanteCampamentoDto[]).map(
                (r) => (
                  <option key={r} value={r}>
                    {ROL_PARTICIPANTE_LABELS[r]}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="flex items-center justify-between text-[12px]">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="font-semibold text-[var(--primary)] hover:underline"
            >
              Seleccionar / quitar visibles ({bulkCandidates.length})
            </button>
            <span className="tabular-nums text-[var(--text-muted)]">
              {selectedIds.length} seleccionados
            </span>
          </div>

          <div className="max-h-[300px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
            {bulkCandidates.map((c) => {
              const checked = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleSelectId(c.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--primary-soft)]/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold">
                      {c.apellido} {c.nombre}
                    </p>
                    <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {ROL_PARTICIPANTE_LABELS[c.rol]}
                      {c.dni ? ` · DNI ${formatDNI(c.dni)}` : ""}
                      {c.tarifaDiferenciadaNombre
                        ? ` · ${c.tarifaDiferenciadaNombre}`
                        : c.costoPersonalizado !== null &&
                            c.costoPersonalizado !== undefined
                          ? ` · Manual ${formatARS(c.costoPersonalizado)}`
                          : " · Base"}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      checked
                        ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0 || savingBulk}
            onClick={() => void handleAssignBulk()}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            {savingBulk
              ? "Aplicando..."
              : `Aplicar a ${selectedIds.length} participante(s)`}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
