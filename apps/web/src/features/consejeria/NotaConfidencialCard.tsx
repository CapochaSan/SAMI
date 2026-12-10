"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AuditoriaConfidencialItemDto,
  NotaConfidencialVisibleDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";

const ETIQUETA_CATEGORIA: Record<string, string> = {
  CONSEJERIA_PASTORAL: "Consejería Pastoral",
  FAMILIAR: "Familiar",
  SALUD_EMOCIONAL: "Salud Emocional",
  DISCIPLINA_RESTAURACION: "Disciplina y Restauración",
  OTRA: "Otra"
};

const ETIQUETA_EVENTO_AUDITORIA: Record<string, string> = {
  CREACION: "Creación cifrada",
  ACCESO_OTORGADO: "Acceso compartido otorgado",
  ACCESO_REVOCADO: "Acceso revocado",
  LECTURA_CONSULTADA: "Lectura consultada"
};

function formatearFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "-";
  return fecha.toLocaleString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export interface NotaConfidencialCardProps {
  nota: NotaConfidencialVisibleDto;
  usuariosActivos: UsuarioActivoItemDto[];
  mostrarNombrePersona?: boolean;
  onActualizada: (mensajeConfirmacion: string) => void;
}

export function NotaConfidencialCard({
  nota,
  usuariosActivos,
  mostrarNombrePersona = true,
  onActualizada
}: NotaConfidencialCardProps) {
  const [mostrarAcl, setMostrarAcl] = useState(false);
  const [busquedaUsuario, setBusquedaUsuario] = useState("");
  const [destinatarioId, setDestinatarioId] = useState("");
  const [motivoCompartir, setMotivoCompartir] = useState("");
  const [errorAcl, setErrorAcl] = useState<string | null>(null);
  const [procesandoAcl, setProcesandoAcl] = useState(false);

  const [mostrarAuditoria, setMostrarAuditoria] = useState(false);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);
  const [auditoria, setAuditoria] = useState<AuditoriaConfidencialItemDto[]>(
    []
  );
  const [errorAuditoria, setErrorAuditoria] = useState<string | null>(null);

  const accesosActivos = nota.accesosActivos ?? [];

  const usuariosDisponibles = useMemo(() => {
    const idsConAcceso = new Set(
      accesosActivos.map((a) => a.destinatarioUsuarioId)
    );
    const filtro = busquedaUsuario.trim().toLowerCase();

    return usuariosActivos.filter((u) => {
      if (u.id === nota.autorUsuarioId || idsConAcceso.has(u.id)) {
        return false;
      }
      if (!filtro) return true;
      return (
        u.email.toLowerCase().includes(filtro) ||
        u.rol.toLowerCase().includes(filtro)
      );
    });
  }, [usuariosActivos, accesosActivos, nota.autorUsuarioId, busquedaUsuario]);

  async function manejarCompartir(e: FormEvent) {
    e.preventDefault();
    setErrorAcl(null);

    if (!destinatarioId) {
      setErrorAcl("Por favor, seleccioná un usuario activo para compartir.");
      return;
    }

    if (motivoCompartir.trim().length < 3) {
      setErrorAcl(
        "Por favor, indicá brevemente el motivo pastoral (al menos 3 caracteres)."
      );
      return;
    }

    setProcesandoAcl(true);
    try {
      const res = await samiWebApi.compartirNotaConfidencial(nota.notaId, {
        destinatarioUsuarioId: destinatarioId,
        motivo: motivoCompartir.trim()
      });
      setDestinatarioId("");
      setBusquedaUsuario("");
      setMotivoCompartir("");
      onActualizada(res.mensaje);
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos compartir la nota en este momento."
      );
    } finally {
      setProcesandoAcl(false);
    }
  }

  async function manejarRevocar(destinatarioUsuarioId: string, email: string) {
    setErrorAcl(null);
    setProcesandoAcl(true);
    try {
      await samiWebApi.revocarAccesoNotaConfidencial(nota.notaId, {
        destinatarioUsuarioId,
        motivo: "Revocado manualmente por el pastor/anciano autor."
      });
      onActualizada(
        `Acceso revocado de inmediato para ${email}. Ya no podrá leer esta nota.`
      );
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar el acceso en este momento."
      );
    } finally {
      setProcesandoAcl(false);
    }
  }

  async function alternarAuditoria() {
    if (mostrarAuditoria) {
      setMostrarAuditoria(false);
      return;
    }
    setMostrarAuditoria(true);
    setCargandoAuditoria(true);
    setErrorAuditoria(null);
    try {
      const eventos = await samiWebApi.consultarAuditoriaNotaConfidencial(
        nota.notaId
      );
      setAuditoria(eventos);
    } catch (err) {
      setErrorAuditoria(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la auditoría ciega."
      );
    } finally {
      setCargandoAuditoria(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      {/* Encabezado de la nota */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-petrol/15 px-3 py-1 text-sm font-bold text-brand-petrol">
              {ETIQUETA_CATEGORIA[nota.categoria] ?? nota.categoria}
            </span>
            {nota.esAutor ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">
                Tu nota · {nota.accesosActivosCount} compartido(s)
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">
                Solo lectura · Compartida por {nota.autorEmail ?? "pastor"}
              </span>
            )}
          </div>

          <h3 className="mt-3 text-xl font-bold text-[#0F172A]">
            {nota.tituloResumen || "Nota de seguimiento confidencial"}
          </h3>

          <p className="mt-1 text-base text-slate-600">
            {mostrarNombrePersona && nota.personaNombreCompleto ? (
              <>
                Persona:{" "}
                <Link
                  href={`/personas/${nota.personaId}`}
                  className="font-bold text-brand-petrol hover:underline"
                >
                  {nota.personaNombreCompleto}
                </Link>{" "}
                ·{" "}
              </>
            ) : null}
            Registrada el {formatearFechaHora(nota.fechaCreacion)}
          </p>
        </div>
      </div>

      {/* Contenido descifrado SOLO en memoria React */}
      <div className="mt-4 whitespace-pre-wrap rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-base leading-relaxed text-[#0F172A]">
        {nota.contenido}
      </div>

      {/* Controles exclusivos del autor (ACL + Auditoría Ciega) */}
      {nota.esAutor ? (
        <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setMostrarAcl((prev) => !prev)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-white px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5"
            >
              <span aria-hidden="true">🔑</span>
              <span>
                {mostrarAcl
                  ? "Ocultar Control de Acceso (ACL)"
                  : `Control de Acceso (${accesosActivos.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void alternarAuditoria()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-slate-300 bg-white px-4 text-base font-bold text-slate-800 transition hover:border-brand-petrol hover:text-brand-petrol"
            >
              <span aria-hidden="true">📋</span>
              <span>
                {mostrarAuditoria
                  ? "Ocultar Auditoría Ciega"
                  : "Ver Auditoría Ciega"}
              </span>
            </button>
          </div>

          {/* Panel ACL */}
          {mostrarAcl ? (
            <div className="space-y-5 rounded-xl border border-brand-teal/40 bg-teal-50/40 p-5">
              <div>
                <h4 className="text-lg font-bold text-[#0F172A]">
                  Personas con acceso activo
                </h4>
                {accesosActivos.length === 0 ? (
                  <p className="mt-1 text-base text-slate-600">
                    Solo vos podés leer esta nota actualmente.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {accesosActivos.map((acc) => (
                      <li
                        key={acc.accesoId}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="text-base font-bold text-[#0F172A]">
                            {acc.destinatarioEmail}
                          </p>
                          <p className="text-sm text-slate-600">
                            Motivo: {acc.motivo} · Desde{" "}
                            {formatearFechaHora(acc.fechaOtorgamiento)}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={procesandoAcl}
                          onClick={() =>
                            void manejarRevocar(
                              acc.destinatarioUsuarioId,
                              acc.destinatarioEmail
                            )
                          }
                          className="min-h-[48px] rounded-xl border-[1.5px] border-red-700 bg-white px-4 text-base font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          Revocar acceso
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {errorAcl ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900"
                >
                  {errorAcl}
                </div>
              ) : null}

              <form
                onSubmit={(e) => void manejarCompartir(e)}
                className="space-y-4 border-t border-teal-200/70 pt-4"
              >
                <h4 className="text-lg font-bold text-[#0F172A]">
                  Otorgar acceso de lectura a otro usuario
                </h4>

                <div>
                  <label
                    htmlFor={`buscar-usr-${nota.notaId}`}
                    className="mb-1.5 block text-base font-semibold text-[#0F172A]"
                  >
                    Buscar usuario activo por correo
                  </label>
                  <input
                    id={`buscar-usr-${nota.notaId}`}
                    type="search"
                    value={busquedaUsuario}
                    onChange={(e) => setBusquedaUsuario(e.target.value)}
                    placeholder="Escribí para filtrar usuarios activos..."
                    className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-base text-[#0F172A]"
                  />
                  <select
                    aria-label="Seleccionar usuario activo"
                    value={destinatarioId}
                    onChange={(e) => setDestinatarioId(e.target.value)}
                    className="mt-2 min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-base text-[#0F172A]"
                  >
                    <option value="">-- Seleccioná un usuario activo --</option>
                    {usuariosDisponibles.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email} ({u.rol.replace(/_/g, " ")})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-sm font-medium text-slate-600">
                    Si la persona aún no tiene usuario en el sistema, habilitalo
                    primero en Gestión de Usuarios.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor={`motivo-acl-${nota.notaId}`}
                    className="mb-1.5 block text-base font-semibold text-[#0F172A]"
                  >
                    Motivo pastoral (obligatorio) *
                  </label>
                  <input
                    id={`motivo-acl-${nota.notaId}`}
                    type="text"
                    value={motivoCompartir}
                    onChange={(e) => setMotivoCompartir(e.target.value)}
                    placeholder="Ej. Co-consejería matrimonial"
                    className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-base text-[#0F172A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={procesandoAcl}
                  className="min-h-[48px] rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
                >
                  {procesandoAcl ? "Otorgando acceso..." : "Compartir lectura"}
                </button>
              </form>
            </div>
          ) : null}

          {/* Visor desplegable de Auditoría Ciega */}
          {mostrarAuditoria ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <h4 className="text-lg font-bold text-[#0F172A]">
                Auditoría Ciega de Accesos (RN-06)
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                Registra quién y cuándo creó, compartió, revocó o leyó esta nota
                sin guardar jamás su contenido.
              </p>

              {cargandoAuditoria ? (
                <p className="mt-3 text-base text-slate-600">
                  Cargando auditoría...
                </p>
              ) : errorAuditoria ? (
                <p className="mt-3 text-base font-semibold text-red-700">
                  {errorAuditoria}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {auditoria.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800"
                    >
                      <span className="font-bold text-brand-petrol">
                        {ETIQUETA_EVENTO_AUDITORIA[ev.tipoEvento] ??
                          ev.tipoEvento}
                      </span>{" "}
                      · Por <strong>{ev.actorEmail}</strong>
                      {ev.destinatarioEmail ? (
                        <>
                          {" "}
                          → Destinatario:{" "}
                          <strong>{ev.destinatarioEmail}</strong>
                        </>
                      ) : null}{" "}
                      · {formatearFechaHora(ev.fecha)}
                      {ev.motivoOperacion ? (
                        <span className="block text-slate-600">
                          Motivo: {ev.motivoOperacion}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
