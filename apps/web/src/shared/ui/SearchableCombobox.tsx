"use client";

import { Check, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

export interface SearchableComboboxProps {
  id?: string;
  label?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  maxVisible?: number;
  disabled?: boolean;
  required?: boolean;
}

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function SearchableCombobox({
  id,
  label,
  options,
  value,
  onChange,
  placeholder = "Escribí para buscar...",
  emptyMessage = "Sin coincidencias",
  maxVisible = 8,
  disabled = false,
  required = false
}: SearchableComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [query, setQuery] = useState("");

  const seleccionada = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtradas = useMemo(() => {
    const q = normalizar(query);
    if (!q) return options.slice(0, maxVisible);
    return options
      .filter((o) =>
        normalizar(`${o.label} ${o.hint ?? ""}`).includes(q)
      )
      .slice(0, maxVisible);
  }, [options, query, maxVisible]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  if (seleccionada) {
    return (
      <div ref={containerRef} className="space-y-1.5">
        {label ? (
          <label
            htmlFor={id}
            className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {label}
          </label>
        ) : null}
        <div className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#005A70]/40 bg-[#E6F2F4]/70 px-3.5 py-2 dark:border-[#67C6D4]/40 dark:bg-[#005A70]/25">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#005A70] dark:text-[#7DD3DF]">
              {seleccionada.label}
            </p>
            {seleccionada.hint ? (
              <p className="truncate text-xs text-[#57534E] dark:text-[#C8C4BC]">
                {seleccionada.hint}
              </p>
            ) : null}
          </div>
          {!disabled ? (
            <button
              type="button"
              aria-label={`Quitar ${seleccionada.label}`}
              onClick={() => {
                onChange("");
                setQuery("");
                setAbierto(true);
              }}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80 text-[#005A70] transition hover:bg-white dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label ? (
        <label
          htmlFor={id}
          className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
        >
          {label}
        </label>
      ) : null}
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={abierto}
          aria-autocomplete="list"
          required={required}
          disabled={disabled}
          value={query}
          onFocus={() => setAbierto(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setAbierto(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setAbierto(false);
            } else if (e.key === "Enter" && abierto && filtradas.length === 1) {
              e.preventDefault();
              onChange(filtradas[0]!.value);
              setQuery("");
              setAbierto(false);
            }
          }}
          placeholder={placeholder}
          className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-60 dark:bg-[#242725] dark:text-[#F3F2EE]"
        />
      </div>

      {abierto && !disabled ? (
        <ul
          role="listbox"
          className="absolute z-40 mt-1 max-h-64 w-full divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white shadow-lg dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          {filtradas.length === 0 ? (
            <li className="px-3.5 py-3 text-base text-[#6E6B63] dark:text-[#9E9B93]">
              {emptyMessage}
            </li>
          ) : (
            filtradas.map((opt) => (
              <li key={opt.value} role="option" aria-selected={opt.value === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setQuery("");
                    setAbierto(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-base text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {opt.label}
                    </span>
                    {opt.hint ? (
                      <span className="block truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {opt.hint}
                      </span>
                    ) : null}
                  </span>
                  {opt.value === value ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
