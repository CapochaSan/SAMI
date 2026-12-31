"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardPlus,
  HeartHandshake,
  MessageCircle
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatWhatsAppUrl } from "@sami/contracts";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AlertaAusenciaItemDto,
  AlertasAusenciasResponseDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

type FiltroAmbito = "TODAS" | "CELULA" | "SUBGRUPO";

function alertaKey(a: AlertaAusenciaItemDto): string {
  return `${a.ambito}::${a.ambitoId}::${a.personaId}`;
}

export function AlertasAusenciasWidget() {
  const queryClient = useQueryClient();
  const [filtro, setFiltro] = useState<FiltroAmbito>("TODAS");
  const [registrandoKey, setRegistrandoKey] = useState<string | null>(null);
  const [notaBreve, setNotaBreve] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const queryKey = samiQueryKeys.alertasAusencias();
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => samiWebApi.listarAlertasAusencias(),
    staleTime: 60_000
  });

  const todas = data?.alertas ?? [];
  const filtradas =
    filtro === "TODAS" ? todas : todas.filter((a) => a.ambito === filtro);

  async function gestionarOptimista(
    alerta: AlertaAusenciaItemDto,
    accion: "CONTACTADO_WHATSAPP" | "SEGUIMIENTO_RN04" | "ATENDIDA",
    registrarSeguimientoRn04: boolean,
    nota?: string
  ) {
    setErrorMsg(null);
    const prev =
      queryClient.getQueryData<AlertasAusenciasResponseDto>(queryKey);
    const k = alertaKey(alerta);

    // Optimistic 0 ms removal
    queryClient.setQueryData<AlertasAusenciasResponseDto>(queryKey, (old) => {
      if (!old) return old;
      const nextAlertas = old.alertas.filter((item) => alertaKey(item) !== k);
      return {
        ...old,
        totalAlertas: nextAlertas.length,
        alertas: nextAlertas
      };
    });
    setRegistrandoKey(null);
    setNotaBreve("");

    try {
      await samiWebApi.gestionarAlertaAusencia({
        ambito: alerta.ambito,
        ambitoId: alerta.ambitoId,
        personaId: alerta.personaId,
        ultimoEncuentroEvaluadoId: alerta.ultimoEncuentroId,
        accion,
        notaBreve: nota?.trim() || null,
        registrarSeguimientoRn04
      });
    } catch (err) {
      if (prev) {
        queryClient.setQueryData(queryKey, prev);
      }
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el seguimiento."
      );
    }
  }

  return (
    <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF6E6] text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Acompañamiento por Ausencias
            </h2>
            <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Acompañamiento sugerido en células y clases (umbral{" "}
              <span className="tabular-nums">
                {data?.umbralDefaultIglesia ?? 3}
              </span>
              )
            </p>
          </div>
        </div>
        {todas.length > 0 ? (
          <span className="shrink-0 rounded-full bg-[#FEF6E6] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
            {todas.length}
          </span>
        ) : null}
      </div>

      {/* Filtro segmentado */}
      {todas.length > 0 ? (
        <div className="mb-3 inline-flex rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-0.5 text-xs dark:border-[#2B2E2C] dark:bg-[#242725]">
          {(
            [
              ["TODAS", "Todas"],
              ["CELULA", "Células"],
              ["SUBGRUPO", "Clases"]
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`min-h-[34px] rounded-lg px-2.5 font-semibold transition ${
                filtro === id
                  ? "bg-white text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {errorMsg ? (
        <p className="mb-2.5 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 py-2 text-xs text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {errorMsg}
        </p>
      ) : null}

      {isLoading ? (
        <div className="h-12 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
      ) : filtradas.length === 0 ? (
        <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          Sin avisos pendientes de acompañamiento en este momento.
        </p>
      ) : (
        <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
          {filtradas.map((a) => {
            const k = alertaKey(a);
            const waUrl = a.telefono ? formatWhatsAppUrl(a.telefono) : null;
            const formAbierto = registrandoKey === k;
            return (
              <li key={k} className="space-y-2 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/personas/${encodeURIComponent(a.personaId)}`}
                      className="truncate text-sm font-semibold text-[#1C1B18] hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                    >
                      {a.nombreCompleto}
                    </Link>
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {a.ambito === "CELULA" ? "Célula" : "Clase"} «
                      {a.ambitoNombre}» ·{" "}
                      <span className="font-medium tabular-nums text-[#9A5B06] dark:text-[#FCD34D]">
                        {a.rachaAusencias} encuentros sin asistir
                      </span>
                    </p>
                  </div>
                </div>

                {!formAbierto ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#BBE0C9] bg-[#E6F4EC] px-2.5 text-xs font-semibold text-[#156A3B] hover:bg-[#D5ECDF] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                      >
                        <MessageCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>WhatsApp</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setRegistrandoKey(k);
                        setNotaBreve("");
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
                    >
                      <ClipboardPlus
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Registrar contacto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void gestionarOptimista(a, "ATENDIDA", false)
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Atendido</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
                    <input
                      type="text"
                      value={notaBreve}
                      onChange={(e) => setNotaBreve(e.target.value)}
                      maxLength={200}
                      placeholder="Nota breve del contacto (opcional)"
                      className="min-h-[40px] w-full rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-xs dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRegistrandoKey(null)}
                        className="min-h-[36px] rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-xs font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void gestionarOptimista(
                            a,
                            "SEGUIMIENTO_RN04",
                            true,
                            notaBreve
                          )
                        }
                        className="min-h-[36px] rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                      >
                        Guardar seguimiento
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
