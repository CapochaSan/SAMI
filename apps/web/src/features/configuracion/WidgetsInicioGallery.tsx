"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Pin
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConfiguracionDashboardDto,
  DashboardResumenWebDto,
  MinisterioWebItemDto,
  PortadaAjusteModoDto,
  RolSistema,
  WidgetDashboardIdDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { useAuth } from "../auth/AuthContext";
import {
  DEFAULT_PORTADA_AJUSTE,
  guardarPortadaAjusteLocal,
  leerPortadaAjusteLocal,
  moverWidgetAlFinal,
  moverWidgetAlPrincipio,
  normalizarConfigDashboard
} from "../dashboard/dashboard-config";

const OPCIONES_PORTADA_AJUSTE: Array<{
  id: PortadaAjusteModoDto;
  label: string;
  descripcion: string;
}> = [
  {
    id: "cover",
    label: "Rellenar",
    descripcion: "Llena todo el ancho del banner"
  },
  {
    id: "blur",
    label: "Difuminado",
    descripcion: "Imagen completa con bordes difuminados"
  },
  {
    id: "solid",
    label: "Fondo neutro",
    descripcion: "Imagen completa sobre fondo liso del tema"
  },
  {
    id: "natural",
    label: "Adaptar completo",
    descripcion: "Sin recortes ni bordes laterales"
  }
];

