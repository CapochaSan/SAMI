"use client";

import { ArrowUpRight, Home, Phone, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { FamiliaConsultaItemDto, RolFamiliarDto } from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { EstadoBadge } from "../personas/estado-badge";

const ETIQUETA_ROL_FAMILIAR: Record<RolFamiliarDto, string> = {
  PADRE: "Padre",
  MADRE: "Madre",
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  HIJO: "Hijo / Hija",
  INTEGRANTE: "Integrante"
};

export function FamiliasView() {
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 250);
  const [familias, setFamilias] = useState<FamiliaConsultaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async (q: string) => {
    setCargando(true);
    setError(null);
    try {
      const res = await samiWebApi.listarFamilias(q);
      setFamilias(res.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el directorio de familias."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(busquedaDebounced);
  }, [cargar, busquedaDebounced]);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
          <Home className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]" />
          <span>Consulta de Familias</span>
        </h1>
        <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
          Directorio familiar para consulta pastoral de ancianos y pastores.
          Buscá por apellido o por cualquier integrante.
        </p>
      </header>

      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar familia por apellido, nombre de integrante o teléfono..."
              aria-label="Buscar grupo familiar"
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          {busqueda.length > 0 ? (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <X className="h-4 w-4" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Cargando grupos familiares...
        </div>
      ) : familias.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No encontramos familias con ese criterio
          </p>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Podés crear y vincular grupos familiares desde la ficha de cada
            persona en{" "}
            <Link href="/personas" className="font-semibold text-[#005A70] underline">
              Personas
            </Link>
            .
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {familias.map((fam) => (
            <article
              key={fam.id}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#EFECE6] pb-3 dark:border-[#2B2E2C]">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Familia {fam.apellidoFamilia}
                  </h2>
                  {fam.notas ? (
                    <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {fam.notas}
                    </p>
                  ) : null}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] tabular-nums dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                  <Users className="h-3.5 w-3.5" />
                  <span>{fam.integrantes.length}</span>
                </span>
              </div>

              <ul className="mt-3 divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {fam.integrantes.map((i) => (
                  <li
                    key={i.personaId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/personas/${i.personaId}`}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                        >
                          <span>{i.nombreCompleto}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
                        </Link>
                        <span className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                          {ETIQUETA_ROL_FAMILIAR[i.rolFamiliar] ?? i.rolFamiliar}
                        </span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                        <span>
                          {i.edad !== null ? `${i.edad} años` : "Edad s/d"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {i.telefono}
                        </span>
                      </p>
                    </div>
                    <EstadoBadge estado={i.estado} />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
