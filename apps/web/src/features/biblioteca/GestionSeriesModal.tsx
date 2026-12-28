"use client";

import { AlertTriangle, Layers, Pencil, Plus, Trash2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import type { SerieMaterialDto } from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface GestionSeriesModalProps {
  open: boolean;
  onClose: () => void;
  series: SerieMaterialDto[];
  ministeriosGestionables: Array<{ id: string; nombre: string }>;
  ministerioIdDefault?: string;
  onChanged: (mensaje?: string) => Promise<void> | void;
}

export function GestionSeriesModal({
  open,
  onClose,
  series,
  ministeriosGestionables,
  ministerioIdDefault = "",
  onChanged
}: GestionSeriesModalProps) {
  const [editing, setEditing] = useState<SerieMaterialDto | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [orden, setOrden] = useState("0");
  const [ministerioId, setMinisterioId] = useState(ministerioIdDefault);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deletingTarget, setDeletingTarget] =
    useState<SerieMaterialDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetForm = () => {
    setEditing(null);
    setNombre("");
    setDescripcion("");
    setOrden("0");
    setMinisterioId(ministerioIdDefault);
    setError(null);
  };

  const startEdit = (s: SerieMaterialDto) => {
    setEditing(s);
    setNombre(s.nombre ?? s.titulo);
    setDescripcion(s.descripcion ?? "");
    setOrden(String(s.orden ?? 0));
    setMinisterioId(s.ministerioId ?? "");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nombre.trim().length < 2) {
      setError("Ingresá un nombre de al menos 2 caracteres.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        nombre: nombre.trim(),
        titulo: nombre.trim(),
        descripcion: descripcion.trim() || null,
        orden: Math.max(0, Math.round(Number(orden) || 0)),
        activa: true,
        ministerioId: ministerioId || null
      };
      if (editing) {
        const res = await samiWebApi.actualizarSerieMaterial(
          editing.id,
          payload
        );
        resetForm();
        await onChanged(res.mensaje);
      } else {
        const res = await samiWebApi.crearSerieMaterial(payload);
        resetForm();
        await onChanged(res.mensaje);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo guardar la colección."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await samiWebApi.eliminarSerieMaterial(deletingTarget.id);
      if (editing?.id === deletingTarget.id) resetForm();
      setDeletingTarget(null);
      await onChanged(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar la colección."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        resetForm();
        setDeletingTarget(null);
        onClose();
      }}
      title="Gestión de Colecciones y Series"
      subtitle="Organizá los recursos en series. Un material puede pertenecer a varias."
      wide
    >
      <div className="space-y-5">
        {/* Confirmación explícita de eliminación segura */}
        {deletingTarget ? (
          <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/40">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" />
              <div className="space-y-1 text-sm text-rose-900 dark:text-rose-100">
                <p className="font-semibold">
                  ¿Eliminar la colección &ldquo;{deletingTarget.nombre ?? deletingTarget.titulo}&rdquo;?
                </p>
                <p className="text-xs leading-relaxed">
                  Se eliminará la colección, pero los{" "}
                  <strong className="tabular-nums">
                    {deletingTarget.cantidadMateriales ??
                      deletingTarget.totalMateriales ??
                      0}
                  </strong>{" "}
                  materiales asociados permanecerán en la Biblioteca sin
                  borrarse.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingTarget(null)}
                className="min-h-[40px] rounded-xl border border-[#DDD6C8] bg-white px-3.5 text-xs font-semibold text-[#1C1A17] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#F4F1EA]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] rounded-xl bg-rose-700 px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {deleting ? "Eliminando..." : "Eliminar solo colección"}
              </button>
            </div>
          </div>
        ) : null}

        {/* Formulario Crear / Editar */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-[#DDD6C8] bg-[#EFECE4]/60 p-4 dark:border-[#342F29] dark:bg-[#23201C]"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C5C] dark:text-[#7DD3DF]">
              {editing ? "Editar colección" : "Nueva colección / serie"}
            </p>
            {editing ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6E675C] hover:text-[#1C1A17] dark:text-[#A39C90]"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar edición
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_96px]">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Nombre <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Carta a los Romanos"
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] md:text-[14px] dark:border-[#342F29] dark:bg-[#1F1D1A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Orden</label>
              <input
                type="number"
                min={0}
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] tabular-nums md:text-[14px] dark:border-[#342F29] dark:bg-[#1F1D1A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Descripción (opcional)
              </label>
              <input
                type="text"
                maxLength={400}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Breve resumen temático..."
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] md:text-[14px] dark:border-[#342F29] dark:bg-[#1F1D1A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Alcance
              </label>
              <select
                value={ministerioId}
                onChange={(e) => setMinisterioId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#1F1D1A]"
              >
                <option value="">General (toda la iglesia)</option>
                {ministeriosGestionables.map((m) => (
                  <option key={m.id} value={m.id}>
                    Ministerio: {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error ? (
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>
                {saving
                  ? "Guardando..."
                  : editing
                    ? "Guardar cambios"
                    : "Crear colección"}
              </span>
            </button>
          </div>
        </form>

        {/* Listado de series */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
            Colecciones existentes ({series.length})
          </p>
          {series.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CFC2] p-6 text-center text-sm text-[#6E675C] dark:border-[#342F29]">
              <Layers className="mx-auto mb-2 h-6 w-6 opacity-60" />
              Todavía no creaste colecciones ni series.
            </div>
          ) : (
            <div className="max-h-[300px] divide-y divide-[#E6E0D4] overflow-y-auto rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
              {series.map((s) => {
                const count = s.cantidadMateriales ?? s.totalMateriales ?? 0;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[14.5px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                          {s.nombre ?? s.titulo}
                        </p>
                        <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#5C564C] dark:bg-[#2A2621] dark:text-[#B9B1A4]">
                          {count} {count === 1 ? "material" : "materiales"}
                        </span>
                        <span className="rounded-full border border-[#DDD6C8] px-2 py-0.5 text-[10.5px] font-semibold text-[#6E675C] dark:border-[#342F29] dark:text-[#A39C90]">
                          {s.ministerioNombre || (s.ministerioId ? "Ministerio" : "General")}
                        </span>
                      </div>
                      {s.descripcion ? (
                        <p className="mt-0.5 truncate text-xs text-[#6E675C] dark:text-[#A39C90]">
                          {s.descripcion}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        aria-label={`Editar ${s.nombre ?? s.titulo}`}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#DDD6C8] px-2.5 text-xs font-semibold text-[#1C1A17] hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:text-[#F4F1EA]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTarget(s)}
                        aria-label={`Eliminar ${s.nombre ?? s.titulo}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
