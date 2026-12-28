import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bus,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  List,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  WifiOff,
  X
} from "lucide-react";
import { SwipeableTabPager } from "@/components/mobile/SwipeableTabPager";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { VehicleCardIllustration } from "@/components/ui/EditorialIllustrations";
import {
  useGruposQuery,
  useInscripcionesQuery,
  useVehiculosQuery
} from "@/hooks/useCampamentosQueries";
import {
  buildAsignacionesPorInscripcion,
  buildMiembrosPorGrupoMap,
  detectarConflictosEnTramo,
  estaEnVehiculoParaTramo,
  filterParticipantesTransporte,
  type ConflictoLocalTramo,
  type FiltroEstadoAsignacion
} from "@/lib/transporte-filters";
import {
  buildTransporteVehicleReport,
  exportReportToExcel,
  exportReportToPdf
} from "@/lib/exporters";
import { formatDNI, normalizeSearch } from "@/lib/format";
import { runOptimisticMutation } from "@/lib/optimistic-queue";
import { campPermisos, canEditCampamentoContent } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  formatWhatsAppUrl,
  ROL_PARTICIPANTE_LABELS,
  sanitizePhone,
  type CampamentoListItem,
  type InscripcionDetalle,
  type RolParticipanteCampamentoDto,
  type TipoVehiculoCampamentoDto,
  type TramoVehiculoCampamentoDto,
  type VehiculoConPasajeros
} from "@/types/campamentos";

export interface TransportPageProps {
  activeCampamento: CampamentoListItem;
  enqueuePaseLista: (params: {
    campamentoId: string;
    vehiculoId: string;
    inscripcionId: string;
    presenteIda?: boolean;
    presenteVuelta?: boolean;
  }) => Promise<{ queued: boolean }>;
  pendingSyncCount?: number;
  syncingOffline?: boolean;
  onSyncNow?: () => Promise<void> | void;
}

const TIPO_LABELS: Record<TipoVehiculoCampamentoDto, string> = {
  COLECTIVO: "Colectivo",
  TRAFIC: "Trafic",
  COMBI: "Combi",
  AUTO: "Auto",
  OTRO: "Otro"
};

const TRAMO_LABELS: Record<TramoVehiculoCampamentoDto, string> = {
  AMBOS: "IDA y VUELTA",
  IDA: "Solo IDA",
  VUELTA: "Solo VUELTA"
};

const PAGE_SIZE = 10;
const VEH_DENSITY_STORAGE_KEY = "saac:transporte:veh-density";

function loadInitialDensity(): "compacta" | "expandida" {
  try {
    const raw = window.localStorage.getItem(VEH_DENSITY_STORAGE_KEY);
    return raw === "expandida" ? "expandida" : "compacta";
  } catch {
    return "compacta";
  }
}

