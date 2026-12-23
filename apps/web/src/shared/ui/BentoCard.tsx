import { ReactNode } from "react";

export interface BentoCardProps {
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  accent?: "none" | "petrol" | "teal" | "amber";
  compactMobile?: boolean;
  stackActionMobile?: boolean;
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
  className = "",
  compactMobile = false,
  stackActionMobile = false
}: BentoCardProps) {
  return (
    <section
      className={`border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] ${
        compactMobile
          ? "rounded-xl p-3.5 shadow-none md:rounded-2xl md:p-5 md:shadow-saac"
          : "rounded-2xl p-5 shadow-saac sm:p-6"
      } ${className}`}
    >
      {title || action ? (
        <div
          className={`flex gap-2.5 ${
            stackActionMobile
              ? "flex-col sm:flex-row sm:items-start sm:justify-between"
              : "items-start justify-between"
          } ${compactMobile ? "mb-2.5 sm:mb-4" : "mb-4 flex-wrap gap-3"}`}
        >
          <div className="flex min-w-0 items-start gap-2">
            {icon ? (
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              {title ? (
                <h2
                  className={`font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] ${
                    compactMobile
                      ? "text-[15px] leading-snug sm:text-[16px]"
                      : "text-[16px]"
                  }`}
                >
                  {title}
                </h2>
              ) : null}
              {subtitle ? (
                <p
                  className={`mt-0.5 text-[13.5px] text-[#78746C] dark:text-[#9E9B93] ${
                    compactMobile ? "hidden sm:block" : ""
                  }`}
                >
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
