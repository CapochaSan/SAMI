"use client";

import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  ExternalLink,
  HelpCircle,
  Home,
  LayoutGrid,
  Library,
  Lock,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScrollText,
  Search,
  Settings,
  Sun,
  Tent,
  UserCog,
  Users,
  UsersRound
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { prefetchRutaSami } from "../../shared/query/biblioteca-optimistic";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import {
  ComponentType,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { SamiFluidLoader } from "../../shared/ui/SamiFluidLoader";
import { RolSistema } from "../../shared/contracts";
import { useTheme } from "../../shared/theme/ThemeProvider";
import { TopbarNotificacionesActions } from "../notificaciones/TopbarNotificacionesActions";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import {
  ChristmasLightsBar,
  NativityEasterEgg
} from "../../shared/ui/ChristmasDecorations";
import { NavidadSnowfall } from "../../shared/ui/NavidadSnowfall";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";
import { SectionTransitionSkeleton } from "../../shared/ui/SectionTransitionSkeleton";
import { PullToRefresh } from "../../components/mobile/PullToRefresh";
import { UnifiedSideMenu } from "../../components/mobile/UnifiedSideMenu";
import { useEdgeSwipeDrawer } from "../../hooks/useEdgeSwipeDrawer";
import { useScrollDirection } from "../../hooks/useScrollDirection";
import { SIDEBAR_GROUPS_META } from "../../shared/hooks/sidebar-state";
import { usePresenceHeartbeat } from "../../shared/hooks/usePresenceHeartbeat";
import { useSidebarState } from "../../shared/hooks/useSidebarState";
import { GlobalSearchModal } from "../busqueda/GlobalSearchModal";
import { DemoTutorialBanner, useDemoMode } from "../demo/DemoModeContext";
import { useAuth } from "./AuthContext";
import { QuickActionsSheet } from "./QuickActionsSheet";

interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  Icon: ComponentType<{ className?: string }>;
  roles: RolSistema[];
}

const PUBLIC_PATHS = new Set(["/", "/login", "/privacidad", "/terminos"]);

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Inicio",
    Icon: LayoutGrid,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/personas",
    label: "Personas",
    Icon: Users,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/familias",
    label: "Familias",
    Icon: Home,
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.PASTOR_ANCIANO]
  },
  {
    href: "/ministerios",
    label: "Ministerios",
    shortLabel: "Minist.",
    Icon: UsersRound,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/celulas",
    label: "Células",
    shortLabel: "Células",
    Icon: BookOpen,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/biblioteca",
    label: "Biblioteca",
    Icon: Library,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/agenda",
    label: "Agenda",
    Icon: CalendarDays,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/reportes",
    label: "Reportes",
    Icon: BarChart3,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO
    ]
  },
  {
    href: "/consejeria",
    label: "Consejería",
    Icon: Lock,
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.PASTOR_ANCIANO]
  },
  {
    href: "/usuarios",
    label: "Usuarios",
    Icon: UserCog,
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA]
  },
  {
    href: "/admin/auditoria",
    label: "Auditoría",
    shortLabel: "Auditoría",
    Icon: ScrollText,
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA]
  },
  {
    href: "/configuracion",
    label: "Configuración",
    shortLabel: "Ajustes",
    Icon: Settings,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/ayuda",
    label: "Ayuda",
    shortLabel: "Ayuda",
    Icon: HelpCircle,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.ADMIN_SISTEMA,
      RolSistema.PASTOR_ANCIANO,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  }
];

