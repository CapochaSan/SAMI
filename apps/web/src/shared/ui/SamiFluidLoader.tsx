"use client";

import { AppSplashScreen } from "../../components/AppSplashScreen";
import {
  BRAND_LOGO_OPTIONS,
  DEFAULT_BRAND_LOGO_ID,
  useTheme
} from "../theme/ThemeProvider";
import { SamiMobileEdgeGlow } from "./SamiMobileEdgeGlow";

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
    BRAND_LOGO_OPTIONS.find((o) => o.id === DEFAULT_BRAND_LOGO_ID) ??
    BRAND_LOGO_OPTIONS[0]!;

  return (
    <>
      <AppSplashScreen
        visible={visible}
        appCode="SAMI"
        subtitle={mensaje}
        logoSrc={option.src}
        primaryColor={isDark ? "#56B4C4" : "#0F4C5C"}
        accentColor="#C58B59"
      />
      <SamiMobileEdgeGlow active={visible} />
    </>
  );
}
