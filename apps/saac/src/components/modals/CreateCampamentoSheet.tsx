import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Copy, ShieldCheck } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { useCampamentosQuery } from "@/hooks/useCampamentosQueries";
import { formatResumenClonado } from "@/lib/mapa-predio.utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";

export function CreateCampamentoSheet() {
  const { createEventOpen, setCreateEventOpen, setActiveCampamentoId, setActiveSection } =
    useAppStore();
  const user = useAuthStore((s) => s.user);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();
  const { data: campamentos = [] } = useCampamentosQuery(createEventOpen);

  const campamentosClonables = useMemo(() => {
    const accesoTotal = Boolean(user?.accesoTotalCampamentos);
    return campamentos.filter(
      (c) => accesoTotal || c.rolCampamento === "ADMIN_CAMPAMENTO"
    );
  }, [campamentos, user?.accesoTotalCampamentos]);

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

  // Clonado opcional de estructura
  const [clonarActivo, setClonarActivo] = useState(false);
  const [origenId, setOrigenId] = useState("");
  const [clonarGrupos, setClonarGrupos] = useState(true);
  const [clonarMapaYPines, setClonarMapaYPines] = useState(true);
  const [clonarTarifasDiferenciadas, setClonarTarifasDiferenciadas] = useState(true);
  const [clonarCronogramaCategorias, setClonarCronogramaCategorias] = useState(true);
  const [clonarCronogramaActividades, setClonarCronogramaActividades] = useState(false);
  const [clonarStaff, setClonarStaff] = useState(false);

  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setNombre("");
    setDescripcion("");
    setLugar("");
    setCostoBase("0");
    setCostoProfe("0");
    setClonarActivo(false);
    setOrigenId("");
    setClonarGrupos(true);
    setClonarMapaYPines(true);
    setClonarTarifasDiferenciadas(true);
    setClonarCronogramaCategorias(true);
    setClonarCronogramaActividades(false);
    setClonarStaff(false);
  };

  const handleSelectOrigen = (nextId: string) => {
    setOrigenId(nextId);
    const origen = campamentosClonables.find((c) => c.id === nextId);
    if (!origen) return;
    if (!lugar.trim() && origen.lugar) setLugar(origen.lugar);
    if (costoBase === "0" && origen.costoBase > 0) {
      setCostoBase(String(origen.costoBase));
    }
    if (costoProfe === "0" && origen.costoProfe > 0) {
      setCostoProfe(String(origen.costoProfe));
    }
  };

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
    if (clonarActivo && !origenId) {
      showSnackbar({
        message: "Seleccioná el campamento anterior desde el que querés clonar.",
        tone: "error"
      });
      return;
    }

    setSaving(true);
    try {
      let nuevoId: string;
      let message: string;

      if (clonarActivo && origenId) {
        const res = await campamentosAdapter.clonar(origenId, {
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
          permitirSolapamientoCronograma: true,
          opcionesClonado: {
            clonarGrupos,
            clonarMapaYPines,
            clonarTarifasDiferenciadas,
            clonarCronogramaCategorias,
            clonarCronogramaActividades,
            clonarStaff
          }
        });
        nuevoId = res.campamento.id;
        message = `"${res.campamento.nombre}" creado. ${formatResumenClonado(res.resumen)}`;
        if (res.avisos.length > 0) {
          showSnackbar({ message: res.avisos[0]!, tone: "warning" });
        }
      } else {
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
        nuevoId = creado.id;
        message = `Campamento "${creado.nombre}" creado correctamente.`;
      }

      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      setActiveCampamentoId(nuevoId);
      setActiveSection("dashboard");
      setCreateEventOpen(false);
      resetForm();
      showSnackbar({ message, tone: "success" });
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
      subtitle="Se crea en estado Borrador listo para configurar"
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

        {/* Clonado opcional de edición anterior */}
        {campamentosClonables.length > 0 && (
          <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text)]">
                <Copy className="h-4 w-4 text-[var(--primary)]" />
                <span>Partir de un campamento anterior</span>
              </span>
              <input
                type="checkbox"
                checked={clonarActivo}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setClonarActivo(checked);
                  if (checked && !origenId && campamentosClonables[0]) {
                    handleSelectOrigen(campamentosClonables[0].id);
                  }
                }}
                className="h-5 w-5 accent-[var(--primary)]"
              />
            </label>

            {clonarActivo && (
              <div className="space-y-3 border-t border-[var(--border)] pt-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                    Campamento origen
                  </label>
                  <select
                    value={origenId}
                    onChange={(e) => handleSelectOrigen(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)]"
                  >
                    {campamentosClonables.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({c.fechaInicio.slice(0, 4)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: "Habitaciones y equipos vacíos",
                      checked: clonarGrupos,
                      set: setClonarGrupos
                    },
                    {
                      label: "Mapa del predio y pines",
                      checked: clonarMapaYPines,
                      set: setClonarMapaYPines
                    },
                    {
                      label: "Tarifas diferenciadas",
                      checked: clonarTarifasDiferenciadas,
                      set: setClonarTarifasDiferenciadas
                    },
                    {
                      label: "Categorías del cronograma",
                      checked: clonarCronogramaCategorias,
                      set: setClonarCronogramaCategorias
                    },
                    {
                      label: "Actividades (ajustando fechas)",
                      checked: clonarCronogramaActividades,
                      set: setClonarCronogramaActividades
                    },
                    {
                      label: "Equipo de staff base",
                      checked: clonarStaff,
                      set: setClonarStaff
                    }
                  ].map((opt) => (
                    <label
                      key={opt.label}
                      className="flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[13px] text-[var(--text)]"
                    >
                      <input
                        type="checkbox"
                        checked={opt.checked}
                        onChange={(e) => opt.set(e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                      />
                      <span className="leading-tight">{opt.label}</span>
                    </label>
                  ))}
                </div>

                <p className="flex items-start gap-2 rounded-lg bg-[var(--primary-soft)] px-2.5 py-2 text-[12px] text-[var(--text)]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <span>No se copiarán inscriptos, pagos ni movimientos de caja.</span>
                </p>
              </div>
            )}
          </div>
        )}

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
            {saving
              ? clonarActivo
                ? "Clonando..."
                : "Creando..."
              : clonarActivo
                ? "Clonar y crear"
                : "Crear campamento"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
