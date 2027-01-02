"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppSplashScreen } from "../components/AppSplashScreen";
import { useAuth } from "../features/auth/AuthContext";

export default function HomePage() {
  const { usuario, cargando } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!cargando) {
      if (!usuario) {
        router.replace("/login");
      } else {
        router.replace(usuario.rol === "MIEMBRO" ? "/portal" : "/dashboard");
      }
    }
  }, [usuario, cargando, router]);

  return (
    <AppSplashScreen
      visible={true}
      appCode="SAMI"
      subtitle="Iglesia Río de Vida"
      logoSrc="/images/logo-riodevida-circular.png"
      primaryColor="#0F4C5C"
      accentColor="#C58B59"
    />
  );
}
