"use client";

import { Cookie } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const STORAGE_KEY = "sami_cookie_notice_v1";

export function CookieNoticeBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const aceptado = window.localStorage.getItem(STORAGE_KEY);
      if (!aceptado) {
        setVisible(true);
      }
    } catch {
      // Sin acceso a localStorage
    }
  }, []);

  if (!visible) return null;

  function aceptar() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "accepted");
    } catch {
      // Ignorar
    }
    setVisible(false);
  }

  return (
    <aside
      role="region"
      aria-label="Aviso de cookies y privacidad"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-2xl border border-[#E6E3DC] bg-white/95 p-4 shadow-lg backdrop-blur-md print:hidden dark:border-[#2B2E2C] dark:bg-[#1C1E1D]/95"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
          >
            <Cookie className="h-4 w-4" />
          </span>
          <p className="text-sm leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
            Usamos cookies y almacenamiento técnico esencial únicamente para
            mantener tu sesión segura y recordar tu tema visual. Sin publicidad
            ni rastreadores.{" "}
            <Link
              href="/privacidad"
              className="font-semibold text-[#005A70] underline underline-offset-2 dark:text-[#67C6D4]"
            >
              Privacidad
            </Link>{" "}
            ·{" "}
            <Link
              href="/terminos"
              className="font-semibold text-[#005A70] underline underline-offset-2 dark:text-[#67C6D4]"
            >
              Términos
            </Link>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={aceptar}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
        >
          Entendido
        </button>
      </div>
    </aside>
  );
}
