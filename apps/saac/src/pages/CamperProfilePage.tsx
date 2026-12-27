import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Bus,
  Calendar,
  Copy,
  Crown,
  Edit3,
  FileText,
  HeartPulse,
  Link2,
  MessageCircle,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  Save,
  ShieldAlert,
  Trash2,
  User,
  Users,
  Wallet
} from "lucide-react";
import {
  calcAgeFromIso,
  computeInstallmentBreakdown,
  hasRealDni
} from "@/adapters/campamentos-view.adapter";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "@/components/mobile/ActionBottomSheet";
import { RegistrarMovimientoModal } from "@/components/modals/RegistrarMovimientoModal";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { PaymentStatusBadge, StatusBadge } from "@/components/ui/StatusBadge";
import {
  useGruposQuery,
  useMovimientosQuery,
  usePagosQuery,
  usePlanesCuotasQuery,
  useResumenFinancieroQuery,
  useVehiculosQuery
} from "@/hooks/useCampamentosQueries";
import { formatARS, formatDateAR, formatDNI, toNumber } from "@/lib/format";
import { campPermisos } from "@/lib/permissions";
import {
  downloadPaymentReceiptPdf,
  formatMedioPagoLabel,
  formatReceiptWhatsAppText,
  type PaymentReceiptData
} from "@/lib/receipt-generator";
import { cn } from "@/lib/utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  formatWhatsAppUrl,
  ROL_PARTICIPANTE_LABELS,
  sanitizePhone,
  type CampamentoListItem,
  type InscripcionDetalle
} from "@/types/campamentos";

type ProfileTab = "datos" | "salud" | "cuenta";

function normalizePhoneDigits(phone?: string | null): string {
  return (sanitizePhone(phone) ?? "").replace(/\D/g, "");
}

function sexoLabel(sexo?: string | null): string {
  const s = (sexo ?? "").trim().toUpperCase();
  if (s === "M" || s === "MASCULINO") return "Masculino";
  if (s === "F" || s === "FEMENINO") return "Femenino";
  return "Sin especificar";
}

