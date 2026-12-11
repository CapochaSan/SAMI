"use client";

interface SectionTransitionSkeletonProps {
  targetHref: string;
  sectionLabel?: string;
}

type SkeletonLayoutVariant = "dashboard" | "table" | "cards" | "calendar" | "settings";

function resolverVariante(href: string): SkeletonLayoutVariant {
  if (href.startsWith("/dashboard") || href.startsWith("/reportes")) {
    return "dashboard";
  }
  if (href.startsWith("/agenda")) {
    return "calendar";
  }
  if (href.startsWith("/ministerios") || href.startsWith("/familias")) {
    return "cards";
  }
  if (href.startsWith("/configuracion")) {
    return "settings";
  }
  return "table";
}

export function SectionTransitionSkeleton({
  targetHref,
  sectionLabel
}: SectionTransitionSkeletonProps) {
  const variante = resolverVariante(targetHref);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={
        sectionLabel ? `Cargando ${sectionLabel}` : "Cargando sección"
      }
      className="pointer-events-auto absolute inset-0 z-10 rounded-2xl bg-[#F7F5F0]/85 backdrop-blur-[3px] transition-opacity duration-150 dark:bg-[#141514]/85"
    >
      <div className="space-y-5 pt-1">
        {/* Cabecera skeleton */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="sami-skeleton-block h-7 w-48 rounded-lg" />
              {sectionLabel && (
                <span className="rounded-full bg-[#E6F2F4]/90 px-2.5 py-0.5 text-[12px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]">
                  {sectionLabel}
                </span>
              )}
            </div>
            <div className="sami-skeleton-block h-4 w-72 max-w-[75vw] rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <div className="sami-skeleton-block h-10 w-32 rounded-xl" />
            <div className="sami-skeleton-block h-10 w-36 rounded-xl" />
          </div>
        </div>

        {/* Cuerpo según el tipo de sección */}
        {variante === "dashboard" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75"
                >
                  <div className="sami-skeleton-block h-3.5 w-24 rounded-md" />
                  <div className="sami-skeleton-block mt-3 h-8 w-16 rounded-lg" />
                  <div className="sami-skeleton-block mt-2.5 h-3 w-32 rounded-md" />
                </div>
              ))}
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75"
                >
                  <div className="sami-skeleton-block h-5 w-44 rounded-md" />
                  <div className="sami-skeleton-block mt-2 h-3.5 w-60 rounded-md" />
                  <div className="sami-skeleton-block mt-5 h-44 w-full rounded-xl" />
                </div>
              ))}
            </div>
          </>
        )}

        {variante === "table" && (
          <div className="rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75">
            <div className="flex flex-wrap items-center gap-3">
              <div className="sami-skeleton-block h-10 w-64 flex-1 rounded-xl" />
              <div className="sami-skeleton-block h-10 w-28 rounded-xl" />
              <div className="sami-skeleton-block h-10 w-28 rounded-xl" />
            </div>
            <div className="mt-5 space-y-3">
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[#EFECE6]/70 px-3 py-3 dark:border-[#2B2E2C]/70"
                >
                  <div className="flex items-center gap-3">
                    <div className="sami-skeleton-block h-9 w-9 shrink-0 rounded-full" />
                    <div className="space-y-1.5">
                      <div className="sami-skeleton-block h-4 w-40 rounded-md" />
                      <div className="sami-skeleton-block h-3 w-28 rounded-md" />
                    </div>
                  </div>
                  <div className="sami-skeleton-block hidden h-6 w-24 rounded-full sm:block" />
                  <div className="sami-skeleton-block h-8 w-20 rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        )}

        {variante === "cards" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((card) => (
              <div
                key={card}
                className="rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75"
              >
                <div className="flex items-center gap-3">
                  <div className="sami-skeleton-block h-11 w-11 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="sami-skeleton-block h-4 w-3/4 rounded-md" />
                    <div className="sami-skeleton-block h-3 w-1/2 rounded-md" />
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <div className="sami-skeleton-block h-9 w-full rounded-xl" />
                  <div className="sami-skeleton-block h-9 w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        )}

        {variante === "calendar" && (
          <div className="rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75">
            <div className="flex items-center justify-between">
              <div className="sami-skeleton-block h-6 w-40 rounded-lg" />
              <div className="flex gap-2">
                <div className="sami-skeleton-block h-9 w-24 rounded-xl" />
                <div className="sami-skeleton-block h-9 w-24 rounded-xl" />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-2">
              {Array.from({ length: 14 }).map((_, i) => (
                <div
                  key={i}
                  className="sami-skeleton-block h-20 rounded-xl"
                />
              ))}
            </div>
          </div>
        )}

        {variante === "settings" && (
          <div className="grid gap-5 lg:grid-cols-2">
            {[0, 1].map((col) => (
              <div
                key={col}
                className="space-y-3 rounded-2xl border border-[#E6E3DC]/80 bg-white/75 p-5 dark:border-[#2B2E2C]/80 dark:bg-[#1C1E1D]/75"
              >
                <div className="sami-skeleton-block h-5 w-44 rounded-md" />
                <div className="sami-skeleton-block h-4 w-64 rounded-md" />
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="sami-skeleton-block h-24 rounded-xl" />
                  <div className="sami-skeleton-block h-24 rounded-xl" />
                  <div className="sami-skeleton-block h-24 rounded-xl" />
                  <div className="sami-skeleton-block h-24 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