function PortadaAjusteMiniPreview({ modo }: { modo: PortadaAjusteModoDto }) {
  if (modo === "cover") {
    return (
      <div
        aria-hidden="true"
        className="relative h-8 w-14 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[#005A70]/75"
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-[#005A70]/90 via-[#2F6B5D]/70 to-[#3BA3A8]/80" />
      </div>
    );
  }
  if (modo === "blur") {
    return (
      <div
        aria-hidden="true"
        className="relative flex h-8 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--border)] bg-[#005A70]/30"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-[#005A70]/35 via-[#3BA3A8]/25 to-[#005A70]/35 blur-[2px]" />
        <div className="relative h-full w-8 bg-[#005A70]/85" />
      </div>
    );
  }
  if (modo === "solid") {
    return (
      <div
        aria-hidden="true"
        className="flex h-8 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="h-full w-8 bg-[#005A70]/85" />
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-8 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-[#005A70]/50 bg-[var(--surface-soft)] p-0.5"
    >
      <div className="h-5 w-full rounded-[3px] bg-[#005A70]/85" />
    </div>
  );
}

interface WidgetCatalogMeta {
  id: WidgetDashboardIdDto;
  titulo: string;
  descripcion: string;
  defaultVisible: boolean;
}

const CATEGORIA_WIDGET: Record<
  WidgetDashboardIdDto,
  "Pastoral" | "Agenda" | "Células" | "Equipo" | "Sistema"
> = {
  USUARIOS_EN_LINEA: "Sistema",
  EMBUDO: "Pastoral",
  SEGUIMIENTOS: "Pastoral",
  CUMPLEANOS: "Pastoral",
  MINISTERIOS_FIJADOS: "Equipo",
  PROXIMA_AGENDA: "Agenda",
  MIS_TAREAS: "Equipo",
  ACCESOS_RAPIDOS: "Equipo",
  ASISTENCIA_CELULAS: "Células",
  ESCUELA_BIBLICA: "Equipo",
  ALERTAS_RECESOS: "Agenda",
  SIN_SERVICIO: "Pastoral",
  NUEVOS_VISITANTES_SEMANA: "Pastoral",
  BAUTISMOS_RECIENTES: "Pastoral",
  PROXIMOS_CUMPLEANOS_MINISTERIO: "Pastoral",
  CELULAS_SIN_ENCARGADO: "Células",
  ESPACIOS_RESERVADOS_HOY: "Agenda",
  DISCIPULADO_EN_CURSO: "Pastoral",
  MIS_CLASES_ESCUELA_BIBLICA: "Equipo",
  RESUMEN_FAMILIAS: "Pastoral",
  EQUIPOS_CON_VACANTES: "Equipo",
  RECORDATORIOS_ACTAS_PENDIENTES: "Agenda",
  MIS_LECTURAS_FAVORITOS: "Equipo",
  PLAN_LECTURA_HOY: "Pastoral",
  MIS_PROXIMOS_TURNOS: "Agenda",
  ALERTAS_AUSENCIAS: "Pastoral",
  PORTADA_IGLESIA: "Pastoral"
};

const CATALOGO_WIDGETS: WidgetCatalogMeta[] = [
  {
    id: "USUARIOS_EN_LINEA",
    titulo: "Usuarios en Línea",
    descripcion: "Barra compacta de actividad en tiempo real (solo Super-Admin).",
    defaultVisible: true
  },
  {
    id: "PORTADA_IGLESIA",
    titulo: "Portadas de la Iglesia",
    descripcion: "Banner panorámico rotativo con versículos y portadas de Río de Vida.",
    defaultVisible: true
  },
  {
    id: "EMBUDO",
    titulo: "Recorrido Congregacional",
    descripcion: "Contadores de visitantes, recurrentes, discipulado y miembros.",
    defaultVisible: true
  },
  {
    id: "SEGUIMIENTOS",
    titulo: "Mis Seguimientos",
    descripcion: "Personas suscriptas a tu acompañamiento pendiente.",
    defaultVisible: true
  },
  {
    id: "CUMPLEANOS",
    titulo: "Cumpleaños del Mes",
    descripcion: "Próximos cumpleaños activos con saludo rápido por WhatsApp.",
    defaultVisible: true
  },
  {
    id: "MINISTERIOS_FIJADOS",
    titulo: "Ministerios Fijados",
    descripcion: "Acceso directo en 1 toque a tus áreas frecuentes.",
    defaultVisible: true
  },
  {
    id: "PROXIMA_AGENDA",
    titulo: "Próxima Agenda",
    descripcion: "Reuniones y actividades de los próximos 14 días.",
    defaultVisible: true
  },
  {
    id: "MIS_TAREAS",
    titulo: "Mis Tareas Pendientes",
    descripcion: "Hasta 5 tareas asignadas con completado en 1 clic.",
    defaultVisible: true
  },
  {
    id: "ACCESOS_RAPIDOS",
    titulo: "Accesos Rápidos",
    descripcion: "Botonera compacta de 4 atajos frecuentes según rol.",
    defaultVisible: true
  },
  {
    id: "ASISTENCIA_CELULAS",
    titulo: "Asistencia de Células",
    descripcion: "Resumen semanal de células al día vs. pendientes.",
    defaultVisible: true
  },
  {
    id: "ESCUELA_BIBLICA",
    titulo: "Escuela Bíblica / Clases",
    descripcion: "Último tema bíblico dictado por cada clase activa.",
    defaultVisible: true
  },
  {
    id: "ALERTAS_RECESOS",
    titulo: "Alertas de Recesos",
    descripcion: "Avisos visibles cuando hay recesos o suspensiones activas.",
    defaultVisible: true
  },
  {
    id: "SIN_SERVICIO",
    titulo: "Miembros Sin Servicio",
    descripcion: "Miembros bautizados activos sin asignación de servicio.",
    defaultVisible: true
  },
  {
    id: "NUEVOS_VISITANTES_SEMANA",
    titulo: "Nuevos Visitantes (7 días)",
    descripcion: "Últimos 5 visitantes registrados en la semana.",
    defaultVisible: false
  },
  {
    id: "BAUTISMOS_RECIENTES",
    titulo: "Bautismos Recientes",
    descripcion: "Conteo y últimos bautizados en los últimos 90 días.",
    defaultVisible: false
  },
  {
    id: "PROXIMOS_CUMPLEANOS_MINISTERIO",
    titulo: "Cumpleaños de Mis Ministerios",
    descripcion: "Cumpleaños en los próximos 14 días de tus áreas.",
    defaultVisible: false
  },
  {
    id: "CELULAS_SIN_ENCARGADO",
    titulo: "Células Sin Encargado",
    descripcion: "Células activas que requieren líder asignado.",
    defaultVisible: false
  },
  {
    id: "MIS_LECTURAS_FAVORITOS",
    titulo: "Mis Lecturas y Favoritos",
    descripcion: "Acceso rápido a guías y estudios marcados en la Biblioteca.",
    defaultVisible: true
  },
  {
    id: "PLAN_LECTURA_HOY",
    titulo: "Plan de Lectura de Hoy",
    descripcion: "Tus 3 pasajes bíblicos diarios con marcado parcial y progreso anual.",
    defaultVisible: true
  },
  {
    id: "ESPACIOS_RESERVADOS_HOY",
    titulo: "Espacios Reservados Hoy",
    descripcion: "Salones y aulas con horario activo en el día.",
    defaultVisible: false
  },
  {
    id: "DISCIPULADO_EN_CURSO",
    titulo: "Discipulado en Curso",
    descripcion: "Total de personas en etapa de discipulado.",
    defaultVisible: false
  },
  {
    id: "MIS_CLASES_ESCUELA_BIBLICA",
    titulo: "Mis Clases (Escuela Bíblica)",
    descripcion: "Tus aulas asignadas con acceso para pasar asistencia.",
    defaultVisible: false
  },
  {
    id: "RESUMEN_FAMILIAS",
    titulo: "Resumen de Familias",
    descripcion: "Total de grupos familiares y personas sin vincular.",
    defaultVisible: false
  },
  {
    id: "EQUIPOS_CON_VACANTES",
    titulo: "Equipos con Vacantes",
    descripcion: "Ministerios activos con menos de 3 siervos.",
    defaultVisible: false
  },
  {
    id: "RECORDATORIOS_ACTAS_PENDIENTES",
    titulo: "Actas Pendientes (Agenda)",
    descripcion: "Reuniones recientes sin nota general cargada.",
    defaultVisible: false
  },
  {
    id: "MIS_PROXIMOS_TURNOS",
    titulo: "Mis Próximos Turnos",
    descripcion: "Turnos asignados en reuniones con confirmación rápida.",
    defaultVisible: true
  },
  {
    id: "ALERTAS_AUSENCIAS",
    titulo: "Acompañamiento por Ausencias",
    descripcion: "Avisos suaves de personas con ausencias consecutivas.",
    defaultVisible: true
  }
];

function WidgetWireframe({ id }: { id: WidgetDashboardIdDto }) {
  if (id === "USUARIOS_EN_LINEA") {
    return (
      <div
        aria-hidden="true"
        className="flex h-12 items-center justify-between gap-2 rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
      >
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="h-2 w-16 rounded-full bg-[#005A70]/60" />
        </div>
        <div className="flex items-center -space-x-1.5">
          <span className="h-5 w-5 rounded-full bg-[#005A70] ring-2 ring-[#F7F5F0] dark:ring-[#242725]" />
          <span className="h-5 w-5 rounded-full bg-[#2D6A4F] ring-2 ring-[#F7F5F0] dark:ring-[#242725]" />
          <span className="h-5 w-5 rounded-full bg-[#3BA3A8] ring-2 ring-[#F7F5F0] dark:ring-[#242725]" />
        </div>
      </div>
    );
  }
  if (id === "PORTADA_IGLESIA") {
    return (
      <div
        aria-hidden="true"
        className="flex h-12 items-center justify-center rounded-lg border border-[#E6E3DC] bg-gradient-to-r from-[#005A70]/25 via-[#3BA3A8]/20 to-[#005A70]/25 px-3 dark:border-[#2B2E2C]"
      >
        <div className="space-y-1 text-center">
          <div className="mx-auto h-1.5 w-20 rounded-full bg-[#005A70]/70" />
          <div className="mx-auto h-1 w-12 rounded-full bg-[#005A70]/40" />
        </div>
      </div>
    );
  }
  if (id === "PLAN_LECTURA_HOY") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="flex items-center gap-1.5">
          <span className="h-4 w-4 shrink-0 rounded bg-[#2F6B5D]/85" />
          <span className="h-3 flex-1 rounded-full bg-[#2F6B5D]/20" />
          <span className="h-3 flex-1 rounded-full bg-[#005A70]/20" />
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6E3DC] dark:bg-[#1C1E1D]">
          <div className="h-full w-2/5 rounded-full bg-[#2F6B5D]/80" />
        </div>
      </div>
    );
  }
  if (id === "EMBUDO") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="h-1.5 w-2/3 rounded-full bg-[#005A70]/70" />
        <div className="grid grid-cols-4 gap-1">
          <div className="h-5 rounded border-t-2 border-[#005A70] bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded border-t-2 border-[#3BA3A8] bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded border-t-2 border-[#C27803] bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded border-t-2 border-[#005A70]/50 bg-white dark:bg-[#1C1E1D]" />
        </div>
      </div>
    );
  }
  if (id === "ACCESOS_RAPIDOS") {
    return (
      <div aria-hidden="true" className="grid grid-cols-4 gap-1 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="h-5 rounded-md bg-[#005A70]/80" />
        <div className="h-5 rounded-md border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
        <div className="h-5 rounded-md border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
        <div className="h-5 rounded-md border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
      </div>
    );
  }
  if (id === "CUMPLEANOS" || id === "PROXIMOS_CUMPLEANOS_MINISTERIO") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="h-4 w-4 shrink-0 rounded-full bg-[#3BA3A8]/65" />
            <span className="h-2 flex-1 rounded bg-white dark:bg-[#1C1E1D]" />
            <span className="h-3 w-8 rounded-full bg-[#005A70]/25" />
          </div>
        ))}
      </div>
    );
  }
  if (id === "PROXIMA_AGENDA" || id === "ESPACIOS_RESERVADOS_HOY") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="grid grid-cols-7 gap-0.5">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <span
              key={d}
              className={`h-1.5 rounded-sm ${d === 2 || d === 5 ? "bg-[#005A70]/75" : "bg-white dark:bg-[#1C1E1D]"}`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-7 rounded bg-[#005A70]/25" />
          <span className="h-2 flex-1 rounded bg-white dark:bg-[#1C1E1D]" />
        </div>
      </div>
    );
  }
  if (id === "RESUMEN_FAMILIAS") {
    return (
      <div aria-hidden="true" className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="flex flex-col justify-center gap-1 rounded bg-white p-1.5 dark:bg-[#1C1E1D]">
          <span className="h-3 w-6 rounded bg-[#005A70]/70" />
          <span className="h-1.5 w-10 rounded bg-[#E6E3DC] dark:bg-[#2B2E2C]" />
        </div>
        <div className="flex flex-col justify-center gap-1 rounded bg-white p-1.5 dark:bg-[#1C1E1D]">
          <span className="h-3 w-6 rounded bg-[#3BA3A8]/70" />
          <span className="h-1.5 w-10 rounded bg-[#E6E3DC] dark:bg-[#2B2E2C]" />
        </div>
      </div>
    );
  }
  if (id === "MINISTERIOS_FIJADOS" || id === "EQUIPOS_CON_VACANTES") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#005A70]" />
          <span className="h-2 w-4/5 rounded-full bg-[#005A70]/45" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#3BA3A8]" />
          <span className="h-2 w-3/5 rounded-full bg-[#3BA3A8]/55" />
        </div>
      </div>
    );
  }
  if (
    id === "ASISTENCIA_CELULAS" ||
    id === "ESCUELA_BIBLICA" ||
    id === "MIS_CLASES_ESCUELA_BIBLICA"
  ) {
    return (
      <div aria-hidden="true" className="flex h-[38px] items-end gap-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <span className="h-3 flex-1 rounded-t bg-[#005A70]/35" />
        <span className="h-5 flex-1 rounded-t bg-[#005A70]/65" />
        <span className="h-4 flex-1 rounded-t bg-[#3BA3A8]/75" />
        <span className="h-6 flex-1 rounded-t bg-[#005A70]/85" />
      </div>
    );
  }
  if (id === "ALERTAS_RECESOS" || id === "CELULAS_SIN_ENCARGADO") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#FFFBEB] p-2 dark:bg-[#2B2214]">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 shrink-0 rounded-sm bg-[#D97706]/80" />
          <span className="h-2 flex-1 rounded bg-[#FDE68A] dark:bg-[#5C411D]" />
        </div>
        <div className="h-2 w-2/3 rounded bg-[#FDE68A]/70 dark:bg-[#5C411D]/70" />
      </div>
    );
  }
  if (
    id === "SIN_SERVICIO" ||
    id === "DISCIPULADO_EN_CURSO" ||
    id === "NUEVOS_VISITANTES_SEMANA" ||
    id === "BAUTISMOS_RECIENTES"
  ) {
    return (
      <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F5F0] p-2.5 dark:bg-[#242725]">
        <span className="h-5 w-10 rounded bg-[#005A70]/65" />
        <div className="flex-1 space-y-1">
          <span className="block h-2 w-full rounded bg-white dark:bg-[#1C1E1D]" />
          <span className="block h-1.5 w-2/3 rounded bg-white/80 dark:bg-[#1C1E1D]" />
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded border border-[#005A70]/70 bg-white dark:bg-[#1C1E1D]" />
        <span className="h-2 flex-1 rounded bg-white dark:bg-[#1C1E1D]" />
        <span className="h-2.5 w-6 rounded bg-[#005A70]/30" />
      </div>
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded border border-[#3BA3A8]/70 bg-white dark:bg-[#1C1E1D]" />
        <span className="h-2 w-3/4 rounded bg-white dark:bg-[#1C1E1D]" />
        <span className="h-2.5 w-6 rounded bg-[#3BA3A8]/30" />
      </div>
    </div>
  );
}

export function WidgetsInicioGallery() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();

  const [widgets, setWidgets] = useState<
    Array<{ id: WidgetDashboardIdDto; visible: boolean; compacto?: boolean }>
  >([]);
  const [fijadosIds, setFijadosIds] = useState<string[]>([]);
  const [portadaAjuste, setPortadaAjuste] = useState<PortadaAjusteModoDto>(
    DEFAULT_PORTADA_AJUSTE
  );
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [alcanceGlobal, setAlcanceGlobal] = useState(true);
  const [mostrarSeguimientos, setMostrarSeguimientos] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtroVisibles, setFiltroVisibles] = useState<"todos" | "visibles">(
    "todos"
  );

  useEffect(() => {
    setPortadaAjuste(leerPortadaAjusteLocal());
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resumen, mins] = await Promise.all([
        samiWebApi.obtenerResumenDashboard(),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] }))
      ]);
      setMinisterios(mins.items);
      setAlcanceGlobal(resumen.alcance !== "MINISTERIOS_ASIGNADOS");
      setMostrarSeguimientos(Boolean(resumen.mostrarSeguimientos));

      const configNorm = normalizarConfigDashboard(
        resumen.configuracionDashboard,
        { esSuperAdmin: usuario?.esSuperAdmin === true }
      );
      setWidgets(configNorm.widgets);
      setFijadosIds(configNorm.ministeriosFijadosIds);
      const modoResuelto = configNorm.portadaAjuste ?? DEFAULT_PORTADA_AJUSTE;
      setPortadaAjuste(modoResuelto);
      guardarPortadaAjusteLocal(modoResuelto);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar tu configuración de Inicio."
      );
    } finally {
      setCargando(false);
    }
  }, [usuario?.esSuperAdmin]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const esPastoralOAdmin =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.ADMIN_SISTEMA ||
    usuario?.rol === RolSistema.PASTOR_ANCIANO;

  const autorizado = (id: WidgetDashboardIdDto): boolean => {
    if (id === "USUARIOS_EN_LINEA") return usuario?.esSuperAdmin === true;
    if (id === "EMBUDO") return alcanceGlobal;
    if (id === "SEGUIMIENTOS") return mostrarSeguimientos;
    if (id === "SIN_SERVICIO" || id === "CELULAS_SIN_ENCARGADO") {
      return esPastoralOAdmin;
    }
    if (id === "EQUIPOS_CON_VACANTES") {
      return esPastoralOAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;
    }
    if (id === "ALERTAS_AUSENCIAS") {
      return (
        esPastoralOAdmin ||
        usuario?.rol === RolSistema.LIDER_MINISTERIO ||
        Boolean(usuario?.personaId)
      );
    }
    if (id === "ESCUELA_BIBLICA") {
      return ministerios.some((m) => m.admiteSubgrupos);
    }
    return true;
  };

  function seleccionarPortadaAjuste(modo: PortadaAjusteModoDto) {
    setPortadaAjuste(modo);
    guardarPortadaAjusteLocal(modo);
    queryClient.setQueryData<DashboardResumenWebDto | undefined>(
      samiQueryKeys.dashboard(),
      (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          configuracionDashboard: {
            ...normalizarConfigDashboard(prev.configuracionDashboard, {
              esSuperAdmin: usuario?.esSuperAdmin === true
            }),
            portadaAjuste: modo
          }
        };
      }
    );
  }

  async function manejarGuardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setConfirmacion(null);
    try {
      const payload: ConfiguracionDashboardDto = {
        widgets:
          usuario?.esSuperAdmin === true
            ? widgets
            : widgets.filter((w) => w.id !== "USUARIOS_EN_LINEA"),
        ministeriosFijadosIds: fijadosIds,
        portadaPromovidaV214: true,
        portadaAjuste
      };
      await samiWebApi.guardarConfiguracionDashboard(payload);
      guardarPortadaAjusteLocal(portadaAjuste);
      queryClient.setQueryData<DashboardResumenWebDto | undefined>(
        samiQueryKeys.dashboard(),
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            configuracionDashboard: payload
          };
        }
      );
      setConfirmacion("Preferencias de Inicio guardadas correctamente.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar las preferencias."
      );
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  const widgetsAutorizados = widgets.filter((w) => autorizado(w.id));
  const totalVisibles = widgetsAutorizados.filter((w) => w.visible).length;
  const widgetsVisiblesEnGaleria =
    filtroVisibles === "visibles"
      ? widgetsAutorizados.filter((w) => w.visible)
      : widgetsAutorizados;

  return (
    <form onSubmit={(e) => void manejarGuardar(e)} className="space-y-5">
      {error ? (
        <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      {confirmacion ? (
        <p className="flex items-center gap-2 rounded-xl bg-[#E6F2F4] p-3 text-sm font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{confirmacion}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filtrar tarjetas de Inicio"
          className="inline-flex rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-1 dark:border-[#2B2E2C] dark:bg-[#242725]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filtroVisibles === "todos"}
            onClick={() => setFiltroVisibles("todos")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filtroVisibles === "todos"
                ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
            }`}
          >
            Todos ({widgetsAutorizados.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filtroVisibles === "visibles"}
            onClick={() => setFiltroVisibles("visibles")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filtroVisibles === "visibles"
                ? "bg-white text-[#005A70] shadow-sm dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
            }`}
          >
            Solo visibles ({totalVisibles})
          </button>
        </div>
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          Mostrando {widgetsVisiblesEnGaleria.length} de {widgetsAutorizados.length} tarjetas
        </p>
      </div>

      {widgetsVisiblesEnGaleria.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D9D5CC] bg-[#F7F5F0]/60 p-6 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725]/50 dark:text-[#9E9B93]">
          No tenés tarjetas marcadas como visibles. Cambiá a «Todos» para activarlas.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {widgetsVisiblesEnGaleria.map((w, idx, arr) => {
          const meta = CATALOGO_WIDGETS.find((c) => c.id === w.id);
          if (!meta) return null;
          const esCompacto = w.compacto ?? true;
          return (
            <div
              key={w.id}
              className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition ${
                w.visible
                  ? "border-[#005A70]/40 bg-white shadow-sm dark:border-[#67C6D4]/40 dark:bg-[#1C1E1D]"
                  : "border-[#E6E3DC] bg-[#F7F5F0]/60 opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
              }`}
            >
              <div className="space-y-2">
                <WidgetWireframe id={w.id} />
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {meta.titulo}
                    </p>
                    <span className="shrink-0 rounded-md bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                      {CATEGORIA_WIDGET[w.id]}
                    </span>
                  </div>
                  <p className="line-clamp-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    {meta.descripcion}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setWidgets((prev) =>
                        prev.map((item) =>
                          item.id === w.id
                            ? { ...item, visible: !item.visible }
                            : item
                        )
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      w.visible
                        ? "bg-[#005A70] text-white"
                        : "bg-[#EFECE6] text-[#57534E] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]"
                    }`}
                  >
                    {w.visible ? (
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{w.visible ? "Visible" : "Oculto"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setWidgets((prev) =>
                        prev.map((item) =>
                          item.id === w.id
                            ? { ...item, compacto: !esCompacto }
                            : item
                        )
                      )
                    }
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      esCompacto
                        ? "border-[#005A70]/30 bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4]/30 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                        : "border-[#E6E3DC] bg-white text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    {esCompacto ? "Compacto" : "Expandido"}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      setWidgets((prev) => moverWidgetAlPrincipio(prev, w.id))
                    }
                    title="Enviar al principio"
                    aria-label={`Enviar ${meta.titulo} al principio`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#57534E] transition hover:border-[#005A70]/50 hover:text-[#005A70] disabled:opacity-30 dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                  >
                    <ArrowUpToLine className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const prevItem = arr[idx - 1];
                      if (!prevItem) return;
                      setWidgets((prev) => {
                        const next = [...prev];
                        const a = next.findIndex((x) => x.id === w.id);
                        const b = next.findIndex((x) => x.id === prevItem.id);
                        if (a >= 0 && b >= 0) {
                          const tmp = next[a]!;
                          next[a] = next[b]!;
                          next[b] = tmp;
                        }
                        return next;
                      });
                    }}
                    title="Subir 1 lugar"
                    aria-label={`Subir ${meta.titulo}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E6E3DC] text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === arr.length - 1}
                    onClick={() => {
                      const nextItem = arr[idx + 1];
                      if (!nextItem) return;
                      setWidgets((prev) => {
                        const next = [...prev];
                        const a = next.findIndex((x) => x.id === w.id);
                        const b = next.findIndex((x) => x.id === nextItem.id);
                        if (a >= 0 && b >= 0) {
                          const tmp = next[a]!;
                          next[a] = next[b]!;
                          next[b] = tmp;
                        }
                        return next;
                      });
                    }}
                    title="Bajar 1 lugar"
                    aria-label={`Bajar ${meta.titulo}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E6E3DC] text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    disabled={idx === arr.length - 1}
                    onClick={() =>
                      setWidgets((prev) => moverWidgetAlFinal(prev, w.id))
                    }
                    title="Enviar al final"
                    aria-label={`Enviar ${meta.titulo} al final`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#57534E] transition hover:border-[#005A70]/50 hover:text-[#005A70] disabled:opacity-30 dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {widgetsAutorizados.some((w) => w.id === "PORTADA_IGLESIA") ? (
        <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                <ImageIcon
                  className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>Ajuste de imagen de portada</span>
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Elegí cómo se encuadra el banner superior en Inicio. Se aplica al instante.
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Modo de ajuste de imagen de portada"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {OPCIONES_PORTADA_AJUSTE.map((op) => {
              const activo = portadaAjuste === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => seleccionarPortadaAjuste(op.id)}
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70] ${
                    activo
                      ? "border-[#005A70] bg-[var(--surface)] shadow-sm dark:border-[#67C6D4]"
                      : "border-[var(--border)] bg-[var(--surface)]/75 hover:border-[#005A70]/40"
                  }`}
                >
                  <PortadaAjusteMiniPreview modo={op.id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[var(--text)]">
                        {op.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 transition ${
                          activo
                            ? "border-[#005A70] bg-[#005A70] dark:border-[#67C6D4] dark:bg-[#67C6D4]"
                            : "border-[#B9B4AA] bg-transparent dark:border-[#525654]"
                        }`}
                      />
                    </div>
                    <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                      {op.descripcion}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {ministerios.length > 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            <Pin className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
            <span>Ministerios Fijados ({fijadosIds.length})</span>
          </p>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Elegí qué áreas aparecen en acceso rápido dentro de la tarjeta «Ministerios Fijados».
          </p>
          <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            {ministerios.map((m) => {
              const marcado = fijadosIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 py-2 text-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setFijadosIds((prev) => [...prev, m.id]);
                      } else {
                        setFijadosIds((prev) => prev.filter((id) => id !== m.id));
                      }
                    }}
                    className="h-4 w-4 accent-[#005A70]"
                  />
                  <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {m.nombre}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
        >
          {guardando ? "Guardando..." : "Guardar preferencias"}
        </button>
      </div>
    </form>
  );
}