export function CamperProfilePage({
  activeCampamento,
  inscripcion,
  onBack
}: {
  activeCampamento: CampamentoListItem;
  inscripcion: InscripcionDetalle;
  onBack: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const { activeCamperInitialTab } = useAppStore();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isArchived = activeCampamento.estado === "ARCHIVADO";
  const canEditIdentidad =
    campPermisos.editarIdentidad(rol, accesoTotal) && !isArchived;
  const canEditSaludModal =
    !isArchived && (accesoTotal || rol === "ADMIN_CAMPAMENTO" || rol === "MEDICO");
  const canVerSalud = campPermisos.verSalud(rol, accesoTotal);
  const canVerFinanzas = campPermisos.verFinanzas(rol, accesoTotal);
  const canOperateFinance =
    campPermisos.operarFinanzas(rol, accesoTotal) && !isArchived;

  const [tab, setTab] = useState<ProfileTab>(activeCamperInitialTab ?? "datos");

  useEffect(() => {
    setTab(activeCamperInitialTab ?? "datos");
  }, [activeCamperInitialTab, inscripcion.id]);

  // Queries
  const { data: grupos = [] } = useGruposQuery(activeCampamento.id);
  const { data: vehiculos = [] } = useVehiculosQuery(activeCampamento.id);
  const { data: resumen } = useResumenFinancieroQuery(
    activeCampamento.id,
    canVerFinanzas
  );
  const { data: pagos = [] } = usePagosQuery(
    activeCampamento.id,
    canVerFinanzas && tab === "cuenta"
  );
  const { data: movimientos = [] } = useMovimientosQuery(
    activeCampamento.id,
    canVerFinanzas && tab === "cuenta"
  );
  const { data: planes = [] } = usePlanesCuotasQuery(
    activeCampamento.id,
    canVerFinanzas && tab === "cuenta"
  );

  // Modals / Sheets
  const [tutorSheetOpen, setTutorSheetOpen] = useState(false);
  const [editIdentidadOpen, setEditIdentidadOpen] = useState(false);
  const [editSaludOpen, setEditSaludOpen] = useState(false);
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [customTariffOpen, setCustomTariffOpen] = useState(false);
  const [planEditorOpen, setPlanEditorOpen] = useState(false);
  const [openReceiptKey, setOpenReceiptKey] = useState<string | null>(null);
  const receiptMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openReceiptKey) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        receiptMenuRef.current &&
        !receiptMenuRef.current.contains(e.target as Node)
      ) {
        setOpenReceiptKey(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [openReceiptKey]);

  // Form state: Identidad
  const [nombre, setNombre] = useState(inscripcion.nombre);
  const [apellido, setApellido] = useState(inscripcion.apellido);
  const [dni, setDni] = useState(inscripcion.dni ?? "");
  const [fechaNacimiento, setFechaNacimiento] = useState(
    inscripcion.fechaNacimiento ?? ""
  );
  const [sexo, setSexo] = useState(inscripcion.sexo ?? "");
  const [telefono, setTelefono] = useState(inscripcion.telefono ?? "");
  const [domicilio, setDomicilio] = useState(inscripcion.domicilio ?? "");
  const [tutorNombre, setTutorNombre] = useState(inscripcion.tutorNombre ?? "");
  const [telefonoEmergencia, setTelefonoEmergencia] = useState(
    inscripcion.telefonoEmergencia ?? ""
  );
  const [savingId, setSavingId] = useState(false);

  // Form state: Salud
  const [obraSocial, setObraSocial] = useState(inscripcion.obraSocial ?? "");
  const [grupoSanguineo, setGrupoSanguineo] = useState(
    inscripcion.grupoSanguineo ?? ""
  );
  const [alergias, setAlergias] = useState(inscripcion.alergias ?? "");
  const [restricciones, setRestricciones] = useState(
    inscripcion.restriccionesAlimentarias ?? ""
  );
  const [menuEspecial, setMenuEspecial] = useState(
    inscripcion.menuEspecial ?? ""
  );
  const [medicacion, setMedicacion] = useState(inscripcion.medicacion ?? "");
  const [observacionesMedicas, setObservacionesMedicas] = useState(
    inscripcion.observacionesMedicas ?? ""
  );
  const [savingSalud, setSavingSalud] = useState(false);

  // Form state: Tarifa diferenciada
  const [tariffInput, setTariffInput] = useState(
    inscripcion.costoPersonalizado ?? ""
  );
  const [savingTariff, setSavingTariff] = useState(false);

  // Form state: Plan de cuotas
  const [selectedPlanId, setSelectedPlanId] = useState(
    inscripcion.planCuotasId ?? ""
  );
  const [savingPlan, setSavingPlan] = useState(false);

  useEffect(() => {
    setNombre(inscripcion.nombre);
    setApellido(inscripcion.apellido);
    setDni(inscripcion.dni ?? "");
    setFechaNacimiento(inscripcion.fechaNacimiento ?? "");
    setSexo(inscripcion.sexo ?? "");
    setTelefono(inscripcion.telefono ?? "");
    setDomicilio(inscripcion.domicilio ?? "");
    setTutorNombre(inscripcion.tutorNombre ?? "");
    setTelefonoEmergencia(inscripcion.telefonoEmergencia ?? "");
    setObraSocial(inscripcion.obraSocial ?? "");
    setGrupoSanguineo(inscripcion.grupoSanguineo ?? "");
    setAlergias(inscripcion.alergias ?? "");
    setRestricciones(inscripcion.restriccionesAlimentarias ?? "");
    setMenuEspecial(inscripcion.menuEspecial ?? "");
    setMedicacion(inscripcion.medicacion ?? "");
    setObservacionesMedicas(inscripcion.observacionesMedicas ?? "");
    setTariffInput(inscripcion.costoPersonalizado ?? "");
    setSelectedPlanId(inscripcion.planCuotasId ?? "");
  }, [inscripcion]);

  const age = calcAgeFromIso(inscripcion.fechaNacimiento);
  const dniValido = hasRealDni(inscripcion.dni);
  const tutorDisplayNombre =
    inscripcion.tutorNombre?.trim() ||
    inscripcion.contactoEmergenciaNombre?.trim() ||
    null;
  const tutorPhoneRaw =
    inscripcion.telefonoEmergencia?.trim() ||
    inscripcion.contactoEmergenciaTelefono?.trim() ||
    null;
  const tutorPhoneSanitized = sanitizePhone(tutorPhoneRaw);
  const rawPersonalPhone = sanitizePhone(inscripcion.telefono);
  const personalPhone =
    rawPersonalPhone &&
    normalizePhoneDigits(rawPersonalPhone).length >= 7 &&
    (!tutorPhoneSanitized ||
      normalizePhoneDigits(rawPersonalPhone) !==
        normalizePhoneDigits(tutorPhoneSanitized))
      ? rawPersonalPhone
      : null;

  const personalWaUrl = formatWhatsAppUrl(personalPhone);
  const tutorWaUrl = formatWhatsAppUrl(tutorPhoneSanitized);

  // Groups 2x2 lookup
  const findGroupInfo = (
    tipo: "EQUIPO" | "HABITACION" | "DEVOCIONAL" | "SERVICIO"
  ) => {
    const match = grupos.find(
      (g) => g.tipo === tipo && g.integrantesIds.includes(inscripcion.id)
    );
    if (!match) return null;
    return {
      nombre: match.nombre,
      color: match.color || null,
      esCapitan: Boolean(match.capitanesIds?.includes(inscripcion.id))
    };
  };

  const equipoInfo = findGroupInfo("EQUIPO");
  const habitacionInfo = findGroupInfo("HABITACION");
  const devocionalInfo = findGroupInfo("DEVOCIONAL");
  const servicioInfo = findGroupInfo("SERVICIO");

  // Transport IDA / VUELTA lookup
  const transportIda = useMemo(() => {
    for (const v of vehiculos) {
      const p = v.pasajeros.find(
        (px) => px.inscripcionId === inscripcion.id && px.viajaIda
      );
      if (p) return { vehiculo: v, presente: p.presenteIda };
    }
    return null;
  }, [inscripcion.id, vehiculos]);

  const transportVuelta = useMemo(() => {
    for (const v of vehiculos) {
      const p = v.pasajeros.find(
        (px) => px.inscripcionId === inscripcion.id && px.viajaVuelta
      );
      if (p) return { vehiculo: v, presente: p.presenteVuelta };
    }
    return null;
  }, [inscripcion.id, vehiculos]);

  // Finance account data
  const estadoCuenta = resumen?.estadosCuenta.find(
    (e) => e.inscripcionId === inscripcion.id
  );
  const assignedPlanId =
    estadoCuenta?.planCuotasId ?? inscripcion.planCuotasId ?? null;
  const assignedPlan = useMemo(
    () =>
      assignedPlanId
        ? planes.find((p) => p.id === assignedPlanId) ?? null
        : null,
    [assignedPlanId, planes]
  );
  const cuotasBreakdown = useMemo(() => {
    if (!assignedPlan || !estadoCuenta) return [];
    return computeInstallmentBreakdown(assignedPlan, estadoCuenta.totalCreditos);
  }, [assignedPlan, estadoCuenta]);

  const baseTariffForRole =
    inscripcion.rol === "PROFE"
      ? activeCampamento.costoProfe
      : activeCampamento.costoBase;
  const hasCustomTariff =
    inscripcion.costoPersonalizado !== null &&
    inscripcion.costoPersonalizado !== undefined &&
    String(inscripcion.costoPersonalizado).trim() !== "";

  // Person history: direct payments + sales + scholarships
  const personHistory = useMemo(() => {
    const items: Array<{
      key: string;
      id: string;
      kind: "PAGO" | "VENTA" | "BECA";
      fecha: string;
      concepto: string;
      medioPago: string | null;
      comprobante: string | null;
      cuotaNumero: number | null;
      monto: string | number;
    }> = [];

    for (const p of pagos) {
      if (p.inscripcionId !== inscripcion.id) continue;
      items.push({
        key: `PAGO-${p.id}`,
        id: p.id,
        kind: "PAGO",
        fecha: p.fecha,
        concepto:
          p.concepto?.trim() ||
          (p.cuotaNumero ? `Pago Cuota ${p.cuotaNumero}` : "Pago directo"),
        medioPago: p.medioPago ?? "EFECTIVO",
        comprobante: p.comprobante ?? null,
        cuotaNumero: p.cuotaNumero ?? null,
        monto: p.monto
      });
    }

    for (const m of movimientos) {
      if (m.inscripcionId !== inscripcion.id) continue;
      if (m.tipo === "VENTA") {
        items.push({
          key: `VENTA-${m.id}`,
          id: m.id,
          kind: "VENTA",
          fecha: m.fecha,
          concepto: m.descripcion,
          medioPago: m.medioPago ?? null,
          comprobante: null,
          cuotaNumero: null,
          monto: m.monto
        });
      } else if (m.tipo === "AJUSTE" && m.categoria === "SUBSIDIO_OFRENDA") {
        items.push({
          key: `BECA-${m.id}`,
          id: m.id,
          kind: "BECA",
          fecha: m.fecha,
          concepto: m.descripcion || "Beca de Ofrenda",
          medioPago: "OFRENDA",
          comprobante: null,
          cuotaNumero: null,
          monto: m.monto
        });
      }
    }

    return items.sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [inscripcion.id, movimientos, pagos]);

  const invalidateFinanceAndInsc = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["finanzas-resumen", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["pagos", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["movimientos", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["reporte-financiero", activeCampamento.id]
      })
    ]);
  };

  const handleSaveIdentidad = async (e: FormEvent) => {
    e.preventDefault();
    setSavingId(true);
    try {
      await campamentosAdapter.actualizarIdentidad(
        activeCampamento.id,
        inscripcion.id,
        {
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          dni: dni.replace(/\D/g, "") || null,
          fechaNacimiento: fechaNacimiento || null,
          sexo: (sexo || null) as "MASCULINO" | "FEMENINO" | null,
          telefono: sanitizePhone(telefono),
          domicilio: domicilio.trim() || null,
          tutorNombre: tutorNombre.trim() || null,
          telefonoEmergencia: sanitizePhone(telefonoEmergencia)
        }
      );
      await queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      });
      setEditIdentidadOpen(false);
      showSnackbar({
        message: "Datos personales actualizados en SAMI.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudieron guardar los datos.",
        tone: "error"
      });
    } finally {
      setSavingId(false);
    }
  };

  const handleSaveSalud = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSalud(true);
    try {
      await campamentosAdapter.actualizarSalud(
        activeCampamento.id,
        inscripcion.id,
        {
          obraSocial: obraSocial.trim() || null,
          grupoSanguineo: grupoSanguineo.trim() || null,
          alergias: alergias.trim() || null,
          restriccionesAlimentarias: restricciones.trim() || null,
          menuEspecial: menuEspecial.trim() || null,
          medicacion: medicacion.trim() || null,
          observacionesMedicas: observacionesMedicas.trim() || null
        }
      );
      await queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      });
      setEditSaludOpen(false);
      showSnackbar({ message: "Ficha médica actualizada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar.",
        tone: "error"
      });
    } finally {
      setSavingSalud(false);
    }
  };

  const handleSaveCustomTariff = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTariff(true);
    try {
      const trimmed = tariffInput.trim();
      const value = trimmed === "" ? null : Number(trimmed);
      if (value !== null && (!Number.isFinite(value) || value < 0)) {
        showSnackbar({
          message: "Ingresá un monto válido mayor o igual a 0.",
          tone: "warning"
        });
        setSavingTariff(false);
        return;
      }
      await campamentosAdapter.actualizarInscripcion(
        activeCampamento.id,
        inscripcion.id,
        { costoPersonalizado: value }
      );
      await invalidateFinanceAndInsc();
      setCustomTariffOpen(false);
      showSnackbar({
        message:
          value === null
            ? "Se restableció la tarifa base del campamento."
            : "Tarifa diferenciada guardada y saldo recalculado.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la tarifa.",
        tone: "error"
      });
    } finally {
      setSavingTariff(false);
    }
  };

  const handleClearCustomTariff = async () => {
    setSavingTariff(true);
    try {
      await campamentosAdapter.actualizarInscripcion(
        activeCampamento.id,
        inscripcion.id,
        { costoPersonalizado: null }
      );
      await invalidateFinanceAndInsc();
      setTariffInput("");
      setCustomTariffOpen(false);
      showSnackbar({
        message: "Tarifa diferenciada quitada. Se aplica tarifa base.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo quitar la tarifa.",
        tone: "error"
      });
    } finally {
      setSavingTariff(false);
    }
  };

  const handleSavePlan = async () => {
    setSavingPlan(true);
    try {
      await campamentosAdapter.asignarPlanCuotas(activeCampamento.id, {
        inscripcionIds: [inscripcion.id],
        planCuotasId: selectedPlanId || null
      });
      await invalidateFinanceAndInsc();
      setPlanEditorOpen(false);
      showSnackbar({
        message: selectedPlanId
          ? "Plan de cuotas asignado."
          : "Se quitó el plan de cuotas.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo actualizar el plan.",
        tone: "error"
      });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleAnularHistoryItem = async (item: (typeof personHistory)[number]) => {
    if (item.kind === "PAGO") {
      const motivo = window.prompt(
        "Ingresá el motivo de anulación del pago (mínimo 3 caracteres):"
      );
      if (!motivo || motivo.trim().length < 3) return;
      try {
        await campamentosAdapter.anularPago(activeCampamento.id, item.id, {
          motivo: motivo.trim()
        });
        await invalidateFinanceAndInsc();
        showSnackbar({ message: "Pago anulado y auditado.", tone: "success" });
      } catch (err) {
        showSnackbar({
          message:
            err instanceof Error ? err.message : "No se pudo anular el pago.",
          tone: "error"
        });
      }
      return;
    }

    if (!window.confirm("¿Anular y eliminar este movimiento de la cuenta?")) {
      return;
    }
    try {
      await campamentosAdapter.eliminarMovimiento(activeCampamento.id, item.id);
      await invalidateFinanceAndInsc();
      showSnackbar({ message: "Movimiento eliminado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const buildReceiptFromItem = (
    item: (typeof personHistory)[number]
  ): PaymentReceiptData => ({
    pagoId: item.id,
    comprobante: item.comprobante,
    fecha: item.fecha,
    campamentoNombre: activeCampamento.nombre,
    participanteNombre: `${inscripcion.apellido} ${inscripcion.nombre}`.trim(),
    participanteDni: inscripcion.dni,
    concepto: item.concepto,
    cuotaNumero: item.cuotaNumero,
    medioPago: item.medioPago,
    montoAbonado: item.monto,
    saldoPendienteActualizado: estadoCuenta?.saldoPendiente ?? "0.00"
  });

  const handleCopyWhatsApp = async (item: (typeof personHistory)[number]) => {
    setOpenReceiptKey(null);
    try {
      await navigator.clipboard.writeText(
        formatReceiptWhatsAppText(buildReceiptFromItem(item))
      );
      showSnackbar({
        message: "Comprobante copiado para enviar por WhatsApp.",
        tone: "success"
      });
    } catch {
      showSnackbar({
        message: "No se pudo copiar al portapapeles.",
        tone: "error"
      });
    }
  };

  const tutorActions: ActionSheetItem[] = [
    ...(tutorPhoneSanitized
      ? [
          {
            id: "call-tutor",
            label: "Llamar al tutor / emergencia",
            description: tutorPhoneSanitized,
            icon: PhoneCall,
            tone: "pine" as const,
            onClick: () => {
              window.location.href = `tel:${tutorPhoneSanitized}`;
            }
          }
        ]
      : []),
    ...(tutorWaUrl
      ? [
          {
            id: "wa-tutor",
            label: "WhatsApp al tutor",
            description: tutorDisplayNombre
              ? `Enviar mensaje a ${tutorDisplayNombre}`
              : tutorPhoneSanitized ?? undefined,
            icon: MessageCircle,
            tone: "pine" as const,
            onClick: () => {
              window.open(tutorWaUrl, "_blank", "noopener,noreferrer");
            }
          }
        ]
      : []),
    {
      id: "go-health",
      label: "Ver ficha médica (Salud)",
      description: "Obra social, alergias y medicación",
      icon: HeartPulse,
      tone: "default",
      onClick: () => setTab("salud")
    }
  ];

  const hasMedicalData = Boolean(
    inscripcion.alergias?.trim() ||
      inscripcion.restriccionesAlimentarias?.trim() ||
      inscripcion.menuEspecial?.trim() ||
      inscripcion.medicacion?.trim()
  );

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver a Campamentistas</span>
      </button>

      {/* Cabecera de lectura rica */}
      <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-[var(--text)] sm:text-[24px]">
                {inscripcion.apellido} {inscripcion.nombre}
              </h1>
              <StatusBadge
                label={ROL_PARTICIPANTE_LABELS[inscripcion.rol]}
                variant="neutral"
              />
              <StatusBadge
                label={inscripcion.asiste ? "Asiste" : "No asiste"}
                variant={inscripcion.asiste ? "pine" : "danger"}
              />
              <StatusBadge
                label="Vinculado nativo SAMI"
                variant="pine"
                icon={<Link2 className="h-3 w-3" />}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
              <span className="inline-flex items-center rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 font-semibold tabular-nums">
                {dniValido ? `DNI ${formatDNI(inscripcion.dni)}` : "Sin DNI"}
              </span>
              {age !== null && (
                <span className="inline-flex items-center rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 font-semibold tabular-nums">
                  {age} años
                </span>
              )}
              {equipoInfo && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 font-semibold">
                  {equipoInfo.esCapitan && (
                    <Crown className="h-3 w-3 text-amber-600" />
                  )}
                  Equipo: {equipoInfo.nombre}
                </span>
              )}
              {(habitacionInfo?.nombre || inscripcion.habitacion) && (
                <span className="inline-flex items-center rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1 font-semibold">
                  Pieza: {habitacionInfo?.nombre || inscripcion.habitacion}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {personalWaUrl && (
              <a
                href={personalWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-[13px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setTutorSheetOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[13px] font-bold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              <span>Emergencia / Tutor</span>
            </button>

            {canEditIdentidad && (
              <button
                type="button"
                onClick={() => setEditIdentidadOpen(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-bold text-white"
              >
                <Edit3 className="h-4 w-4" />
                <span>Editar datos</span>
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Underline tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
        {[
          { id: "datos" as const, label: "Datos y Logística", Icon: User },
          { id: "salud" as const, label: "Salud y Contacto", Icon: HeartPulse },
          ...(canVerFinanzas
            ? [
                {
                  id: "cuenta" as const,
                  label: "Cuenta y Financiación",
                  Icon: Wallet
                }
              ]
            : [])
        ].map((t) => {
          const Icon = t.Icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-4 text-[14px] font-semibold transition",
                tab === t.id
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DATOS Y LOGÍSTICA (modo lectura) */}
      {tab === "datos" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 1. DATOS PERSONALES Y CONTACTO */}
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              <User className="h-4 w-4 text-[var(--primary)]" />
              <span>Datos personales y contacto</span>
            </h2>

            <div className="grid grid-cols-1 gap-4 text-[14px] sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  DNI
                </p>
                <p className="mt-0.5 font-bold tabular-nums text-[var(--text)]">
                  {dniValido ? formatDNI(inscripcion.dni) : "No registrado"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Fecha de nacimiento y edad
                </p>
                <p className="mt-0.5 font-bold tabular-nums text-[var(--text)]">
                  {inscripcion.fechaNacimiento
                    ? `${formatDateAR(inscripcion.fechaNacimiento)}${
                        age !== null ? ` (${age} años)` : ""
                      }`
                    : "No informada"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Sexo / Rol
                </p>
                <p className="mt-0.5 font-bold text-[var(--text)]">
                  {sexoLabel(inscripcion.sexo)} ·{" "}
                  {ROL_PARTICIPANTE_LABELS[inscripcion.rol]}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Teléfono personal
                </p>
                {personalPhone ? (
                  <a
                    href={`tel:${personalPhone}`}
                    className="mt-0.5 inline-flex items-center gap-1.5 font-bold tabular-nums text-[var(--primary)] hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{personalPhone}</span>
                  </a>
                ) : (
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    No registrado
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Contacto de emergencia / Tutor
                </p>
                {tutorDisplayNombre || tutorPhoneSanitized ? (
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[var(--text)]">
                      {tutorDisplayNombre || "Tutor / Emergencia"}
                    </span>
                    {tutorPhoneSanitized && (
                      <button
                        type="button"
                        onClick={() => setTutorSheetOpen(true)}
                        className="inline-flex items-center gap-1 font-bold tabular-nums text-[var(--primary)] hover:underline"
                      >
                        <PhoneCall className="h-3.5 w-3.5" />
                        <span>{tutorPhoneSanitized}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    Sin contacto cargado
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Dirección / Domicilio
                </p>
                <p className="mt-0.5 font-semibold text-[var(--text)]">
                  {inscripcion.domicilio?.trim() || "No informado"}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Vínculo nativo en SAMI
                </p>
                <div className="mt-1">
                  <StatusBadge
                    label="Persona unificada en SAMI v2.0.0"
                    variant="pine"
                    icon={<Link2 className="h-3 w-3" />}
                  />
                </div>
              </div>
            </div>
          </Card>

          <div className="space-y-4">
            {/* 2. GRUPOS ASIGNADOS (grilla 2x2) */}
            <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <Users className="h-4 w-4 text-[var(--primary)]" />
                <span>Grupos asignados</span>
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { label: "Equipo", info: equipoInfo },
                    {
                      label: "Habitación",
                      info:
                        habitacionInfo ??
                        (inscripcion.habitacion?.trim()
                          ? {
                              nombre: inscripcion.habitacion.trim(),
                              color: null,
                              esCapitan: false
                            }
                          : null)
                    },
                    { label: "Devocional", info: devocionalInfo },
                    { label: "Servicio", info: servicioInfo }
                  ] as const
                ).map((slot) => (
                  <div
                    key={slot.label}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {slot.label}
                    </p>
                    {slot.info ? (
                      <div className="mt-1 space-y-1">
                        <p className="flex items-center gap-1.5 text-[14px] font-bold text-[var(--text)]">
                          {slot.info.color && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: slot.info.color }}
                            />
                          )}
                          <span className="truncate">{slot.info.nombre}</span>
                        </p>
                        {slot.info.esCapitan && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Crown className="h-3 w-3" />
                            Capitán / Encargado
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                        Sin asignar
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {/* 3. TRANSPORTE */}
            <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <Bus className="h-4 w-4 text-[var(--primary)]" />
                <span>Transporte</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    { label: "Tramo IDA", data: transportIda },
                    { label: "Tramo VUELTA", data: transportVuelta }
                  ] as const
                ).map((tr) => (
                  <div
                    key={tr.label}
                    className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        {tr.label}
                      </p>
                      {tr.data && (
                        <StatusBadge
                          label={tr.data.presente ? "Subió" : "Pendiente"}
                          variant={tr.data.presente ? "success" : "neutral"}
                        />
                      )}
                    </div>
                    <p className="text-[14px] font-bold text-[var(--text)]">
                      {tr.data
                        ? tr.data.vehiculo.nombre
                        : "Sin vehículo asignado"}
                    </p>
                    {tr.data?.vehiculo.responsableNombre && (
                      <p className="text-[12px] text-[var(--text-muted)]">
                        Resp.: {tr.data.vehiculo.responsableNombre}
                        {tr.data.vehiculo.responsableTelefono
                          ? ` (${tr.data.vehiculo.responsableTelefono})`
                          : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: SALUD Y CONTACTO (modo lectura) */}
      {tab === "salud" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <AlertTriangle
                  className={cn(
                    "h-4 w-4",
                    hasMedicalData ? "text-amber-500" : "text-[var(--text-muted)]"
                  )}
                />
                <span>Ficha médica y alimentación</span>
              </h2>
              {canEditSaludModal && (
                <button
                  type="button"
                  onClick={() => setEditSaludOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12px] font-bold text-white"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar ficha médica</span>
                </button>
              )}
            </div>

            {canVerSalud ? (
              <div className="grid grid-cols-1 gap-3.5 text-[14px] sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Obra social
                  </p>
                  <p className="mt-0.5 font-bold text-[var(--text)]">
                    {inscripcion.obraSocial?.trim() || "Sin cargar"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Grupo sanguíneo
                  </p>
                  <p className="mt-0.5 font-bold text-[var(--text)]">
                    {inscripcion.grupoSanguineo?.trim() || "S/D"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Alergias
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text)]">
                    {inscripcion.alergias?.trim() || "Ninguna registrada"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Restricciones alimentarias
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text)]">
                    {inscripcion.restriccionesAlimentarias?.trim() || "Ninguna"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Menú especial
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text)]">
                    {inscripcion.menuEspecial?.trim() || "Estándar"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Medicación
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text)]">
                    {inscripcion.medicacion?.trim() || "Ninguna"}
                  </p>
                </div>
                {inscripcion.observacionesMedicas?.trim() && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Observaciones médicas
                    </p>
                    <p className="mt-0.5 font-semibold text-[var(--text)]">
                      {inscripcion.observacionesMedicas}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[13px] text-[var(--text-muted)]">
                No tenés permisos para ver detalles clínicos completos.
              </p>
            )}
          </Card>

          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              <Phone className="h-4 w-4 text-[var(--primary)]" />
              <span>Contacto de emergencia / Tutor</span>
            </h2>
            <div className="space-y-3 text-[14px]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Tutor / Responsable
                </p>
                <p className="mt-0.5 text-[16px] font-bold text-[var(--text)]">
                  {tutorDisplayNombre || "Sin cargar"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Teléfono de emergencia
                </p>
                {tutorPhoneSanitized ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <a
                      href={`tel:${tutorPhoneSanitized}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 text-[13px] font-bold tabular-nums text-[var(--text)] hover:border-[var(--primary)]"
                    >
                      <Phone className="h-4 w-4 text-[var(--primary)]" />
                      <span>{tutorPhoneSanitized}</span>
                    </a>
                    {tutorWaUrl && (
                      <a
                        href={tutorWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-[13px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Enviar WhatsApp al tutor</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="mt-0.5 text-[var(--text-muted)]">Sin cargar</p>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: CUENTA Y FINANCIACIÓN COMPLETA */}
      {tab === "cuenta" && canVerFinanzas && (
        <div className="space-y-4">
          {estadoCuenta ? (
            <>
              <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Saldo pendiente
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 text-[28px] font-extrabold tabular-nums",
                        toNumber(estadoCuenta.saldoPendiente) <= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {formatARS(estadoCuenta.saldoPendiente)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge status={estadoCuenta.estadoPago} />
                    {canOperateFinance && (
                      <button
                        type="button"
                        onClick={() => setMovModalOpen(true)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-bold text-white"
                      >
                        <Banknote className="h-4 w-4" />
                        <span>+ Imputar / Registrar Movimiento</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Tarifa aplicable + botón tarifa diferenciada */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        Tarifa aplicable
                      </p>
                      <StatusBadge
                        label={
                          hasCustomTariff
                            ? "Tarifa diferenciada"
                            : "Tarifa base"
                        }
                        variant={hasCustomTariff ? "pine" : "neutral"}
                      />
                    </div>
                    <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--text)]">
                      {formatARS(estadoCuenta.tarifaAplicable)}
                    </p>
                    <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                      {hasCustomTariff
                        ? `Tarifa base del rol (${ROL_PARTICIPANTE_LABELS[inscripcion.rol]}): ${formatARS(baseTariffForRole)}`
                        : `Corresponde a tarifa estándar de ${ROL_PARTICIPANTE_LABELS[inscripcion.rol]}`}
                    </p>
                  </div>
                  {canOperateFinance && (
                    <button
                      type="button"
                      onClick={() => {
                        setTariffInput(inscripcion.costoPersonalizado ?? "");
                        setCustomTariffOpen(true);
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>Definir tarifa diferenciada</span>
                    </button>
                  )}
                </div>

                {/* Desglose de créditos */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                      Total acreditado
                    </p>
                    <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[var(--text)]">
                      {formatARS(estadoCuenta.totalCreditos)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                      Pagos directos
                    </p>
                    <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatARS(estadoCuenta.pagosDirectos)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                      Ventas
                    </p>
                    <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[var(--text)]">
                      {formatARS(estadoCuenta.ventasAsignadas)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                      Becas de Ofrenda
                    </p>
                    <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[var(--primary)]">
                      {formatARS(estadoCuenta.subsidiosOfrendaAsignados)}
                    </p>
                  </div>
                </div>

                {/* Barra de cobertura */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12px] font-semibold text-[var(--text-muted)]">
                    <span>Cobertura de tarifa</span>
                    <span className="tabular-nums">
                      {Math.min(100, Math.round(estadoCuenta.porcentajeCubierto))}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, estadoCuenta.porcentajeCubierto)
                        )}%`
                      }}
                    />
                  </div>
                </div>
              </Card>

              {/* Plan de Cuotas asignado */}
              <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Calendar className="h-4 w-4 text-[var(--primary)]" />
                    <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      Plan de Cuotas asignado
                    </h2>
                    {assignedPlan && (
                      <StatusBadge label={assignedPlan.nombre} variant="pine" />
                    )}
                  </div>
                  {canOperateFinance && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlanId(assignedPlanId ?? "");
                        setPlanEditorOpen((o) => !o);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold text-[var(--primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>
                        {planEditorOpen
                          ? "Cancelar"
                          : assignedPlan
                            ? "Cambiar / Quitar plan"
                            : "Asignar plan"}
                      </span>
                    </button>
                  )}
                </div>

                {planEditorOpen && canOperateFinance && (
                  <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 sm:flex-row sm:items-center">
                    <select
                      value={selectedPlanId}
                      onChange={(e) => setSelectedPlanId(e.target.value)}
                      className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
                    >
                      <option value="">Sin plan de cuotas</option>
                      {planes.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.nombre} ({pl.cantidadCuotas} cuotas ·{" "}
                          {formatARS(pl.montoTotal)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingPlan}
                      onClick={() => void handleSavePlan()}
                      className="min-h-[44px] rounded-xl bg-[var(--primary)] px-4 text-[13px] font-bold text-white disabled:opacity-60"
                    >
                      {savingPlan ? "Guardando..." : "Aplicar plan"}
                    </button>
                  </div>
                )}

                {!assignedPlan ? (
                  <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-5 text-center text-[13px] text-[var(--text-muted)]">
                    Sin plan de cuotas asignado. Podés registrar pagos libres o
                    asignar una plantilla estándar.
                  </p>
                ) : cuotasBreakdown.length === 0 ? (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Plan <strong>{assignedPlan.nombre}</strong> asignado (sin
                    detalle de vencimientos).
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
                    {cuotasBreakdown.map((c) => (
                      <div
                        key={c.numero}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)]/50 px-3.5 py-2.5 text-[13px]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--text)]">
                            {c.descripcion}
                          </p>
                          <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                            Vence {formatDateAR(c.vencimiento)} · Cuota{" "}
                            {formatARS(c.monto)}
                            {toNumber(c.pendiente) > 0
                              ? ` · Pend. ${formatARS(c.pendiente)}`
                              : ""}
                          </p>
                        </div>
                        <StatusBadge
                          label={
                            c.estado === "PAGADA"
                              ? "Pagada"
                              : c.estado === "VENCIDA"
                                ? "Vencida"
                                : c.estado === "PARCIAL"
                                  ? "Parcial"
                                  : "Pendiente"
                          }
                          variant={
                            c.estado === "PAGADA"
                              ? "success"
                              : c.estado === "VENCIDA"
                                ? "danger"
                                : c.estado === "PARCIAL"
                                  ? "warning"
                                  : "neutral"
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Historial completo de movimientos */}
              <div ref={receiptMenuRef}>
              <Card className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Historial de movimientos ({personHistory.length})
                  </h2>
                  {canOperateFinance && (
                    <button
                      type="button"
                      onClick={() => setMovModalOpen(true)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold text-[var(--primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nuevo movimiento</span>
                    </button>
                  )}
                </div>

                {personHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-[13px] text-[var(--text-muted)]">
                    Sin movimientos acreditados todavía.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                    {personHistory.map((item) => {
                      const menuOpen = openReceiptKey === item.key;
                      return (
                        <div
                          key={item.key}
                          className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge
                                label={
                                  item.kind === "PAGO"
                                    ? "Pago directo"
                                    : item.kind === "VENTA"
                                      ? "Venta"
                                      : "Beca de Ofrenda"
                                }
                                variant={
                                  item.kind === "PAGO"
                                    ? "success"
                                    : item.kind === "VENTA"
                                      ? "neutral"
                                      : "pine"
                                }
                              />
                              <span className="text-[14px] font-semibold text-[var(--text)]">
                                {item.concepto}
                              </span>
                            </div>
                            <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                              {formatDateAR(item.fecha)}
                              {item.medioPago
                                ? ` · ${formatMedioPagoLabel(item.medioPago)}`
                                : ""}
                              {item.comprobante
                                ? ` · Comp. ${item.comprobante}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                            <span className="text-[15px] font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                              +{formatARS(item.monto)}
                            </span>

                            {item.kind === "PAGO" && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenReceiptKey(menuOpen ? null : item.key)
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  <span>Ticket / Recibo</span>
                                </button>
                                {menuOpen && (
                                  <div className="absolute right-0 top-[calc(100%+4px)] z-30 w-52 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenReceiptKey(null);
                                        downloadPaymentReceiptPdf(
                                          buildReceiptFromItem(item),
                                          "a4"
                                        );
                                      }}
                                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold hover:bg-[var(--bg)]"
                                    >
                                      <FileText className="h-4 w-4 text-red-600" />
                                      <span>Descargar PDF (A4)</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenReceiptKey(null);
                                        downloadPaymentReceiptPdf(
                                          buildReceiptFromItem(item),
                                          "80mm"
                                        );
                                      }}
                                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold hover:bg-[var(--bg)]"
                                    >
                                      <Receipt className="h-4 w-4 text-[var(--primary)]" />
                                      <span>Ticket 80mm (PDF)</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyWhatsApp(item)}
                                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                    >
                                      <Copy className="h-4 w-4" />
                                      <span>Copiar para WhatsApp</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {canOperateFinance && (
                              <button
                                type="button"
                                onClick={() => void handleAnularHistoryItem(item)}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 px-2.5 text-[12px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Anular</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
              </div>
            </>
          ) : (
            <Card className="border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[14px] text-[var(--text-muted)] shadow-none">
              Sin información financiera cargada.
            </Card>
          )}
        </div>
      )}

      {/* Action Sheet: Emergencia / Tutor */}
      <ActionBottomSheet
        open={tutorSheetOpen}
        allowDesktop
        onClose={() => setTutorSheetOpen(false)}
        title="Emergencia / Tutor"
        subtitle={
          [tutorDisplayNombre, tutorPhoneSanitized].filter(Boolean).join(" · ") ||
          "Sin teléfono cargado"
        }
        actions={tutorActions}
      />

      {/* Modal: Editar Datos Personales */}
      <BottomSheet
        open={editIdentidadOpen}
        onClose={() => setEditIdentidadOpen(false)}
        title="Editar datos personales"
        subtitle="Los cambios se actualizan de forma nativa en SAMI"
      >
        <form onSubmit={handleSaveIdentidad} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Apellido
              </label>
              <input
                type="text"
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Nombre
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                DNI
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Fecha de nacimiento
              </label>
              <input
                type="date"
                value={fechaNacimiento}
                onChange={(e) => setFechaNacimiento(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Sexo
              </label>
              <select
                value={sexo}
                onChange={(e) => setSexo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                <option value="">Sin especificar</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Teléfono personal
              </label>
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Dirección / Domicilio
              </label>
              <input
                type="text"
                value={domicilio}
                onChange={(e) => setDomicilio(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Nombre del tutor / emergencia
              </label>
              <input
                type="text"
                value={tutorNombre}
                onChange={(e) => setTutorNombre(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Teléfono de emergencia / Tutor
              </label>
              <input
                type="tel"
                value={telefonoEmergencia}
                onChange={(e) => setTelefonoEmergencia(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingId}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[14px] font-bold text-white disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{savingId ? "Guardando..." : "Guardar cambios"}</span>
          </button>
        </form>
      </BottomSheet>

      {/* Modal: Editar Ficha Médica */}
      <BottomSheet
        open={editSaludOpen}
        onClose={() => setEditSaludOpen(false)}
        title="Editar ficha médica"
        subtitle={`${inscripcion.apellido} ${inscripcion.nombre}`}
      >
        <form onSubmit={handleSaveSalud} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Obra social
              </label>
              <input
                type="text"
                value={obraSocial}
                onChange={(e) => setObraSocial(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Grupo sanguíneo
              </label>
              <input
                type="text"
                value={grupoSanguineo}
                onChange={(e) => setGrupoSanguineo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Alergias
              </label>
              <input
                type="text"
                value={alergias}
                onChange={(e) => setAlergias(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Restricciones alimentarias
              </label>
              <input
                type="text"
                value={restricciones}
                onChange={(e) => setRestricciones(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Menú especial
              </label>
              <input
                type="text"
                value={menuEspecial}
                onChange={(e) => setMenuEspecial(e.target.value)}
                placeholder="Ej. Celíaco, Vegetariano"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Medicación
              </label>
              <input
                type="text"
                value={medicacion}
                onChange={(e) => setMedicacion(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-muted)]">
                Observaciones médicas
              </label>
              <textarea
                rows={3}
                value={observacionesMedicas}
                onChange={(e) => setObservacionesMedicas(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSalud}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[14px] font-bold text-white disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{savingSalud ? "Guardando..." : "Guardar ficha médica"}</span>
          </button>
        </form>
      </BottomSheet>

      {/* Modal: Definir tarifa diferenciada */}
      <BottomSheet
        open={customTariffOpen}
        onClose={() => setCustomTariffOpen(false)}
        title="Tarifa diferenciada"
        subtitle={`${inscripcion.apellido} ${inscripcion.nombre}`}
      >
        <form onSubmit={handleSaveCustomTariff} className="space-y-4">
          <p className="text-[13px] text-[var(--text-muted)]">
            Definí un importe especial (por ejemplo, descuento por hermanos o
            beca parcial). La tarifa base del rol{" "}
            <strong>{ROL_PARTICIPANTE_LABELS[inscripcion.rol]}</strong> es{" "}
            <strong className="tabular-nums">
              {formatARS(baseTariffForRole)}
            </strong>
            .
          </p>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Tarifa personalizada (ARS)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={tariffInput}
              onChange={(e) => setTariffInput(e.target.value)}
              placeholder={`Base: ${baseTariffForRole}`}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              disabled={savingTariff}
              className="min-h-[46px] flex-1 rounded-xl bg-[var(--primary)] px-4 text-[14px] font-bold text-white disabled:opacity-60"
            >
              {savingTariff ? "Guardando..." : "Guardar tarifa"}
            </button>
            {hasCustomTariff && (
              <button
                type="button"
                disabled={savingTariff}
                onClick={() => void handleClearCustomTariff()}
                className="min-h-[46px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 text-[13px] font-semibold text-[var(--text)]"
              >
                Volver a tarifa base
              </button>
            )}
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Registrar Movimiento Financiero (precargado) */}
      <RegistrarMovimientoModal
        open={movModalOpen}
        onClose={() => setMovModalOpen(false)}
        campamento={activeCampamento}
        defaultTab="cobro"
        preselectedInscripcionId={inscripcion.id}
      />
    </div>
  );
}
