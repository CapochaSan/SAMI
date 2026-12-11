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
    <main className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 dark:bg-[#141514]">
      <p className="text-base font-medium text-[#6E6B63] dark:text-[#9E9B93]">
        Ingresando a SAMI · Iglesia Río de Vida...
      </p>
    </main>
  );
}