function etiquetaRol(rol: RolSistema): string {
  switch (rol) {
    case RolSistema.ADMIN_PASTOR:
      return "Pastor / Admin";
    case RolSistema.ADMIN_SISTEMA:
      return "Admin. Sistema";
    case RolSistema.PASTOR_ANCIANO:
      return "Pastor / Anciano";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}

function configurarFabContextual(pathname: string): {
  label: string;
  ariaLabel: string;
  modo: "menu" | "visitante";
  ocultarEnMobile: boolean;
  ocultarEnDesktop: boolean;
} {
  if (
    pathname === "/agenda" ||
    pathname.startsWith("/agenda/") ||
    pathname === "/ministerios" ||
    pathname.startsWith("/ministerios/") ||
    pathname === "/celulas" ||
    pathname.startsWith("/celulas/") ||
    pathname === "/usuarios" ||
    pathname.startsWith("/usuarios/") ||
    pathname === "/reportes" ||
    pathname.startsWith("/reportes/") ||
    pathname === "/configuracion" ||
    pathname.startsWith("/configuracion/") ||
    pathname === "/ayuda" ||
    pathname.startsWith("/ayuda/") ||
    pathname.startsWith("/admin/auditoria") ||
    pathname === "/consejeria" ||
    pathname.startsWith("/consejeria/") ||
    pathname.startsWith("/personas/")
  ) {
    return {
      label: "Nuevo",
      ariaLabel: "Abrir acciones rápidas",
      modo: "menu",
      ocultarEnMobile: true,
      ocultarEnDesktop: false
    };
  }
  if (pathname === "/personas") {
    return {
      label: "Persona",
      ariaLabel: "Agregar persona",
      modo: "menu",
      ocultarEnMobile: false,
      ocultarEnDesktop: true
    };
  }
  if (pathname === "/familias") {
    return {
      label: "Nuevo",
      ariaLabel: "Abrir acciones rápidas",
      modo: "menu",
      ocultarEnMobile: true,
      ocultarEnDesktop: true
    };
  }
  if (pathname === "/dashboard") {
    return {
      label: "Visitante",
      ariaLabel: "Registrar nuevo visitante",
      modo: "visitante",
      ocultarEnMobile: true,
      ocultarEnDesktop: false
    };
  }
  return {
    label: "Nuevo",
    ariaLabel: "Abrir acciones rápidas",
    modo: "menu",
    ocultarEnMobile: true,
    ocultarEnDesktop: false
  };
}

function tituloSeccionMobile(pathname: string): string {
  if (pathname.startsWith("/personas")) return "Personas";
  if (pathname.startsWith("/familias")) return "Familias";
  if (pathname.startsWith("/ministerios")) return "Ministerios";
  if (pathname.startsWith("/celulas")) return "Células";
  if (pathname.startsWith("/agenda")) return "Agenda";
  if (pathname.startsWith("/reportes")) return "Reportes";
  if (pathname.startsWith("/consejeria")) return "Consejería";
  if (pathname.startsWith("/usuarios")) return "Usuarios";
  if (pathname.startsWith("/admin/auditoria")) return "Auditoría";
  if (pathname.startsWith("/configuracion")) return "Configuración";
  if (pathname.startsWith("/ayuda")) return "Manual de Ayuda";
  return "Inicio";
}

const cacheNotasCompartidasPorUsuario = new Map<string, boolean>();
const cacheAccesoCelulasPorUsuario = new Map<string, boolean>();

interface MobilePillMetrics {
  left: number;
  width: number;
  visible: boolean;
}

export function PersistentAppChrome({ children }: { children: ReactNode }) {
  const { usuario, cargando, logout } = useAuth();
  const { isDemoMode } = useDemoMode();
  const { isDark, toggleTheme } = useTheme();
  const { override: mobileHeaderOverride, pagerModeMobile } = useMobileHeader();
  const queryClient = useQueryClient();
  const pathname = usePathname() || "/";
  const router = useRouter();
  const scrollDir = useScrollDirection({ resetKey: pathname });
  usePresenceHeartbeat(
    "SAMI",
    Boolean(usuario && usuario.estadoVinculacion !== "SIN_IGLESIA")
  );

  const esRutaPublica = PUBLIC_PATHS.has(pathname);
  const esRutaPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const esMiembro = usuario?.rol === RolSistema.MIEMBRO;

  const [tieneNotasCompartidas, setTieneNotasCompartidas] = useState(() =>
    usuario ? (cacheNotasCompartidasPorUsuario.get(usuario.id) ?? false) : false
  );
  const [puedeAccederCelulas, setPuedeAccederCelulas] = useState(() => {
    if (!usuario) return false;
    if (usuario.rol === RolSistema.ADMIN_PASTOR) return true;
    return cacheAccesoCelulasPorUsuario.get(usuario.id) ?? false;
  });
  const [accionesAbiertas, setAccionesAbiertas] = useState(false);
  const [modoAcciones, setModoAcciones] = useState<"menu" | "visitante">(
    "menu"
  );
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [menuMasAbierto, setMenuMasAbierto] = useState(false);
  const [pullRefreshTick, setPullRefreshTick] = useState(0);
  const [switcherAbierto, setSwitcherAbierto] = useState(false);
  const [abriendoSaac, setAbriendoSaac] = useState(false);
  const [saacSsoSheet, setSaacSsoSheet] = useState<{
    url: string;
    conTicket: boolean;
    mensaje?: string;
  } | null>(null);
  const [notifOverlayAbierto, setNotifOverlayAbierto] = useState(false);

  const [splashActive, setSplashActive] = useState(
    () => !esRutaPublica && (cargando || !usuario)
  );
  const splashStartRef = useRef<number>(Date.now());

  useEffect(() => {
    if (esRutaPublica || esRutaPortal) {
      setSplashActive(false);
      return;
    }
    if (cargando || !usuario) {
      setSplashActive(true);
      return;
    }
    if (!splashActive) return;
    const elapsed = Date.now() - splashStartRef.current;
    const remaining = Math.max(0, 460 - elapsed);
    const timer = window.setTimeout(() => {
      setSplashActive(false);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [esRutaPublica, cargando, usuario, splashActive]);

  const abrirSaacConSso = useCallback(async () => {
    const baseUrl = (
      process.env.NEXT_PUBLIC_SAAC_URL || "https://saac-gules.vercel.app"
    ).replace(/\/$/, "");
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isIosStandalone =
      Boolean(nav.standalone) ||
      (window.matchMedia?.("(display-mode: standalone)").matches &&
        /iPad|iPhone|iPod/i.test(nav.userAgent));

    // Abrir la ventana sincrónicamente dentro del click handler (evita Popup Blocker en iOS Safari).
    // No pasar "noopener,noreferrer" como features para que window.open devuelva la referencia al tab.
    let popup: Window | null = null;
    if (!isIosStandalone) {
      popup = window.open("", "_blank");
      if (popup) {
        try {
          popup.opener = null;
        } catch {
          // Cross-origin guard
        }
      }
    }

    setAbriendoSaac(true);
    try {
      const { ticket } = await samiWebApi.generarSsoSaacTicket();
      const ssoUrl = `${baseUrl}/auth/sso?ticket=${encodeURIComponent(ticket)}`;
      if (popup && !popup.closed) {
        try {
          popup.location.replace(ssoUrl);
          return;
        } catch {
          try {
            popup.close();
          } catch {
            // Ignorar
          }
        }
      }
      // Fallback seguro sin pisar SAMI: sheet con enlace directo que preserva el gesto del usuario
      setSaacSsoSheet({ url: ssoUrl, conTicket: true });
    } catch {
      if (popup && !popup.closed) {
        try {
          popup.close();
        } catch {
          // Ignorar
        }
      }
      setSaacSsoSheet({
        url: baseUrl,
        conTicket: false,
        mensaje:
          "No pudimos generar el acceso automático; podés abrir SAAC directamente."
      });
    } finally {
      setAbriendoSaac(false);
    }
  }, []);

  // Estado optimista de navegación para feedback 0ms + skeleton semitransparente
  const [pendingNav, setPendingNav] = useState<{
    href: string;
    label: string;
  } | null>(null);

  // Tooltip flotante sobrio para la sidebar colapsada
  const [sidebarTooltip, setSidebarTooltip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);

  const showSidebarTooltip = useCallback(
    (label: string, el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      setSidebarTooltip({
        label,
        top: rect.top + rect.height / 2,
        left: rect.right + 10
      });
    },
    []
  );

  const hideSidebarTooltip = useCallback(() => {
    setSidebarTooltip(null);
  }, []);

  // Indicador deslizante móvil (5 ítems: Inicio, Ministerios, Agenda, Células, Más)
  const mobileNavRef = useRef<HTMLDivElement | null>(null);
  const mobileItemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [mobilePill, setMobilePill] = useState<MobilePillMetrics>({
    left: 0,
    width: 0,
    visible: false
  });
  const [mobilePillAnimated, setMobilePillAnimated] = useState(false);

  useEffect(() => {
    setPendingNav(null);
    setMenuMasAbierto(false);
    setSwitcherAbierto(false);
  }, [pathname]);

  useEffect(() => {
    if (!pendingNav) return;
    const timer = window.setTimeout(() => {
      setPendingNav(null);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [pendingNav]);

  // Atajo global Ctrl+K / Cmd+K (deshabilitado en Portal de Miembros y rutas públicas)
  useEffect(() => {
    if (esRutaPublica || esRutaPortal || esMiembro) return;
    function manejarAtajoGlobal(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscadorAbierto((prev) => !prev);
      }
    }

    document.addEventListener("keydown", manejarAtajoGlobal);
    return () => document.removeEventListener("keydown", manejarAtajoGlobal);
  }, [esRutaPublica, esRutaPortal, esMiembro]);

  useEffect(() => {
    if (!esRutaPublica && !esRutaPortal && !cargando && !usuario) {
      router.replace("/login");
    } else if (!esRutaPublica && !esRutaPortal && !cargando && esMiembro) {
      router.replace("/portal");
    }
  }, [esRutaPublica, esRutaPortal, cargando, usuario, esMiembro, router]);

  useEffect(() => {
    if (
      esRutaPublica ||
      esRutaPortal ||
      !usuario ||
      esMiembro ||
      usuario.estadoVinculacion === "SOLO_CAMPAMENTO" ||
      usuario.esAncianoOPastor ||
      isDemoMode
    ) {
      return;
    }

    if (cacheNotasCompartidasPorUsuario.has(usuario.id)) {
      setTieneNotasCompartidas(
        cacheNotasCompartidasPorUsuario.get(usuario.id) ?? false
      );
      return;
    }

    let activo = true;
    async function verificarNotasCompartidas() {
      try {
        const res = await samiWebApi.listarMisNotasConfidenciales();
        const tiene =
          res.compartidasConmigo.length > 0 ||
          (res.reglasRecibidas?.some((r) => r.activa) ?? false);
        if (usuario) {
          cacheNotasCompartidasPorUsuario.set(usuario.id, tiene);
        }
        if (activo) {
          setTieneNotasCompartidas(tiene);
        }
      } catch {
        if (activo) setTieneNotasCompartidas(false);
      }
    }

    void verificarNotasCompartidas();
    return () => {
      activo = false;
    };
  }, [esRutaPublica, esRutaPortal, usuario, esMiembro, isDemoMode]);

  useEffect(() => {
    if (
      esRutaPublica ||
      esRutaPortal ||
      !usuario ||
      esMiembro ||
      usuario.estadoVinculacion === "SOLO_CAMPAMENTO" ||
      isDemoMode
    ) {
      return;
    }
    if (usuario.rol === RolSistema.ADMIN_PASTOR) {
      setPuedeAccederCelulas(true);
      return;
    }
    if (cacheAccesoCelulasPorUsuario.has(usuario.id)) {
      setPuedeAccederCelulas(
        cacheAccesoCelulasPorUsuario.get(usuario.id) ?? false
      );
      return;
    }
    let activo = true;
    async function verificarAccesoCelulas() {
      try {
        const alcance = await samiWebApi.obtenerMiAlcance();
        const puede = Boolean(alcance.puedeAccederCelulas);
        if (usuario) {
          cacheAccesoCelulasPorUsuario.set(usuario.id, puede);
        }
        if (activo) {
          setPuedeAccederCelulas(puede);
        }
      } catch {
        if (activo) setPuedeAccederCelulas(false);
      }
    }
    void verificarAccesoCelulas();
    return () => {
      activo = false;
    };
  }, [esRutaPublica, usuario, isDemoMode]);

  const itemsVisibles = useMemo(() => {
    if (!usuario) return [];
    const puedeVerConsejeria =
      Boolean(usuario.esAncianoOPastor) || tieneNotasCompartidas;

    return NAV_ITEMS.filter((item) => {
      if (isDemoMode) {
        return (
          item.href === "/dashboard" ||
          item.href === "/personas" ||
          item.href === "/ministerios" ||
          item.href === "/celulas" ||
          item.href === "/agenda" ||
          item.href === "/reportes" ||
          item.href === "/configuracion" ||
          item.href === "/ayuda"
        );
      }
      if (item.href === "/consejeria") {
        return puedeVerConsejeria;
      }
      if (item.href === "/celulas") {
        return (
          usuario.rol === RolSistema.ADMIN_PASTOR ||
          usuario.rol === RolSistema.PASTOR_ANCIANO ||
          usuario.rol === RolSistema.ADMIN_SISTEMA ||
          puedeAccederCelulas
        );
      }
      if (item.href === "/reportes") {
        return (
          usuario.rol === RolSistema.ADMIN_PASTOR ||
          usuario.rol === RolSistema.PASTOR_ANCIANO ||
          usuario.rol === RolSistema.LIDER_MINISTERIO ||
          puedeAccederCelulas
        );
      }
      return item.roles.includes(usuario.rol);
    });
  }, [usuario, isDemoMode, tieneNotasCompartidas, puedeAccederCelulas]);

  // 4 accesos directos en barra inferior + botón "Más" (5 en total)
  const itemsBottomDirectos = useMemo(() => {
    const orden =
      usuario?.rol === RolSistema.ADMIN_PASTOR || puedeAccederCelulas || isDemoMode
        ? ["/dashboard", "/ministerios", "/agenda", "/celulas"]
        : ["/dashboard", "/ministerios", "/agenda", "/personas"];
    return orden
      .map((href) => itemsVisibles.find((i) => i.href === href))
      .filter((i): i is NavItem => Boolean(i));
  }, [itemsVisibles, usuario, puedeAccederCelulas, isDemoMode]);

  // Secciones que viven dentro del menú "Más" en móvil
  const itemsMenuMas = useMemo(() => {
    const directosSet = new Set(itemsBottomDirectos.map((i) => i.href));
    return itemsVisibles.filter((i) => !directosSet.has(i.href));
  }, [itemsVisibles, itemsBottomDirectos]);

  // Prefetch suave en segundo plano
  useEffect(() => {
    if (
      esRutaPublica ||
      !usuario ||
      usuario.estadoVinculacion === "SOLO_CAMPAMENTO" ||
      itemsVisibles.length === 0
    )
      return;
    const timer = window.setTimeout(() => {
      for (const item of itemsVisibles) {
        if (item.href !== pathname) {
          router.prefetch(item.href);
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [esRutaPublica, usuario, itemsVisibles, pathname, router]);

  const rutaVisualActiva = pendingNav?.href ?? pathname;

  const activeNavHref = useMemo(() => {
    const match = itemsVisibles.find(
      (item) =>
        rutaVisualActiva === item.href ||
        rutaVisualActiva.startsWith(`${item.href}/`)
    );
    return match?.href ?? null;
  }, [itemsVisibles, rutaVisualActiva]);

  const {
    collapsed: sidebarCollapsed,
    groups: sidebarGroups,
    toggleCollapsed: toggleSidebarCollapsed,
    toggleGroup: toggleSidebarGroup
  } = useSidebarState(activeNavHref);

  useEffect(() => {
    if (!sidebarCollapsed) {
      setSidebarTooltip(null);
    }
  }, [sidebarCollapsed]);

  const categoriasSidebar = useMemo(() => {
    const byHref = new Map(itemsVisibles.map((item) => [item.href, item]));
    return SIDEBAR_GROUPS_META.map((group) => ({
      ...group,
      items: group.hrefs
        .map((href) => byHref.get(href))
        .filter((item): item is NavItem => Boolean(item))
    })).filter((group) => group.items.length > 0);
  }, [itemsVisibles]);

  const activeBottomKey = useMemo(() => {
    if (menuMasAbierto) return "__mas__";
    const match = itemsBottomDirectos.find(
      (item) =>
        rutaVisualActiva === item.href ||
        rutaVisualActiva.startsWith(`${item.href}/`)
    );
    if (match) return match.href;
    // Si está en Personas, Familias, Reportes, Consejería, Usuarios o Configuración -> resaltar "Más"
    return "__mas__";
  }, [itemsBottomDirectos, rutaVisualActiva, menuMasAbierto]);

  const actualizarIndicadorMobile = useCallback((targetKey: string | null) => {
    if (!targetKey) {
      setMobilePill((prev) =>
        prev.visible ? { ...prev, visible: false } : prev
      );
      return;
    }
    const el = mobileItemRefs.current[targetKey];
    if (!el) return;
    const nextLeft = el.offsetLeft;
    const nextWidth = el.offsetWidth;
    setMobilePill((prev) => {
      if (
        prev.visible &&
        prev.left === nextLeft &&
        prev.width === nextWidth
      ) {
        return prev;
      }
      return { left: nextLeft, width: nextWidth, visible: true };
    });
  }, []);

  useEffect(() => {
    if (esRutaPublica || !usuario) return;
    actualizarIndicadorMobile(activeBottomKey);

    const frame = window.requestAnimationFrame(() => {
      setMobilePillAnimated(true);
    });

    const onResize = () => {
      actualizarIndicadorMobile(activeBottomKey);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, [
    esRutaPublica,
    usuario,
    activeBottomKey,
    itemsVisibles.length,
    actualizarIndicadorMobile
  ]);

  const manejarClickNavegacion = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: NavItem
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    setMenuMasAbierto(false);
    setSidebarTooltip(null);
    if (pathname === item.href) {
      return;
    }
    setPendingNav({ href: item.href, label: item.label });
    const esDirectoMobile = itemsBottomDirectos.some(
      (directo) => directo.href === item.href
    );
    actualizarIndicadorMobile(esDirectoMobile ? item.href : "__mas__");
  };

  const handlePullRefresh = useCallback(async () => {
    router.refresh();
    setPullRefreshTick((prev) => prev + 1);
    await new Promise((resolve) => window.setTimeout(resolve, 400));
  }, [router]);

  const anyBlockingOverlay =
    accionesAbiertas ||
    buscadorAbierto ||
    switcherAbierto ||
    notifOverlayAbierto ||
    Boolean(saacSsoSheet);

  const edgeDrawer = useEdgeSwipeDrawer({
    isOpen: menuMasAbierto,
    onOpen: () => setMenuMasAbierto(true),
    onClose: () => setMenuMasAbierto(false),
    disabled: anyBlockingOverlay || esRutaPublica || !usuario
  });

  if (esRutaPublica || esRutaPortal) {
    return <>{children}</>;
  }

  if (cargando || !usuario || esMiembro) {
    return <SamiFluidLoader visible={true} />;
  }

  if (usuario.estadoVinculacion === "SOLO_CAMPAMENTO") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-10 text-[var(--foreground)]">
        <div className="w-full max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-7 text-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="mx-auto mb-5 flex justify-center">
            <BrandLogo variant="sidebar" />
          </div>
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#E9F2EC] text-[#2D6A4F] dark:bg-[#1A2F24] dark:text-[#74A57F]">
            <Tent className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="text-[22px] font-semibold leading-snug tracking-[-0.02em] text-[#1C1B18] dark:text-[#F3F2EE]">
            Tu cuenta está habilitada para Campamentos (SAAC)
          </h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#6E6B63] dark:text-[#9E9B93]">
            Esta cuenta pertenece al equipo operativo de campamentos y no tiene
            acceso a los módulos congregacionales de SAMI.
          </p>
          <p className="mt-2 text-[13px] text-[#6E6B63] dark:text-[#9E9B93]">
            Sesión iniciada como{" "}
            <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              {usuario.email}
            </span>
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void abrirSaacConSso()}
              disabled={abriendoSaac}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-5 text-[15px] font-semibold text-white transition hover:bg-[#23543E] disabled:opacity-60"
            >
              <Tent className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {abriendoSaac
                  ? "Preparando acceso..."
                  : "Abrir SAAC (Campamentos)"}
              </span>
              <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                router.replace("/login");
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-transparent px-5 text-[15px] font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:text-[#F3F2EE] dark:hover:bg-[#262927]"
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>

        <BottomSheet
          open={Boolean(saacSsoSheet)}
          title="Listo para abrir SAAC"
          subtitle={
            saacSsoSheet?.conTicket
              ? "Tu acceso compartido está preparado"
              : "Enlace externo a SAAC (Campamentos)"
          }
          onClose={() => setSaacSsoSheet(null)}
        >
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-[var(--text-muted)]">
              {saacSsoSheet?.mensaje ??
                "Tocá el botón para abrir SAAC en una pestaña externa o en la app instalada."}
            </p>
            <div className="flex flex-col gap-2">
              {saacSsoSheet ? (
                <a
                  href={saacSsoSheet.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSaacSsoSheet(null)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-4 text-sm font-semibold text-white transition hover:bg-[#23543E]"
                >
                  <Tent className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Abrir SAAC en ventana externa</span>
                  <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => setSaacSsoSheet(null)}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </BottomSheet>
      </div>
    );
  }


  const esInicio = pathname === "/dashboard";
  const fabConfig = configurarFabContextual(pathname);
  const sidebarStatusBadge = {
    label: isDemoMode ? "DEMO" : "ACTIVO",
    tone: isDemoMode ? ("demo" as const) : ("active" as const),
    tooltip: isDemoMode
      ? "Explorás datos de ejemplo sin modificar información real."
      : "Sesión activa y protegida para tu equipo."
  };
  const nombreUsuarioCorto = usuario.email.split("@")[0] ?? usuario.email;
  const rolUsuarioEtiqueta = etiquetaRol(usuario.rol);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)] lg:flex-row">
      <ChristmasLightsBar />
      <NavidadSnowfall />

      {/* Sidebar Izquierdo Desktop/Laptop colapsable con categorías desplegables */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col justify-between overflow-hidden border-r border-[#E6E3DC] bg-[#F7F5F0] py-3 transition-[width] duration-200 ease-out print:hidden dark:border-[#2B2E2C] dark:bg-[#141514] lg:flex ${
          sidebarCollapsed ? "w-[68px] px-2" : "w-60 px-3"
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Cabecera compacta + toggle colapsar/expandir */}
          <div
            className={`shrink-0 pb-3 pt-0.5 ${
              sidebarCollapsed
                ? "flex flex-col items-center gap-2"
                : "flex items-center justify-between gap-2 px-1"
            }`}
          >
            <BrandLogo
              variant="sidebar"
              collapsed={sidebarCollapsed}
              statusBadge={sidebarStatusBadge}
            />
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-expanded={!sidebarCollapsed}
              aria-label={
                sidebarCollapsed
                  ? "Expandir menú lateral"
                  : "Contraer menú lateral"
              }
              title={
                sidebarCollapsed
                  ? "Expandir menú lateral"
                  : "Contraer menú lateral"
              }
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6E6B63] transition hover:bg-[#EFECE6] hover:text-[#1C1B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Navegación por categorías */}
          <nav
            aria-label="Navegación principal"
            onScroll={hideSidebarTooltip}
            className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-0.5"
          >
            {categoriasSidebar.map((group, groupIdx) => {
              const abierta = sidebarGroups[group.id];
              return (
                <div
                  key={group.id}
                  className={groupIdx > 0 ? (sidebarCollapsed ? "mt-1" : "mt-2.5") : ""}
                >
                  {sidebarCollapsed ? (
                    groupIdx > 0 ? (
                      <div
                        aria-hidden="true"
                        className="mx-2.5 my-2 border-t border-[#E6E3DC] dark:border-[#2B2E2C]"
                      />
                    ) : null
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSidebarGroup(group.id)}
                      aria-expanded={abierta}
                      className="mb-1 flex w-full items-center justify-between rounded-md px-2.5 py-1 text-left text-[11px] font-semibold uppercase tracking-wider text-[#78746C] transition hover:text-[#1C1B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
                    >
                      <span className="truncate">{group.label}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                          abierta ? "rotate-0" : "-rotate-90"
                        }`}
                      />
                    </button>
                  )}

                  {sidebarCollapsed || abierta ? (
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const activo = activeNavHref === item.href;
                        const IconComp = item.Icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            prefetch={true}
                            aria-label={sidebarCollapsed ? item.label : undefined}
                            title={sidebarCollapsed ? item.label : undefined}
                            onClick={(e) => manejarClickNavegacion(e, item)}
                            onMouseEnter={(e) => {
                              prefetchRutaSami(queryClient, item.href);
                              if (sidebarCollapsed) {
                                showSidebarTooltip(item.label, e.currentTarget);
                              }
                            }}
                            onMouseLeave={
                              sidebarCollapsed ? hideSidebarTooltip : undefined
                            }
                            onFocus={(e) => {
                              prefetchRutaSami(queryClient, item.href);
                              if (sidebarCollapsed) {
                                showSidebarTooltip(item.label, e.currentTarget);
                              }
                            }}
                            onBlur={
                              sidebarCollapsed ? hideSidebarTooltip : undefined
                            }
                            className={
                              sidebarCollapsed
                                ? `mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] ${
                                    activo
                                      ? "bg-[#005A70] text-white shadow-[0_2px_8px_rgba(0,90,112,0.18)]"
                                      : "text-[#57534E] hover:bg-[#EFECE6]/90 hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
                                  }`
                                : `flex min-h-[36px] items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[14px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] [@media(min-height:821px)]:min-h-[40px] [@media(min-height:821px)]:py-2 ${
                                    activo
                                      ? "bg-[#005A70] font-semibold text-white shadow-[0_2px_8px_rgba(0,90,112,0.18)]"
                                      : "font-medium text-[#57534E] hover:bg-[#EFECE6]/80 hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D]/80 dark:hover:text-[#F3F2EE]"
                                  }`
                            }
                          >
                            <IconComp
                              className={`h-[18px] w-[18px] shrink-0 transition-colors duration-200 ${
                                activo ? "text-white" : "opacity-80"
                              }`}
                            />
                            {!sidebarCollapsed ? (
                              <span className="truncate">{item.label}</span>
                            ) : null}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Pie compacto: sin tarjeta pesada de estado */}
        <div className="shrink-0 space-y-2 pt-3">
          {!sidebarCollapsed ? <NativityEasterEgg compact /> : null}

          <div className="border-t border-[#E6E3DC] pt-2.5 dark:border-[#2B2E2C]">
            <button
              type="button"
              disabled={abriendoSaac}
              aria-label="Abrir SAAC (Campamentos)"
              title="Abrir SAAC (Campamentos)"
              onClick={() => void abrirSaacConSso()}
              onMouseEnter={
                sidebarCollapsed
                  ? (e) =>
                      showSidebarTooltip(
                        "Abrir SAAC (Campamentos)",
                        e.currentTarget
                      )
                  : undefined
              }
              onMouseLeave={sidebarCollapsed ? hideSidebarTooltip : undefined}
              onFocus={
                sidebarCollapsed
                  ? (e) =>
                      showSidebarTooltip(
                        "Abrir SAAC (Campamentos)",
                        e.currentTarget
                      )
                  : undefined
              }
              onBlur={sidebarCollapsed ? hideSidebarTooltip : undefined}
              className={
                sidebarCollapsed
                  ? "mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#D5E2D9] bg-[#F2F6F3] text-[#1F5E4B] transition hover:bg-[#E7EFE9] disabled:opacity-60 dark:border-[#2A4035] dark:bg-[#17261F] dark:text-[#67C6D4] dark:hover:bg-[#1F3229]"
                  : "flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#D5E2D9] bg-[#F2F6F3] px-3 py-2 text-[12.5px] font-semibold text-[#1F5E4B] transition hover:bg-[#E7EFE9] disabled:opacity-60 dark:border-[#2A4035] dark:bg-[#17261F] dark:text-[#67C6D4] dark:hover:bg-[#1F3229]"
              }
            >
              {sidebarCollapsed ? (
                <Tent className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <Tent className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">Abrir SAAC</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>
          </div>

          <div
            className={`border-t border-[#E6E3DC] pt-2.5 dark:border-[#2B2E2C] ${
              sidebarCollapsed
                ? "flex flex-col items-center gap-1.5"
                : "flex items-center justify-between gap-1.5"
            }`}
          >
            <Link
              href="/configuracion?section=cuenta"
              title={`${nombreUsuarioCorto} · ${rolUsuarioEtiqueta}`}
              onMouseEnter={
                sidebarCollapsed
                  ? (e) =>
                      showSidebarTooltip(
                        `${nombreUsuarioCorto} · ${rolUsuarioEtiqueta}`,
                        e.currentTarget
                      )
                  : undefined
              }
              onMouseLeave={sidebarCollapsed ? hideSidebarTooltip : undefined}
              onFocus={
                sidebarCollapsed
                  ? (e) =>
                      showSidebarTooltip(
                        `${nombreUsuarioCorto} · ${rolUsuarioEtiqueta}`,
                        e.currentTarget
                      )
                  : undefined
              }
              onBlur={sidebarCollapsed ? hideSidebarTooltip : undefined}
              className={
                sidebarCollapsed
                  ? "flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-[#EFECE6] dark:hover:bg-[#1C1E1D]"
                  : "flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl p-1 transition hover:bg-[#EFECE6] dark:hover:bg-[#1C1E1D]"
              }
            >
              <UserAvatar usuario={usuario} size="sm" />
              {!sidebarCollapsed ? (
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {nombreUsuarioCorto}
                  </p>
                  <p className="truncate text-[11px] text-[#78746C] dark:text-[#9E9B93]">
                    {rolUsuarioEtiqueta}
                  </p>
                </div>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={() => logout()}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              onMouseEnter={
                sidebarCollapsed
                  ? (e) => showSidebarTooltip("Cerrar sesión", e.currentTarget)
                  : undefined
              }
              onMouseLeave={sidebarCollapsed ? hideSidebarTooltip : undefined}
              onFocus={
                sidebarCollapsed
                  ? (e) => showSidebarTooltip("Cerrar sesión", e.currentTarget)
                  : undefined
              }
              onBlur={sidebarCollapsed ? hideSidebarTooltip : undefined}
              className={
                sidebarCollapsed
                  ? "inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6E6B63] transition hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
                  : "inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[#6E6B63] transition hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
              }
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {!sidebarCollapsed ? <span>Salir</span> : null}
            </button>
          </div>
        </div>
      </aside>

      {/* Tooltip flotante sobrio para sidebar colapsada (evita recortes por overflow) */}
      {sidebarCollapsed && sidebarTooltip ? (
        <div
          role="tooltip"
          style={{ top: sidebarTooltip.top, left: sidebarTooltip.left }}
          className="pointer-events-none fixed z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-[#2B2E2C]/20 bg-[#1C1B18] px-2.5 py-1.5 text-xs font-medium text-white shadow-sm dark:border-[#3A3E3B] dark:bg-[#242725] lg:block"
        >
          {sidebarTooltip.label}
        </div>
      ) : null}

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Topbar contextual: absorbe safe-area-inset-top en iOS y nunca se mezcla con Dynamic Island */}
        <header className="ios-header-safe flex flex-col justify-end border-b border-[var(--border)] px-3.5 print:hidden lg:top-0 lg:z-20 lg:h-[56px] lg:min-h-[56px] lg:flex-row lg:items-center lg:justify-between lg:gap-2 lg:px-7 lg:pt-0">
          <div className="flex h-[56px] w-full items-center justify-between gap-2 lg:h-auto">
          <div className="flex min-w-0 items-center gap-2">
            {/* Encabezado contextual móvil (< 1024px) */}
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              {mobileHeaderOverride ? (
                <>
                  {mobileHeaderOverride.backHref ? (
                    <Link
                      href={mobileHeaderOverride.backHref}
                      aria-label="Volver"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-soft)] text-[var(--text)]"
                    >
                      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  ) : null}
                  {mobileHeaderOverride.logoUrl ? (
                    <img
                      src={mobileHeaderOverride.logoUrl}
                      alt={`Logo de ${mobileHeaderOverride.title}`}
                      className="h-8 w-8 shrink-0 rounded-lg border border-[var(--border)] bg-white object-cover"
                    />
                  ) : mobileHeaderOverride.colorAcento ? (
                    <span
                      aria-hidden="true"
                      style={{
                        backgroundColor: mobileHeaderOverride.colorAcento
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    >
                      {mobileHeaderOverride.title
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0] ?? "")
                        .join("")
                        .toUpperCase()}
                    </span>
                  ) : null}
                  {mobileHeaderOverride.switcherItems &&
                  mobileHeaderOverride.switcherItems.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setSwitcherAbierto(true)}
                      aria-label="Cambiar de ministerio"
                      className="flex min-w-0 items-center gap-1 rounded-lg py-1 pr-1 text-left transition hover:bg-[var(--surface-soft)]"
                    >
                      <span className="truncate text-[16px] font-semibold tracking-tight text-[var(--text)]">
                        {mobileHeaderOverride.title}
                      </span>
                      <ChevronsUpDown
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[17px] font-semibold tracking-tight text-[var(--text)]">
                        {mobileHeaderOverride.title}
                      </span>
                      {mobileHeaderOverride.badgeCount !== undefined &&
                      mobileHeaderOverride.badgeCount !== null ? (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                          {mobileHeaderOverride.badgeCount}
                        </span>
                      ) : null}
                    </div>
                  )}
                </>
              ) : esInicio ? (
                <BrandLogo variant="sidebar" />
              ) : (
                <span className="truncate text-[17px] font-semibold tracking-tight text-[var(--text)]">
                  {tituloSeccionMobile(pathname)}
                </span>
              )}
            </div>

            {/* Encabezado desktop (>= 1024px) */}
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span
                title="Iglesia Río de Vida · Río II"
                className="inline-flex h-9 max-w-[190px] items-center truncate rounded-xl border border-[#E6E3DC] bg-white px-3 text-[13px] font-semibold text-[#1C1B18] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] xl:max-w-none xl:px-3.5 xl:text-[13.5px]"
              >
                <span className="truncate">Iglesia Río de Vida · Río II</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  setModoAcciones("visitante");
                  setAccionesAbiertas(true);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#005A70] px-3 text-[13px] font-semibold text-white transition hover:bg-[#004657] xl:px-3.5 xl:text-[13.5px]"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Nuevo Visitante</span>
              </button>

              <span className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E6F2F4] px-2.5 text-[12px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                <span>{isDemoMode ? "Demo" : "Online"}</span>
              </span>
            </div>
          </div>

          {/* Derecha: Buscador (acceso rápido a Personas/Ministerios) + PWA + Tema */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setBuscadorAbierto(true)}
              aria-label="Buscar personas o ministerios"
              className="inline-flex h-9 shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-2.5 text-[13.5px] text-[#6E6B63] transition hover:border-[#005A70]/40 hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] sm:w-44 sm:px-3 xl:w-52"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="hidden truncate sm:inline">Buscar...</span>
              </span>
              <kbd className="hidden rounded-md border border-[#E6E3DC] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93] sm:inline-block">
                Ctrl K
              </kbd>
            </button>

            <TopbarNotificacionesActions
              onOverlayChange={setNotifOverlayAbierto}
            />

            <InstallPwaBanner compact />

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-[13px] font-medium text-[#57534E] transition hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725] lg:inline-flex"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isDark ? "Claro" : "Oscuro"}</span>
            </button>
          </div>
          </div>
        </header>

        {/* Contenido principal con espacio inferior seguro y soporte de viewport-lock para SwipeableTabPager */}
        <main
          className={`min-w-0 flex-1 overflow-x-clip print:p-0 print:pb-0 lg:px-6 lg:py-6 lg:pb-20 xl:px-8 ${
            pagerModeMobile
              ? "max-md:overflow-hidden max-md:p-0 max-md:pb-0 md:px-6 md:pt-4 md:pb-[calc(88px+env(safe-area-inset-bottom))]"
              : "px-4 pt-3 pb-[calc(112px+env(safe-area-inset-bottom))] md:px-6"
          }`}
        >
          <div className="relative mx-auto w-full min-w-0 max-w-[1200px] print:max-w-none md:min-h-[60vh]">
            <div className={`print:hidden ${pagerModeMobile ? "max-md:hidden" : ""}`}>
              <DemoTutorialBanner />
            </div>

            <PullToRefresh
              onRefresh={handlePullRefresh}
              disabled={menuMasAbierto || anyBlockingOverlay}
            >
              <div
                key={`${pathname}-${pullRefreshTick}`}
                className={
                  pendingNav
                    ? "pointer-events-none select-none opacity-35 transition-opacity duration-150"
                    : "sami-route-enter"
                }
              >
                {children}
              </div>
            </PullToRefresh>

            {pendingNav && (
              <SectionTransitionSkeleton
                targetHref={pendingNav.href}
                sectionLabel={pendingNav.label}
              />
            )}
          </div>
        </main>
      </div>

      {/* FAB flotante contextual: oculto en vistas de lectura/duplicadas y auto-ocultable al scrollear hacia abajo */}
      {!(
        (pathname === "/consejeria" || pathname.startsWith("/consejeria/")) &&
        !usuario?.esAncianoOPastor
      ) ? (
        <button
          type="button"
          onClick={() => {
            setModoAcciones(fabConfig.modo);
            setAccionesAbiertas(true);
          }}
          aria-label={fabConfig.ariaLabel}
          className={`fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-30 min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-[#005A70] px-4 text-sm font-semibold text-white shadow-sm transition-all duration-200 active:scale-[0.98] [@media(hover:hover)]:hover:bg-[#004657] print:hidden lg:bottom-6 lg:right-6 lg:h-12 ${
            fabConfig.ocultarEnDesktop
              ? fabConfig.ocultarEnMobile || mobileHeaderOverride?.ocultarFabMobile
                ? "hidden"
                : "inline-flex md:hidden"
              : fabConfig.ocultarEnMobile || mobileHeaderOverride?.ocultarFabMobile
                ? "hidden lg:inline-flex"
                : "inline-flex"
          } ${
            scrollDir === "down" ||
            accionesAbiertas ||
            buscadorAbierto ||
            menuMasAbierto ||
            switcherAbierto
              ? "max-lg:pointer-events-none max-lg:translate-y-24 max-lg:opacity-0"
              : "max-lg:translate-y-0 max-lg:opacity-100"
          }`}
        >
          <Plus className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{fabConfig.label}</span>
        </button>
      ) : null}

      {/* Bottom Tab Bar móvil (< 1024px) anclada edge-to-edge para cero fuga de contenido */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)] print:hidden lg:hidden"
      >
        <div
          ref={mobileNavRef}
          className="relative flex items-center justify-between gap-0.5"
        >
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${mobilePill.left}px, 0, 0)`,
            width: `${mobilePill.width}px`,
            opacity: mobilePill.visible ? 1 : 0
          }}
          className={`pointer-events-none absolute bottom-0 left-0 top-0 z-0 rounded-xl bg-[#005A70] ${
            mobilePillAnimated
              ? "transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              : ""
          }`}
        />

        {itemsBottomDirectos.map((item) => {
          const activo = activeBottomKey === item.href;
          const IconComp = item.Icon;
          return (
            <Link
              key={item.href}
              ref={(node) => {
                mobileItemRefs.current[item.href] = node;
              }}
              href={item.href}
              prefetch={true}
              onClick={(e) => manejarClickNavegacion(e, item)}
              className={`relative z-10 flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] ${
                activo
                  ? "text-white"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-soft)]/70"
              }`}
            >
              <IconComp className="h-[18px] w-[18px] shrink-0" />
              <span className="mt-0.5 max-w-full truncate">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}

        {/* 5ta pestaña: "Más" */}
        <button
          type="button"
          ref={(node) => {
            mobileItemRefs.current["__mas__"] = node;
          }}
          onClick={() => {
            setMenuMasAbierto(true);
            actualizarIndicadorMobile("__mas__");
          }}
          aria-expanded={menuMasAbierto}
          className={`relative z-10 flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors duration-200 ${
            activeBottomKey === "__mas__"
              ? "text-white"
              : "text-[var(--text-muted)] hover:bg-[var(--surface-soft)]/70"
          }`}
        >
          <Menu className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span className="mt-0.5 truncate">Más</span>
        </button>
        </div>
      </nav>

      {/* Menú lateral derecho unificado en móvil (estilo SAAC + EdgeSwipeDrawer) */}
      <UnifiedSideMenu
        open={menuMasAbierto}
        isDragging={edgeDrawer.isDragging}
        dragProgress={edgeDrawer.dragProgress}
        onClose={() => setMenuMasAbierto(false)}
        usuario={usuario}
        rolLabel={etiquetaRol(usuario.rol)}
        items={itemsMenuMas}
        activeHref={activeNavHref}
        onNavigate={(e, item) => manejarClickNavegacion(e, item as NavItem)}
        onAbrirSaac={() => {
          void abrirSaacConSso();
        }}
        abriendoSaac={abriendoSaac}
        onLogout={logout}
      />

      {/* Selector rápido de ministerios en móvil (desde cabecera ⌃⌄) */}
      <BottomSheet
        open={
          switcherAbierto &&
          Boolean(mobileHeaderOverride?.switcherItems?.length)
        }
        title="Cambiar de ministerio"
        onClose={() => setSwitcherAbierto(false)}
      >
        <div className="divide-y divide-[#EFECE6] overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {(mobileHeaderOverride?.switcherItems ?? []).map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={() => setSwitcherAbierto(false)}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 text-base font-semibold transition ${
                item.activo
                  ? "bg-[#E6F2F4]/70 text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                  : "text-[#1C1B18] hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                {item.logoUrl ? (
                  <img
                    src={item.logoUrl}
                    alt={`Logo de ${item.label}`}
                    className="h-8 w-8 shrink-0 rounded-lg border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: item.colorAcento || "#005A70" }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                  >
                    {item.label
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0] ?? "")
                      .join("")
                      .toUpperCase()}
                  </span>
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {item.activo ? (
                <Check className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#7DD3DF]" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-[#78746C]" />
              )}
            </Link>
          ))}
        </div>
      </BottomSheet>

      <QuickActionsSheet
        open={accionesAbiertas}
        usuario={usuario}
        initialMode={modoAcciones}
        onClose={() => setAccionesAbiertas(false)}
      />

      <GlobalSearchModal
        open={buscadorAbierto}
        onClose={() => setBuscadorAbierto(false)}
      />

      <BottomSheet
        open={Boolean(saacSsoSheet)}
        title="Listo para abrir SAAC"
        subtitle={
          saacSsoSheet?.conTicket
            ? "Tu acceso compartido está preparado"
            : "Enlace externo a SAAC (Campamentos)"
        }
        onClose={() => setSaacSsoSheet(null)}
      >
        <div className="space-y-4">
          <p className="text-[14px] leading-relaxed text-[var(--text-muted)]">
            {saacSsoSheet?.mensaje ??
              "Tocá el botón para abrir SAAC en una pestaña externa o en la app instalada, sin cerrar tu sesión de SAMI."}
          </p>
          <div className="flex flex-col gap-2">
            {saacSsoSheet ? (
              <a
                href={saacSsoSheet.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setSaacSsoSheet(null)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
              >
                <Tent className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Abrir SAAC en ventana externa</span>
                <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => setSaacSsoSheet(null)}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-soft)]"
            >
              Cancelar
            </button>
          </div>
        </div>
      </BottomSheet>

      <SamiFluidLoader visible={splashActive} />
    </div>
  );
}

export interface ProtectedShellProps {
  children: ReactNode;
  rolesPermitidos?: RolSistema[];
}

export function ProtectedShell({
  children,
  rolesPermitidos
}: ProtectedShellProps) {
  const { usuario, cargando } = useAuth();
  const { isDemoMode } = useDemoMode();
  const pathname = usePathname() || "/";

  if (cargando || !usuario) {
    return null;
  }

  if (
    rolesPermitidos &&
    !rolesPermitidos.includes(usuario.rol) &&
    !(isDemoMode && pathname !== "/usuarios")
  ) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-7 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <h1 className="text-[20px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Acceso restringido
          </h1>
          <p className="mt-2 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Tu usuario no tiene permisos para ingresar a esta sección. Si
            necesitás acceso, consultá con un Pastor o Administrador.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            Volver al Inicio
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
