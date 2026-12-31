"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { flushSync } from "react-dom";
import { useAuth } from "../../features/auth/AuthContext";

export type AppTheme =
  | "clasico"
  | "turquesa"
  | "monocromo"
  | "oscuro"
  | "petroleo_noche"
  | "personalizado"
  | "navidad"
  | "cumbre-alba"
  | "cumbre-alba-oscuro"
  | "gloria-nocturna"
  | "gloria-nocturna-oscuro"
  | "aurora-rio"
  | "aurora-rio-oscuro"
  | "atardecer-rio"
  | "atardecer-rio-oscuro";

export type CustomBasePreset =
  | "marfil"
  | "blanco"
  | "arena"
  | "menta"
  | "oscuro";

export interface CustomThemeConfig {
  accent: string;
  basePreset: CustomBasePreset;
  customBg?: string | null;
}

export type BrandLogoOptionId =
  | "verde_salvia"
  | "blanco_isotipo"
  | "circular_petroleo"
  | "circular_turquesa"
  | "circular_byn"
  | "horizontal_color"
  | "horizontal_byn"
  | "rio_cumbre_alba"
  | "rio_gloria_nocturna"
  | "rio_aurora"
  | "rio_atardecer";

export interface BrandLogoOption {
  id: BrandLogoOptionId;
  nombre: string;
  descripcion: string;
  src: string;
  estilo: "isotipo_blanco" | "circular" | "horizontal_claro";
}

export const DEFAULT_BRAND_LOGO_ID: BrandLogoOptionId = "circular_petroleo";

export const BRAND_LOGO_OPTIONS: BrandLogoOption[] = [
  {
    id: "circular_petroleo",
    nombre: "Escudo Circular Petróleo",
    descripcion: "Sello oficial azul petróleo con onda turquesa.",
    src: "/images/logo-riodevida-circular.png",
    estilo: "circular"
  },
  {
    id: "circular_turquesa",
    nombre: "Escudo Circular Turquesa",
    descripcion: "Sello oficial turquesa luminoso con onda petróleo.",
    src: "/images/logo-riodevida-circular-turquesa.png",
    estilo: "circular"
  },
  {
    id: "circular_byn",
    nombre: "Escudo Circular ByN",
    descripcion: "Sello monocromático elegante en negro y blanco.",
    src: "/images/logo-riodevida-circular-byn.png",
    estilo: "circular"
  },
  {
    id: "verde_salvia",
    nombre: "Verde Salvia (Río de Vida)",
    descripcion: "Sello circular Verde Salvia oficial de Iglesia Río de Vida · Río II.",
    src: "/images/logo-riodevida-verde-salvia.webp",
    estilo: "circular"
  },
  {
    id: "blanco_isotipo",
    nombre: "Isotipo Blanco (Clásico)",
    descripcion: "Trazo blanco sobre recuadro con el color de acento del tema.",
    src: "/images/logo-riodevida-blanco.png",
    estilo: "isotipo_blanco"
  },
  {
    id: "horizontal_color",
    nombre: "Logotipo Horizontal Color",
    descripcion: "Caligrafía turquesa con trazo dorado institucional.",
    src: "/images/logo-riodevida-horizontal.png",
    estilo: "horizontal_claro"
  },
  {
    id: "horizontal_byn",
    nombre: "Caligrafía Blanco y Negro",
    descripcion: "Versión editorial minimalista en tinta negra.",
    src: "/images/logo-riodevida-byn.jpg",
    estilo: "horizontal_claro"
  },
  {
    id: "rio_cumbre_alba",
    nombre: "Cumbre Alba",
    descripcion: "Sello oficial de Río de Vida en tonos índigo y malva al amanecer.",
    src: "/images/logos/rio-cumbre-alba.jpg",
    estilo: "circular"
  },
  {
    id: "rio_gloria_nocturna",
    nombre: "Gloria & Adoración",
    descripcion: "Emblema de Río de Vida en verde esmeralda y ciruela nocturno.",
    src: "/images/logos/rio-gloria-nocturna.jpeg",
    estilo: "circular"
  },
  {
    id: "rio_aurora",
    nombre: "Aurora Río",
    descripcion: "Emblema de Río de Vida en azul profundo y rosa aurora.",
    src: "/images/logos/rio-aurora.jpg",
    estilo: "circular"
  },
  {
    id: "rio_atardecer",
    nombre: "Atardecer Río",
    descripcion: "Emblema cálido de Río de Vida en terracota y pizarra.",
    src: "/images/logos/rio-atardecer.jpg",
    estilo: "circular"
  }
];

