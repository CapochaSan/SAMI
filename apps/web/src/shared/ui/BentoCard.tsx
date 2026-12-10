import { ReactNode } from "react";

export interface BentoCardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  accent?: "none" | "petrol" | "teal" | "amber";
}

const ACCENT_TOP: Record<NonNullable<BentoCardProps["accent"]>, string> = {
  none: "",
  petrol: "border-t-4 border-t-brand-petrol",
  teal: "border-t-4 border-t-brand-teal",
  amber: "border-t-4 border-t-brand-amber"
};

/**
 * Superficie sólida editorial (sin glassmorphism ni sombras pesadas) para el Bento Grid.
 * Tema claro: #FFFFFF sobre #F9F7F3 con borde #E7E5E0.
 * Tema oscuro: #1E2120 sobre #141615 con borde #2E3331.
 */
export function BentoCard({
  title,
  subtitle,
  action,
  children,
  className = "",
  accent = "none"
}: BentoCardProps) {
  return (
    <section
      className={`rounded-2xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120] ${ACCENT_TOP[accent]} ${className}`}
    >
      {title || action ? (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title ? (
              <h2 className="text-xl font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] sm:text-2xl">
                {title}
              </h2>
            ) : null}
            {subtitle ? (
              <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                {subtitle}
              </p>
            ) : null}
          </div>
          {action ? <div>{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
