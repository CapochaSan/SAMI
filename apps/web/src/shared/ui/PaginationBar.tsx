"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationBarProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function PaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  itemLabel = "registros"
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] px-4 py-3 text-xs text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Mostrando{" "}
          <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {startIdx}–{endIdx}
          </strong>{" "}
          de{" "}
          <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {totalItems}
          </strong>{" "}
          {itemLabel}
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Ver</span>
          <select
            aria-label="Cantidad por página"
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="h-8 rounded-lg border border-[#E6E3DC] bg-[#F5F3EE] px-2 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Página anterior"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Anterior</span>
          </button>

          <span className="px-2 font-semibold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {safePage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Página siguiente"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <span className="hidden sm:inline">Siguiente</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
