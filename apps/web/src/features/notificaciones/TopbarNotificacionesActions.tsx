"use client";

import { Bell, ClipboardCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { RolSistema } from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useAuth } from "../auth/AuthContext";
import { CampanitaPanelContent } from "./CampanitaPanel";
import { EnviarAvisoPastoralModal } from "./EnviarAvisoPastoralModal";
import { PendientesPanelContent } from "./PendientesPanel";
import { useBandejaNotificaciones } from "./useBandejaNotificaciones";

export interface TopbarNotificacionesActionsProps {
  onOverlayChange?: (open: boolean) => void;
  ocultarPendientesSiVacio?: boolean;
}

export function TopbarNotificacionesActions({
  onOverlayChange,
  ocultarPendientesSiVacio = false
}: TopbarNotificacionesActionsProps) {
  const { usuario } = useAuth();
  const [panelAbierto, setPanelAbierto] = useState<
    null | "pendientes" | "campanita"
  >(null);
  const [modalEnviarAbierto, setModalEnviarAbierto] = useState(false);
  const [esDesktopLg, setEsDesktopLg] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const {
    bandeja,
    isLoading,
    enabled,
    responderTurnoOptimista,
    marcarLeidaOptimista,
    marcarTodasLeidasOptimista,
    archivarOptimista
  } = useBandejaNotificaciones();

  const puedeEnviarPastoral =
    usuario?.rol === RolSistema.ADMIN_PASTOR &&
    usuario?.estadoVinculacion === "ACTIVO_EN_IGLESIA";

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setEsDesktopLg(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    onOverlayChange?.(panelAbierto !== null || modalEnviarAbierto);
  }, [panelAbierto, modalEnviarAbierto, onOverlayChange]);

  useEffect(() => {
    if (!panelAbierto || !esDesktopLg) return;
    function onDocClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPanelAbierto(null);
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setPanelAbierto(null);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [panelAbierto, esDesktopLg]);

  if (!enabled) return null;

  const { pendientesAccion, avisosNoLeidos } = bandeja.contadores;
  const badgePendientes = pendientesAccion > 99 ? "99+" : String(pendientesAccion);
  const badgeAvisos = avisosNoLeidos > 99 ? "99+" : String(avisosNoLeidos);
  const ocultarPendientes =
    ocultarPendientesSiVacio &&
    pendientesAccion === 0 &&
    bandeja.pendientes.turnosPorConfirmar.length === 0 &&
    bandeja.pendientes.proximosTurnosConfirmados.length === 0;

  const togglePanel = (target: "pendientes" | "campanita") => {
    setPanelAbierto((prev) => (prev === target ? null : target));
  };

  return (
    <div ref={containerRef} className="relative flex shrink-0 items-center gap-1.5">
      {/* Botón fijo Pendientes */}
      {!ocultarPendientes ? (
        <button
          type="button"
          onClick={() => togglePanel("pendientes")}
          aria-label={
            pendientesAccion > 0
              ? `Mis pendientes (${pendientesAccion})`
              : "Mis pendientes"
          }
          aria-expanded={panelAbierto === "pendientes"}
          title="Mis pendientes"
          className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition lg:h-9 lg:w-9 ${
            panelAbierto === "pendientes"
              ? "border-[#005A70]/50 bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4]/50 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
              : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
          }`}
        >
          <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          {pendientesAccion > 0 ? (
            <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#9A5B06] px-1 text-[10px] font-bold leading-[18px] tabular-nums text-white ring-2 ring-white dark:bg-[#D97706] dark:ring-[#1C1E1D]">
              {badgePendientes}
            </span>
          ) : null}
        </button>
      ) : null}

      {/* Botón fijo Campanita */}
      <button
        type="button"
        onClick={() => togglePanel("campanita")}
        aria-label={
          avisosNoLeidos > 0
            ? `Notificaciones (${avisosNoLeidos} sin leer)`
            : "Notificaciones"
        }
        aria-expanded={panelAbierto === "campanita"}
        title="Notificaciones"
        className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition lg:h-9 lg:w-9 ${
          panelAbierto === "campanita"
            ? "border-[#005A70]/50 bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4]/50 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
            : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
        }`}
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {avisosNoLeidos > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#A82020] px-1 text-[10px] font-bold leading-[18px] tabular-nums text-white ring-2 ring-white dark:bg-[#DC2626] dark:ring-[#1C1E1D]">
            {badgeAvisos}
          </span>
        ) : null}
      </button>

      {/* Popover Desktop (>= lg) */}
      {esDesktopLg && panelAbierto ? (
        <div
          role="dialog"
          aria-label={
            panelAbierto === "pendientes" ? "Mis Pendientes" : "Notificaciones"
          }
          className="absolute right-0 top-[calc(100%+8px)] z-40 flex max-h-[min(78vh,620px)] w-[390px] flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-[#FCFAF6] shadow-xl dark:border-[#2B2E2C] dark:bg-[#171918]"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-[#EFECE6] bg-white px-4 py-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <h2 className="text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              {panelAbierto === "pendientes" ? "Mis Pendientes" : "Notificaciones"}
            </h2>
            <button
              type="button"
              aria-label="Cerrar panel"
              onClick={() => setPanelAbierto(null)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6E6B63] hover:bg-[#F2EFE9] dark:text-[#9E9B93] dark:hover:bg-[#242725]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {panelAbierto === "pendientes" ? (
              <PendientesPanelContent
                bandeja={bandeja}
                isLoading={isLoading}
                onResponderTurno={responderTurnoOptimista}
                onNavigate={() => setPanelAbierto(null)}
              />
            ) : (
              <CampanitaPanelContent
                bandeja={bandeja}
                isLoading={isLoading}
                puedeEnviarPastoral={puedeEnviarPastoral}
                onMarcarLeida={marcarLeidaOptimista}
                onMarcarTodasLeidas={marcarTodasLeidasOptimista}
                onArchivar={archivarOptimista}
                onAbrirEnviarAviso={() => {
                  setPanelAbierto(null);
                  setModalEnviarAbierto(true);
                }}
                onNavigate={() => setPanelAbierto(null)}
              />
            )}
          </div>
        </div>
      ) : null}

      {/* BottomSheet Mobile (< lg) */}
      {!esDesktopLg ? (
        <>
          <BottomSheet
            open={panelAbierto === "pendientes"}
            stickyLayout
            title="Mis Pendientes"
            subtitle="Turnos por confirmar y asistencias de célula"
            onClose={() => setPanelAbierto(null)}
          >
            <PendientesPanelContent
              bandeja={bandeja}
              isLoading={isLoading}
              onResponderTurno={responderTurnoOptimista}
              onNavigate={() => setPanelAbierto(null)}
            />
          </BottomSheet>

          <BottomSheet
            open={panelAbierto === "campanita"}
            stickyLayout
            title="Notificaciones"
            subtitle="Avisos pastorales, cambios de agenda y turnos"
            onClose={() => setPanelAbierto(null)}
          >
            <CampanitaPanelContent
              bandeja={bandeja}
              isLoading={isLoading}
              puedeEnviarPastoral={puedeEnviarPastoral}
              onMarcarLeida={marcarLeidaOptimista}
              onMarcarTodasLeidas={marcarTodasLeidasOptimista}
              onArchivar={archivarOptimista}
              onAbrirEnviarAviso={() => {
                setPanelAbierto(null);
                setModalEnviarAbierto(true);
              }}
              onNavigate={() => setPanelAbierto(null)}
            />
          </BottomSheet>
        </>
      ) : null}

      {/* Modal Enviar Aviso Pastoral (solo ADMIN_PASTOR) */}
      {puedeEnviarPastoral ? (
        <EnviarAvisoPastoralModal
          open={modalEnviarAbierto}
          onClose={() => setModalEnviarAbierto(false)}
        />
      ) : null}
    </div>
  );
}
