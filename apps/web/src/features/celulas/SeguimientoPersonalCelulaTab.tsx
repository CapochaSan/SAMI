"use client";

import {
  Lock,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  UserMinus,
  X
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaDetalleDto,
  CelulaResumenDto,
  NotaPersonalCelulaVisibleDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface SeguimientoPersonalCelulaTabProps {
  celulas: CelulaResumenDto[];
}

export function SeguimientoPersonalCelulaTab({
  celulas
}: SeguimientoPersonalCelulaTabProps) {
  const [misNotas, setMisNotas] = useState<NotaPersonalCelulaVisibleDto[]>([]);
  const [compartidas, setCompartidas] = useState<
    NotaPersonalCelulaVisibleDto[]
  >([]);
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [vista, setVista] = useState<"mias" | "compartidas">("mias");
  const [filtroCelula, setFiltroCelula] = useState<string>("TODAS");

  // Modal Nueva Nota Privada
  const [modalNueva, setModalNueva] = useState(false);
  const [nuevaCelulaId, setNuevaCelulaId] = useState("");
  const [detalleCelulaNueva, setDetalleCelulaNueva] =
    useState<CelulaDetalleDto | null>(null);
  const [cargandoMiembros, setCargandoMiembros] = useState(false);
  const [nuevaPersonaId, setNuevaPersonaId] = useState("");
  const [nuevoTitulo, setNuevoTitulo] = useState("");
  const [nuevoContenido, setNuevoContenido] = useState("");
  const [guardandoNueva, setGuardandoNueva] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Modal Compartir Nota
  const [notaACompartir, setNotaACompartir] =
    useState<NotaPersonalCelulaVisibleDto | null>(null);
  const [destinatarioId, setDestinatarioId] = useState("");
  const [motivoCompartir, setMotivoCompartir] = useState("");
  const [compartiendo, setCompartiendo] = useState(false);
  const [errorCompartir, setErrorCompartir] = useState<string | null>(null);

  const cargarNotas = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError(null);
    try {
      const [resNotas, resUsers] = await Promise.all([
        samiWebApi.listarNotasPersonalesCelula(),
        samiWebApi.listarUsuariosActivos().catch(() => [])
      ]);
      setMisNotas(resNotas.misNotas ?? resNotas.propias ?? []);
      setCompartidas(resNotas.compartidasConmigo ?? []);
      setUsuariosActivos(Array.isArray(resUsers) ? resUsers : []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar tus notas privadas de seguimiento."
      );
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarNotas(false);
  }, [cargarNotas]);

  // Cargar miembros de la célula seleccionada al crear nota
  useEffect(() => {
    if (!modalNueva || !nuevaCelulaId) {
      setDetalleCelulaNueva(null);
      return;
    }
    let activo = true;
    async function cargarDet() {
      setCargandoMiembros(true);
      try {
        const det = await samiWebApi.obtenerDetalleCelula(nuevaCelulaId);
        if (activo) {
          setDetalleCelulaNueva(det);
          setNuevaPersonaId("");
        }
      } catch {
        if (activo) setDetalleCelulaNueva(null);
      } finally {
        if (activo) setCargandoMiembros(false);
      }
    }
    void cargarDet();
    return () => {
      activo = false;
    };
  }, [modalNueva, nuevaCelulaId]);

  const integrantesDisponibles = detalleCelulaNueva
    ? [
        ...detalleCelulaNueva.encargadosDetalle,
        ...detalleCelulaNueva.asistentesDetalle
      ]
    : [];

  async function manejarCrearNota(e: FormEvent) {
    e.preventDefault();
    setErrorModal(null);
    if (!nuevaCelulaId || !nuevaPersonaId) {
      setErrorModal("Seleccioná una célula y una persona.");
      return;
    }
    if (nuevoContenido.trim().length < 5) {
      setErrorModal("Escribí al menos 5 caracteres en el contenido de la nota.");
      return;
    }
    setGuardandoNueva(true);
    try {
      const res = await samiWebApi.crearNotaPersonalCelula({
        celulaId: nuevaCelulaId,
        personaId: nuevaPersonaId,
        tituloResumen: nuevoTitulo.trim() || "Seguimiento personal",
        contenido: nuevoContenido.trim()
      });
      setModalNueva(false);
      setNuevoTitulo("");
      setNuevoContenido("");
      setNuevaPersonaId("");
      setConfirmacion(res.mensaje);
      await cargarNotas(true);
    } catch (err) {
      setErrorModal(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la nota privada."
      );
    } finally {
      setGuardandoNueva(false);
    }
  }

  async function manejarCompartir(e: FormEvent) {
    e.preventDefault();
    if (!notaACompartir) return;
    setErrorCompartir(null);
    if (!destinatarioId) {
      setErrorCompartir("Seleccioná el usuario con quien querés compartir.");
      return;
    }
    if (motivoCompartir.trim().length < 3) {
      setErrorCompartir("Indicá brevemente el motivo para compartir la nota.");
      return;
    }
    setCompartiendo(true);
    try {
      const res = await samiWebApi.compartirNotaPersonalCelula(
        notaACompartir.id,
        {
          destinatarioUsuarioId: destinatarioId,
          motivo: motivoCompartir.trim()
        }
      );
      setNotaACompartir(null);
      setDestinatarioId("");
      setMotivoCompartir("");
      setConfirmacion(res.mensaje);
      await cargarNotas(true);
    } catch (err) {
      setErrorCompartir(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos compartir la nota."
      );
    } finally {
      setCompartiendo(false);
    }
  }

  async function manejarRevocar(notaId: string, destinatarioUsuarioId: string) {
    setError(null);
    try {
      const res = await samiWebApi.revocarNotaPersonalCelula(
        notaId,
        destinatarioUsuarioId
      );
      setConfirmacion(res.mensaje);
      await cargarNotas(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar el acceso."
      );
    }
  }

  async function manejarEliminar(notaId: string) {
    setError(null);
    try {
      const res = await samiWebApi.eliminarNotaPersonalCelula(notaId);
      setConfirmacion(res.mensaje);
      await cargarNotas(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar la nota."
      );
    }
  }

  const listaVisible = (vista === "mias" ? misNotas : compartidas).filter(
    (n) => filtroCelula === "TODAS" || n.celulaId === filtroCelula
  );

  return (
    <div className="space-y-4">
      {/* Aviso de privacidad estilo Consejería */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Seguimiento Personal Privado
            </h2>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Tus notas se guardan cifradas. Solo vos podés leerlas, y podés
              compartirlas o revocar el acceso en cualquier momento.
            </p>
          </div>
        </div>

        {celulas.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setErrorModal(null);
              setNuevaCelulaId(celulas[0]?.id ?? "");
              setModalNueva(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva nota privada</span>
          </button>
        ) : null}
      </div>

      {/* Controles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#E6E3DC] bg-white p-1 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <button
            type="button"
            onClick={() => setVista("mias")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              vista === "mias"
                ? "bg-[#005A70] text-white"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
            }`}
          >
            Mis notas ({misNotas.length})
          </button>
          <button
            type="button"
            onClick={() => setVista("compartidas")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              vista === "compartidas"
                ? "bg-[#005A70] text-white"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
            }`}
          >
            Compartidas conmigo ({compartidas.length})
          </button>
        </div>

        {celulas.length > 1 ? (
          <select
            aria-label="Filtrar notas por célula"
            value={filtroCelula}
            onChange={(e) => setFiltroCelula(e.target.value)}
            className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <option value="TODAS">Todas las células</option>
            {celulas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 py-2.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
        >
          <span>{confirmacion}</span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Cargando notas privadas...
        </div>
      ) : listaVisible.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <Lock
            className="mx-auto h-7 w-7 text-[#78746C]"
            aria-hidden="true"
          />
          <p className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {vista === "mias"
              ? "Todavía no creaste notas de seguimiento personal"
              : "Nadie compartió notas personales contigo todavía"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {listaVisible.map((nota) => (
            <article
              key={nota.id}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      <Lock className="h-3 w-3" />
                      <span>{nota.personaNombre}</span>
                    </span>
                    <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                      {nota.celulaNombre}
                    </span>
                    <span className="text-xs tabular-nums text-[#78746C]">
                      {new Date(nota.creadoEn).toLocaleDateString(
                        "es-AR",
                        { day: "2-digit", month: "short", year: "numeric" }
                      )}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {nota.tituloResumen}
                  </h3>
                  {!nota.esAutor ? (
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      Compartida por {nota.autorEmail}
                    </p>
                  ) : null}
                </div>

                {nota.esAutor ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNotaACompartir(nota);
                        setDestinatarioId("");
                        setMotivoCompartir("");
                        setErrorCompartir(null);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#7DD3DF]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Compartir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void manejarEliminar(nota.id)}
                      aria-label="Eliminar nota"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F3EE] text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>

              <p className="mt-3 whitespace-pre-line rounded-xl bg-[#F7F5F0] p-3.5 text-sm leading-relaxed text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                {nota.contenido}
              </p>

              {nota.esAutor && nota.accesosActivos.length > 0 ? (
                <div className="mt-3 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    Compartida con ({nota.accesosActivos.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {nota.accesosActivos.map((acc) => (
                      <span
                        key={acc.usuarioDestinatarioId}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E3DC] bg-white px-2.5 py-1 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <span className="font-medium">
                          {acc.emailDestinatario}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void manejarRevocar(
                              nota.id,
                              acc.usuarioDestinatarioId
                            )
                          }
                          title="Revocar acceso"
                          className="text-[#B91C1C] hover:opacity-80"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {/* Modal Nueva Nota Privada */}
      <BottomSheet
        open={modalNueva}
        title="Nueva nota de seguimiento personal"
        subtitle="Solo vos podrás leer esta nota hasta que decidas compartirla."
        closeOnBackdropClick={false}
        onClose={() => setModalNueva(false)}
      >
        <form onSubmit={(e) => void manejarCrearNota(e)} className="space-y-4">
          {errorModal ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorModal}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="nota-cel-id"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Célula *
              </label>
              <select
                id="nota-cel-id"
                required
                value={nuevaCelulaId}
                onChange={(e) => setNuevaCelulaId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {celulas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="nota-per-id"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Persona de la célula *
              </label>
              <select
                id="nota-per-id"
                required
                disabled={cargandoMiembros}
                value={nuevaPersonaId}
                onChange={(e) => setNuevaPersonaId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">
                  {cargandoMiembros
                    ? "Cargando integrantes..."
                    : "Seleccioná una persona"}
                </option>
                {integrantesDisponibles.map((i) => (
                  <option key={i.personaId} value={i.personaId}>
                    {i.nombreCompleto}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="nota-titulo"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Título breve (opcional)
            </label>
            <input
              id="nota-titulo"
              type="text"
              value={nuevoTitulo}
              onChange={(e) => setNuevoTitulo(e.target.value)}
              placeholder="Ej. Acompañamiento personal / Pedido de oración"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="nota-contenido"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota privada *
            </label>
            <textarea
              id="nota-contenido"
              rows={4}
              required
              minLength={5}
              value={nuevoContenido}
              onChange={(e) => setNuevoContenido(e.target.value)}
              placeholder="Escribí aquí el seguimiento personal. Se guardará cifrado."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalNueva(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoNueva}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoNueva ? "Guardando..." : "Guardar nota cifrada"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Compartir Nota */}
      <BottomSheet
        open={Boolean(notaACompartir)}
        title="Compartir nota privada"
        subtitle={
          notaACompartir
            ? `Sobre ${notaACompartir.personaNombre} · Podés revocar el acceso cuando quieras.`
            : undefined
        }
        closeOnBackdropClick={false}
        onClose={() => setNotaACompartir(null)}
      >
        <form onSubmit={(e) => void manejarCompartir(e)} className="space-y-4">
          {errorCompartir ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorCompartir}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="comp-user"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Usuario destinatario *
            </label>
            <select
              id="comp-user"
              required
              value={destinatarioId}
              onChange={(e) => setDestinatarioId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Seleccioná un usuario</option>
              {usuariosActivos.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="comp-motivo"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Motivo *
            </label>
            <input
              id="comp-motivo"
              type="text"
              required
              minLength={3}
              value={motivoCompartir}
              onChange={(e) => setMotivoCompartir(e.target.value)}
              placeholder="Ej. Acompañamiento conjunto de pastor/líder"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNotaACompartir(null)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={compartiendo}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {compartiendo ? "Compartiendo..." : "Compartir acceso"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
