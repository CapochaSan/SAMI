import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BedDouble,
  Compass,
  Search,
  Trophy,
  User,
  X
} from "lucide-react";
import { normalizeSearchText } from "@/adapters/campamentos-view.adapter";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  useGruposQuery,
  useInscripcionesQuery
} from "@/hooks/useCampamentosQueries";
import { formatDNI } from "@/lib/format";
import { useDebounce } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type AppSection
} from "@/types/campamentos";

interface GlobalResult {
  id: string;
  category: "Participante" | "Grupo" | "Habitación" | "Módulo";
  title: string;
  subtitle: string;
  onSelect: () => void;
}

const MODULE_LABELS: Array<{ id: AppSection; label: string; desc: string }> = [
  { id: "dashboard", label: "Inicio · Tablero", desc: "Resumen Bento del campamento" },
  { id: "campers", label: "Campamentistas", desc: "Padrón, filtros e inscripciones" },
  { id: "finance", label: "Finanzas y Cuentas", desc: "Pagos, cuotas, ofrendas y egresos" },
  { id: "health", label: "Salud y Cocina", desc: "Dietas, alergias, fichas y emergencias" },
  { id: "subgroups", label: "Grupos y Habitaciones", desc: "Equipos, piezas y devocionales" },
  { id: "transport", label: "Transporte", desc: "Vehículos y pase de lista offline" },
  { id: "schedule", label: "Cronograma", desc: "Actividades diarias y exportación" },
  { id: "reports", label: "Reportes y Seguro", desc: "Exportaciones PDF y Excel por rol" },
  { id: "team", label: "Equipo y Usuarios", desc: "Staff e invitaciones externas" },
  { id: "camp_settings", label: "Config. Campamento", desc: "Fechas, lugar, tarifas y estado" },
  { id: "settings", label: "Configuración", desc: "Tema visual, cuenta y sistema" }
];

export function GlobalSearchModal({
  activeCampamentoId,
  visibleSections
}: {
  activeCampamentoId: string | null;
  visibleSections: AppSection[];
}) {
  const {
    globalSearchOpen,
    setGlobalSearchOpen,
    setActiveSection,
    openCamperProfile
  } = useAppStore();

  const [query, setQuery] = useState("");
  const debounced = useDebounce(query, 180);

  const { data: inscripciones = [] } = useInscripcionesQuery(
    globalSearchOpen ? activeCampamentoId : null
  );
  const { data: grupos = [] } = useGruposQuery(
    globalSearchOpen ? activeCampamentoId : null,
    globalSearchOpen && visibleSections.includes("subgroups")
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setGlobalSearchOpen(!globalSearchOpen);
      } else if (event.key === "Escape" && globalSearchOpen) {
        setGlobalSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [globalSearchOpen, setGlobalSearchOpen]);

  useEffect(() => {
    if (!globalSearchOpen) setQuery("");
  }, [globalSearchOpen]);

  const results = useMemo<GlobalResult[]>(() => {
    const needle = normalizeSearchText(debounced);
    const matches: GlobalResult[] = [];

    if (!needle) {
      for (const mod of MODULE_LABELS) {
        if (!visibleSections.includes(mod.id)) continue;
        matches.push({
          id: `mod-${mod.id}`,
          category: "Módulo",
          title: mod.label,
          subtitle: mod.desc,
          onSelect: () => {
            setGlobalSearchOpen(false);
            setActiveSection(mod.id);
          }
        });
      }
      return matches.slice(0, 8);
    }

    for (const mod of MODULE_LABELS) {
      if (!visibleSections.includes(mod.id)) continue;
      if (normalizeSearchText(`${mod.label} ${mod.desc}`).includes(needle)) {
        matches.push({
          id: `mod-${mod.id}`,
          category: "Módulo",
          title: mod.label,
          subtitle: mod.desc,
          onSelect: () => {
            setGlobalSearchOpen(false);
            setActiveSection(mod.id);
          }
        });
      }
    }

    for (const insc of inscripciones) {
      const full = `${insc.apellido} ${insc.nombre}`.trim();
      const hay = normalizeSearchText(`${full} ${insc.dni ?? ""} ${insc.telefono ?? ""}`);
      if (hay.includes(needle)) {
        matches.push({
          id: `insc-${insc.id}`,
          category: "Participante",
          title: full,
          subtitle: `DNI ${formatDNI(insc.dni)} · ${ROL_PARTICIPANTE_LABELS[insc.rol]}${insc.asiste ? "" : " · No asiste"}`,
          onSelect: () => {
            setGlobalSearchOpen(false);
            openCamperProfile(insc.id, "datos");
          }
        });
      }
    }

    for (const grp of grupos) {
      if (normalizeSearchText(grp.nombre).includes(needle)) {
        const isRoom = grp.tipo === "HABITACION";
        matches.push({
          id: `grp-${grp.id}`,
          category: isRoom ? "Habitación" : "Grupo",
          title: grp.nombre,
          subtitle: `${grp.integrantesIds.length}${grp.capacidad ? ` / ${grp.capacidad}` : ""} integrantes`,
          onSelect: () => {
            setGlobalSearchOpen(false);
            setActiveSection("subgroups");
          }
        });
      }
    }

    return matches.slice(0, 14);
  }, [
    debounced,
    grupos,
    inscripciones,
    openCamperProfile,
    setActiveSection,
    setGlobalSearchOpen,
    visibleSections
  ]);

  const renderIcon = (cat: GlobalResult["category"]) => {
    if (cat === "Grupo") return <Trophy className="h-4 w-4 text-amber-600" />;
    if (cat === "Habitación") return <BedDouble className="h-4 w-4 text-pine-600" />;
    if (cat === "Módulo") return <Compass className="h-4 w-4 text-pine-600" />;
    return <User className="h-4 w-4 text-terracotta-500" />;
  };

  return (
    <AnimatePresence>
      {globalSearchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Buscador Global"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGlobalSearchOpen(false)}
            className="fixed inset-0 bg-stone-950/40 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
              <Search className="h-5 w-5 text-[var(--text-muted)]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar persona, DNI, grupo o módulo..."
                className="flex-1 bg-transparent text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <kbd className="hidden rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] sm:inline-block">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
                  No encontramos resultados para &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <ul className="space-y-1">
                  {results.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={item.onSelect}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--surface-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-subtle)]">
                            {renderIcon(item.category)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--text)]">
                              {item.title}
                            </p>
                            <p className="truncate text-xs text-[var(--text-muted)]">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <StatusBadge
                          label={item.category}
                          variant={
                            item.category === "Grupo"
                              ? "warning"
                              : item.category === "Habitación" || item.category === "Módulo"
                                ? "pine"
                                : "neutral"
                          }
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
