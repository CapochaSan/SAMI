"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, Search, Send } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { AlcanceNotificacionPastoralDto } from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";

const ENLACES_GUIADOS: Array<{ label: string; value: string }> = [
  { label: "Ninguno", value: "" },
  { label: "Ir a Agenda", value: "/agenda" },
  { label: "Ir a Células", value: "/celulas" },
  { label: "Ir a Biblioteca / Cancionero", value: "/biblioteca?tab=cancionero" },
  { label: "Ir a Ministerios", value: "/ministerios" }
];

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface EnviarAvisoPastoralModalProps {
  open: boolean;
  onClose: () => void;
}

export function EnviarAvisoPastoralModal({
  open,
  onClose
}: EnviarAvisoPastoralModalProps) {
  const queryClient = useQueryClient();
  const [alcance, setAlcance] =
    useState<AlcanceNotificacionPastoralDto>("USUARIOS");
  const [busquedaUsuario, setBusquedaUsuario] = useState("");
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [ministerioId, setMinisterioId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");
  const [enlaceRuta, setEnlaceRuta] = useState("");
  const [enviarPush, setEnviarPush] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exitoMsg, setExitoMsg] = useState<string | null>(null);

  const usuariosQuery = useQuery({
    queryKey: ["usuarios", "activos-selector"],
    queryFn: () => samiWebApi.listarUsuariosActivos(),
    enabled: open
  });

  const ministeriosQuery = useQuery({
    queryKey: samiQueryKeys.ministeriosLista(),
    queryFn: () => samiWebApi.listarMinisterios(),
    enabled: open
  });

  const usuariosFiltrados = useMemo(() => {
    const lista = usuariosQuery.data ?? [];
    const q = normalizar(busquedaUsuario);
    if (!q) return lista;
    return lista.filter((u) => {
      const texto = `${u.email} ${u.rol}`;
      return normalizar(texto).includes(q);
    });
  }, [usuariosQuery.data, busquedaUsuario]);

  const toggleUsuario = (id: string) => {
    setSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  function limpiarYCerrar() {
    setErrorMsg(null);
    setExitoMsg(null);
    setTitulo("");
    setCuerpo("");
    setEnlaceRuta("");
    setBusquedaUsuario("");
    setSeleccionados([]);
    setMinisterioId("");
    setAlcance("USUARIOS");
    setEnviarPush(true);
    onClose();
  }

  async function manejarEnviar(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setExitoMsg(null);

    if (alcance === "USUARIOS" && seleccionados.length === 0) {
      setErrorMsg("Seleccioná al menos una persona destinataria.");
      return;
    }
    if (alcance === "MINISTERIO" && !ministerioId) {
      setErrorMsg("Seleccioná el ministerio destinatario.");
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.enviarNotificacionPastoral({
        alcance,
        ...(alcance === "USUARIOS"
          ? { destinatarioUsuarioIds: seleccionados }
          : {}),
        ...(alcance === "MINISTERIO" ? { ministerioId } : {}),
        titulo: titulo.trim(),
        cuerpo: cuerpo.trim(),
        enlaceRuta: enlaceRuta || null,
        enviarPush
      });
      setExitoMsg(
        res.enviados === 1
          ? "Aviso enviado a 1 persona."
          : `Aviso enviado a ${res.enviados} personas.`
      );
      setTitulo("");
      setCuerpo("");
      setSeleccionados([]);
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.bandejaNotificaciones()
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el aviso. Probá nuevamente."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      stickyLayout
      title="Enviar aviso pastoral"
      subtitle="Exclusivo de Pastor / Administrador · Sin datos confidenciales"
      onClose={limpiarYCerrar}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={limpiarYCerrar}
            className="min-h-[44px] rounded-xl border border-[#DCD8CE] bg-white px-4 text-sm font-semibold text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
          >
            {exitoMsg ? "Cerrar" : "Cancelar"}
          </button>
          <button
            type="submit"
            form="form-aviso-pastoral"
            disabled={
              enviando ||
              titulo.trim().length < 3 ||
              cuerpo.trim().length < 5
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-55"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{enviando ? "Enviando..." : "Enviar aviso"}</span>
          </button>
        </div>
      }
    >
      <form
        id="form-aviso-pastoral"
        onSubmit={(e) => void manejarEnviar(e)}
        className="space-y-4"
      >
        {errorMsg ? (
          <p
            role="alert"
            className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 py-2.5 text-sm font-medium text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
          >
            {errorMsg}
          </p>
        ) : null}

        {exitoMsg ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#BBE0C9] bg-[#E6F4EC] px-3 py-2.5 text-sm font-semibold text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{exitoMsg}</span>
          </p>
        ) : null}

        {/* Selector segmentado de alcance */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]">
            Destinatarios
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-1 dark:border-[#2B2E2C] dark:bg-[#242725]">
            {(
              [
                { id: "USUARIOS", label: "Personas" },
                { id: "MINISTERIO", label: "Ministerio" },
                { id: "TODA_IGLESIA", label: "Toda la iglesia" }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAlcance(opt.id)}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition ${
                  alcance === opt.id
                    ? "bg-white text-[#005A70] shadow-sm dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
                    : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selector de personas */}
        {alcance === "USUARIOS" ? (
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B63]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={busquedaUsuario}
                onChange={(e) => setBusquedaUsuario(e.target.value)}
                placeholder="Buscar usuario activo..."
                className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white pl-9 pr-3 text-[16px] text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <p className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              {seleccionados.length}{" "}
              {seleccionados.length === 1 ? "seleccionado" : "seleccionados"}
            </p>
            <ul className="max-h-44 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {usuariosQuery.isLoading ? (
                <li className="px-3 py-4 text-center text-xs text-[#6E6B63]">
                  Cargando usuarios...
                </li>
              ) : usuariosFiltrados.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-[#6E6B63]">
                  No encontramos usuarios con ese filtro.
                </li>
              ) : (
                usuariosFiltrados.map((u) => {
                  const marcado = seleccionados.includes(u.id);
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => toggleUsuario(u.id)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3 text-left transition ${
                          marcado
                            ? "bg-[#E6F2F4]/70 dark:bg-[#0F2A30]/70"
                            : "hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                            {u.email}
                          </p>
                          <p className="truncate text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                            {u.rol.replace(/_/g, " ")}
                          </p>
                        </div>
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            marcado
                              ? "border-[#005A70] bg-[#005A70] text-white"
                              : "border-[#DCD8CE] bg-white dark:border-[#3A3E3C] dark:bg-[#242725]"
                          }`}
                        >
                          {marcado ? <Check className="h-3.5 w-3.5" /> : null}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}

        {/* Selector de ministerio */}
        {alcance === "MINISTERIO" ? (
          <div className="space-y-1">
            <label
              htmlFor="aviso-ministerio"
              className="block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Ministerio
            </label>
            <select
              id="aviso-ministerio"
              value={ministerioId}
              onChange={(e) => setMinisterioId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Seleccioná un ministerio...</option>
              {(ministeriosQuery.data?.items ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre} ({m.integrantesActivos.length} integrantes)
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Título */}
        <div className="space-y-1">
          <label
            htmlFor="aviso-titulo"
            className="block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
          >
            Título *
          </label>
          <input
            id="aviso-titulo"
            type="text"
            required
            maxLength={120}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ej. Ensayo adelantado a las 20:00"
            className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          />
        </div>

        {/* Cuerpo */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="aviso-cuerpo"
              className="block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Mensaje *
            </label>
            <span className="text-[11px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              {cuerpo.length}/500
            </span>
          </div>
          <textarea
            id="aviso-cuerpo"
            rows={4}
            required
            maxLength={500}
            value={cuerpo}
            onChange={(e) => setCuerpo(e.target.value)}
            placeholder="Escribí el aviso breve y claro para el equipo..."
            className="w-full rounded-xl border border-[#DCD8CE] bg-white p-3 text-[16px] text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          />
        </div>

        {/* Enlace guiado seguro */}
        <div className="space-y-1">
          <label
            htmlFor="aviso-enlace"
            className="block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
          >
            Acceso directo opcional
          </label>
          <select
            id="aviso-enlace"
            value={enlaceRuta}
            onChange={(e) => setEnlaceRuta(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            {ENLACES_GUIADOS.map((opt) => (
              <option key={opt.value || "none"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Switch Push */}
        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 px-3.5 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <span className="text-[13.5px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Enviar también alerta Push al celular
          </span>
          <input
            type="checkbox"
            checked={enviarPush}
            onChange={(e) => setEnviarPush(e.target.checked)}
            className="h-5 w-5 accent-[#005A70]"
          />
        </label>
      </form>
    </BottomSheet>
  );
}
