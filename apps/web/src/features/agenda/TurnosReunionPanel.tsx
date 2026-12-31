"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  Search,
  Trash2,
  UserPlus,
  Users,
  XCircle
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { formatWhatsAppUrl } from "@sami/contracts";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConflictoHorarioTurnoDto,
  PersonaListaItemDto,
  ROLES_TURNO_SUGERIDOS,
  TurnoReunionItemDto
} from "../../shared/contracts";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { SkeletonCard } from "../../shared/ui/Skeleton";

interface TurnosReunionPanelProps {
  reunionId: string;
  ministerioId?: string | null;
  puedeGestionar: boolean;
  onCountChange?: (count: number) => void;
}

function formatearHoraCorta(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
}

function badgeEstadoTurno(estado: TurnoReunionItemDto["estado"]) {
  if (estado === "CONFIRMADO") {
    return {
      label: "Confirmado",
      cls: "bg-[#E6F4EC] text-[#156A3B] border-[#BBE0C9] dark:bg-[#142A1E] dark:text-[#6EE7A0] dark:border-[#245238]",
      Icon: CheckCircle2
    };
  }
  if (estado === "RECHAZADO") {
    return {
      label: "Necesita reemplazo",
      cls: "bg-[#FDECEC] text-[#A82020] border-[#F4C2C2] dark:bg-[#2E1616] dark:text-[#FCA5A5] dark:border-[#5E2A2A]",
      Icon: XCircle
    };
  }
  return {
    label: "Pendiente",
    cls: "bg-[#FEF6E6] text-[#9A5B06] border-[#F3D9A4] dark:bg-[#2B2214] dark:text-[#FCD34D] dark:border-[#5C411D]",
    Icon: Clock
  };
}

