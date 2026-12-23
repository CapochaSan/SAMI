"use client";

import { Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { RolSistema, type UsuarioActivoItemDto } from "../../shared/contracts";

export interface UserPickerOption {
  id: string;
  nombre: string;
  email: string;
  rolLabel: string;
}

export interface UserSearchPickerProps {
  id?: string;
  options: UserPickerOption[];
  value: string;
  onChange: (userId: string) => void;
  placeholder?: string;
  emptyMessage?: string;
}

function normalizarTexto(texto: string): string {
  return texto
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatearNombreDeEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  const partes = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  return partes.length > 0 ? partes.join(" ") : email;
}

export function mapUsuarioToPickerOption(
  u: UsuarioActivoItemDto
): UserPickerOption {
  const rawNombre = (u as { nombreCompleto?: string; nombre?: string });
  const nombre =
    rawNombre.nombreCompleto?.trim() ||
    rawNombre.nombre?.trim() ||
    formatearNombreDeEmail(u.email);

  let rolLabel = "Servidor";
  switch (u.rol) {
    case RolSistema.ADMIN_PASTOR:
      rolLabel = u.esAncianoOPastor ? "Pastor / Anciano" : "Admin";
      break;
    case RolSistema.ADMIN_SISTEMA:
      rolLabel = "Admin. Sistema";
      break;
    case RolSistema.PASTOR_ANCIANO:
      rolLabel = "Pastor / Anciano";
      break;
    case RolSistema.LIDER_MINISTERIO:
      rolLabel = "Líder / Encargado";
      break;
    case RolSistema.SERVIDOR:
      rolLabel = "Servidor";
      break;
    case RolSistema.MIEMBRO:
      rolLabel = "Miembro";
      break;
  }

  return {
    id: u.id,
    nombre,
    email: u.email,
    rolLabel
  };
}

export function UserSearchPicker({
  id,
  options,
  value,
  onChange,
  placeholder = "Buscar por nombre o correo...",
  emptyMessage = "No se encontraron usuarios."
}: UserSearchPickerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.id === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = normalizarTexto(query);
    if (!q) return options;
    return options.filter(
      (opt) =>
        normalizarTexto(opt.nombre).includes(q) ||
        normalizarTexto(opt.email).includes(q) ||
        normalizarTexto(opt.rolLabel).includes(q)
    );
  }, [options, query]);

  if (selected) {
    return (
      <div className="flex min-h-[52px] items-center justify-between gap-2 rounded-xl border border-[#005A70]/35 bg-[#E6F2F4]/60 px-3 py-2 dark:border-[#67C6D4]/35 dark:bg-[#005A70]/20">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium text-[var(--text)]">
            {selected.nombre}
          </p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {selected.email} · {selected.rolLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange("");
            setQuery("");
            setOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 20);
          }}
          aria-label="Cambiar usuario"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-soft)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          aria-hidden="true"
          strokeWidth={1.75}
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] pl-9 pr-3 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:bg-[var(--surface)] focus:outline-none"
        />
      </div>

      {open || query.trim().length > 0 ? (
        <div
          role="listbox"
          aria-label="Resultados de usuarios"
          className="max-h-[196px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        >
          {filtered.length === 0 ? (
            <p className="px-3 py-3 text-center text-[13px] text-[var(--text-muted)]">
              {emptyMessage}
            </p>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onChange(opt.id);
                  setQuery("");
                  setOpen(false);
                }}
                className="flex min-h-[52px] w-full flex-col justify-center px-3 py-2 text-left transition hover:bg-[var(--surface-soft)] active:bg-[var(--surface-soft)]"
              >
                <span className="truncate text-[14px] font-medium text-[var(--text)]">
                  {opt.nombre}
                </span>
                <span className="truncate text-[12px] text-[var(--text-muted)]">
                  {opt.email} · {opt.rolLabel}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
