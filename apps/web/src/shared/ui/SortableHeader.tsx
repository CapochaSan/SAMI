"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export type SortDirection = "asc" | "desc";

export interface SortState<K extends string> {
  key: K;
  dir: SortDirection;
}

export function nextSortState<K extends string>(
  current: SortState<K> | null,
  key: K
): SortState<K> {
  if (current && current.key === key) {
    return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  }
  return { key, dir: "asc" };
}

export function compareSortable(
  a: string | number | boolean | null | undefined,
  b: string | number | boolean | null | undefined,
  dir: SortDirection
): number {
  const mult = dir === "asc" ? 1 : -1;
  if (a === b) return 0;
  if (a === null || a === undefined || a === "") return 1;
  if (b === null || b === undefined || b === "") return -1;

  if (typeof a === "number" && typeof b === "number") {
    return (a - b) * mult;
  }
  if (typeof a === "boolean" && typeof b === "boolean") {
    return (Number(a) - Number(b)) * mult;
  }
  return (
    String(a).localeCompare(String(b), "es", {
      sensitivity: "base",
      numeric: true
    }) * mult
  );
}

export interface SortableHeaderProps<K extends string> {
  label: string;
  sortKey: K;
  currentSort: SortState<K> | null;
  onSort: (key: K) => void;
  align?: "left" | "right";
}

export function SortableHeader<K extends string>({
  label,
  sortKey,
  currentSort,
  onSort,
  align = "left"
}: SortableHeaderProps<K>) {
  const active = currentSort?.key === sortKey;
  const dir = active ? currentSort.dir : null;

  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider transition hover:text-[#005A70] dark:hover:text-[#67C6D4] ${
        active
          ? "text-[#005A70] dark:text-[#67C6D4]"
          : "text-[#78746C] dark:text-[#9E9B93]"
      } ${align === "right" ? "ml-auto justify-end" : ""}`}
    >
      <span>{label}</span>
      {dir === "asc" ? (
        <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : dir === "desc" ? (
        <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <ArrowUpDown
          className="h-3.5 w-3.5 shrink-0 opacity-50"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
