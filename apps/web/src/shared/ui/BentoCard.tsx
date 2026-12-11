import { ReactNode } from "react";

export interface BentoCardProps {
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  accent?: "none" | "petrol" | "teal" | "amber";
}

/**
 * Superficie editorial minimalista estilo SAAC:
 * Blanco puro (#FFFFFF) con borde fino 1px (#E6E3DC), redondeo 16px (rounded-2xl)
 * y sombra imperceptible. Sin bordes gruesos ni bloques saturados.
 */
export function BentoCard({
  title,
  subtitle,
  icon,
  action,
  children,
  className = ""
}: BentoCardProps) {
  return (
    <section
      className={`rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-6 ${className}`}
    >
      {title || action ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {icon ? (
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                {icon}
              </span>
            ) : null}
            <div>
              {title ? (
                <h2 className="text-[16px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <p className="mt-0.5 text-[13.5px] text-[#78746C] dark:text-[#9E9B93]">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
