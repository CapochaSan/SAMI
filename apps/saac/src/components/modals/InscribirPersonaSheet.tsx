import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, UserPlus } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { formatDNI } from "@/lib/format";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  sanitizePhone,
  type PersonaDisponibleCampamentoDto,
  type RolParticipanteCampamentoDto
} from "@/types/campamentos";

interface InscribirPersonaSheetProps {
  open: boolean;
  campamentoId: string;
  onClose: () => void;
}

const ROLES: RolParticipanteCampamentoDto[] = [
  "ACAMPANTE",
  "PROFE",
  "COCINA",
  "ORGANIZADOR",
  "INVITADO"
];

export function InscribirPersonaSheet({
  open,
  campamentoId,
  onClose
}: InscribirPersonaSheetProps) {
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"buscar" | "nueva">("buscar");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<PersonaDisponibleCampamentoDto | null>(null);
  const [rol, setRol] = useState<RolParticipanteCampamentoDto>("ACAMPANTE");

  // Medical pre-fill
  const [obraSocial, setObraSocial] = useState("");
  const [grupoSanguineo, setGrupoSanguineo] = useState("");
  const [alergias, setAlergias] = useState("");
  const [restricciones, setRestricciones] = useState("");
  const [menuEspecial, setMenuEspecial] = useState("");
  const [medicacion, setMedicacion] = useState("");

  // New person fields (separated nombre/apellido + personal vs tutor phone)
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [dni, setDni] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [sexo, setSexo] = useState<"" | "MASCULINO" | "FEMENINO">("");
  const [telefono, setTelefono] = useState("");
  const [domicilio, setDomicilio] = useState("");
  const [tutorNombre, setTutorNombre] = useState("");
  const [telefonoEmergencia, setTelefonoEmergencia] = useState("");

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setSearch("");
      setMode("buscar");
    }
  }, [open]);

  const { data: personas = [], isFetching } = useQuery({
    queryKey: ["personas-disponibles", campamentoId, debounced],
    enabled: open && mode === "buscar",
    queryFn: () => campamentosAdapter.buscarPersonasDisponibles(campamentoId, debounced)
  });

  const handleSelectPersona = (p: PersonaDisponibleCampamentoDto) => {
    if (p.yaInscripta) return;
    setSelected(p);
    if (p.sugerenciaMedica) {
      setObraSocial(p.sugerenciaMedica.obraSocial ?? "");
      setGrupoSanguineo(p.sugerenciaMedica.grupoSanguineo ?? "");
      setAlergias(p.sugerenciaMedica.alergias ?? "");
      setRestricciones(p.sugerenciaMedica.restriccionesAlimentarias ?? "");
      setMenuEspecial(p.sugerenciaMedica.menuEspecial ?? "");
      setMedicacion(p.sugerenciaMedica.medicacion ?? "");
    } else {
      setObraSocial("");
      setGrupoSanguineo("");
      setAlergias("");
      setRestricciones("");
      setMenuEspecial("");
      setMedicacion("");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === "buscar") {
        if (!selected) {
          showSnackbar({ message: "Seleccioná una persona del listado.", tone: "warning" });
          return;
        }
        await campamentosAdapter.crearInscripcion(campamentoId, {
          personaId: selected.personaId,
          rol,
          asiste: true,
          obraSocial: obraSocial.trim() || null,
          grupoSanguineo: grupoSanguineo.trim() || null,
          alergias: alergias.trim() || null,
          restriccionesAlimentarias: restricciones.trim() || null,
          menuEspecial: menuEspecial.trim() || null,
          medicacion: medicacion.trim() || null
        });
      } else {
        await campamentosAdapter.crearInscripcion(campamentoId, {
          personaNueva: {
            nombre: nombre.trim(),
            apellido: apellido.trim(),
            dni: dni.replace(/\D/g, "") || null,
            fechaNacimiento: fechaNacimiento || null,
            sexo: sexo || null,
            telefono: sanitizePhone(telefono),
            domicilio: domicilio.trim() || null,
            tutorNombre: tutorNombre.trim() || null,
            telefonoEmergencia: sanitizePhone(telefonoEmergencia)
          },
          rol,
          asiste: true,
          obraSocial: obraSocial.trim() || null,
          grupoSanguineo: grupoSanguineo.trim() || null,
          alergias: alergias.trim() || null,
          restriccionesAlimentarias: restricciones.trim() || null,
          menuEspecial: menuEspecial.trim() || null,
          medicacion: medicacion.trim() || null
        });
      }

      await queryClient.invalidateQueries({ queryKey: ["inscripciones", campamentoId] });
      await queryClient.invalidateQueries({ queryKey: ["finanzas-resumen", campamentoId] });
      await queryClient.invalidateQueries({ queryKey: ["personas-disponibles", campamentoId] });
      showSnackbar({ message: "Persona inscripta correctamente.", tone: "success" });
      onClose();
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo completar la inscripción.",
        tone: "error"
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Inscribir persona"
      subtitle="Búsqueda directa sobre el padrón de la iglesia o alta en un paso"
      maxWidthClass="md:max-w-2xl"
    >
      <div className="mb-4 flex gap-1.5 rounded-xl bg-[var(--surface-subtle)] p-1">
        <button
          type="button"
          onClick={() => setMode("buscar")}
          className={`min-h-[40px] flex-1 rounded-lg text-[14px] font-semibold transition ${
            mode === "buscar"
              ? "bg-[var(--surface)] text-[var(--primary)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          Buscar en SAMI
        </button>
        <button
          type="button"
          onClick={() => setMode("nueva")}
          className={`min-h-[40px] flex-1 rounded-lg text-[14px] font-semibold transition ${
            mode === "nueva"
              ? "bg-[var(--surface)] text-[var(--primary)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          Nueva persona
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "buscar" ? (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por apellido, nombre o DNI..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-3 text-[16px] outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
              {isFetching && personas.length === 0 ? (
                <p className="p-4 text-center text-[13px] text-[var(--text-muted)]">
                  Buscando personas...
                </p>
              ) : personas.length === 0 ? (
                <p className="p-4 text-center text-[13px] text-[var(--text-muted)]">
                  Sin coincidencias. Podés usar la pestaña “Nueva persona”.
                </p>
              ) : (
                personas.map((p) => {
                  const isSel = selected?.personaId === p.personaId;
                  return (
                    <button
                      key={p.personaId}
                      type="button"
                      disabled={p.yaInscripta}
                      onClick={() => handleSelectPersona(p)}
                      className={`flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                        p.yaInscripta
                          ? "cursor-not-allowed opacity-55"
                          : isSel
                            ? "bg-[var(--primary-soft)]"
                            : "hover:bg-[var(--surface-subtle)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[var(--text)]">
                          {p.nombreCompleto}
                        </p>
                        <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                          DNI: {formatDNI(p.dni)}
                          {p.sugerenciaMedica && " · Con ficha médica previa"}
                        </p>
                      </div>
                      {p.yaInscripta ? (
                        <span className="shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          Ya inscripta
                        </span>
                      ) : isSel ? (
                        <Check className="h-5 w-5 shrink-0 text-[var(--primary)]" />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            {selected?.sugerenciaMedica && (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-3 py-2 text-[12px] text-[var(--primary)]">
                Pre-cargamos la información médica registrada en campamentos anteriores de{" "}
                <strong>{selected.nombreCompleto}</strong>. Podés revisarla abajo antes de confirmar.
              </p>
            )}
          </>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Apellido *</label>
              <input
                type="text"
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Nombre *</label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">DNI</label>
              <input
                type="text"
                inputMode="numeric"
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Fecha de nacimiento</label>
              <input
                type="date"
                value={fechaNacimiento}
                onChange={(e) => setFechaNacimiento(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Sexo</label>
              <select
                value={sexo}
                onChange={(e) => setSexo(e.target.value as typeof sexo)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                <option value="">Sin especificar</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Teléfono personal (acampante)
              </label>
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="351..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[13px] font-semibold">Domicilio</label>
              <input
                type="text"
                value={domicilio}
                onChange={(e) => setDomicilio(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Tutor / Contacto de emergencia
              </label>
              <input
                type="text"
                value={tutorNombre}
                onChange={(e) => setTutorNombre(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Teléfono de emergencia / Tutor
              </label>
              <input
                type="tel"
                value={telefonoEmergencia}
                onChange={(e) => setTelefonoEmergencia(e.target.value)}
                placeholder="351..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Rol en campamento (sin asignar plan de cuotas por defecto) */}
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Rol en el campamento</label>
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value as RolParticipanteCampamentoDto)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROL_PARTICIPANTE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {/* Datos médicos rápidos */}
        <details className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3" open={Boolean(selected?.sugerenciaMedica)}>
          <summary className="cursor-pointer text-[13px] font-semibold text-[var(--text)]">
            Salud y alimentación (opcional)
          </summary>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Obra social"
              value={obraSocial}
              onChange={(e) => setObraSocial(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
            <input
              type="text"
              placeholder="Grupo sanguíneo"
              value={grupoSanguineo}
              onChange={(e) => setGrupoSanguineo(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
            <input
              type="text"
              placeholder="Alergias"
              value={alergias}
              onChange={(e) => setAlergias(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
            <input
              type="text"
              placeholder="Restricciones alimentarias"
              value={restricciones}
              onChange={(e) => setRestricciones(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
            <input
              type="text"
              placeholder="Menú especial"
              value={menuEspecial}
              onChange={(e) => setMenuEspecial(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
            <input
              type="text"
              placeholder="Medicación"
              value={medicacion}
              onChange={(e) => setMedicacion(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            />
          </div>
        </details>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] flex-1 rounded-xl border border-[var(--border)] text-[14px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || (mode === "buscar" && !selected)}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            <span>{saving ? "Inscribiendo..." : "Confirmar inscripción"}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
