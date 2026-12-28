"use client";

import { ArrowRight, BookOpen, Eye, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import type { MaterialItemDto } from "../../shared/contracts";
import { DocumentPreviewModal } from "../biblioteca/DocumentPreviewModal";
import {
  CAT_BIBLIOTECA_MAP,
  CATEGORIAS_BIBLIOTECA_META
} from "../biblioteca/MaterialFormModal";

export function MisLecturasFavoritosWidget() {
  const [items, setItems] = useState<MaterialItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState<"enLectura" | "favoritos">("enLectura");
  const [previewItem, setPreviewItem] = useState<MaterialItemDto | null>(null);

  useEffect(() => {
    let active = true;
    samiWebApi
      .listarMisMaterialesGuardados()
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        const hayLectura = res.items.some((i) => i.estadoUsuario?.enLectura);
        if (!hayLectura && res.items.some((i) => i.estadoUsuario?.esFavorito)) {
          setTab("favoritos");
        }
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setCargando(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtrados = items
    .filter((i) =>
      tab === "enLectura"
        ? Boolean(i.estadoUsuario?.enLectura)
        : Boolean(i.estadoUsuario?.esFavorito)
    )
    .slice(0, 5);

  if (!cargando && items.length === 0) {
    return (
      <div className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
            <h3 className="text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Mis Lecturas y Favoritos
            </h3>
          </div>
          <Link
            href="/biblioteca"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            Ir a Biblioteca
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="mt-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          Marcá guías o estudios con el ícono de libro o estrella en la
          Biblioteca para retomarlos rápido desde acá.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
          <h3 className="text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Mis Lecturas y Favoritos
          </h3>
        </div>
        <Link
          href="/biblioteca"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <span>Ir a Biblioteca</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-3 flex gap-1.5">
        <button
          type="button"
          onClick={() => setTab("enLectura")}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
            tab === "enLectura"
              ? "border-[#005A70] bg-[#005A70] text-white"
              : "border-[#E6E3DC] bg-[#F7F5F0] text-[#5C564C] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C5BEB2]"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>En lectura</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("favoritos")}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
            tab === "favoritos"
              ? "border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300"
              : "border-[#E6E3DC] bg-[#F7F5F0] text-[#5C564C] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C5BEB2]"
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${tab === "favoritos" ? "fill-current" : ""}`} />
          <span>Favoritos</span>
        </button>
      </div>

      {cargando ? (
        <div className="mt-3 space-y-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-11 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]"
            />
          ))}
        </div>
      ) : filtrados.length === 0 ? (
        <p className="mt-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          No tenés materiales marcados en{" "}
          {tab === "enLectura" ? "En lectura" : "Favoritos"} todavía.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
          {filtrados.map((m) => {
            const cat =
              CAT_BIBLIOTECA_MAP.get(m.categoria ?? "") ??
              CATEGORIAS_BIBLIOTECA_META[4]!;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setPreviewItem(m)}
                  className="flex min-h-[48px] w-full items-center gap-3 py-2 text-left transition hover:opacity-90"
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: cat.spineColor }}
                    className="h-8 w-1.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {m.titulo}
                    </p>
                    <p className="truncate text-[11.5px] text-[#6E6B63] dark:text-[#9E9B93]">
                      {m.ministerioNombre || cat.label}
                    </p>
                  </div>
                  <Eye className="h-4 w-4 shrink-0 text-[#78746C]" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <DocumentPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
