"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CrearMinisterioSchema,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  RolSistema
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge } from "../personas/estado-badge";

export function MinisteriosView() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;

  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  // Modal Crear Ministerio
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaDescripcion, setNuevaDescripcion] = useState("");
  const [nuevoEsSensible, setNuevoEsSensible] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [guardandoCrear, setGuardandoCrear] = useState(false);

  // Modal Asignar Integrante
  const [mostrarAsignar, setMostrarAsignar] = useState(false);
  const [asigMinisterioId, setAsigMinisterioId] = useState("");
  const [asigPersonaId, setAsigPersonaId] = useState("");
  const [asigRol, setAsigRol] = useState<RolEnMinisterioDto>("SERVIDOR_EQUIPO");
  const [asigExcepcion, setAsigExcepcion] = useState(false);
  const [asigJustificacion, setAsigJustificacion] = useState("");
  const [errorAsignar, setErrorAsignar] = useState<string | null>(null);
  const [guardandoAsignar, setGuardandoAsignar] = useState(false);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setErrorGeneral(null);
    try {
      const [resMin, resPer] = await Promise.all([
        samiWebApi.listarMinisterios(),
        samiWebApi.listarPersonas()
      ]);
      setMinisterios(resMin.items);
      setPersonas(resPer.items);
      if (resMin.items[0] && !asigMinisterioId) {
        setAsigMinisterioId(resMin.items[0].id);
      }
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar los ministerios en este momento."
      );
    } finally {
      setCargando(false);
    }
  }, [asigMinisterioId]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const mapaPersonas = useMemo(
    () => new Map(personas.map((p) => [p.id, p])),
    [personas]
  );

  const ministerioSeleccionado = useMemo(
    () => ministerios.find((m) => m.id === asigMinisterioId) ?? null,
    [ministerios, asigMinisterioId]
  );

  const personaSeleccionada = useMemo(
    () => personas.find((p) => p.id === asigPersonaId) ?? null,
    [personas, asigPersonaId]
  );

  // Análisis orientativo RN-03 para dar feedback inmediato claro en español (+30 UX)
  const analisisRN03 = useMemo(() => {
    if (!personaSeleccionada || !ministerioSeleccionado) {
      return { bloqueado: false, requiereExcepcion: false, mensaje: null };
    }

    const estado = personaSeleccionada.estado;

    if (estado === "INACTIVO") {
      return {
        bloqueado: true,
        requiereExcepcion: false,
        mensaje:
          "Esta persona se encuentra en estado Inactivo. Primero debe ser reactivada pastoralmente antes de sumarse a un ministerio."
      };
    }

    if (estado === "VISITANTE_NUEVO") {
      return {
        bloqueado: true,
        requiereExcepcion: false,
        mensaje:
          "Un Visitante Nuevo todavía no puede integrarse a un ministerio. Primero debe consolidarse como Asistente Recurrente."
      };
    }

    const esMiembroOLider =
      estado === "MIEMBRO_BAUTIZADO" || estado === "LIDER_ACTIVO";

    if (esMiembroOLider) {
      return { bloqueado: false, requiereExcepcion: false, mensaje: null };
    }

    // ASISTENTE_RECURRENTE o EN_DISCIPULADO
    if (ministerioSeleccionado.esSensible) {
      return {
        bloqueado: true,
        requiereExcepcion: false,
        mensaje: `"${ministerioSeleccionado.nombre}" es un Ministerio Sensible y exige que cada integrante sea Miembro Bautizado o Líder Activo, sin excepciones (RN-03).`
      };
    }

    if (asigRol === "TITULAR_LIDER") {
      return {
        bloqueado: true,
        requiereExcepcion: false,
        mensaje:
          "Para ser Titular / Líder de un ministerio es obligatorio tener estado Miembro Bautizado o Líder Activo, sin excepciones (RN-03)."
      };
    }

    // Área de Apoyo + SERVIDOR_EQUIPO + ASISTENTE_RECURRENTE/EN_DISCIPULADO
    return {
      bloqueado: !esAdmin,
      requiereExcepcion: true,
      mensaje: esAdmin
        ? "Esta persona aún no es Miembro Bautizado. Como Pastor/Administrador, podés habilitar una excepción autorizada indicando la justificación."
        : "Esta persona aún no es Miembro Bautizado. Para sumarla a un Área de Apoyo se necesita una excepción autorizada por un Pastor o Administrador."
    };
  }, [personaSeleccionada, ministerioSeleccionado, asigRol, esAdmin]);

  async function manejarCrearMinisterio(e: FormEvent) {
    e.preventDefault();
    setErrorCrear(null);

    const validacion = CrearMinisterioSchema.safeParse({
      nombre: nuevoNombre,
      descripcion: nuevaDescripcion,
      esSensible: nuevoEsSensible
    });

    if (!validacion.success) {
      setErrorCrear(
        validacion.error.issues[0]?.message ??
          "Por favor, revisá los datos del ministerio."
      );
      return;
    }

    setGuardandoCrear(true);
    try {
      const creado = await samiWebApi.crearMinisterio(validacion.data);
      setMostrarCrear(false);
      setNuevoNombre("");
      setNuevaDescripcion("");
      setNuevoEsSensible(false);
      setConfirmacion(
        `¡Ministerio creado! "${creado.nombre}" ya está disponible para asignar integrantes.`
      );
      await cargarDatos();
    } catch (err) {
      setErrorCrear(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear el ministerio."
      );
    } finally {
      setGuardandoCrear(false);
    }
  }

  async function manejarAsignar(e: FormEvent) {
    e.preventDefault();
    setErrorAsignar(null);

    if (!asigMinisterioId || !asigPersonaId) {
      setErrorAsignar("Por favor, seleccioná un ministerio y una persona.");
      return;
    }

    if (
      analisisRN03.requiereExcepcion &&
      esAdmin &&
      (!asigExcepcion || asigJustificacion.trim().length < 5)
    ) {
      setErrorAsignar(
        "Marcá la casilla de excepción autorizada y escribí la justificación pastoral o administrativa (al menos 5 caracteres)."
      );
      return;
    }

    setGuardandoAsignar(true);
    try {
      const res = await samiWebApi.asignarAMinisterio(asigMinisterioId, {
        personaId: asigPersonaId,
        rolEnMinisterio: asigRol,
        esExcepcionAutorizada: analisisRN03.requiereExcepcion && asigExcepcion,
        justificacionExcepcion:
          analisisRN03.requiereExcepcion && asigExcepcion
            ? asigJustificacion.trim()
            : null
      });
      setMostrarAsignar(false);
      setAsigPersonaId("");
      setAsigExcepcion(false);
      setAsigJustificacion("");
      setConfirmacion(res.mensaje);
      await cargarDatos();
    } catch (err) {
      setErrorAsignar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la asignación al ministerio."
      );
    } finally {
      setGuardandoAsignar(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">
            Ministerios y Equipos de Servicio
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Gestión de áreas ministeriales, sensibilidad pastoral y asignaciones
            (RN-03).
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setErrorAsignar(null);
              setMostrarAsignar(true);
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
          >
            <span aria-hidden="true">✚</span>
            <span>Asignar Integrante</span>
          </button>

          {esAdmin ? (
            <button
              type="button"
              onClick={() => {
                setErrorCrear(null);
                setMostrarCrear(true);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-white px-5 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5"
            >
              <span aria-hidden="true">✦</span>
              <span>Crear Ministerio</span>
            </button>
          ) : null}
        </div>
      </header>

      {confirmacion ? (
        <div
          role="status"
          className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-5 text-lg font-bold text-emerald-900"
        >
          ✓ {confirmacion}
        </div>
      ) : null}

      {errorGeneral ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900"
        >
          {errorGeneral}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-600">
          Cargando ministerios...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {ministerios.map((min) => (
            <article
              key={min.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="text-xl font-bold text-[#0F172A]">
                    {min.nombre}
                  </h2>
                  {min.esSensible ? (
                    <span className="rounded-full bg-brand-amber px-3.5 py-1 text-sm font-bold text-white">
                      Ministerio Sensible
                    </span>
                  ) : (
                    <span className="rounded-full bg-brand-teal/20 px-3.5 py-1 text-sm font-bold text-brand-petrol">
                      Área de Apoyo
                    </span>
                  )}
                </div>

                {min.descripcion ? (
                  <p className="mt-2 text-base text-slate-600">
                    {min.descripcion}
                  </p>
                ) : null}

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="mb-3 text-base font-bold text-[#0F172A]">
                    Integrantes actuales ({min.integrantesActivos.length})
                  </p>

                  {min.integrantesActivos.length === 0 ? (
                    <p className="text-base text-slate-500">
                      Todavía no hay integrantes asignados en este ministerio.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {min.integrantesActivos.map((int) => {
                        const persona = mapaPersonas.get(int.personaId);
                        return (
                          <li
                            key={`${min.id}-${int.personaId}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                          >
                            <div>
                              <Link
                                href={`/personas/${int.personaId}`}
                                className="text-base font-bold text-[#0F172A] hover:text-brand-petrol hover:underline"
                              >
                                {persona?.nombreCompleto ?? int.personaId}
                              </Link>
                              <p className="text-sm font-semibold text-slate-600">
                                {int.rolEnMinisterio === "TITULAR_LIDER"
                                  ? "Titular / Líder"
                                  : "Servidor de Equipo"}
                              </p>
                            </div>

                            {int.esExcepcionAutorizada ? (
                              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                                Excepción autorizada
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAsigMinisterioId(min.id);
                    setErrorAsignar(null);
                    setMostrarAsignar(true);
                  }}
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-brand-petrol bg-white px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5"
                >
                  + Sumar integrante a {min.nombre}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Crear Ministerio (solo ADMIN_PASTOR) */}
      {mostrarCrear && esAdmin ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:p-8">
            <h2 className="text-2xl font-bold text-[#0F172A]">
              Nuevo Ministerio
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Definí el nombre y si requiere membresía obligatoria sin
              excepciones.
            </p>

            {errorCrear ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900"
              >
                {errorCrear}
              </div>
            ) : null}

            <form
              onSubmit={(e) => void manejarCrearMinisterio(e)}
              className="mt-5 space-y-5"
            >
              <div>
                <label
                  htmlFor="min-nombre"
                  className="mb-2 block text-lg font-semibold text-[#0F172A]"
                >
                  Nombre del ministerio *
                </label>
                <input
                  id="min-nombre"
                  type="text"
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  placeholder="Ej. Alabanza y Adoración"
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 px-4 text-lg text-[#0F172A]"
                />
              </div>

              <div>
                <label
                  htmlFor="min-desc"
                  className="mb-2 block text-lg font-semibold text-[#0F172A]"
                >
                  Descripción breve
                </label>
                <textarea
                  id="min-desc"
                  rows={3}
                  value={nuevaDescripcion}
                  onChange={(e) => setNuevaDescripcion(e.target.value)}
                  placeholder="Propósito y tareas principales del equipo."
                  className="w-full rounded-xl border-[1.5px] border-slate-400 p-4 text-lg text-[#0F172A]"
                />
              </div>

              <label className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border-[1.5px] border-slate-300 bg-slate-50 p-4">
                <input
                  type="checkbox"
                  checked={nuevoEsSensible}
                  onChange={(e) => setNuevoEsSensible(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-brand-petrol"
                />
                <span className="text-base font-semibold text-[#0F172A]">
                  Es un <strong>Ministerio Sensible</strong> (ej. Niños,
                  Finanzas, Consejería): exige Miembro Bautizado o Líder Activo
                  sin excepciones.
                </span>
              </label>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setMostrarCrear(false)}
                  className="min-h-[48px] rounded-xl border-[1.5px] border-slate-400 px-5 text-base font-bold text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCrear}
                  className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
                >
                  {guardandoCrear ? "Creando..." : "Crear Ministerio"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Asignar Integrante (RN-03) */}
      {mostrarAsignar ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:p-8">
            <h2 className="text-2xl font-bold text-[#0F172A]">
              Asignar Integrante a Ministerio
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Seleccioná el ministerio, la persona y el rol que desempeñará.
            </p>

            {errorAsignar ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900"
              >
                {errorAsignar}
              </div>
            ) : null}

            <form
              onSubmit={(e) => void manejarAsignar(e)}
              className="mt-5 space-y-5"
            >
              <div>
                <label
                  htmlFor="asig-ministerio"
                  className="mb-2 block text-lg font-semibold text-[#0F172A]"
                >
                  Ministerio *
                </label>
                <select
                  id="asig-ministerio"
                  value={asigMinisterioId}
                  onChange={(e) => {
                    setAsigMinisterioId(e.target.value);
                    setAsigExcepcion(false);
                  }}
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A]"
                >
                  {ministerios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre} ({m.esSensible ? "Sensible" : "Área de Apoyo"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="asig-persona"
                  className="mb-2 block text-lg font-semibold text-[#0F172A]"
                >
                  Persona *
                </label>
                <select
                  id="asig-persona"
                  value={asigPersonaId}
                  onChange={(e) => {
                    setAsigPersonaId(e.target.value);
                    setAsigExcepcion(false);
                  }}
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A]"
                >
                  <option value="">-- Seleccioná una persona --</option>
                  {personas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombreCompleto} · {p.estado.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                {personaSeleccionada ? (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-600">
                      Estado actual:
                    </span>
                    <EstadoBadge estado={personaSeleccionada.estado} />
                  </div>
                ) : null}
              </div>

              <div>
                <p className="mb-2 text-lg font-semibold text-[#0F172A]">
                  Rol en el equipo *
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAsigRol("SERVIDOR_EQUIPO")}
                    className={`min-h-[48px] rounded-xl border-[1.5px] px-4 text-base font-bold ${
                      asigRol === "SERVIDOR_EQUIPO"
                        ? "border-brand-petrol bg-brand-petrol text-white"
                        : "border-slate-300 bg-white text-slate-800"
                    }`}
                  >
                    Servidor de Equipo
                  </button>
                  <button
                    type="button"
                    onClick={() => setAsigRol("TITULAR_LIDER")}
                    className={`min-h-[48px] rounded-xl border-[1.5px] px-4 text-base font-bold ${
                      asigRol === "TITULAR_LIDER"
                        ? "border-brand-petrol bg-brand-petrol text-white"
                        : "border-slate-300 bg-white text-slate-800"
                    }`}
                  >
                    Titular / Líder
                  </button>
                </div>
              </div>

              {/* Aviso claro RN-03 */}
              {analisisRN03.mensaje ? (
                <div
                  role="alert"
                  className={`rounded-xl border p-4 text-base font-semibold ${
                    analisisRN03.bloqueado
                      ? "border-red-300 bg-red-50 text-red-900"
                      : "border-brand-amber bg-amber-50 text-amber-950"
                  }`}
                >
                  {analisisRN03.mensaje}
                </div>
              ) : null}

              {/* Panel de Excepción Autorizada (solo ADMIN_PASTOR en Área de Apoyo + SERVIDOR_EQUIPO) */}
              {analisisRN03.requiereExcepcion && esAdmin ? (
                <div className="space-y-3 rounded-xl border-[1.5px] border-brand-amber bg-amber-50/70 p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={asigExcepcion}
                      onChange={(e) => setAsigExcepcion(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-brand-petrol"
                    />
                    <span className="text-base font-bold text-[#0F172A]">
                      Autorizar excepción pastoral/administrativa (RN-03)
                    </span>
                  </label>

                  {asigExcepcion ? (
                    <div>
                      <label
                        htmlFor="asig-justificacion"
                        className="mb-1.5 block text-base font-semibold text-[#0F172A]"
                      >
                        Justificación de la excepción *
                      </label>
                      <textarea
                        id="asig-justificacion"
                        rows={2}
                        value={asigJustificacion}
                        onChange={(e) => setAsigJustificacion(e.target.value)}
                        placeholder="Ej. Apoya en sonido mientras completa su discipulado de bautismo."
                        className="w-full rounded-xl border-[1.5px] border-slate-400 bg-white p-3 text-base text-[#0F172A]"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setMostrarAsignar(false)}
                  className="min-h-[48px] rounded-xl border-[1.5px] border-slate-400 px-5 text-base font-bold text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoAsignar || analisisRN03.bloqueado}
                  className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-50"
                >
                  {guardandoAsignar
                    ? "Asignando..."
                    : "Confirmar Asignación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
