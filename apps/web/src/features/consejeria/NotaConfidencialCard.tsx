"use client";

import { ClipboardList, KeyRound, X } from "lucide-react";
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
    <article className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      {/* Encabezado de la nota */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
              {ETIQUETA_CATEGORIA[nota.categoria] ?? nota.categoria}
            </span>
            {nota.esAutor ? (
              <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] dark:bg-[#2A2D2B] dark:text-[#C8C4BC]">
                Tu nota · {nota.accesosActivosCount} compartido(s)
              </span>
            ) : (
              <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                Solo lectura · Compartida por {nota.autorEmail ?? "pastor"}
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {nota.tituloResumen || "Nota de seguimiento confidencial"}
          </h3>

          <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            {mostrarNombrePersona && nota.personaNombreCompleto ? (
              <>
                Persona:{" "}
                <Link
                  href={`/personas/${nota.personaId}`}
                  className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  {nota.personaNombreCompleto}
                </Link>{" "}
                ·{" "}
              </>
            ) : null}
            Registrada el{" "}
            <span className="tabular-nums">
              {formatearFechaHora(nota.fechaCreacion)}
            </span>
          </p>
        </div>
      </div>

      {/* Contenido descifrado SOLO en memoria React */}
      <div className="mt-4 whitespace-pre-wrap rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 text-base leading-relaxed text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:text-[#F3F2EE]">
        {nota.contenido}
      </div>

      {/* Controles exclusivos del autor (ACL + Auditoría Ciega) */}
      {nota.esAutor ? (
        <div className="mt-4 space-y-4 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setMostrarAcl((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#005A70] bg-white px-4 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/50 dark:border-[#33A1A6] dark:bg-transparent dark:text-[#67C6D4] dark:hover:bg-[#005A70]/20"
            >
              <KeyRound aria-hidden="true" className="h-4 w-4" />
              <span>
                {mostrarAcl
                  ? "Ocultar Control de Acceso (ACL)"
                  : `Control de Acceso (${accesosActivos.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void alternarAuditoria()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
            >
              <ClipboardList aria-hidden="true" className="h-4 w-4" />
              <span>
                {mostrarAuditoria
                  ? "Ocultar Auditoría Ciega"
                  : "Ver Auditoría Ciega"}
              </span>
            </button>
          </div>

          {/* Panel ACL */}
          {mostrarAcl ? (
            <div className="space-y-4 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-5 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
              <div>
                <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Personas con acceso activo
                </h4>
                {accesosActivos.length === 0 ? (
                  <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Solo vos podés leer esta nota actualmente.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {accesosActivos.map((acc) => (
                      <li
                        key={acc.accesoId}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-white p-3.5 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                      >
                        <div>
                          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {acc.destinatarioEmail}
                          </p>
                          <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                            Motivo: {acc.motivo} · Desde{" "}
                            <span className="tabular-nums">
                              {formatearFechaHora(acc.fechaOtorgamiento)}
                            </span>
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
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FDECEC] px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] disabled:opacity-50 dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                          <span>Revocar acceso</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {errorAcl ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
                >
                  {errorAcl}
                </div>
              ) : null}

              <form
                onSubmit={(e) => void manejarCompartir(e)}
                className="space-y-3.5 border-t border-[#E6E3DC] pt-4 dark:border-[#2B2E2C]"
              >
                <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Otorgar acceso de lectura a otro usuario
                </h4>

                <div>
                  <label
                    htmlFor={`buscar-usr-${nota.notaId}`}
                    className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Buscar usuario activo por correo
                  </label>
                  <input
                    id={`buscar-usr-${nota.notaId}`}
                    type="search"
                    value={busquedaUsuario}
                    onChange={(e) => setBusquedaUsuario(e.target.value)}
                    placeholder="Escribí para filtrar usuarios activos..."
                    className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  <select
                    aria-label="Seleccionar usuario activo"
                    value={destinatarioId}
                    onChange={(e) => setDestinatarioId(e.target.value)}
                    className="mt-2 min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">-- Seleccioná un usuario activo --</option>
                    {usuariosDisponibles.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email} ({u.rol.replace(/_/g, " ")})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    Si la persona aún no tiene usuario en el sistema, habilitalo
                    primero en Gestión de Usuarios.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor={`motivo-acl-${nota.notaId}`}
                    className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Motivo pastoral (obligatorio) *
                  </label>
                  <input
                    id={`motivo-acl-${nota.notaId}`}
                    type="text"
                    value={motivoCompartir}
                    onChange={(e) => setMotivoCompartir(e.target.value)}
                    placeholder="Ej. Co-consejería matrimonial"
                    className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={procesandoAcl}
                  className="min-h-[48px] rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
                >
                  {procesandoAcl ? "Otorgando acceso..." : "Compartir lectura"}
                </button>
              </form>
            </div>
          ) : null}

          {/* Visor desplegable de Auditoría Ciega */}
          {mostrarAuditoria ? (
            <div className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-5 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
              <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Auditoría Ciega de Accesos (RN-06)
              </h4>
              <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Registra quién y cuándo creó, compartió, revocó o leyó esta nota
                sin guardar jamás su contenido.
              </p>

              {cargandoAuditoria ? (
                <p className="mt-3 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  Cargando auditoría...
                </p>
              ) : errorAuditoria ? (
                <p className="mt-3 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  {errorAuditoria}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {auditoria.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-[#E6E3DC] bg-white px-4 py-2.5 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#E5E3DD]"
                    >
                      <span className="font-semibold text-[#005A70] dark:text-[#67C6D4]">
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
                      ·{" "}
                      <span className="tabular-nums">
                        {formatearFechaHora(ev.fecha)}
                      </span>
                      {ev.motivoOperacion ? (
                        <span className="mt-0.5 block text-[#6E6B63] dark:text-[#9E9B93]">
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