export interface CustomBasePresetMeta {
  id: CustomBasePreset;
  nombre: string;
  esOscuro: boolean;
  bg: string;
  bgGlass: string;
  surfaceSoft: string;
  border: string;
}

export const CUSTOM_BASE_PRESETS: CustomBasePresetMeta[] = [
  {
    id: "marfil",
    nombre: "Marfil Cálido",
    esOscuro: false,
    bg: "#F7F5F0",
    bgGlass: "rgba(247, 245, 240, 0.86)",
    surfaceSoft: "#F2EFE9",
    border: "#E6E3DC"
  },
  {
    id: "blanco",
    nombre: "Blanco Editorial",
    esOscuro: false,
    bg: "#FAFAFA",
    bgGlass: "rgba(250, 250, 250, 0.86)",
    surfaceSoft: "#F1F1F0",
    border: "#E4E4E7"
  },
  {
    id: "arena",
    nombre: "Arena Suave",
    esOscuro: false,
    bg: "#FAF6F0",
    bgGlass: "rgba(250, 246, 240, 0.86)",
    surfaceSoft: "#F3EBE0",
    border: "#E8dccb"
  },
  {
    id: "menta",
    nombre: "Brisa Menta",
    esOscuro: false,
    bg: "#F1F7F5",
    bgGlass: "rgba(241, 247, 245, 0.86)",
    surfaceSoft: "#E4F0EC",
    border: "#D5E5DF"
  },
  {
    id: "oscuro",
    nombre: "Oscuro Carbón",
    esOscuro: true,
    bg: "#141514",
    bgGlass: "rgba(20, 21, 20, 0.86)",
    surfaceSoft: "#242725",
    border: "#2B2E2C"
  }
];

export interface ThemeMeta {
  id: AppTheme;
  nombre: string;
  inspiracion: string;
  descripcion: string;
  esOscuro: boolean;
  logoAsociadoId?: BrandLogoOptionId;
  preview: {
    bg: string;
    card: string;
    border: string;
    accent: string;
    secondary: string;
    text: string;
  };
}