export function TransportPage({
  activeCampamento,
  enqueuePaseLista,
  pendingSyncCount = 0,
  syncingOffline = false,
  onSyncNow
}: TransportPageProps) {
  const user = useAuthStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const editable = canEditCampamentoContent(activeCampamento.estado);
  const canManage =
    campPermisos.gestionarTransporte(rol, accesoTotal) && editable;
  const canPaseLista =
    campPermisos.paseListaTransporte(rol, accesoTotal) && editable;

  const { data: vehiculos = [], isLoading } = useVehiculosQuery(activeCampamento.id);
  const { data: inscripciones = [] } = useInscripcionesQuery(activeCampamento.id);
  const { data: grupos = [] } = useGruposQuery(activeCampamento.id);

  const [tab, setTab] = useState<"resumen" | "asignacion" | "pase_lista">("resumen");
  const [selectedVehId, setSelectedVehId] = useState<string | null>(null);
  const [vehDensity, setVehDensity] = useState<"compacta" | "expandida">(loadInitialDensity);
  const [expandedVehIds, setExpandedVehIds] = useState<Set<string>>(() => new Set());
  const [vehPageSize, setVehPageSize] = useState<number>(9);

  // Pagination
  const [vehPage, setVehPage] = useState(1);
  const [assignPage, setAssignPage] = useState(1);
  const [pasePage, setPasePage] = useState(1);

  // Assignment tab state
  const [assignSearch, setAssignSearch] = useState("");
  const [assignFilter, setAssignFilter] = useState<FiltroEstadoAsignacion>("ALL");
  const [assignTramo, setAssignTramo] = useState<TramoVehiculoCampamentoDto>("AMBOS");
  const [assignFiltersOpen, setAssignFiltersOpen] = useState(false);
  const [assignRol, setAssignRol] = useState<RolParticipanteCampamentoDto | "ALL">("ALL");
  const [assignSexo, setAssignSexo] = useState<"ALL" | "M" | "F">("ALL");
  const [assignEdadMin, setAssignEdadMin] = useState("");
  const [assignEdadMax, setAssignEdadMax] = useState("");
  const [assignEquipoId, setAssignEquipoId] = useState("");
  const [selectedInscIds, setSelectedInscIds] = useState<Set<string>>(() => new Set());
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [trasladoConfirm, setTrasladoConfirm] = useState<{
    vehiculo: VehiculoConPasajeros;
    inscripcionIds: string[];
    tramo: TramoVehiculoCampamentoDto;
    conflictos: ConflictoLocalTramo[];
  } | null>(null);

  // Pase de lista tab state
  const [tramoPase, setTramoPase] = useState<"IDA" | "VUELTA">("IDA");
  const [soloFaltantes, setSoloFaltantes] = useState(false);
  const [paseSearch, setPaseSearch] = useState("");
  const [vehiclePickerOpen, setVehiclePickerOpen] = useState(false);
  const [vehiclePickerSearch, setVehiclePickerSearch] = useState("");

  // Create / Edit vehicle sheet
  const [vehSheetOpen, setVehSheetOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<VehiculoConPasajeros | null>(null);
  const [vNombre, setVNombre] = useState("");
  const [vTipo, setVTipo] = useState<TipoVehiculoCampamentoDto>("COLECTIVO");
  const [vCap, setVCap] = useState("45");
  const [vTramo, setVTramo] = useState<TramoVehiculoCampamentoDto>("AMBOS");
  const [vPatente, setVPatente] = useState("");
  const [vRespModo, setVRespModo] = useState<"inscripto" | "manual">("inscripto");
  const [vRespInscripcionId, setVRespInscripcionId] = useState<string | null>(null);
  const [vRespQuery, setVRespQuery] = useState("");
  const [vRespDropdownOpen, setVRespDropdownOpen] = useState(false);
  const [vRespNombre, setVRespNombre] = useState("");
  const [vRespTel, setVRespTel] = useState("");
  const [vObs, setVObs] = useState("");
  const [savingVeh, setSavingVeh] = useState(false);

  const inscById = useMemo(
    () => new Map(inscripciones.map((i) => [i.id, i])),
    [inscripciones]
  );

  const activeVeh =
    vehiculos.find((v) => v.id === selectedVehId) ?? vehiculos[0] ?? null;

  useEffect(() => {
    if (activeVeh) {
      setAssignTramo(activeVeh.tramo);
      if (activeVeh.tramo === "VUELTA") setTramoPase("VUELTA");
      else if (activeVeh.tramo === "IDA") setTramoPase("IDA");
    }
  }, [activeVeh?.id, activeVeh?.tramo]);

  const totals = useMemo(() => {
    let plazas = 0;
    let ida = 0;
    let vuelta = 0;
    for (const v of vehiculos) {
      plazas += v.capacidadAsientos;
      for (const p of v.pasajeros) {
        if (p.viajaIda) ida += 1;
        if (p.viajaVuelta) vuelta += 1;
      }
    }
    return { vehiculos: vehiculos.length, plazas, ida, vuelta };
  }, [vehiculos]);

  const getVehCounts = (v: VehiculoConPasajeros) => {
    let ida = 0;
    let vuelta = 0;
    let presIda = 0;
    let presVuelta = 0;
    for (const p of v.pasajeros) {
      if (p.viajaIda) {
        ida += 1;
        if (p.presenteIda) presIda += 1;
      }
      if (p.viajaVuelta) {
        vuelta += 1;
        if (p.presenteVuelta) presVuelta += 1;
      }
    }
    return { ida, vuelta, presIda, presVuelta };
  };

  const vehTotalPages = Math.max(1, Math.ceil(vehiculos.length / vehPageSize));
  const safeVehPage = Math.min(vehPage, vehTotalPages);
  const vehSlice = useMemo(() => {
    const start = (safeVehPage - 1) * vehPageSize;
    return vehiculos.slice(start, start + vehPageSize);
  }, [safeVehPage, vehPageSize, vehiculos]);

  const setDensityPersisted = (next: "compacta" | "expandida") => {
    setVehDensity(next);
    try {
      window.localStorage.setItem(VEH_DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleVehExpanded = (id: string) => {
    setExpandedVehIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSliceExpanded =
    vehSlice.length > 0 && vehSlice.every((v) => expandedVehIds.has(v.id));

  const toggleExpandAllSlice = () => {
    setExpandedVehIds((prev) => {
      const next = new Set(prev);
      if (allSliceExpanded) {
        for (const v of vehSlice) next.delete(v.id);
      } else {
        for (const v of vehSlice) next.add(v.id);
      }
      return next;
    });
  };

  // Assignment candidates
  const asignacionesMap = useMemo(
    () => buildAsignacionesPorInscripcion(vehiculos),
    [vehiculos]
  );

  const equiposLista = useMemo(
    () => grupos.filter((g) => g.tipo === "EQUIPO"),
    [grupos]
  );

  const miembrosPorGrupo = useMemo(
    () => buildMiembrosPorGrupoMap(grupos),
    [grupos]
  );

  const activeVehPassMap = useMemo(() => {
    const m = new Map<
      string,
      VehiculoConPasajeros["pasajeros"][number]
    >();
    if (!activeVeh) return m;
    for (const p of activeVeh.pasajeros) m.set(p.inscripcionId, p);
    return m;
  }, [activeVeh]);

  const assignRows = useMemo(
    () =>
      filterParticipantesTransporte({
        inscripciones,
        vehiculoActivoId: activeVeh?.id ?? "",
        activeVehPassMap,
        asignaciones: asignacionesMap,
        miembrosPorGrupo,
        filtros: {
          query: assignSearch,
          estado: assignFilter,
          rol: assignRol,
          sexo: assignSexo,
          edadMin: assignEdadMin,
          edadMax: assignEdadMax,
          equipoId: assignEquipoId
        }
      }),
    [
      activeVeh?.id,
      activeVehPassMap,
      asignacionesMap,
      assignEdadMax,
      assignEdadMin,
      assignEquipoId,
      assignFilter,
      assignRol,
      assignSearch,
      assignSexo,
      inscripciones,
      miembrosPorGrupo
    ]
  );

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (assignRol !== "ALL") n += 1;
    if (assignSexo !== "ALL") n += 1;
    if (assignEdadMin.trim()) n += 1;
    if (assignEdadMax.trim()) n += 1;
    if (assignEquipoId) n += 1;
    return n;
  }, [assignEdadMax, assignEdadMin, assignEquipoId, assignRol, assignSexo]);

  const assignTotalPages = Math.max(1, Math.ceil(assignRows.length / PAGE_SIZE));
  const safeAssignPage = Math.min(assignPage, assignTotalPages);
  const assignSlice = useMemo(() => {
    const start = (safeAssignPage - 1) * PAGE_SIZE;
    return assignRows.slice(start, start + PAGE_SIZE);
  }, [assignRows, safeAssignPage]);

  // Pase de lista rows
  const paseAllForTramo = useMemo(() => {
    if (!activeVeh) return [];
    return activeVeh.pasajeros
      .filter((p) => (tramoPase === "IDA" ? p.viajaIda : p.viajaVuelta))
      .map((p) => ({
        pasajero: p,
        insc: inscById.get(p.inscripcionId)
      }))
      .filter(
        (x): x is { pasajero: typeof x.pasajero; insc: InscripcionDetalle } =>
          Boolean(x.insc)
      )
      .sort((a, b) =>
        `${a.insc.apellido} ${a.insc.nombre}`.localeCompare(
          `${b.insc.apellido} ${b.insc.nombre}`
        )
      );
  }, [activeVeh, inscById, tramoPase]);

  const presentesCount = useMemo(
    () =>
      paseAllForTramo.filter((x) =>
        tramoPase === "IDA"
          ? x.pasajero.presenteIda
          : x.pasajero.presenteVuelta
      ).length,
    [paseAllForTramo, tramoPase]
  );

  const paseFiltered = useMemo(() => {
    const q = normalizeSearch(paseSearch);
    return paseAllForTramo.filter((x) => {
      const pres =
        tramoPase === "IDA"
          ? x.pasajero.presenteIda
          : x.pasajero.presenteVuelta;
      if (soloFaltantes && pres) return false;
      if (!q) return true;
      return normalizeSearch(
        `${x.insc.apellido} ${x.insc.nombre} ${x.insc.dni ?? ""}`
      ).includes(q);
    });
  }, [paseAllForTramo, paseSearch, soloFaltantes, tramoPase]);

  const paseTotalPages = Math.max(1, Math.ceil(paseFiltered.length / PAGE_SIZE));
  const safePasePage = Math.min(pasePage, paseTotalPages);
  const paseSlice = useMemo(() => {
    const start = (safePasePage - 1) * PAGE_SIZE;
    return paseFiltered.slice(start, start + PAGE_SIZE);
  }, [paseFiltered, safePasePage]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["vehiculos", activeCampamento.id] });

  const respFiltered = useMemo(() => {
    const q = normalizeSearch(vRespQuery);
    return [...inscripciones]
      .sort((a, b) =>
        `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
      )
      .filter((i) => {
        if (!q) return true;
        return normalizeSearch(`${i.apellido} ${i.nombre} ${i.dni ?? ""}`).includes(q);
      })
      .slice(0, 12);
  }, [inscripciones, vRespQuery]);

  const openCreateVeh = () => {
    setEditingVeh(null);
    setVNombre("");
    setVTipo("COLECTIVO");
    setVCap("45");
    setVTramo("AMBOS");
    setVPatente("");
    setVRespModo("inscripto");
    setVRespInscripcionId(null);
    setVRespQuery("");
    setVRespDropdownOpen(false);
    setVRespNombre("");
    setVRespTel("");
    setVObs("");
    setVehSheetOpen(true);
  };

  const openEditVeh = (v: VehiculoConPasajeros) => {
    setEditingVeh(v);
    setVNombre(v.nombre);
    setVTipo(v.tipo);
    setVCap(String(v.capacidadAsientos));
    setVTramo(v.tramo);
    setVPatente(v.patente ?? "");
    const existingRespId = (v as { responsableInscripcionId?: string | null })
      .responsableInscripcionId;
    if (existingRespId) {
      setVRespModo("inscripto");
      setVRespInscripcionId(existingRespId);
      setVRespQuery(v.responsableNombre ?? "");
    } else if (v.responsableNombre) {
      setVRespModo("manual");
      setVRespInscripcionId(null);
      setVRespQuery("");
    } else {
      setVRespModo("inscripto");
      setVRespInscripcionId(null);
      setVRespQuery("");
    }
    setVRespDropdownOpen(false);
    setVRespNombre(v.responsableNombre ?? "");
    setVRespTel(v.responsableTelefono ?? "");
    setVObs(v.observaciones ?? "");
    setVehSheetOpen(true);
  };

  const handleSaveVeh = async (e: FormEvent) => {
    e.preventDefault();
    if (!vNombre.trim()) return;
    const capNum = Number(vCap);
    if (!Number.isFinite(capNum) || capNum < 1) {
      showSnackbar({
        message: "Ingresá una capacidad válida mayor a 0.",
        tone: "error"
      });
      return;
    }
    setSavingVeh(true);
    try {
      const payload = {
        nombre: vNombre.trim(),
        tipo: vTipo,
        capacidadAsientos: Math.round(capNum),
        tramo: vTramo,
        patente: vPatente.trim() || null,
        responsableInscripcionId:
          vRespModo === "inscripto" ? vRespInscripcionId : null,
        responsableNombre: vRespNombre.trim() || null,
        responsableTelefono: sanitizePhone(vRespTel) || null,
        observaciones: vObs.trim() || null
      };
      if (editingVeh) {
        const updated = await campamentosAdapter.actualizarVehiculo(
          activeCampamento.id,
          editingVeh.id,
          payload
        );
        const avisos = updated.avisosAutoAsignacion ?? [];
        if (avisos.length > 0) {
          showSnackbar({
            message: `Vehículo actualizado. ${avisos.join(" ")}`,
            tone: "warning"
          });
        } else {
          showSnackbar({ message: "Vehículo actualizado.", tone: "success" });
        }
      } else {
        const created = await campamentosAdapter.crearVehiculo(
          activeCampamento.id,
          payload
        );
        setSelectedVehId(created.id);
        const avisos = created.avisosAutoAsignacion ?? [];
        if (avisos.length > 0) {
          showSnackbar({
            message: `Vehículo creado. ${avisos.join(" ")}`,
            tone: "warning"
          });
        } else {
          showSnackbar({ message: "Vehículo creado.", tone: "success" });
        }
      }
      await invalidate();
      setVehSheetOpen(false);
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar.",
        tone: "error"
      });
    } finally {
      setSavingVeh(false);
    }
  };

  const handleDeleteVeh = async (v: VehiculoConPasajeros) => {
    if (!window.confirm(`¿Eliminar el vehículo "${v.nombre}"?`)) return;
    try {
      await campamentosAdapter.eliminarVehiculo(activeCampamento.id, v.id);
      if (selectedVehId === v.id) setSelectedVehId(null);
      await invalidate();
      showSnackbar({ message: "Vehículo eliminado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const ejecutarAsignacionLote = async (
    veh: VehiculoConPasajeros,
    inscripcionIds: string[],
    tramo: TramoVehiculoCampamentoDto,
    reemplazarExistente: boolean
  ) => {
    setBatchSubmitting(true);
    try {
      const res = await campamentosAdapter.asignarPasajerosLote(
        activeCampamento.id,
        veh.id,
        { inscripcionIds, tramo, reemplazarExistente }
      );
      await invalidate();
      setSelectedInscIds(new Set());
      setTrasladoConfirm(null);
      showSnackbar({
        message:
          res.trasladados > 0
            ? `${res.asignados} asignado${res.asignados === 1 ? "" : "s"} (${res.trasladados} trasladado${res.trasladados === 1 ? "" : "s"}).`
            : `${res.asignados} pasajero${res.asignados === 1 ? "" : "s"} asignado${res.asignados === 1 ? "" : "s"} en ${tramo}.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo completar la asignación.",
        tone: "error"
      });
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleAssignPassenger = async (
    veh: VehiculoConPasajeros,
    inscripcionId: string,
    reemplazarExistente = false
  ) => {
    if (!reemplazarExistente) {
      const conflictos = detectarConflictosEnTramo(
        asignacionesMap,
        veh.id,
        inscripcionId,
        assignTramo
      );
      if (conflictos.length > 0) {
        setTrasladoConfirm({
          vehiculo: veh,
          inscripcionIds: [inscripcionId],
          tramo: assignTramo,
          conflictos
        });
        return;
      }
    }

    const counts = getVehCounts(veh);
    const existing = veh.pasajeros.find((p) => p.inscripcionId === inscripcionId);
    const wantIda =
      assignTramo === "IDA" || assignTramo === "AMBOS"
        ? true
        : Boolean(existing?.viajaIda);
    const wantVuelta =
      assignTramo === "VUELTA" || assignTramo === "AMBOS"
        ? true
        : Boolean(existing?.viajaVuelta);

    if (
      (assignTramo === "IDA" || assignTramo === "AMBOS") &&
      !existing?.viajaIda &&
      counts.ida >= veh.capacidadAsientos
    ) {
      showSnackbar({
        message: `"${veh.nombre}" alcanzó su capacidad máxima en el tramo IDA (${counts.ida}/${veh.capacidadAsientos}).`,
        tone: "warning"
      });
      return;
    }
    if (
      (assignTramo === "VUELTA" || assignTramo === "AMBOS") &&
      !existing?.viajaVuelta &&
      counts.vuelta >= veh.capacidadAsientos
    ) {
      showSnackbar({
        message: `"${veh.nombre}" alcanzó su capacidad máxima en el tramo VUELTA (${counts.vuelta}/${veh.capacidadAsientos}).`,
        tone: "warning"
      });
      return;
    }

    void runOptimisticMutation<VehiculoConPasajeros[]>({
      queryClient,
      queryKey: ["vehiculos", activeCampamento.id],
      updater: (prev) =>
        prev.map((item) => {
          if (item.id !== veh.id) {
            if (!reemplazarExistente) return item;
            return {
              ...item,
              pasajeros: item.pasajeros
                .map((p) =>
                  p.inscripcionId !== inscripcionId
                    ? p
                    : {
                        ...p,
                        viajaIda:
                          assignTramo === "IDA" || assignTramo === "AMBOS"
                            ? false
                            : p.viajaIda,
                        viajaVuelta:
                          assignTramo === "VUELTA" || assignTramo === "AMBOS"
                            ? false
                            : p.viajaVuelta
                      }
                )
                .filter((p) => p.viajaIda || p.viajaVuelta)
            };
          }
          const idx = item.pasajeros.findIndex(
            (p) => p.inscripcionId === inscripcionId
          );
          if (idx >= 0) {
            const copy = [...item.pasajeros];
            copy[idx] = {
              ...copy[idx]!,
              viajaIda: wantIda,
              viajaVuelta: wantVuelta
            };
            return { ...item, pasajeros: copy };
          }
          return {
            ...item,
            pasajeros: [
              ...item.pasajeros,
              {
                inscripcionId,
                viajaIda: wantIda,
                viajaVuelta: wantVuelta,
                presenteIda: false,
                presenteVuelta: false
              }
            ]
          };
        }),
      mutationFn: () =>
        campamentosAdapter.asignarPasajero(activeCampamento.id, {
          vehiculoId: veh.id,
          inscripcionId,
          viajaIda: wantIda,
          viajaVuelta: wantVuelta,
          presenteIda: existing?.presenteIda ?? false,
          presenteVuelta: existing?.presenteVuelta ?? false,
          reemplazarExistente
        }),
      onError: (err) => {
        showSnackbar({
          message: err instanceof Error ? err.message : "No se pudo asignar.",
          tone: "error"
        });
      }
    }).catch(() => undefined);
  };

  const handleBatchAssignClick = () => {
    if (!activeVeh || selectedInscIds.size === 0) return;
    const ids = Array.from(selectedInscIds);
    const conflictos = ids.flatMap((id) =>
      detectarConflictosEnTramo(asignacionesMap, activeVeh.id, id, assignTramo)
    );
    if (conflictos.length > 0) {
      setTrasladoConfirm({
        vehiculo: activeVeh,
        inscripcionIds: ids,
        tramo: assignTramo,
        conflictos
      });
      return;
    }
    void ejecutarAsignacionLote(activeVeh, ids, assignTramo, false);
  };

  const handleRemovePassenger = async (
    veh: VehiculoConPasajeros,
    inscripcionId: string,
    tramo?: TramoVehiculoCampamentoDto
  ) => {
    void runOptimisticMutation<VehiculoConPasajeros[]>({
      queryClient,
      queryKey: ["vehiculos", activeCampamento.id],
      updater: (prev) =>
        prev.map((item) => {
          if (item.id !== veh.id) return item;
          if (!tramo || tramo === "AMBOS") {
            return {
              ...item,
              pasajeros: item.pasajeros.filter(
                (p) => p.inscripcionId !== inscripcionId
              )
            };
          }
          return {
            ...item,
            pasajeros: item.pasajeros
              .map((p) =>
                p.inscripcionId !== inscripcionId
                  ? p
                  : {
                      ...p,
                      viajaIda: tramo === "IDA" ? false : p.viajaIda,
                      viajaVuelta: tramo === "VUELTA" ? false : p.viajaVuelta
                    }
              )
              .filter((p) => p.viajaIda || p.viajaVuelta)
          };
        }),
      mutationFn: () =>
        campamentosAdapter.quitarPasajero(
          activeCampamento.id,
          veh.id,
          inscripcionId,
          tramo
        ),
      onError: (err) => {
        showSnackbar({
          message: err instanceof Error ? err.message : "No se pudo quitar.",
          tone: "error"
        });
      }
    }).catch(() => undefined);
  };

  const handleTogglePresente = async (
    vehId: string,
    inscripcionId: string,
    nextVal: boolean
  ) => {
    if (!canPaseLista) return;
    void runOptimisticMutation<VehiculoConPasajeros[]>({
      queryClient,
      queryKey: ["vehiculos", activeCampamento.id],
      invalidateOnSettle: false,
      updater: (prev) =>
        prev.map((item) => {
          if (item.id !== vehId) return item;
          return {
            ...item,
            pasajeros: item.pasajeros.map((p) =>
              p.inscripcionId !== inscripcionId
                ? p
                : tramoPase === "IDA"
                  ? { ...p, presenteIda: nextVal }
                  : { ...p, presenteVuelta: nextVal }
            )
          };
        }),
      mutationFn: () =>
        enqueuePaseLista({
          campamentoId: activeCampamento.id,
          vehiculoId: vehId,
          inscripcionId,
          ...(tramoPase === "IDA"
            ? { presenteIda: nextVal }
            : { presenteVuelta: nextVal })
        }),
      onError: (err) => {
        showSnackbar({
          message: err instanceof Error ? err.message : "No se pudo registrar.",
          tone: "error"
        });
      }
    }).catch(() => undefined);
  };

  const handleExportVehicle = async (
    v: VehiculoConPasajeros,
    fmt: "pdf" | "xlsx"
  ) => {
    try {
      const report = buildTransporteVehicleReport(
        activeCampamento.nombre,
        v,
        inscripciones
      );
      if (fmt === "xlsx") {
        await exportReportToExcel(report);
      } else {
        exportReportToPdf(report);
      }
      showSnackbar({
        message: `Lista de ${v.nombre} exportada en ${fmt.toUpperCase()}.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo exportar la lista.",
        tone: "error"
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
            <Bus className="h-5 w-5 text-[var(--primary)]" />
            <span>Transporte</span>
          </h1>
          <p className="text-[13px] tabular-nums text-[var(--text-muted)]">
            {totals.vehiculos} vehículo{totals.vehiculos === 1 ? "" : "s"} ·{" "}
            {totals.plazas} plazas · IDA {totals.ida} · VTA {totals.vuelta}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              disabled={syncingOffline || !isOnline}
              onClick={() => void onSyncNow()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-[13px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncingOffline ? "animate-spin" : ""}`}
              />
              <span>
                Sincronizar ({pendingSyncCount})
              </span>
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openCreateVeh}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo Vehículo</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <Card className="p-8 text-center text-[14px] text-[var(--text-muted)] shadow-none">
          Cargando vehículos y pasajeros...
        </Card>
      ) : vehiculos.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 border-dashed p-10 text-center shadow-none">
          <Bus className="h-8 w-8 text-[var(--text-muted)]" />
          <p className="text-[15px] font-semibold">
            Todavía no hay vehículos cargados
          </p>
          <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
            Registrá colectivos, trafics o autos particulares para asignar pasajeros y pasar lista offline.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openCreateVeh}
              className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Agregar primer vehículo</span>
            </button>
          )}
        </Card>
      ) : (() => {
        const selectVehicle = (vehId: string) => {
          setSelectedVehId(vehId);
          setAssignPage(1);
          setPasePage(1);
          setSelectedInscIds(new Set());
        };
        const renderVehicleChipPicker = (ariaLabel: string) => (
          <div className="flex min-w-0 items-center gap-2" aria-label={ariaLabel}>
            <div
              data-horizontal-scroll="true"
              className="no-scrollbar flex min-w-0 flex-1 touch-pan-x items-center gap-2 overflow-x-auto pb-0.5"
            >
              {vehiculos.map((v) => {
                const c = getVehCounts(v);
                const selected = activeVeh?.id === v.id;
                const VehIcon = v.tipo === "AUTO" ? Car : Bus;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => selectVehicle(v.id)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3 text-left transition ${
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--primary)]/40"
                    }`}
                  >
                    <VehIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-[13px] font-bold leading-tight">
                        {v.nombre}
                      </span>
                      <span className="block whitespace-nowrap text-[10.5px] tabular-nums opacity-80">
                        IDA {c.ida}/{v.capacidadAsientos} · VTA {c.vuelta}/{v.capacidadAsientos}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {vehiculos.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setVehiclePickerSearch("");
                  setVehiclePickerOpen(true);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
              >
                <span>Ver todos ({vehiculos.length})</span>
              </button>
            )}
          </div>
        );

        return (
        <SwipeableTabPager
          ariaLabel="Secciones de transporte"
          activeTabId={tab}
          onTabChange={setTab}
          disableViewportLock
          tabs={[
            {
              id: "resumen",
              label: `Resumen / Vehículos`,
              shortLabel: "Vehículos",
              count: vehiculos.length,
              icon: <Bus className="h-4 w-4" />,
              render: () => (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card className="p-3.5 shadow-none">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Vehículos
                  </p>
                  <p className="mt-1 text-[22px] font-extrabold tabular-nums">
                    {totals.vehiculos}
                  </p>
                </Card>
                <Card className="p-3.5 shadow-none">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Plazas totales
                  </p>
                  <p className="mt-1 text-[22px] font-extrabold tabular-nums">
                    {totals.plazas}
                  </p>
                </Card>
                <Card className="p-3.5 shadow-none">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Viajan IDA
                  </p>
                  <p className="mt-1 text-[22px] font-extrabold tabular-nums text-[var(--primary)]">
                    {totals.ida}
                  </p>
                </Card>
                <Card className="p-3.5 shadow-none">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Viajan VUELTA
                  </p>
                  <p className="mt-1 text-[22px] font-extrabold tabular-nums text-[var(--primary)]">
                    {totals.vuelta}
                  </p>
                </Card>
              </div>

              {/* Toolbar de densidad y paginación */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setDensityPersisted("compacta")}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold ${
                        vehDensity === "compacta"
                          ? "bg-[var(--primary)] text-white"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      <span>Compacta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDensityPersisted("expandida")}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold ${
                        vehDensity === "expandida"
                          ? "bg-[var(--primary)] text-white"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Expandida</span>
                    </button>
                  </div>
                  {vehDensity === "compacta" && vehSlice.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleExpandAllSlice}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          allSliceExpanded ? "rotate-180" : ""
                        }`}
                      />
                      <span>{allSliceExpanded ? "Colapsar todo" : "Expandir todo"}</span>
                    </button>
                  )}
                </div>

                <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
                  <span>Por página</span>
                  <select
                    value={vehPageSize}
                    onChange={(e) => {
                      setVehPageSize(Number(e.target.value));
                      setVehPage(1);
                    }}
                    className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] font-semibold tabular-nums text-[var(--text)]"
                  >
                    <option value={6}>6</option>
                    <option value={9}>9</option>
                    <option value={12}>12</option>
                  </select>
                </label>
              </div>

              {/* Mobile & Desktop Compacta: acordeón colapsable */}
              <div
                className={`divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
                  vehDensity === "expandida" ? "md:hidden" : ""
                }`}
              >
                {vehSlice.map((v) => {
                  const counts = getVehCounts(v);
                  const expanded = expandedVehIds.has(v.id);
                  const maxOcc =
                    v.tramo === "IDA"
                      ? counts.ida
                      : v.tramo === "VUELTA"
                        ? counts.vuelta
                        : Math.max(counts.ida, counts.vuelta);
                  const pct =
                    v.capacidadAsientos > 0
                      ? Math.min(100, Math.round((maxOcc / v.capacidadAsientos) * 100))
                      : 0;
                  const phone = sanitizePhone(v.responsableTelefono);
                  const waUrl = phone ? formatWhatsAppUrl(phone) : null;

                  return (
                    <div key={v.id}>
                      <button
                        type="button"
                        onClick={() => toggleVehExpanded(v.id)}
                        className="min-h-[72px] w-full px-3.5 py-3 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-[15px] font-semibold text-[var(--text)]">
                              {v.nombre}
                            </span>
                            <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-semibold">
                              {TIPO_LABELS[v.tipo]}
                            </span>
                            <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                              {v.tramo}
                            </span>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                              expanded ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                        <div className="mt-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums text-[var(--text-muted)]">
                            <span>
                              {v.tramo === "AMBOS"
                                ? `IDA ${counts.ida}/${v.capacidadAsientos} · VTA ${counts.vuelta}/${v.capacidadAsientos}`
                                : v.tramo === "IDA"
                                  ? `IDA ${counts.ida}/${v.capacidadAsientos} asientos`
                                  : `VUELTA ${counts.vuelta}/${v.capacidadAsientos} asientos`}
                            </span>
                            {v.responsableNombre && (
                              <span className="truncate">{v.responsableNombre}</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full bg-[var(--primary)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </button>

                      {expanded && (
                        <div className="space-y-3 border-t border-[var(--border)] bg-[var(--bg)]/50 px-3.5 pb-3.5 pt-3">
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Ocupación visual
                            </span>
                            <VehicleCardIllustration
                              tipo={v.tipo}
                              used={maxOcc}
                              capacity={v.capacidadAsientos}
                            />
                          </div>
                          {(v.tramo === "IDA" || v.tramo === "AMBOS") && (
                            <OccupancyBar
                              label="Ocupación IDA"
                              used={counts.ida}
                              total={v.capacidadAsientos}
                            />
                          )}
                          {(v.tramo === "VUELTA" || v.tramo === "AMBOS") && (
                            <OccupancyBar
                              label="Ocupación VUELTA"
                              used={counts.vuelta}
                              total={v.capacidadAsientos}
                            />
                          )}

                          {(v.responsableNombre || phone || v.patente) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                              <div className="min-w-0">
                                {v.responsableNombre && (
                                  <p className="font-semibold">{v.responsableNombre}</p>
                                )}
                                {v.patente && (
                                  <p className="text-[12px] text-[var(--text-muted)]">
                                    Patente: {v.patente}
                                  </p>
                                )}
                              </div>
                              {phone && (
                                <div className="flex gap-1.5">
                                  <a
                                    href={`tel:${phone}`}
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                                    aria-label="Llamar responsable"
                                  >
                                    <Phone className="h-4 w-4" />
                                  </a>
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700"
                                      aria-label="WhatsApp responsable"
                                    >
                                      <MessageCircle className="h-4 w-4" />
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVehId(v.id);
                                setTab("asignacion");
                              }}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[13px] font-semibold text-white"
                            >
                              <Users className="h-4 w-4" />
                              <span>Asignar pasajeros</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVehId(v.id);
                                setTab("pase_lista");
                              }}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold"
                            >
                              <ClipboardCheck className="h-4 w-4" />
                              <span>Lista</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleExportVehicle(v, "pdf")}
                              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-semibold"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportVehicle(v, "xlsx")}
                              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-semibold"
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                              <span>Excel</span>
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditVeh(v)}
                                  aria-label={`Editar ${v.nombre}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVeh(v)}
                                  aria-label={`Eliminar ${v.nombre}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-[var(--surface)] text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Expandida: tarjetas */}
              {vehDensity === "expandida" && (
                <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-3">
                {vehSlice.map((v) => {
                  const counts = getVehCounts(v);
                  const phone = sanitizePhone(v.responsableTelefono);
                  const waUrl = phone ? formatWhatsAppUrl(phone) : null;

                  return (
                    <Card
                      key={v.id}
                      className="flex flex-col justify-between gap-4 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="truncate text-[16px] font-bold">
                                {v.nombre}
                              </h3>
                              <span className="shrink-0 rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] font-semibold">
                                {TIPO_LABELS[v.tipo]}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                              {TRAMO_LABELS[v.tramo]}
                              {v.patente ? ` · Patente ${v.patente}` : ""}
                            </p>
                          </div>
                          {canManage && (
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => openEditVeh(v)}
                                aria-label={`Editar ${v.nombre}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVeh(v)}
                                aria-label={`Eliminar ${v.nombre}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 py-2">
                          <VehicleCardIllustration
                            tipo={v.tipo}
                            used={
                              v.tramo === "IDA"
                                ? counts.ida
                                : v.tramo === "VUELTA"
                                  ? counts.vuelta
                                  : Math.max(counts.ida, counts.vuelta)
                            }
                            capacity={v.capacidadAsientos}
                          />
                        </div>

                        <div className="space-y-2">
                          {(v.tramo === "IDA" || v.tramo === "AMBOS") && (
                            <OccupancyBar
                              label="IDA"
                              used={counts.ida}
                              total={v.capacidadAsientos}
                            />
                          )}
                          {(v.tramo === "VUELTA" || v.tramo === "AMBOS") && (
                            <OccupancyBar
                              label="VUELTA"
                              used={counts.vuelta}
                              total={v.capacidadAsientos}
                            />
                          )}
                        </div>

                        {(v.responsableNombre || phone) && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[12px]">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                                Responsable
                              </p>
                              <p className="truncate font-semibold">
                                {v.responsableNombre || phone}
                              </p>
                            </div>
                            {phone && (
                              <div className="flex shrink-0 gap-1">
                                <a
                                  href={`tel:${phone}`}
                                  aria-label="Llamar"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)]"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                </a>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="WhatsApp"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 border-t border-[var(--border)] pt-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVehId(v.id);
                              setTab("asignacion");
                            }}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-semibold text-white"
                          >
                            <Users className="h-3.5 w-3.5" />
                            <span>Asignar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVehId(v.id);
                              setTab("pase_lista");
                            }}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            <span>Pase de lista</span>
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleExportVehicle(v, "pdf")}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border)] text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportVehicle(v, "xlsx")}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border)] text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            <span>Excel</span>
                          </button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
                </div>
              )}

              <PaginationBar
                page={safeVehPage}
                totalPages={vehTotalPages}
                totalItems={vehiculos.length}
                pageSize={vehPageSize}
                itemLabel="vehículos"
                onChange={setVehPage}
              />
            </div>
              )
            },
            {
              id: "asignacion",
              label: "Asignación de Pasajeros",
              shortLabel: "Asignación",
              icon: <Users className="h-4 w-4" />,
              render: () => activeVeh ? (
            <div className={`space-y-4 ${selectedInscIds.size > 0 ? "pb-24" : ""}`}>
              <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  {renderVehicleChipPicker("Seleccionar vehículo para asignación")}

                  <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
                    {(["IDA", "VUELTA", "AMBOS"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAssignTramo(t)}
                        className={`min-h-[38px] flex-1 rounded-lg px-3 text-[12px] font-semibold ${
                          assignTramo === t
                            ? "bg-[var(--primary)] text-white"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: "Todos" },
                      { id: "ASIGNADOS", label: "En este" },
                      { id: "SIN_ASIGNAR", label: "Sin vehículo" },
                      { id: "SIN_IDA", label: "Sin IDA" },
                      { id: "SIN_VUELTA", label: "Sin VUELTA" },
                      { id: "OTRO_VEHICULO", label: "En otro" }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setAssignFilter(f.id);
                        setAssignPage(1);
                      }}
                      className={`min-h-[34px] rounded-full border px-3 text-[12px] font-semibold ${
                        assignFilter === f.id
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {(() => {
                  const c = getVehCounts(activeVeh);
                  return (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <OccupancyBar
                        label="Asignados IDA"
                        used={c.ida}
                        total={activeVeh.capacidadAsientos}
                      />
                      <OccupancyBar
                        label="Asignados VUELTA"
                        used={c.vuelta}
                        total={activeVeh.capacidadAsientos}
                      />
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={assignSearch}
                      onChange={(e) => {
                        setAssignSearch(e.target.value);
                        setAssignPage(1);
                      }}
                      placeholder="Buscar participante o DNI..."
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px] md:text-[14px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAssignFiltersOpen((o) => !o)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-semibold ${
                      assignFiltersOpen || activeFiltersCount > 0
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                    }`}
                  >
                    <Filter className="h-4 w-4" />
                    <span>Filtros</span>
                    {activeFiltersCount > 0 && (
                      <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {activeFiltersCount}
                      </span>
                    )}
                  </button>
                </div>

                {assignFiltersOpen && (
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        Rol
                      </label>
                      <select
                        value={assignRol}
                        onChange={(e) => {
                          setAssignRol(e.target.value as RolParticipanteCampamentoDto | "ALL");
                          setAssignPage(1);
                        }}
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px]"
                      >
                        <option value="ALL">Todos</option>
                        {(Object.keys(ROL_PARTICIPANTE_LABELS) as RolParticipanteCampamentoDto[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {ROL_PARTICIPANTE_LABELS[k]}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        Sexo
                      </label>
                      <select
                        value={assignSexo}
                        onChange={(e) => {
                          setAssignSexo(e.target.value as "ALL" | "M" | "F");
                          setAssignPage(1);
                        }}
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px]"
                      >
                        <option value="ALL">Todos</option>
                        <option value="F">Femenino</option>
                        <option value="M">Masculino</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        Edad mín.
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={assignEdadMin}
                        onChange={(e) => {
                          setAssignEdadMin(e.target.value);
                          setAssignPage(1);
                        }}
                        placeholder="0"
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        Edad máx.
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={assignEdadMax}
                        onChange={(e) => {
                          setAssignEdadMax(e.target.value);
                          setAssignPage(1);
                        }}
                        placeholder="99"
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] tabular-nums"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        Equipo
                      </label>
                      <select
                        value={assignEquipoId}
                        onChange={(e) => {
                          setAssignEquipoId(e.target.value);
                          setAssignPage(1);
                        }}
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px]"
                      >
                        <option value="">Todos</option>
                        {equiposLista.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                    {activeFiltersCount > 0 && (
                      <div className="col-span-full flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setAssignRol("ALL");
                            setAssignSexo("ALL");
                            setAssignEdadMin("");
                            setAssignEdadMax("");
                            setAssignEquipoId("");
                            setAssignPage(1);
                          }}
                          className="text-[12px] font-semibold text-[var(--primary)] hover:underline"
                        >
                          Limpiar filtros
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {canManage && assignRows.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[12px]">
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {assignRows.length} participante{assignRows.length === 1 ? "" : "s"} coinciden
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedInscIds(new Set(assignRows.map((r) => r.id)))
                        }
                        className="font-semibold text-[var(--primary)] hover:underline"
                      >
                        Seleccionar todos (filtrados)
                      </button>
                      {selectedInscIds.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedInscIds(new Set())}
                          className="font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          Deseleccionar ({selectedInscIds.size})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </Card>

              <Card className="divide-y divide-[var(--border)] overflow-hidden border-[var(--border)] bg-[var(--surface)] shadow-none">
                {assignSlice.length === 0 ? (
                  <p className="p-8 text-center text-[14px] text-[var(--text-muted)]">
                    No se encontraron participantes con estos filtros.
                  </p>
                ) : (
                  assignSlice.map((p) => {
                    const entry = activeVehPassMap.get(p.id);
                    const enEsteParaTramo = estaEnVehiculoParaTramo(entry, assignTramo);
                    const conflictos = detectarConflictosEnTramo(
                      asignacionesMap,
                      activeVeh.id,
                      p.id,
                      assignTramo
                    );
                    const isChecked = selectedInscIds.has(p.id);

                    return (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          {canManage && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedInscIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(p.id)) next.delete(p.id);
                                  else next.add(p.id);
                                  return next;
                                })
                              }
                              aria-label={`Seleccionar a ${p.apellido} ${p.nombre}`}
                              className="mt-1 h-4 w-4 shrink-0 rounded accent-[var(--primary)]"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold">
                              {p.apellido} {p.nombre}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] tabular-nums text-[var(--text-muted)]">
                              <span>{ROL_PARTICIPANTE_LABELS[p.rol]}</span>
                              {p.dni ? <span>· DNI {formatDNI(p.dni)}</span> : null}
                              {entry ? (
                                <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                                  En este:{" "}
                                  {entry.viajaIda && entry.viajaVuelta
                                    ? "IDA y VTA"
                                    : entry.viajaIda
                                      ? "IDA"
                                      : "VTA"}
                                </span>
                              ) : null}
                              {conflictos.map((c) => (
                                <span
                                  key={`${p.id}-${c.tramo}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  <span>
                                    En {c.vehiculoActualNombre} ·{" "}
                                    {c.tramo === "IDA" ? "IDA" : "VTA"}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        {canManage && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            {enEsteParaTramo ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemovePassenger(
                                    activeVeh,
                                    p.id,
                                    assignTramo
                                  )
                                }
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-3 text-[12px] font-semibold text-red-600"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                <span>Quitar ({assignTramo})</span>
                              </button>
                            ) : (
                              <>
                                {entry && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemovePassenger(activeVeh, p.id)
                                    }
                                    aria-label="Quitar de este vehículo"
                                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-red-200 px-2.5 text-[12px] font-semibold text-red-600"
                                  >
                                    <UserMinus className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAssignPassenger(activeVeh, p.id)
                                  }
                                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold ${
                                    conflictos.length > 0
                                      ? "border border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                                      : "bg-[var(--primary)] text-white"
                                  }`}
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  <span>
                                    {entry
                                      ? `Agregar (${assignTramo})`
                                      : conflictos.length > 0
                                        ? `Trasladar (${assignTramo})`
                                        : `Asignar (${assignTramo})`}
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </Card>

              <PaginationBar
                page={safeAssignPage}
                totalPages={assignTotalPages}
                totalItems={assignRows.length}
                pageSize={PAGE_SIZE}
                onChange={setAssignPage}
              />

              {/* Barra flotante inferior de selección múltiple */}
              {canManage && selectedInscIds.size > 0 && (
                <div
                  className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 px-4 pt-3 backdrop-blur md:left-[260px]"
                  style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
                >
                  <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px] font-semibold tabular-nums">
                      <span>
                        {selectedInscIds.size} seleccionado
                        {selectedInscIds.size === 1 ? "" : "s"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedInscIds(new Set())}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-muted)]"
                        aria-label="Limpiar selección"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={batchSubmitting}
                      onClick={handleBatchAssignClick}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>
                        {batchSubmitting
                          ? "Asignando..."
                          : `Asignar a ${activeVeh.nombre} (${assignTramo})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
              ) : null
            },
            {
              id: "pase_lista",
              label: "Pase de Lista",
              shortLabel: "Pase lista",
              icon: <ClipboardCheck className="h-4 w-4" />,
              render: () => activeVeh ? (
            <div className="space-y-4">
              {(!isOnline || pendingSyncCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <WifiOff className="h-4 w-4 shrink-0" />
                    <span>
                      {!isOnline
                        ? "Modo sin conexión: los cambios se guardan localmente y se sincronizarán al volver la señal."
                        : `Tenés ${pendingSyncCount} cambio${pendingSyncCount === 1 ? "" : "s"} pendiente${pendingSyncCount === 1 ? "" : "s"} de sincronizar.`}
                    </span>
                  </div>
                  {onSyncNow && isOnline && pendingSyncCount > 0 && (
                    <button
                      type="button"
                      disabled={syncingOffline}
                      onClick={() => void onSyncNow()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-700 px-3 text-[12px] font-semibold text-white disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncingOffline ? "animate-spin" : ""}`}
                      />
                      <span>Sincronizar ahora</span>
                    </button>
                  )}
                </div>
              )}

              <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  {renderVehicleChipPicker("Seleccionar vehículo para pase de lista")}

                  <div className="grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
                    {(["IDA", "VUELTA"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTramoPase(t);
                          setPasePage(1);
                        }}
                        className={`min-h-[40px] rounded-lg px-4 text-[13px] font-semibold ${
                          tramoPase === t
                            ? "bg-[var(--primary)] text-white"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        Tramo {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[14px] font-bold tabular-nums">
                    <span>
                      Presentes: {presentesCount} / {paseAllForTramo.length}
                    </span>
                    <span className="text-[12px] text-[var(--text-muted)]">
                      {paseAllForTramo.length > 0
                        ? `${Math.round((presentesCount / paseAllForTramo.length) * 100)}%`
                        : "0%"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all"
                      style={{
                        width: `${
                          paseAllForTramo.length > 0
                            ? Math.round((presentesCount / paseAllForTramo.length) * 100)
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={paseSearch}
                      onChange={(e) => {
                        setPaseSearch(e.target.value);
                        setPasePage(1);
                      }}
                      placeholder="Buscar pasajero o DNI..."
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px] md:text-[14px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSoloFaltantes((v) => !v);
                      setPasePage(1);
                    }}
                    className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-[13px] font-semibold ${
                      soloFaltantes
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    <span>Solo faltantes</span>
                  </button>
                </div>
              </Card>

              <Card className="divide-y divide-[var(--border)] overflow-hidden border-[var(--border)] bg-[var(--surface)] shadow-none">
                {paseSlice.length === 0 ? (
                  <p className="p-8 text-center text-[14px] text-[var(--text-muted)]">
                    {soloFaltantes
                      ? "Todos los pasajeros ya están presentes en este tramo."
                      : "Sin pasajeros asignados en este tramo."}
                  </p>
                ) : (
                  paseSlice.map(({ pasajero, insc }) => {
                    const presente =
                      tramoPase === "IDA"
                        ? pasajero.presenteIda
                        : pasajero.presenteVuelta;
                    const emergTel = sanitizePhone(
                      insc.telefonoEmergencia ?? insc.contactoEmergenciaTelefono
                    );

                    return (
                      <div
                        key={pasajero.inscripcionId}
                        className="flex min-h-[58px] items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-[var(--text)]">
                            {insc.apellido} {insc.nombre}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] tabular-nums text-[var(--text-muted)]">
                            <span>{ROL_PARTICIPANTE_LABELS[insc.rol]}</span>
                            {insc.dni && <span>· {formatDNI(insc.dni)}</span>}
                            {!presente && emergTel && (
                              <a
                                href={`tel:${emergTel}`}
                                className="inline-flex items-center gap-1 font-semibold text-[var(--primary)]"
                              >
                                <Phone className="h-3 w-3" />
                                <span>{emergTel}</span>
                              </a>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canPaseLista}
                          onClick={() =>
                            handleTogglePresente(
                              activeVeh.id,
                              pasajero.inscripcionId,
                              !presente
                            )
                          }
                          className={`inline-flex min-h-[44px] min-w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-semibold transition-colors disabled:opacity-60 ${
                            presente
                              ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                              : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                          }`}
                        >
                          {presente ? (
                            <>
                              <Check className="h-4 w-4" />
                              <span>Subió</span>
                            </>
                          ) : (
                            <>
                              <Clock className="h-4 w-4 text-[var(--text-muted)]" />
                              <span>Pendiente</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </Card>

              <PaginationBar
                page={safePasePage}
                totalPages={paseTotalPages}
                totalItems={paseFiltered.length}
                pageSize={PAGE_SIZE}
                onChange={setPasePage}
              />
            </div>
              ) : null
            }
          ]}
        />
        );
      })()}

      {/* BottomSheet buscable de selección de vehículos (Ver todos) */}
      <BottomSheet
        open={vehiclePickerOpen}
        onClose={() => setVehiclePickerOpen(false)}
        title="Seleccionar vehículo"
        subtitle={`${vehiculos.length} vehículos disponibles`}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={vehiclePickerSearch}
              onChange={(e) => setVehiclePickerSearch(e.target.value)}
              placeholder="Buscar vehículo por nombre, tipo o responsable..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px]"
            />
          </div>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {vehiculos
              .filter((v) => {
                const q = normalizeSearch(vehiclePickerSearch);
                if (!q) return true;
                return normalizeSearch(
                  `${v.nombre} ${TIPO_LABELS[v.tipo]} ${v.responsableNombre ?? ""}`
                ).includes(q);
              })
              .map((v) => {
                const c = getVehCounts(v);
                const selected = activeVeh?.id === v.id;
                const VehIcon = v.tipo === "AUTO" ? Car : Bus;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVehId(v.id);
                      setAssignPage(1);
                      setPasePage(1);
                      setSelectedInscIds(new Set());
                      setVehiclePickerOpen(false);
                    }}
                    className={`flex min-h-[54px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition ${
                      selected
                        ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "hover:bg-[var(--bg)]/60"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                      <VehIcon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-bold">
                        {v.nombre}
                      </span>
                      <span className="block truncate text-[12px] tabular-nums text-[var(--text-muted)]">
                        {TIPO_LABELS[v.tipo]} · IDA {c.ida}/{v.capacidadAsientos} · VTA {c.vuelta}/{v.capacidadAsientos}
                        {v.responsableNombre ? ` · ${v.responsableNombre}` : ""}
                      </span>
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
          </div>
        </div>
      </BottomSheet>

      {/* Modal Crear / Editar Vehículo */}
      <BottomSheet
        open={vehSheetOpen}
        onClose={() => setVehSheetOpen(false)}
        title={editingVeh ? "Editar Vehículo" : "Nuevo Vehículo"}
      >
        <form onSubmit={handleSaveVeh} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Nombre del vehículo</label>
            <input
              type="text"
              required
              value={vNombre}
              onChange={(e) => setVNombre(e.target.value)}
              placeholder="Ej. Colectivo Principal o Auto Gabi"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Tipo</label>
              <select
                value={vTipo}
                onChange={(e) => setVTipo(e.target.value as TipoVehiculoCampamentoDto)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                {(Object.keys(TIPO_LABELS) as TipoVehiculoCampamentoDto[]).map((k) => (
                  <option key={k} value={k}>
                    {TIPO_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Capacidad</label>
              <input
                type="number"
                min={1}
                required
                value={vCap}
                onChange={(e) => setVCap(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Tramo</label>
              <select
                value={vTramo}
                onChange={(e) => setVTramo(e.target.value as TramoVehiculoCampamentoDto)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                <option value="AMBOS">IDA y VUELTA</option>
                <option value="IDA">Solo IDA</option>
                <option value="VUELTA">Solo VUELTA</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Patente (opcional)</label>
            <input
              type="text"
              value={vPatente}
              onChange={(e) => setVPatente(e.target.value)}
              placeholder="AA 123 BB"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          {/* Responsable: combobox buscable o externo manual */}
          <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[13px] font-semibold">
                Responsable del vehículo (opcional)
              </label>
              <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setVRespModo("inscripto")}
                  className={`rounded-md px-2.5 py-1 ${
                    vRespModo === "inscripto"
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Participante
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVRespModo("manual");
                    setVRespInscripcionId(null);
                  }}
                  className={`rounded-md px-2.5 py-1 ${
                    vRespModo === "manual"
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Externo / Manual
                </button>
              </div>
            </div>

            {vRespModo === "inscripto" ? (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={vRespQuery}
                  onFocus={() => setVRespDropdownOpen(true)}
                  onChange={(e) => {
                    setVRespQuery(e.target.value);
                    setVRespInscripcionId(null);
                    setVRespDropdownOpen(true);
                  }}
                  placeholder="Buscar inscripto por nombre o DNI..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[16px] md:text-[14px]"
                />
                {vRespDropdownOpen && respFiltered.length > 0 && (
                  <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-md">
                    {respFiltered.map((insc) => {
                      const tel =
                        sanitizePhone(insc.telefono) ||
                        sanitizePhone(insc.telefonoEmergencia) ||
                        sanitizePhone(insc.contactoEmergenciaTelefono) ||
                        "";
                      return (
                        <button
                          key={insc.id}
                          type="button"
                          onClick={() => {
                            const nombreFull =
                              `${insc.apellido} ${insc.nombre}`.trim();
                            setVRespInscripcionId(insc.id);
                            setVRespQuery(nombreFull);
                            setVRespNombre(nombreFull);
                            setVRespTel(tel);
                            setVRespDropdownOpen(false);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2 text-left text-[13px] last:border-b-0 hover:bg-[var(--primary-soft)]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--text)]">
                              {insc.apellido} {insc.nombre}
                            </p>
                            <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                              {ROL_PARTICIPANTE_LABELS[insc.rol]}
                              {insc.dni ? ` · DNI ${formatDNI(insc.dni)}` : ""}
                            </p>
                          </div>
                          {tel && (
                            <span className="shrink-0 text-[11px] tabular-nums text-[var(--primary)]">
                              {tel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={vRespNombre}
                onChange={(e) => setVRespNombre(e.target.value)}
                placeholder="Nombre del referente"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] md:text-[14px]"
              />
              <input
                type="tel"
                value={vRespTel}
                onChange={(e) => setVRespTel(e.target.value)}
                placeholder="Teléfono (ej. 351...)"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums md:text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">
              Observaciones (opcional)
            </label>
            <textarea
              rows={2}
              value={vObs}
              onChange={(e) => setVObs(e.target.value)}
              placeholder="Punto de encuentro, horario de salida, equipaje..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingVeh}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
          >
            {savingVeh
              ? "Guardando..."
              : editingVeh
                ? "Guardar cambios"
                : "Crear vehículo"}
          </button>
        </form>
      </BottomSheet>
      {/* Modal Confirmación de Traslado por conflicto de tramo */}
      <BottomSheet
        open={Boolean(trasladoConfirm)}
        onClose={() => setTrasladoConfirm(null)}
        title="Confirmar traslado de vehículo"
      >
        {trasladoConfirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Hay {trasladoConfirm.conflictos.length} asignación
                  {trasladoConfirm.conflictos.length === 1 ? "" : "es"} previa
                  {trasladoConfirm.conflictos.length === 1 ? "" : "s"} en otro
                  vehículo para el tramo {trasladoConfirm.tramo}.
                </p>
                <p className="text-[12px]">
                  Al confirmar, se quitará únicamente el tramo en conflicto del
                  vehículo anterior y se asignará a{" "}
                  <strong>{trasladoConfirm.vehiculo.nombre}</strong>.
                </p>
              </div>
            </div>

            <div className="max-h-52 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
              {trasladoConfirm.conflictos.map((c, idx) => {
                const insc = inscById.get(c.inscripcionId);
                return (
                  <div
                    key={`${c.inscripcionId}-${c.tramo}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"
                  >
                    <span className="truncate font-semibold">
                      {insc ? `${insc.apellido} ${insc.nombre}` : c.inscripcionId}
                    </span>
                    <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                      {c.vehiculoActualNombre} ({c.tramo}) →{" "}
                      {trasladoConfirm.vehiculo.nombre}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setTrasladoConfirm(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] text-[13px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => {
                  const ctx = trasladoConfirm;
                  if (ctx.inscripcionIds.length === 1) {
                    setTrasladoConfirm(null);
                    void handleAssignPassenger(
                      ctx.vehiculo,
                      ctx.inscripcionIds[0]!,
                      true
                    );
                  } else {
                    void ejecutarAsignacionLote(
                      ctx.vehiculo,
                      ctx.inscripcionIds,
                      ctx.tramo,
                      true
                    );
                  }
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-amber-600 text-[13px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {batchSubmitting ? "Trasladando..." : "Confirmar traslado"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

function OccupancyBar({
  label,
  used,
  total
}: {
  label: string;
  used: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const full = total > 0 && used >= total;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[12px] tabular-nums">
        <span className="font-medium text-[var(--text-muted)]">{label}</span>
        <span className="font-bold text-[var(--text)]">
          {used} / {total} ({pct}%)
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${pct}%`,
            backgroundColor: full ? "#D97706" : "var(--primary)"
          }}
        />
      </div>
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  itemLabel,
  onChange
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  itemLabel?: string;
  onChange: (next: number) => void;
}) {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums text-[var(--text-muted)]">
      <span>
        Mostrando {start}–{end} de {totalItems}
        {itemLabel ? ` ${itemLabel}` : ""}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          aria-label="Página anterior"
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Anterior</span>
        </button>
        <span className="px-1 font-semibold text-[var(--text)]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          aria-label="Página siguiente"
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
        >
          <span className="hidden sm:inline">Siguiente</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
