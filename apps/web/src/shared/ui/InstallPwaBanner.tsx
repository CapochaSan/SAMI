"use client";

import { Download } from "lucide-react";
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
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6E3DC] bg-white px-3 text-[13px] font-medium text-[#1C1B18] transition hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
      >
        <Download className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
        <span>{instalando ? "Instalando..." : "Instalar app"}</span>
      </button>
    );
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] p-4 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#242725]">
      <div>
        <p className="text-[16px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Instalar aplicación en este dispositivo
        </p>
        <p className="mt-0.5 text-[14px] text-[#6E6B63] dark:text-[#9E9B93]">
          Usá SAMI directamente desde el escritorio o la pantalla de inicio como
          aplicación independiente.
        </p>
      </div>
      <button
        type="button"
        disabled={instalando}
        onClick={() => void manejarInstalacion()}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{instalando ? "Instalando..." : "Instalar aplicación"}</span>
      </button>
    </div>
  );
}