export const SAMI_THEMES: ThemeMeta[] = [
  {
    id: "clasico",
    nombre: "Clásico · Río de Vida",
    inspiracion: "Logo circular oficial",
    descripcion:
      "Papel marfil cálido (#F7F5F0) con acento Teal Petróleo profundo.",
    esOscuro: false,
    preview: {
      bg: "#F7F5F0",
      card: "#FFFFFF",
      border: "#E6E3DC",
      accent: "#005A70",
      secondary: "#33A1A6",
      text: "#1C1B18"
    }
  },
  {
    id: "turquesa",
    nombre: "Brisa del Río",
    inspiracion: "Onda turquesa del logo",
    descripcion:
      "Fondo niebla agua sereno con acento Turquesa Río de alta legibilidad.",
    esOscuro: false,
    preview: {
      bg: "#F1F7F7",
      card: "#FFFFFF",
      border: "#D7E5E5",
      accent: "#147A7D",
      secondary: "#3CA6A6",
      text: "#142627"
    }
  },
  {
    id: "monocromo",
    nombre: "Editorial ByN",
    inspiracion: "Logo Blanco y Negro",
    descripcion:
      "Estética sobria de tinta grafito sobre papel piedra, sin distracciones.",
    esOscuro: false,
    preview: {
      bg: "#F5F5F4",
      card: "#FFFFFF",
      border: "#E4E4E2",
      accent: "#18181B",
      secondary: "#52525B",
      text: "#18181B"
    }
  },
  {
    id: "oscuro",
    nombre: "Oscuro · Noche Serena",
    inspiracion: "Descanso visual nocturno",
    descripcion:
      "Carbón cálido (#141514) con alto contraste AAA para sesiones nocturnas.",
    esOscuro: true,
    preview: {
      bg: "#141514",
      card: "#1C1E1D",
      border: "#2B2E2C",
      accent: "#0E7490",
      secondary: "#67C6D4",
      text: "#F3F2EE"
    }
  },
  {
    id: "petroleo_noche",
    nombre: "Petróleo Profundo",
    inspiracion: "Azul petróleo nocturno",
    descripcion:
      "Modo oscuro sumergido en los tonos profundos del escudo de Río de Vida.",
    esOscuro: true,
    preview: {
      bg: "#0B1A1F",
      card: "#11252C",
      border: "#1F3D47",
      accent: "#167C85",
      secondary: "#67D5DD",
      text: "#ECF6F7"
    }
  },
  {
    id: "navidad",
    nombre: "Navidad",
    inspiracion: "Edición especial con luces y pesebre",
    descripcion:
      "Verde pino invernal, detalles dorados, guirnalda cálida y pesebre interactivo.",
    esOscuro: false,
    preview: {
      bg: "#FAF7F2",
      card: "#FFFFFF",
      border: "#E8E0D5",
      accent: "#165B43",
      secondary: "#C89223",
      text: "#1C1B18"
    }
  },
  {
    id: "cumbre-alba",
    nombre: "Cumbre Alba",
    inspiracion: "Logo Cumbre Alba",
    descripcion: "Índigo sereno y malva suave sobre fondo marfil rosado.",
    esOscuro: false,
    logoAsociadoId: "rio_cumbre_alba",
    preview: {
      bg: "#FAF7F9",
      card: "#FFFFFF",
      border: "#EAE2E7",
      accent: "#3B3561",
      secondary: "#9D4E6E",
      text: "#1E1A2B"
    }
  },
  {
    id: "cumbre-alba-oscuro",
    nombre: "Cumbre Alba · Oscuro",
    inspiracion: "Logo Cumbre Alba (noche)",
    descripcion: "Índigo profundo con acentos lavanda y rosa antiguo.",
    esOscuro: true,
    logoAsociadoId: "rio_cumbre_alba",
    preview: {
      bg: "#13111C",
      card: "#1C1929",
      border: "#2E2942",
      accent: "#A59CD8",
      secondary: "#E089A8",
      text: "#F3F1F8"
    }
  },
  {
    id: "gloria-nocturna",
    nombre: "Gloria & Adoración",
    inspiracion: "Logo Gloria & Adoración",
    descripcion: "Esmeralda profundo y ciruela sobre blanco bruma.",
    esOscuro: false,
    logoAsociadoId: "rio_gloria_nocturna",
    preview: {
      bg: "#F6F8F8",
      card: "#FFFFFF",
      border: "#DCE4E4",
      accent: "#0F766E",
      secondary: "#6D4C7D",
      text: "#142224"
    }
  },
  {
    id: "gloria-nocturna-oscuro",
    nombre: "Gloria & Adoración · Oscuro",
    inspiracion: "Logo Gloria & Adoración (noche)",
    descripcion: "Pizarra nocturna con turquesa vivo y amatista suave.",
    esOscuro: true,
    logoAsociadoId: "rio_gloria_nocturna",
    preview: {
      bg: "#0E1216",
      card: "#171E24",
      border: "#26323C",
      accent: "#2DD4BF",
      secondary: "#B695D8",
      text: "#EEF4F5"
    }
  },
  {
    id: "aurora-rio",
    nombre: "Aurora Río",
    inspiracion: "Logo Aurora Río",
    descripcion: "Azul río y rosa aurora sobre papel celeste suave.",
    esOscuro: false,
    logoAsociadoId: "rio_aurora",
    preview: {
      bg: "#F7F8FB",
      card: "#FFFFFF",
      border: "#DFE4EE",
      accent: "#1D5B79",
      secondary: "#B8536B",
      text: "#152130"
    }
  },
  {
    id: "aurora-rio-oscuro",
    nombre: "Aurora Río · Oscuro",
    inspiracion: "Logo Aurora Río (noche)",
    descripcion: "Azul noche editorial con celeste agua y coral pálido.",
    esOscuro: true,
    logoAsociadoId: "rio_aurora",
    preview: {
      bg: "#101522",
      card: "#182033",
      border: "#27334E",
      accent: "#5EB1D6",
      secondary: "#E48B9F",
      text: "#EEF3FA"
    }
  },
  {
    id: "atardecer-rio",
    nombre: "Atardecer Río",
    inspiracion: "Logo Atardecer Río",
    descripcion: "Terracota cálido y pizarra sobre lino arena.",
    esOscuro: false,
    logoAsociadoId: "rio_atardecer",
    preview: {
      bg: "#FBF8F3",
      card: "#FFFFFF",
      border: "#EBE1D5",
      accent: "#A6441E",
      secondary: "#283342",
      text: "#221A14"
    }
  },
  {
    id: "atardecer-rio-oscuro",
    nombre: "Atardecer Río · Oscuro",
    inspiracion: "Logo Atardecer Río (noche)",
    descripcion: "Café carbón cálido con ámbar dorado y terracota.",
    esOscuro: true,
    logoAsociadoId: "rio_atardecer",
    preview: {
      bg: "#161210",
      card: "#221C19",
      border: "#362C27",
      accent: "#E89B48",
      secondary: "#E07356",
      text: "#F7F1EB"
    }
  },
  {
    id: "personalizado",
    nombre: "Personalizado",
    inspiracion: "Elegí tu color y fondo",
    descripcion:
      "Armá tu propia combinación eligiendo el color principal y la superficie base.",
    esOscuro: false,
    preview: {
      bg: "#FAF6F0",
      card: "#FFFFFF",
      border: "#E8DCCB",
      accent: "#6D28D9",
      secondary: "#B45309",
      text: "#1C1B18"
    }
  }
];

