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

export type AppTheme =
  | "clasico"
  | "turquesa"
  | "monocromo"
  | "oscuro"
  | "petroleo_noche"
  | "personalizado"
  | "navidad";

export type CustomBasePreset =
  | "marfil"
  | "blanco"
  | "arena"
  | "menta"
  | "oscuro";

export interface CustomThemeConfig {
  accent: string;
  basePreset: CustomBasePreset;
}

export type BrandLogoOptionId =
  | "blanco_isotipo"
  | "circular_petroleo"
  | "circular_turquesa"
  | "circular_byn"
  | "horizontal_color"
  | "horizontal_byn";

export interface BrandLogoOption {
  id: BrandLogoOptionId;
  nombre: string;
  descripcion: string;
  src: string;
  estilo: "isotipo_blanco" | "circular" | "horizontal_claro";
}

export const BRAND_LOGO_OPTIONS: BrandLogoOption[] = [
  {
    id: "blanco_isotipo",
    nombre: "Isotipo Blanco (Clásico)",
    descripcion: "Trazo blanco sobre recuadro con el color de acento del tema.",
    src: "/images/logo-riodevida-blanco.png",
    estilo: "isotipo_blanco"
  },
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
    nombre: "Navidad · Belén",
    inspiracion: "Edición especial con lucecitas y pesebre",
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
const LOGOS_STORAGE_KEY = "sami_brand_logos_v1";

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
    raw === "navidad"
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
  return "blanco_isotipo";
}

function oscurecerHex(hex: string, factor = 0.82): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#004657";
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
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
  if (theme === "oscuro" || theme === "petroleo_noche") return true;
  if (theme === "personalizado" && custom?.basePreset === "oscuro") return true;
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
    const accent = /^#[0-9A-Fa-f]{6}$/.test(custom.accent)
      ? custom.accent
      : DEFAULT_CUSTOM_THEME.accent;
    root.style.setProperty("--sami-bg", base.bg);
    root.style.setProperty("--sami-bg-glass", base.bgGlass);
    root.style.setProperty("--sami-surface-soft", base.surfaceSoft);
    root.style.setProperty("--sami-border", base.border);
    root.style.setProperty("--sami-accent", accent);
    root.style.setProperty("--sami-accent-hover", oscurecerHex(accent, 0.82));
    root.style.setProperty("--sami-accent-soft", hexARgbaSuave(accent, 0.14));
    root.style.setProperty("--sami-accent-text", oscuro ? "#F3F2EE" : accent);
  } else {
    root.style.removeProperty("--sami-bg");
    root.style.removeProperty("--sami-bg-glass");
    root.style.removeProperty("--sami-surface-soft");
    root.style.removeProperty("--sami-border");
    root.style.removeProperty("--sami-accent");
    root.style.removeProperty("--sami-accent-hover");
    root.style.removeProperty("--sami-accent-soft");
    root.style.removeProperty("--sami-accent-text");
  }
}

export interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  customTheme: CustomThemeConfig;
  loginLogoId: BrandLogoOptionId;
  sidebarLogoId: BrandLogoOptionId;
  setTheme: (next: AppTheme) => void;
  setCustomTheme: (next: CustomThemeConfig) => void;
  setLoginLogoId: (next: BrandLogoOptionId) => void;
  setSidebarLogoId: (next: BrandLogoOptionId) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>("clasico");
  const [customTheme, setCustomThemeState] =
    useState<CustomThemeConfig>(DEFAULT_CUSTOM_THEME);
  const [loginLogoId, setLoginLogoIdState] =
    useState<BrandLogoOptionId>("blanco_isotipo");
  const [sidebarLogoId, setSidebarLogoIdState] =
    useState<BrandLogoOptionId>("blanco_isotipo");

  useEffect(() => {
    if (typeof window === "undefined") return;
    let customCargado = DEFAULT_CUSTOM_THEME;
    try {
      const rawCustom = window.localStorage.getItem(CUSTOM_THEME_KEY);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom) as Partial<CustomThemeConfig>;
        customCargado = {
          accent:
            typeof parsed.accent === "string" &&
            /^#[0-9A-Fa-f]{6}$/.test(parsed.accent)
              ? parsed.accent
              : DEFAULT_CUSTOM_THEME.accent,
          basePreset:
            parsed.basePreset &&
            CUSTOM_BASE_PRESETS.some((p) => p.id === parsed.basePreset)
              ? parsed.basePreset
              : DEFAULT_CUSTOM_THEME.basePreset
        };
      }
    } catch {
      customCargado = DEFAULT_CUSTOM_THEME;
    }

    try {
      const rawLogos = window.localStorage.getItem(LOGOS_STORAGE_KEY);
      if (rawLogos) {
        const parsed = JSON.parse(rawLogos) as {
          loginLogoId?: string;
          sidebarLogoId?: string;
        };
        setLoginLogoIdState(normalizarLogoId(parsed.loginLogoId));
        setSidebarLogoIdState(normalizarLogoId(parsed.sidebarLogoId));
      }
    } catch {
      // mantener por defecto
    }

    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const inicial = normalizarTema(saved);
    setCustomThemeState(customCargado);
    setThemeState(inicial);
    aplicarTemaEnDom(inicial, customCargado);
  }, []);

  const setTheme = useCallback(
    (next: AppTheme) => {
      setThemeState(next);
      aplicarTemaEnDom(next, customTheme);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
        if (!esTemaOscuro(next, customTheme)) {
          window.localStorage.setItem(LAST_LIGHT_THEME_KEY, next);
        }
      }
    },
    [customTheme]
  );

  const setCustomTheme = useCallback((next: CustomThemeConfig) => {
    setCustomThemeState(next);
    setThemeState("personalizado");
    aplicarTemaEnDom("personalizado", next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(next));
      window.localStorage.setItem(THEME_STORAGE_KEY, "personalizado");
    }
  }, []);

  const guardarLogos = useCallback(
    (nextLogin: BrandLogoOptionId, nextSidebar: BrandLogoOptionId) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          LOGOS_STORAGE_KEY,
          JSON.stringify({
            loginLogoId: nextLogin,
            sidebarLogoId: nextSidebar
          })
        );
      }
    },
    []
  );

  const setLoginLogoId = useCallback(
    (next: BrandLogoOptionId) => {
      setLoginLogoIdState(next);
      guardarLogos(next, sidebarLogoId);
    },
    [guardarLogos, sidebarLogoId]
  );

  const setSidebarLogoId = useCallback(
    (next: BrandLogoOptionId) => {
      setSidebarLogoIdState(next);
      guardarLogos(loginLogoId, next);
    },
    [guardarLogos, loginLogoId]
  );

  const toggleTheme = useCallback(() => {
    if (esTemaOscuro(theme, customTheme)) {
      const ultimoClaro =
        typeof window !== "undefined"
          ? normalizarTema(window.localStorage.getItem(LAST_LIGHT_THEME_KEY))
          : "clasico";
      setTheme(
        esTemaOscuro(ultimoClaro, customTheme) ? "clasico" : ultimoClaro
      );
    } else {
      setTheme("oscuro");
    }
  }, [theme, customTheme, setTheme]);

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
