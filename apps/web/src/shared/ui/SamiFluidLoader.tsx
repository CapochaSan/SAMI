"use client";

import { AppSplashScreen } from "../../components/AppSplashScreen";
import { BRAND_LOGO_OPTIONS, useTheme } from "../theme/ThemeProvider";

interface SamiFluidLoaderProps {
  mensaje?: string;
  visible?: boolean;
}

export function SamiFluidLoader({
  mensaje = "Iglesia Río de Vida",
  visible = true
}: SamiFluidLoaderProps) {
  const { loginLogoId, isDark } = useTheme();

  const option =
    BRAND_LOGO_OPTIONS.find((o) => o.id === loginLogoId && o.estilo === "circular") ??
    BRAND_LOGO_OPTIONS.find((o) => o.estilo === "circular") ??
    BRAND_LOGO_OPTIONS[0]!;

  return (
    <AppSplashScreen
      visible={visible}
      appCode="SAMI"
      subtitle={mensaje}
      logoSrc={option.src}
      primaryColor={isDark ? "#56B4C4" : "#0F4C5C"}
      accentColor="#C58B59"
    />
  );
}