const THEME_STORAGE_KEY = "sami_theme_v1";
const LAST_LIGHT_THEME_KEY = "sami_last_light_theme_v1";
const CUSTOM_THEME_KEY = "sami_custom_theme_v1";
const LOGIN_LOGO_STORAGE_KEY = "sami_login_logo_v1";
const NAVIDAD_SNOW_STORAGE_KEY = "sami_navidad_snow_v1";
const USER_PREFS_PREFIX = "sami_user_prefs_v1:";

interface StoredUserVisualPrefs {
  theme?: AppTheme;
  lastLightTheme?: AppTheme;
  customTheme?: CustomThemeConfig;
  sidebarLogoId?: BrandLogoOptionId;
}

const DEFAULT_CUSTOM_THEME: CustomThemeConfig = {
  accent: "#6D28D9",
  basePreset: "marfil"
};

function normalizarTema(raw: string | null): AppTheme {
  if (raw === "dark") return "oscuro";
  if (raw === "light") return "clasico";
  if (raw === "atardecer") return "personalizado";
  if (
    raw === "clasico" ||
    raw === "turquesa" ||
    raw === "monocromo" ||
    raw === "oscuro" ||
    raw === "petroleo_noche" ||
    raw === "personalizado" ||
    raw === "navidad" ||
    raw === "cumbre-alba" ||
    raw === "cumbre-alba-oscuro" ||
    raw === "gloria-nocturna" ||
    raw === "gloria-nocturna-oscuro" ||
    raw === "aurora-rio" ||
    raw === "aurora-rio-oscuro" ||
    raw === "atardecer-rio" ||
    raw === "atardecer-rio-oscuro"
  ) {
    return raw;
  }
  return "clasico";
}

function normalizarLogoId(raw: unknown): BrandLogoOptionId {
  const validos = BRAND_LOGO_OPTIONS.map((o) => o.id);
  if (typeof raw === "string" && validos.includes(raw as BrandLogoOptionId)) {
    return raw as BrandLogoOptionId;
  }
  return DEFAULT_BRAND_LOGO_ID;
}

