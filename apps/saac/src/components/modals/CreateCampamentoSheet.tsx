import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";

export function CreateCampamentoSheet() {
  const { createEventOpen, setCreateEventOpen, setActiveCampamentoId, setActiveSection } =
    useAppStore();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [lugar, setLugar] = useState("");
  const [fechaInicio, setFechaInicio] = useState(today);
  const [fechaFin, setFechaFin] = useState(today);
  const [horaInicio, setHoraInicio] = useState("09:00");
  const [horaFin, setHoraFin] = useState("18:00");
  const [costoBase, setCostoBase] = useState("0");
  const [costoProfe, setCostoProfe] = useState("0");
  const [sincronizarAgendaSami, setSincronizarAgendaSami] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      showSnackbar({ message: "Ingresá el nombre del campamento.", tone: "error" });
      return;
    }
    if (fechaFin < fechaInicio) {
      showSnackbar({
        message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
        tone: "error"
      });
      return;
    }
    setSaving(true);
    try {
      const creado = await campamentosAdapter.crear({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        lugar: lugar.trim(),
        esGeneralIglesia: true,
        sincronizarAgendaSami,
        fechaInicio,
        fechaFin,
        horaInicio,
        horaFin,
        costoBase: Number(costoBase || 0),
        costoProfe: Number(costoProfe || 0),
        permitirSolapamientoCronograma: true
      });
      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      setActiveCampamentoId(creado.id);
      setActiveSection("dashboard");
      setCreateEventOpen(false);
      setNombre("");
      setDescripcion("");
      setLugar("");
      setCostoBase("0");
      setCostoProfe("0");
      showSnackbar({
        message: `Campamento "${creado.nombre}" creado correctamente.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo crear el campamento.",
        tone: "error"
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={createEventOpen}
      onClose={() => setCreateEventOpen(false)}
      title="Nuevo campamento"
      subtitle="Se crea en estado Borrador con las 6 categorías iniciales de cronograma"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
            Nombre del campamento *
          </label>
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Campa ADOS 2027"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
            Fechas y horarios *
          </label>
          <DateRangePicker
            startDate={fechaInicio}
            endDate={fechaFin}
            startTime={horaInicio}
            endTime={horaFin}
            onChange={(v) => {
              setFechaInicio(v.startDate);
              setFechaFin(v.endDate);
              setHoraInicio(v.startTime);
              setHoraFin(v.endTime);
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
              Costo base acampante (ARS)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={costoBase}
              onChange={(e) => setCostoBase(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
              Costo profe / equipo (ARS)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={costoProfe}
              onChange={(e) => setCostoProfe(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
            Predio / Lugar
          </label>
          <input
            type="text"
            value={lugar}
            onChange={(e) => setLugar(e.target.value)}
            placeholder="Ej. Predio La Bolsa, Córdoba"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
            Descripción
          </label>
          <textarea
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px] outline-none focus:border-[var(--primary)]"
          />
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-3.5 py-2.5">
          <span className="flex items-center gap-2 text-[14px] font-medium text-[var(--text)]">
            <CalendarDays className="h-4 w-4 text-[var(--primary)]" />
            <span>Mostrar en Agenda de SAMI</span>
          </span>
          <input
            type="checkbox"
            checked={sincronizarAgendaSami}
            onChange={(e) => setSincronizarAgendaSami(e.target.checked)}
            className="h-5 w-5 accent-[var(--primary)]"
          />
        </label>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => setCreateEventOpen(false)}
            className="min-h-[46px] flex-1 rounded-xl border border-[var(--border)] text-[14px] font-semibold text-[var(--text)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] flex-1 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {saving ? "Creando..." : "Crear campamento"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