export function TurnosReunionPanel({
  reunionId,
  ministerioId,
  puedeGestionar,
  onCountChange
}: TurnosReunionPanelProps) {
  const [turnos, setTurnos] = useState<TurnoReunionItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Personas para el combobox buscable
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [personasCargadas, setPersonasCargadas] = useState(false);
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [personaSeleccionada, setPersonaSeleccionada] =
    useState<PersonaListaItemDto | null>(null);
  const [dropdownAbierto, setDropdownAbierto] = useState(false);

  const [rolTurno, setRolTurno] = useState("");
  const [notas, setNotas] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [copiando, setCopiando] = useState(false);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  // Confirmación ante conflicto horario (409 CONFLICTO_HORARIO_TURNO)
  const [conflictoPendiente, setConflictoPendiente] = useState<{
    mensaje: string;
    conflictos: ConflictoHorarioTurnoDto[];
  } | null>(null);

  const cargarTurnos = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const lista = await samiWebApi.listarTurnosReunion(reunionId);
      setTurnos(lista);
      onCountChange?.(lista.length);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar los turnos de esta reunión."
      );
    } finally {
      setCargando(false);
    }
  }, [reunionId, onCountChange]);

  useEffect(() => {
    void cargarTurnos();
    setConflictoPendiente(null);
    setAviso(null);
  }, [cargarTurnos]);

  useEffect(() => {
    if (!puedeGestionar || personasCargadas) return;
    let cancelado = false;
    samiWebApi
      .listarPersonas()
      .then((res) => {
        if (!cancelado) {
          setPersonas(res.items.filter((p) => !p.enDisciplina));
          setPersonasCargadas(true);
        }
      })
      .catch(() => {
        if (!cancelado) setPersonasCargadas(true);
      });
    return () => {
      cancelado = true;
    };
  }, [puedeGestionar, personasCargadas]);

  const personasFiltradas = useMemo(() => {
    const base = personas.filter((p) => !p.enDisciplina);
    const ordenadas = [...base].sort((a, b) => {
      const aEnMin =
        ministerioId &&
        a.ministerios?.some((m) => m.ministerioId === ministerioId)
          ? 0
          : 1;
      const bEnMin =
        ministerioId &&
        b.ministerios?.some((m) => m.ministerioId === ministerioId)
          ? 0
          : 1;
      if (aEnMin !== bEnMin) return aEnMin - bEnMin;
      return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
    });
    const q = busquedaPersona.trim();
    if (!q) return ordenadas.slice(0, 12);
    return ordenadas
      .filter((p) => coincideTextoNormalizado(p.nombreCompleto, q))
      .slice(0, 12);
  }, [personas, busquedaPersona, ministerioId]);

  const resumen = useMemo(() => {
    let confirmados = 0;
    let pendientes = 0;
    let reemplazos = 0;
    for (const t of turnos) {
      if (t.estado === "CONFIRMADO") confirmados += 1;
      else if (t.estado === "RECHAZADO") reemplazos += 1;
      else pendientes += 1;
    }
    return { confirmados, pendientes, reemplazos };
  }, [turnos]);

  async function enviarAsignacion(ignorarConflictoHorario: boolean) {
    if (!personaSeleccionada || rolTurno.trim().length < 2) {
      setError("Seleccioná una persona e indicá el rol del turno.");
      return;
    }
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const creado = await samiWebApi.crearTurnoReunion(reunionId, {
        personaId: personaSeleccionada.id,
        rolTurno: rolTurno.trim(),
        notas: notas.trim() || null,
        ignorarConflictoHorario
      });
      setTurnos((prev) => {
        const next = [...prev, creado];
        onCountChange?.(next.length);
        return next;
      });
      setPersonaSeleccionada(null);
      setBusquedaPersona("");
      setRolTurno("");
      setNotas("");
      setConflictoPendiente(null);
      setAviso(
        `Se asignó a ${creado.nombreCompleto} como ${creado.rolTurno}.`
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 409) {
        const det = err.payload as
          | { code?: string; conflictos?: ConflictoHorarioTurnoDto[] }
          | undefined;
        if (det?.code === "CONFLICTO_HORARIO_TURNO" && det.conflictos) {
          setConflictoPendiente({
            mensaje: err.message,
            conflictos: det.conflictos
          });
          return;
        }
      }
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos asignar el turno."
      );
    } finally {
      setGuardando(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void enviarAsignacion(false);
  }

  async function manejarCopiarAnterior() {
    setCopiando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await samiWebApi.copiarTurnosReunionAnterior(reunionId);
      setTurnos(res.turnos);
      onCountChange?.(res.turnos.length);
      if (!res.reunionOrigenId) {
        setAviso(
          "No encontramos una reunión anterior con turnos cargados para copiar."
        );
      } else {
        const partes = [
          `Se copiaron ${res.copiados} turno${res.copiados === 1 ? "" : "s"} desde "${res.reunionOrigenTitulo}".`
        ];
        if (res.omitidos > 0) {
          partes.push(`${res.omitidos} ya estaban asignados u omitidos.`);
        }
        if (res.conflictosDetectados > 0) {
          partes.push(
            `Atención: ${res.conflictosDetectados} presentan superposición horaria.`
          );
        }
        setAviso(partes.join(" "));
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos copiar los turnos de la reunión anterior."
      );
    } finally {
      setCopiando(false);
    }
  }

  async function manejarEliminar(turnoId: string) {
    setEliminandoId(turnoId);
    setError(null);
    try {
      await samiWebApi.eliminarTurnoReunion(reunionId, turnoId);
      setTurnos((prev) => {
        const next = prev.filter((t) => t.id !== turnoId);
        onCountChange?.(next.length);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar el turno."
      );
    } finally {
      setEliminandoId(null);
    }
  }

  if (cargando) {
    return (
      <div className="space-y-2.5 pt-2">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Resumen rápido */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium tabular-nums text-[#4E4B45] dark:text-[#C8C4BC]">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#156A3B] dark:text-[#6EE7A0]" />
            {resumen.confirmados} confirmados
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#9A5B06] dark:text-[#FCD34D]" />
            {resumen.pendientes} pendientes
          </span>
          {resumen.reemplazos > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[#A82020] dark:text-[#FCA5A5]">
              <XCircle className="h-3.5 w-3.5" />
              {resumen.reemplazos} por cubrir
            </span>
          ) : null}
        </div>
        {puedeGestionar ? (
          <button
            type="button"
            disabled={copiando}
            onClick={() => void manejarCopiarAnterior()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] disabled:opacity-50 dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copiando ? "Copiando..." : "Copiar anterior"}</span>
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 py-2 text-sm text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p className="rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3 py-2 text-sm text-[#004657] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          {aviso}
        </p>
      ) : null}

      {/* Alerta de conflicto horario (409) */}
      {conflictoPendiente ? (
        <div className="space-y-2 rounded-xl border border-[#F3D9A4] bg-[#FEF6E6] p-3.5 dark:border-[#5C411D] dark:bg-[#2B2214]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06] dark:text-[#FCD34D]" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#7A4704] dark:text-[#FDE68A]">
                {conflictoPendiente.mensaje}
              </p>
              <ul className="space-y-0.5 text-xs text-[#7A4704]/90 dark:text-[#FCD34D]/90">
                {conflictoPendiente.conflictos.map((c) => (
                  <li key={c.asignacionId} className="tabular-nums">
                    • {c.rolTurno} en «{c.reunionTitulo}» (
                    {formatearHoraCorta(c.fechaInicio)})
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConflictoPendiente(null)}
              className="min-h-[40px] rounded-lg border border-[#DCD8CE] bg-white px-3 text-xs font-semibold text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={guardando}
              onClick={() => void enviarAsignacion(true)}
              className="min-h-[40px] rounded-lg bg-[#9A5B06] px-3 text-xs font-semibold text-white transition hover:bg-[#7A4704] disabled:opacity-50"
            >
              Asignar igual
            </button>
          </div>
        </div>
      ) : null}

      {/* Formulario de asignación */}
      {puedeGestionar ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-[#E6E3DC] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Asignar servidor</span>
          </p>

          {/* Combobox buscable */}
          <div className="relative">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B63]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={
                  personaSeleccionada
                    ? personaSeleccionada.nombreCompleto
                    : busquedaPersona
                }
                onFocus={() => setDropdownAbierto(true)}
                onChange={(e) => {
                  setPersonaSeleccionada(null);
                  setBusquedaPersona(e.target.value);
                  setDropdownAbierto(true);
                }}
                placeholder="Buscar persona por nombre o apellido..."
                className="min-h-[44px] w-full rounded-lg border border-[#DCD8CE] bg-white pl-9 pr-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            {dropdownAbierto && !personaSeleccionada ? (
              <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white py-1 dark:border-[#3A3E3C] dark:bg-[#242725]">
                {personasFiltradas.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-[#6E6B63]">
                    Sin resultados para «{busquedaPersona}».
                  </p>
                ) : (
                  personasFiltradas.map((p) => {
                    const esDelMin =
                      Boolean(ministerioId) &&
                      p.ministerios?.some(
                        (m) => m.ministerioId === ministerioId
                      );
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPersonaSeleccionada(p);
                          setBusquedaPersona(p.nombreCompleto);
                          setDropdownAbierto(false);
                        }}
                        className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-[#F7F5F0] dark:hover:bg-[#2E3230]"
                      >
                        <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {p.nombreCompleto}
                        </span>
                        {esDelMin ? (
                          <span className="shrink-0 rounded bg-[#E6F2F4] px-1.5 py-0.5 text-[10px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                            Equipo
                          </span>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            ) : null}
          </div>

          {/* Chips sugeridos + input libre de rol */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {ROLES_TURNO_SUGERIDOS.map((rol) => {
                const activo = rolTurno === rol;
                return (
                  <button
                    key={rol}
                    type="button"
                    onClick={() => setRolTurno(rol)}
                    className={`min-h-[34px] rounded-full border px-2.5 text-xs font-medium transition ${
                      activo
                        ? "border-[#005A70] bg-[#005A70] text-white"
                        : "border-[#E6E3DC] bg-[#F7F5F0] text-[#4E4B45] hover:border-[#005A70]/50 dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                    }`}
                  >
                    {rol}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={rolTurno}
                onChange={(e) => setRolTurno(e.target.value)}
                placeholder="Rol (ej. Sonido, Bienvenida...)"
                maxLength={80}
                className="min-h-[44px] w-full rounded-lg border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
              <input
                type="text"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Nota opcional (ej. llegar 15m antes)"
                maxLength={255}
                className="min-h-[44px] w-full rounded-lg border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={guardando || !personaSeleccionada || rolTurno.trim().length < 2}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{guardando ? "Asignando..." : "Asignar turno"}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Lista de turnos asignados */}
      {turnos.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/60 px-4 py-5 text-sm text-[#6E6B63] dark:border-[#3A3E3C] dark:bg-[#242725]/40 dark:text-[#9E9B93]">
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Todavía no hay servidores asignados para esta reunión.</span>
        </div>
      ) : (
        <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {turnos.map((t) => {
            const est = badgeEstadoTurno(t.estado);
            const waUrl = t.telefono ? formatWhatsAppUrl(t.telefono) : null;
            return (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {t.nombreCompleto}
                    </span>
                    <span className="rounded-md bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-semibold text-[#4E4B45] dark:bg-[#2B2E2C] dark:text-[#D1CEC7]">
                      {t.rolTurno}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${est.cls}`}
                    >
                      <est.Icon className="h-3 w-3" aria-hidden="true" />
                      {est.label}
                    </span>
                  </div>
                  {t.notas ? (
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {t.notas}
                    </p>
                  ) : null}
                  {t.estado === "RECHAZADO" && t.motivoRechazo ? (
                    <p className="text-xs text-[#A82020] dark:text-[#FCA5A5]">
                      Motivo: {t.motivoRechazo}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Enviar WhatsApp a ${t.nombreCompleto}`}
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#156A3B] transition hover:bg-[#E6F4EC] dark:border-[#3A3E3C] dark:text-[#6EE7A0] dark:hover:bg-[#142A1E]"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}
                  {puedeGestionar ? (
                    <button
                      type="button"
                      disabled={eliminandoId === t.id}
                      onClick={() => void manejarEliminar(t.id)}
                      aria-label={`Quitar turno de ${t.nombreCompleto}`}
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] transition hover:border-[#F4C2C2] hover:bg-[#FDECEC] hover:text-[#A82020] disabled:opacity-50 dark:border-[#3A3E3C] dark:hover:bg-[#2E1616] dark:hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