function oscurecerHex(hex: string, factor = 0.82): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#004657";
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function calcularLuminanciaRelativa(hex: string): number {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 1;
  const aCanal = (c: number) => {
    const srgb = c / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  const r = aCanal(parseInt(clean.slice(0, 2), 16));
  const g = aCanal(parseInt(clean.slice(2, 4), 16));
  const b = aCanal(parseInt(clean.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mezclarHex(hex: string, destino: string, peso: number): string {
  const c1 = hex.replace("#", "");
  const c2 = destino.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(c1) || !/^[0-9a-fA-F]{6}$/.test(c2)) {
    return hex;
  }
  const mix = (a: number, b: number) =>
    Math.min(255, Math.max(0, Math.round(a * (1 - peso) + b * peso)));
  const r = mix(parseInt(c1.slice(0, 2), 16), parseInt(c2.slice(0, 2), 16));
  const g = mix(parseInt(c1.slice(2, 4), 16), parseInt(c2.slice(2, 4), 16));
  const b = mix(parseInt(c1.slice(4, 6), 16), parseInt(c2.slice(4, 6), 16));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function hexARgbaSuave(hex: string, alpha = 0.12): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "rgba(0, 90, 112, 0.12)";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function esTemaOscuro(
  theme: AppTheme,
  custom?: CustomThemeConfig
): boolean {
  if (
    theme === "oscuro" ||
    theme === "petroleo_noche" ||
    theme === "cumbre-alba-oscuro" ||
    theme === "gloria-nocturna-oscuro" ||
    theme === "aurora-rio-oscuro" ||
    theme === "atardecer-rio-oscuro"
  ) {
    return true;
  }
  if (theme === "personalizado") {
    if (custom?.customBg && /^#[0-9A-Fa-f]{6}$/.test(custom.customBg)) {
      return calcularLuminanciaRelativa(custom.customBg) < 0.179;
    }
    if (custom?.basePreset === "oscuro") return true;
  }
  return false;
}

function aplicarTemaEnDom(
  theme: AppTheme,
  custom: CustomThemeConfig
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;

  const oscuro = esTemaOscuro(theme, custom);
  if (oscuro) {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  if (theme === "personalizado") {
    const base =
      CUSTOM_BASE_PRESETS.find((b) => b.id === custom.basePreset) ??
      CUSTOM_BASE_PRESETS[0]!;
    const tieneCustomBg = Boolean(
      custom.customBg && /^#[0-9A-Fa-f]{6}$/.test(custom.customBg)
    );
    const bgFinal = tieneCustomBg ? custom.customBg! : base.bg;
    const bgGlassFinal = tieneCustomBg
      ? hexARgbaSuave(bgFinal, 0.86)
      : base.bgGlass;
    const surfaceSoftFinal = tieneCustomBg
      ? oscuro
        ? mezclarHex(bgFinal, "#FFFFFF", 0.08)
        : mezclarHex(bgFinal, "#000000", 0.06)
      : base.surfaceSoft;
    const borderFinal = tieneCustomBg
      ? oscuro
        ? mezclarHex(bgFinal, "#FFFFFF", 0.16)
        : mezclarHex(bgFinal, "#000000", 0.12)
      : base.border;

    const accent = /^#[0-9A-Fa-f]{6}$/.test(custom.accent)
      ? custom.accent
      : DEFAULT_CUSTOM_THEME.accent;
    root.style.setProperty("--sami-bg", bgFinal);
    root.style.setProperty("--sami-bg-glass", bgGlassFinal);
    root.style.setProperty("--sami-surface-soft", surfaceSoftFinal);
    root.style.setProperty("--sami-border", borderFinal);
    root.style.setProperty("--sami-accent", accent);
    root.style.setProperty("--sami-accent-hover", oscurecerHex(accent, 0.82));
    root.style.setProperty("--sami-accent-soft", hexARgbaSuave(accent, 0.14));
    root.style.setProperty("--sami-accent-text", oscuro ? "#F3F2EE" : accent);
    root.style.setProperty("--background", bgFinal);
    root.style.setProperty("--surface", oscuro ? mezclarHex(bgFinal, "#FFFFFF", 0.04) : "#FFFFFF");
    root.style.setProperty("--surface-soft", surfaceSoftFinal);
    root.style.setProperty("--border", borderFinal);
    root.style.setProperty("--text", oscuro ? "#F3F2EE" : "#1C1B18");
    root.style.setProperty("--text-muted", oscuro ? "#9E9B93" : "#6E6B63");
    root.style.setProperty("--accent", oscuro ? "#67C6D4" : accent);
  } else {
    root.style.removeProperty("--sami-bg");
    root.style.removeProperty("--sami-bg-glass");
    root.style.removeProperty("--sami-surface-soft");
    root.style.removeProperty("--sami-border");
    root.style.removeProperty("--sami-accent");
    root.style.removeProperty("--sami-accent-hover");
    root.style.removeProperty("--sami-accent-soft");
    root.style.removeProperty("--sami-accent-text");
    root.style.removeProperty("--background");
    root.style.removeProperty("--surface");
    root.style.removeProperty("--surface-soft");
    root.style.removeProperty("--border");
    root.style.removeProperty("--text");
    root.style.removeProperty("--text-muted");
    root.style.removeProperty("--accent");
  }

  // Sincronizar <meta name="theme-color">, colorScheme y status bar iOS
  const presetMeta = SAMI_THEMES.find((t) => t.id === theme) ?? SAMI_THEMES[0]!;
  let themeColor = presetMeta.preview.bg;
  if (theme === "personalizado") {
    const base =
      CUSTOM_BASE_PRESETS.find((b) => b.id === custom.basePreset) ??
      CUSTOM_BASE_PRESETS[0]!;
    const tieneCustomBg = Boolean(
      custom.customBg && /^#[0-9A-Fa-f]{6}$/.test(custom.customBg)
    );
    themeColor = tieneCustomBg ? custom.customBg! : base.bg;
  }
  root.style.colorScheme = oscuro ? "dark" : "light";
  root.style.backgroundColor = themeColor;
  if (document.body) {
    document.body.style.backgroundColor = themeColor;
  }

  const themeMetas = document.querySelectorAll('meta[name="theme-color"]');
  if (themeMetas.length > 0) {
    themeMetas.forEach((m) => {
      m.setAttribute("content", themeColor);
    });
  } else {
    const meta = document.createElement("meta");
    meta.id = "sami-theme-color";
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", themeColor);
    document.head.appendChild(meta);
  }

  const statusMetas = document.querySelectorAll(
    'meta[name="apple-mobile-web-app-status-bar-style"]'
  );
  if (statusMetas.length > 0) {
    statusMetas.forEach((m) => {
      m.setAttribute("content", oscuro ? "black-translucent" : "default");
    });
  } else {
    const statusMeta = document.createElement("meta");
    statusMeta.id = "sami-status-bar";
    statusMeta.setAttribute("name", "apple-mobile-web-app-status-bar-style");
    statusMeta.setAttribute("content", oscuro ? "black-translucent" : "default");
    document.head.appendChild(statusMeta);
  }
}

export interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  customTheme: CustomThemeConfig;
  loginLogoId: BrandLogoOptionId;
  sidebarLogoId: BrandLogoOptionId;
  setTheme: (next: AppTheme, origin?: { x: number; y: number } | unknown) => void;
  setCustomTheme: (
    next: CustomThemeConfig,
    origin?: { x: number; y: number } | unknown
  ) => void;
  setLoginLogoId: (next: BrandLogoOptionId) => void;
  setSidebarLogoId: (next: BrandLogoOptionId) => void;
  nieveNavidad: boolean;
  setNieveNavidad: (activo: boolean) => void;
  toggleTheme: (origin?: { clientX?: number; clientY?: number } | unknown) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const userId = usuario?.id ?? null;

  const [theme, setThemeState] = useState<AppTheme>("clasico");
  const [customTheme, setCustomThemeState] =
    useState<CustomThemeConfig>(DEFAULT_CUSTOM_THEME);
  const [loginLogoId, setLoginLogoIdState] =
    useState<BrandLogoOptionId>(DEFAULT_BRAND_LOGO_ID);
  const [sidebarLogoId, setSidebarLogoIdState] =
    useState<BrandLogoOptionId>(DEFAULT_BRAND_LOGO_ID);
  const [nieveNavidad, setNieveNavidadState] = useState<boolean>(true);

  // Cargar logo de login y preferencia de nieve navideña (a nivel aplicación/dispositivo)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedLoginLogo = window.localStorage.getItem(LOGIN_LOGO_STORAGE_KEY);
    if (savedLoginLogo) {
      setLoginLogoIdState(normalizarLogoId(savedLoginLogo));
    }
    const savedSnow = window.localStorage.getItem(NAVIDAD_SNOW_STORAGE_KEY);
    if (savedSnow === "0") {
      setNieveNavidadState(false);
    }
  }, []);

  // Cargar preferencias visuales EXCLUSIVAS del usuario activo (sin contaminar otros perfiles)
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!userId) {
      // Sin sesión iniciada (pantalla Login): preservar el tema guardado si existe
      const savedThemeRaw = window.localStorage.getItem(THEME_STORAGE_KEY);
      const savedTheme = normalizarTema(savedThemeRaw);
      let savedCustom = DEFAULT_CUSTOM_THEME;
      try {
        const rawCustom = window.localStorage.getItem(CUSTOM_THEME_KEY);
        if (rawCustom) {
          const parsed = JSON.parse(rawCustom) as Partial<CustomThemeConfig>;
          savedCustom = {
            accent:
              typeof parsed.accent === "string" &&
              /^#[0-9A-Fa-f]{6}$/.test(parsed.accent)
                ? parsed.accent
                : DEFAULT_CUSTOM_THEME.accent,
            basePreset:
              parsed.basePreset &&
              CUSTOM_BASE_PRESETS.some((p) => p.id === parsed.basePreset)
                ? parsed.basePreset
                : DEFAULT_CUSTOM_THEME.basePreset,
            ...(typeof parsed.customBg === "string"
              ? { customBg: parsed.customBg }
              : {})
          };
        }
      } catch {
        savedCustom = DEFAULT_CUSTOM_THEME;
      }
      setThemeState(savedTheme);
      setCustomThemeState(savedCustom);
      setSidebarLogoIdState(DEFAULT_BRAND_LOGO_ID);
      aplicarTemaEnDom(savedTheme, savedCustom);
      return;
    }

    let prefs: StoredUserVisualPrefs = {};
    try {
      const raw = window.localStorage.getItem(`${USER_PREFS_PREFIX}${userId}`);
      if (raw) {
        prefs = JSON.parse(raw) as StoredUserVisualPrefs;
      }
    } catch {
      prefs = {};
    }

    const customCargado: CustomThemeConfig = {
      accent:
        typeof prefs.customTheme?.accent === "string" &&
        /^#[0-9A-Fa-f]{6}$/.test(prefs.customTheme.accent)
          ? prefs.customTheme.accent
          : DEFAULT_CUSTOM_THEME.accent,
      basePreset:
        prefs.customTheme?.basePreset &&
        CUSTOM_BASE_PRESETS.some((p) => p.id === prefs.customTheme?.basePreset)
          ? prefs.customTheme.basePreset
          : DEFAULT_CUSTOM_THEME.basePreset
    };

    const inicial = normalizarTema(prefs.theme ?? null);
    const sbLogo = normalizarLogoId(prefs.sidebarLogoId);

    setCustomThemeState(customCargado);
    setThemeState(inicial);
    setSidebarLogoIdState(sbLogo);
    aplicarTemaEnDom(inicial, customCargado);

    // Sincronizar claves anti-FOUC solo para el usuario actual en recargas
    window.localStorage.setItem(THEME_STORAGE_KEY, inicial);
    window.localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(customCargado));
  }, [userId]);

  const persistirPrefsUsuario = useCallback(
    (patch: StoredUserVisualPrefs) => {
      if (typeof window === "undefined" || !userId) return;
      const key = `${USER_PREFS_PREFIX}${userId}`;
      let actual: StoredUserVisualPrefs = {};
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) actual = JSON.parse(raw) as StoredUserVisualPrefs;
      } catch {
        actual = {};
      }
      const next: StoredUserVisualPrefs = { ...actual, ...patch };
      window.localStorage.setItem(key, JSON.stringify(next));
      if (next.theme) {
        window.localStorage.setItem(THEME_STORAGE_KEY, next.theme);
      }
      if (next.customTheme) {
        window.localStorage.setItem(
          CUSTOM_THEME_KEY,
          JSON.stringify(next.customTheme)
        );
      }
    },
    [userId]
  );

  const ejecutarConWipeCircular = useCallback(
    (origin: unknown, fn: () => void) => {
      if (typeof document === "undefined" || typeof window === "undefined") {
        fn();
        return;
      }
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => void;
      };
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (typeof doc.startViewTransition !== "function" || reduceMotion) {
        fn();
        return;
      }
      let x = window.innerWidth / 2;
      let y = window.innerHeight / 2;
      if (typeof origin === "object" && origin !== null) {
        const o = origin as {
          clientX?: number;
          clientY?: number;
          x?: number;
          y?: number;
        };
        if (typeof o.clientX === "number" && typeof o.clientY === "number") {
          x = o.clientX;
          y = o.clientY;
        } else if (typeof o.x === "number" && typeof o.y === "number") {
          x = o.x;
          y = o.y;
        }
      }
      document.documentElement.style.setProperty("--theme-wipe-x", `${x}px`);
      document.documentElement.style.setProperty("--theme-wipe-y", `${y}px`);
      doc.startViewTransition(() => {
        flushSync(() => {
          fn();
        });
      });
    },
    []
  );

  const setTheme = useCallback(
    (next: AppTheme, origin?: unknown) => {
      if (next === theme) return;
      ejecutarConWipeCircular(origin, () => {
        setThemeState(next);
        aplicarTemaEnDom(next, customTheme);
        persistirPrefsUsuario({
          theme: next,
          ...(!esTemaOscuro(next, customTheme) ? { lastLightTheme: next } : {})
        });
        if (
          typeof window !== "undefined" &&
          !esTemaOscuro(next, customTheme)
        ) {
          window.localStorage.setItem(LAST_LIGHT_THEME_KEY, next);
        }
      });
    },
    [theme, customTheme, ejecutarConWipeCircular, persistirPrefsUsuario]
  );

  const setCustomTheme = useCallback(
    (next: CustomThemeConfig, origin?: unknown) => {
      ejecutarConWipeCircular(origin, () => {
        setCustomThemeState(next);
        setThemeState("personalizado");
        aplicarTemaEnDom("personalizado", next);
        persistirPrefsUsuario({
          theme: "personalizado",
          customTheme: next
        });
      });
    },
    [ejecutarConWipeCircular, persistirPrefsUsuario]
  );

  const setLoginLogoId = useCallback((next: BrandLogoOptionId) => {
    setLoginLogoIdState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LOGIN_LOGO_STORAGE_KEY, next);
    }
  }, []);

  const setSidebarLogoId = useCallback(
    (next: BrandLogoOptionId) => {
      setSidebarLogoIdState(next);
      persistirPrefsUsuario({ sidebarLogoId: next });
    },
    [persistirPrefsUsuario]
  );

  const setNieveNavidad = useCallback((activo: boolean) => {
    setNieveNavidadState(activo);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(NAVIDAD_SNOW_STORAGE_KEY, activo ? "1" : "0");
    }
  }, []);

  const toggleTheme = useCallback(
    (origin?: unknown) => {
      const paresOscuros: Partial<Record<AppTheme, AppTheme>> = {
        "cumbre-alba": "cumbre-alba-oscuro",
        "gloria-nocturna": "gloria-nocturna-oscuro",
        "aurora-rio": "aurora-rio-oscuro",
        "atardecer-rio": "atardecer-rio-oscuro"
      };
      const paresClaros: Partial<Record<AppTheme, AppTheme>> = {
        "cumbre-alba-oscuro": "cumbre-alba",
        "gloria-nocturna-oscuro": "gloria-nocturna",
        "aurora-rio-oscuro": "aurora-rio",
        "atardecer-rio-oscuro": "atardecer-rio"
      };
      if (esTemaOscuro(theme, customTheme)) {
        if (paresClaros[theme]) {
          setTheme(paresClaros[theme]!, origin);
          return;
        }
        let ultimoClaro: AppTheme = "clasico";
        if (typeof window !== "undefined" && userId) {
          try {
            const raw = window.localStorage.getItem(
              `${USER_PREFS_PREFIX}${userId}`
            );
            if (raw) {
              const p = JSON.parse(raw) as StoredUserVisualPrefs;
              if (
                p.lastLightTheme &&
                !esTemaOscuro(p.lastLightTheme, customTheme)
              ) {
                ultimoClaro = p.lastLightTheme;
              }
            }
          } catch {
            ultimoClaro = "clasico";
          }
        }
        setTheme(ultimoClaro, origin);
      } else {
        setTheme(paresOscuros[theme] ?? "oscuro", origin);
      }
    },
    [theme, customTheme, userId, setTheme]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: esTemaOscuro(theme, customTheme),
      customTheme,
      loginLogoId,
      sidebarLogoId,
      setTheme,
      setCustomTheme,
      setLoginLogoId,
      setSidebarLogoId,
      nieveNavidad,
      setNieveNavidad,
      toggleTheme
    }),
    [
      theme,
      customTheme,
      loginLogoId,
      sidebarLogoId,
      setTheme,
      setCustomTheme,
      setLoginLogoId,
      setSidebarLogoId,
      nieveNavidad,
      setNieveNavidad,
      toggleTheme
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme debe utilizarse dentro de ThemeProvider.");
  }
  return ctx;
}
