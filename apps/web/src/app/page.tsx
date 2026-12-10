"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../features/auth/AuthContext";

export default function HomePage() {
  const { usuario, cargando } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!cargando) {
      router.replace(usuario ? "/dashboard" : "/login");
    }
  }, [usuario, cargando, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
      <p className="text-lg font-semibold text-slate-700">
        Ingresando a SAMI · Iglesia Río de Vida...
      </p>
    </main>
  );
}
