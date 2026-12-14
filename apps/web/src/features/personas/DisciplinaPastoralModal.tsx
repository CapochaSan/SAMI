"use client";

import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarDisciplinaPersonaSchema,
  PersonaDetalleDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface DisciplinaPastoralModalProps {
  abierto: boolean;
  persona: PersonaDetalleDto;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

type AccionServicioDisciplina = "NINGUNA" | "SUSPENDER" | "FINALIZAR";

export function DisciplinaPastoralModal({
  abierto,
  persona,
  onCerrar,
  onGuardado
}: DisciplinaPastoralModalProps) {
  const esMiembroBautizado = persona.estado === "MIEMBRO_BAUTIZADO";
  const actualmenteEnDisciplina = Boolean(persona.enDisciplina);

  const [enDisciplina, setEnDisciplina] = useState(true);
  const [motivoDisciplina, setMotivoDisciplina] = useState(
    persona.motivoDisciplina ?? ""
  );
  const [fechaInicio, setFechaInicio] = useState(
    persona.fechaInicioDisciplina
      ? persona.fechaInicioDisciplina.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [accionServicio, setAccionServicio] =
    useState<AccionServicioDisciplina>("SUSPENDER");
  const [notaLevantamiento, setNotaLevantamiento] = useState("");
  const [restaurarServicios, setRestaurarServicios] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Solo asignaciones de SERVICIO (Siervo/Encargado en ministerios o Encargado en células).
  // Los Asistentes nunca se cuentan ni se ven afectados por disciplina.
  const ministeriosServicioActivos = persona.asignacionesMinisterio.filter(
    (a) => a.activa !== false && a.rolEnMinisterio !== "ASISTENTE_MINISTERIO"
  ).length;
  const celulasServicioActivas = (persona.celulas ?? []).filter(
    (c) => c.activa !== false && c.rolEnCelula === "ENCARGADO"
  ).length;
  const totalServiciosActivos =
    ministeriosServicioActivos + celulasServicioActivas;

  const ministeriosSuspendidos = persona.asignacionesMinisterio.filter(
    (a) => a.activa === false && a.suspendidaPorDisciplina === true
  ).length;
  const celulasSuspendidas = (persona.celulas ?? []).filter(
    (c) => c.activa === false && c.suspendidaPorDisciplina === true
  ).length;
  const totalServiciosSuspendidos = ministeriosSuspendidos + celulasSuspendidas;

  useEffect(() => {
    if (abierto) {
      const activo = Boolean(persona.enDisciplina);
      setEnDisciplina(activo ? false : true);
      setMotivoDisciplina(persona.motivoDisciplina ?? "");
      setFechaInicio(
        persona.fechaInicioDisciplina
          ? persona.fechaInicioDisciplina.slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setAccionServicio(totalServiciosActivos > 0 ? "SUSPENDER" : "NINGUNA");
      setNotaLevantamiento("");
      setRestaurarServicios(true);
      setError(null);
    }
  }, [abierto, persona.id, persona.enDisciplina, persona.motivoDisciplina, persona.fechaInicioDisciplina, totalServiciosActivos]);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!esMiembroBautizado) {
      setError(
        "La situación pastoral de disciplina solo puede registrarse sobre un Miembro Bautizado."
      );
      return;
    }

    const accionEfectiva: AccionServicioDisciplina =
      enDisciplina && totalServiciosActivos > 0 ? accionServicio : "NINGUNA";

    const payload = {
      enDisciplina,
      motivoDisciplina: enDisciplina ? motivoDisciplina.trim() : null,
      fechaInicioDisciplina:
        enDisciplina && fechaInicio
          ? new Date(`${fechaInicio}T12:00:00.000Z`)
          : null,
      cerrarAsignacionesActivas: accionEfectiva === "FINALIZAR",
      accionServicio: accionEfectiva,
      notaLevantamiento: !enDisciplina ? notaLevantamiento.trim() : null,
      restaurarServicios: !enDisciplina ? restaurarServicios : false
    };

    const validacion = ActualizarDisciplinaPersonaSchema.safeParse(payload);
    if (!validacion.success) {
      setError(
        validacion.error.issues[0]?.message ??
          "Revisá los datos antes de guardar."
      );
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.actualizarDisciplinaPersona(
        persona.id,
        validacion.data
      );
      onGuardado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la situación pastoral en este momento."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Situación Pastoral / Disciplina"
      subtitle={`Registro reservado exclusivamente para Pastores y Ancianos · ${persona.nombreCompleto}.`}
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      {!esMiembroBautizado ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 text-base text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]">
            La disciplina pastoral está habilitada únicamente para personas en
            estado <strong>Miembro Bautizado</strong>.
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onCerrar}
              className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cerrar
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
            >
              {error}
            </div>
          ) : null}

          {actualmenteEnDisciplina ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setEnDisciplina(false)}
                className={`flex min-h-[52px] items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-base font-semibold transition ${
                  !enDisciplina
                    ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                }`}
              >
                <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>Levantar disciplina</span>
              </button>

              <button
                type="button"
                onClick={() => setEnDisciplina(true)}
                className={`flex min-h-[52px] items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-base font-semibold transition ${
                  enDisciplina
                    ? "border-[#B45309] bg-[#FEF3E6] text-[#92400E] dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-200"
                    : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                }`}
              >
                <ShieldAlert aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>Mantener / Actualizar</span>
              </button>
            </div>
          ) : null}

          {enDisciplina ? (
            <>
              <div>
                <label
                  htmlFor="disciplina-fecha"
                  className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Fecha de inicio
                </label>
                <input
                  id="disciplina-fecha"
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div>
                <label
                  htmlFor="disciplina-motivo"
                  className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Motivo / contexto pastoral (solo visible para Pastores y
                  Ancianos) *
                </label>
                <textarea
                  id="disciplina-motivo"
                  rows={3}
                  required
                  value={motivoDisciplina}
                  onChange={(e) => setMotivoDisciplina(e.target.value)}
                  placeholder="Describí brevemente el acompañamiento y acuerdos del consejo pastoral..."
                  className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Esta información nunca se muestra a servidores ni se guarda en
                  el seguimiento operativo público (RN-06).
                </p>
              </div>

              {totalServiciosActivos > 0 ? (
                <fieldset className="space-y-2.5 rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 dark:border-[#5C411D] dark:bg-[#2B2214]">
                  <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-[#92400E] dark:text-[#FCD39D]">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                    <span>
                      Asignaciones activas de servicio:{" "}
                      {ministeriosServicioActivos} ministerio(s),{" "}
                      {celulasServicioActivas} célula(s) como Encargado
                    </span>
                  </legend>
                  <p className="text-xs text-[#92400E]/90 dark:text-[#FCD39D]/90">
                    Las participaciones como Asistente no se ven afectadas.
                  </p>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-white/70 p-3 text-base text-[#1C1B18] dark:bg-[#1C1E1D]/80 dark:text-[#F3F2EE]">
                    <input
                      type="radio"
                      name="accion-servicio-disciplina"
                      value="SUSPENDER"
                      checked={accionServicio === "SUSPENDER"}
                      onChange={() => setAccionServicio("SUSPENDER")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#005A70]"
                    />
                    <span>
                      <strong className="block text-sm font-semibold">
                        Suspender temporalmente asignaciones de servicio
                      </strong>
                      <span className="block text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        Pausa los roles de servicio sin eliminarlos, permitiendo
                        restaurarlos al levantar la disciplina.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-white/70 p-3 text-base text-[#1C1B18] dark:bg-[#1C1E1D]/80 dark:text-[#F3F2EE]">
                    <input
                      type="radio"
                      name="accion-servicio-disciplina"
                      value="FINALIZAR"
                      checked={accionServicio === "FINALIZAR"}
                      onChange={() => setAccionServicio("FINALIZAR")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#B91C1C]"
                    />
                    <span>
                      <strong className="block text-sm font-semibold">
                        Finalizar asignaciones de servicio
                      </strong>
                      <span className="block text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        Cierra definitivamente los roles de servicio con fecha de
                        baja.
                      </span>
                    </span>
                  </label>
                </fieldset>
              ) : null}
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="disciplina-nota-levantamiento"
                  className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Nota pastoral de levantamiento / restauración *
                </label>
                <textarea
                  id="disciplina-nota-levantamiento"
                  rows={3}
                  required
                  value={notaLevantamiento}
                  onChange={(e) => setNotaLevantamiento(e.target.value)}
                  placeholder="Registrá la conclusión del proceso y los acuerdos de restauración..."
                  className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              {totalServiciosSuspendidos > 0 ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#B7DFE5] bg-[#E6F2F4] p-4 text-sm text-[#005A70] dark:border-[#225866] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                  <input
                    type="checkbox"
                    checked={restaurarServicios}
                    onChange={(e) => setRestaurarServicios(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#005A70]"
                  />
                  <span>
                    <strong className="block font-semibold">
                      Restaurar asignaciones de servicio suspendidas (
                      {totalServiciosSuspendidos})
                    </strong>
                    <span className="block text-xs opacity-90">
                      Reincorpora automáticamente a{" "}
                      <strong>{persona.nombreCompleto}</strong> en los
                      equipos suspendidos durante el proceso.
                    </span>
                  </span>
                </label>
              ) : null}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={onCerrar}
              className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="min-h-[48px] rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              {guardando
                ? "Guardando..."
                : enDisciplina
                  ? "Guardar situación pastoral"
                  : "Confirmar levantamiento"}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
