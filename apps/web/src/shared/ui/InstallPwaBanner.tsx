"use client";

import { useState } from "react";
import { usePwa } from "../pwa/PwaProvider";

export interface InstallPwaBannerProps {
  compact?: boolean;
}

export function InstallPwaBanner({ compact = false }: InstallPwaBannerProps) {
  const { canInstall, isInstalled, promptInstall } = usePwa();
  const [instalando, setInstalando] = useState(false);

  if (isInstalled || !canInstall) {
    return null;
  }

  async function manejarInstalacion() {
    setInstalando(true);
    try {
      await promptInstall();
    } finally {
      setInstalando(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        disabled={instalando}
        onClick={() => void manejarInstalacion()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-brand-petrol/40 bg-brand-petrol/10 px-3.5 text-sm font-bold text-brand-petrol transition hover:bg-brand-petrol/15 dark:border-brand-teal/50 dark:bg-brand-teal/15 dark:text-brand-teal"
      >
        <span aria-hidden="true">⬇</span>
        <span>{instalando ? "Instalando..." : "Instalar app"}</span>
      </button>
    );
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-teal/40 bg-brand-teal/10 p-5 sm:flex-row sm:items-center">
      <div>
        <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
          Instalar aplicación en este dispositivo
        </p>
        <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
          Accedé a SAMI directamente desde el escritorio o la pantalla de inicio
          en modo pantalla completa.
        </p>
      </div>
      <button
        type="button"
        disabled={instalando}
        onClick={() => void manejarInstalacion()}
        className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
      >
        <span aria-hidden="true">⬇</span>
        <span>{instalando ? "Instalando..." : "Instalar aplicación"}</span>
      </button>
    </div>
  );
}
