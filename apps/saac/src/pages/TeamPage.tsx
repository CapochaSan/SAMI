import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Link2,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { formatDateAR, normalizeSearch } from "@/lib/format";
import { campPermisos, canEditCampamentoContent } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_EQUIPO_LABELS,
  type CampamentoListItem,
  type EquipoCampamentoDetalle,
  type RolEquipoCampamentoDto
} from "@/types/campamentos";

const ROLES_EQUIPO: RolEquipoCampamentoDto[] = [
  "ADMIN_CAMPAMENTO",
  "TESORERO",
  "PROFE",
  "COCINA",
  "LOGISTICA",
  "MEDICO",
  "PIEZAS",
  "SOLO_LECTURA"
];

const ROL_CHIP_STYLES: Record<RolEquipoCampamentoDto, string> = {
  ADMIN_CAMPAMENTO:
    "bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30",
  TESORERO:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
  PROFE:
    "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60",
  COCINA:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
  LOGISTICA:
    "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60",
  MEDICO:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60",
  PIEZAS:
    "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/60",
  SOLO_LECTURA:
    "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border)]"
};

const ROLE_DESCRIPTIONS: Record<RolEquipoCampamentoDto, string> = {
  ADMIN_CAMPAMENTO:
    "Acceso operativo total al campamento: participantes, finanzas, grupos, transporte, cronograma, equipo y configuración.",
  TESORERO:
    "Consulta campamentistas y opera caja completa: pagos, egresos, ventas, ofrendas, planes de cuotas y reporte financiero.",
  PROFE:
    "Inscribe y edita identidad/salud, gestiona grupos y cronograma, pasa lista en transporte y consulta habitaciones.",
  COCINA:
    "Accede a fichas de salud/alimentación, menús especiales, alergias y reporte de cocina.",
  LOGISTICA:
    "Gestiona vehículos, asignación de pasajeros, pase de lista, grupos, habitaciones, nómina de seguro y emergencia.",
  MEDICO:
    "Accede y edita fichas médicas, medicación, alergias, ficha de emergencia y reporte médico.",
  PIEZAS:
    "Organiza exclusivamente habitaciones y camas, con acceso a distribución de piezas.",
  SOLO_LECTURA:
    "Consulta general de tableros, listados y reportes sin permisos de edición."
};

function getInitials(email: string): string {
  const local = (email.split("@")[0] ?? email).replace(/[._-]+/g, " ").trim();
  const parts = local.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase() || "US";
}

function getDisplayName(email: string): string {
  const local = (email.split("@")[0] ?? email).replace(/[._-]+/g, " ").trim();
  return local
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const PAGE_SIZE_OPTIONS = [10, 25] as const;

export function TeamPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const editable = canEditCampamentoContent(activeCampamento.estado);
  const canManage =
    campPermisos.gestionarEquipo(activeCampamento.rolCampamento, accesoTotal) &&
    editable;

  const [tab, setTab] = useState<"equipo" | "invitaciones" | "roles">("equipo");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [openMenuUserId, setOpenMenuUserId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuUserId) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuUserId(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [openMenuUserId]);

  const { data: equipo = [], isLoading } = useQuery({
    queryKey: ["equipo", activeCampamento.id],
    queryFn: () => campamentosAdapter.listarEquipo(activeCampamento.id)
  });

  const { data: invitaciones = [] } = useQuery({
    queryKey: ["invitaciones-externas", activeCampamento.id],
    enabled: tab === "invitaciones",
    queryFn: () => campamentosAdapter.listarInvitaciones(activeCampamento.id)
  });

  const { data: usuariosIglesia = [] } = useQuery({
    queryKey: ["usuarios-iglesia-activos"],
    enabled: canManage,
    queryFn: () => campamentosAdapter.listarUsuariosActivosIglesia()
  });

  // Add existing SAMI member sheet
  const [addOpen, setAddOpen] = useState(false);
  const [selUserId, setSelUserId] = useState("");
  const [selRol, setSelRol] = useState<RolEquipoCampamentoDto>("PROFE");
  const [savingAdd, setSavingAdd] = useState(false);

  // Edit role modal (custom selector)
  const [editingMember, setEditingMember] =
    useState<EquipoCampamentoDetalle | null>(null);
  const [editRol, setEditRol] = useState<RolEquipoCampamentoDto>("PROFE");
  const [savingEditRol, setSavingEditRol] = useState(false);

  // External invite sheet
  const [invOpen, setInvOpen] = useState(false);
  const [invEmail, setInvEmail] = useState("");
  const [invRol, setInvRol] = useState<RolEquipoCampamentoDto>("COCINA");
  const [invDias, setInvDias] = useState("7");
  const [savingInv, setSavingInv] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);

  const adminsCount = useMemo(
    () =>
      equipo.filter((m) => m.activo && m.rolCampamento === "ADMIN_CAMPAMENTO")
        .length,
    [equipo]
  );

  const assignedUserIds = useMemo(
    () => new Set(equipo.map((e) => e.usuarioId)),
    [equipo]
  );

  const availableIglesiaUsers = useMemo(
    () => usuariosIglesia.filter((u) => !assignedUserIds.has(u.id)),
    [assignedUserIds, usuariosIglesia]
  );

  const filteredEquipo = useMemo(() => {
    const q = normalizeSearch(search);
    return equipo
      .filter((m) => {
        if (roleFilter !== "ALL" && m.rolCampamento !== roleFilter) return false;
        if (!q) return true;
        return normalizeSearch(
          `${m.email} ${getDisplayName(m.email)} ${ROL_EQUIPO_LABELS[m.rolCampamento]}`
        ).includes(q);
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  }, [equipo, roleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEquipo.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageSlice = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEquipo.slice(start, start + pageSize);
  }, [filteredEquipo, pageSize, safePage]);

  const handleAssignExisting = async (e: FormEvent) => {
    e.preventDefault();
    if (!selUserId) return;
    setSavingAdd(true);
    try {
      await campamentosAdapter.asignarEquipo(activeCampamento.id, {
        usuarioId: selUserId,
        rolCampamento: selRol,
        activo: true
      });
      await queryClient.invalidateQueries({
        queryKey: ["equipo", activeCampamento.id]
      });
      setAddOpen(false);
      setSelUserId("");
      showSnackbar({ message: "Integrante agregado al equipo.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo agregar.",
        tone: "error"
      });
    } finally {
      setSavingAdd(false);
    }
  };

  const openChangeRole = (member: EquipoCampamentoDetalle) => {
    setOpenMenuUserId(null);
    setEditingMember(member);
    setEditRol(member.rolCampamento);
  };

  const handleSaveRoleChange = async () => {
    if (!editingMember) return;
    if (
      editingMember.rolCampamento === "ADMIN_CAMPAMENTO" &&
      editRol !== "ADMIN_CAMPAMENTO" &&
      adminsCount <= 1
    ) {
      showSnackbar({
        message:
          "No podés cambiar el rol del único Administrador activo del campamento.",
        tone: "warning"
      });
      return;
    }
    setSavingEditRol(true);
    try {
      await campamentosAdapter.actualizarEquipo(
        activeCampamento.id,
        editingMember.usuarioId,
        { rolCampamento: editRol }
      );
      await queryClient.invalidateQueries({
        queryKey: ["equipo", activeCampamento.id]
      });
      setEditingMember(null);
      showSnackbar({ message: "Rol actualizado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo actualizar.",
        tone: "error"
      });
    } finally {
      setSavingEditRol(false);
    }
  };

  const handleRemoveMember = async (member: EquipoCampamentoDetalle) => {
    setOpenMenuUserId(null);
    if (member.rolCampamento === "ADMIN_CAMPAMENTO" && adminsCount <= 1) {
      showSnackbar({
        message:
          "No podés quitar al último Administrador activo del campamento. Designá otro antes.",
        tone: "warning"
      });
      return;
    }
    if (!window.confirm(`¿Quitar a ${member.email} del equipo?`)) return;
    try {
      await campamentosAdapter.quitarEquipo(activeCampamento.id, member.usuarioId);
      await queryClient.invalidateQueries({
        queryKey: ["equipo", activeCampamento.id]
      });
      showSnackbar({ message: "Integrante quitado del equipo.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo quitar.",
        tone: "error"
      });
    }
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!invEmail.trim()) return;
    setSavingInv(true);
    try {
      const diasNum = Math.max(1, Math.min(60, Number(invDias || 7)));
      const res = await campamentosAdapter.crearInvitacion(activeCampamento.id, {
        email: invEmail.trim(),
        rolCampamento: invRol,
        diasVigencia: diasNum
      });
      const url = `${window.location.origin}/invitacion/${res.token}`;
      setCreatedInviteUrl(url);
      setInvEmail("");
      await queryClient.invalidateQueries({
        queryKey: ["invitaciones-externas", activeCampamento.id]
      });
      showSnackbar({ message: "Invitación externa creada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo crear la invitación.",
        tone: "error"
      });
    } finally {
      setSavingInv(false);
    }
  };

  const handleRevokeInvite = async (invitacionId: string) => {
    if (!window.confirm("¿Revocar esta invitación externa?")) return;
    try {
      await campamentosAdapter.revocarInvitacion(
        activeCampamento.id,
        invitacionId
      );
      await queryClient.invalidateQueries({
        queryKey: ["invitaciones-externas", activeCampamento.id]
      });
      showSnackbar({ message: "Invitación revocada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo revocar.",
        tone: "error"
      });
    }
  };

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showSnackbar({ message: msg, tone: "success" });
    } catch {
      showSnackbar({
        message: "No se pudo copiar automáticamente. Copialo manualmente.",
        tone: "warning"
      });
    }
  };

  const shareInviteWhatsApp = (url: string, rol: RolEquipoCampamentoDto) => {
    const text = `Te invitamos a sumarte al equipo de "${activeCampamento.nombre}" como ${ROL_EQUIPO_LABELS[rol]} en SAAC. Ingresá desde este enlace seguro: ${url}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const startIdx =
    filteredEquipo.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(filteredEquipo.length, safePage * pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
            <Users className="h-5 w-5 text-[var(--primary)]" />
            <span>Equipo, Usuarios y Roles</span>
          </h1>
          <p className="text-[13px] tabular-nums text-[var(--text-muted)]">
            {equipo.length} integrante{equipo.length === 1 ? "" : "s"} ·{" "}
            {adminsCount} administrador{adminsCount === 1 ? "" : "es"}
          </p>
        </div>

        {canManage && tab === "equipo" && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Sumar de SAMI</span>
          </button>
        )}
        {canManage && tab === "invitaciones" && (
          <button
            type="button"
            onClick={() => {
              setCreatedInviteUrl(null);
              setInvOpen(true);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
          >
            <Link2 className="h-4 w-4" />
            <span>Invitar externo</span>
          </button>
        )}
      </div>

      {/* 3 Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
        {(
          [
            { id: "equipo", label: "Equipo activo", Icon: Users },
            { id: "invitaciones", label: "Invitaciones externas", Icon: Link2 },
            { id: "roles", label: "Roles", Icon: ShieldCheck }
          ] as const
        ).map((t) => {
          const Icon = t.Icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-4 text-[14px] font-semibold ${
                tab === t.id
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EQUIPO ACTIVO */}
      {tab === "equipo" && (
        <div className="space-y-3" ref={menuContainerRef}>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nombre o correo..."
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[16px] md:text-[13px]"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por rol"
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] md:text-[13px]"
            >
              <option value="ALL">Todos los roles</option>
              {ROLES_EQUIPO.map((r) => (
                <option key={r} value={r}>
                  {ROL_EQUIPO_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <Card className="overflow-visible border-[var(--border)] bg-[var(--surface)] shadow-none">
            {isLoading ? (
              <p className="p-8 text-center text-[14px] text-[var(--text-muted)]">
                Cargando equipo...
              </p>
            ) : pageSlice.length === 0 ? (
              <p className="p-8 text-center text-[14px] text-[var(--text-muted)]">
                No se encontraron integrantes con esos filtros.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {pageSlice.map((member) => {
                  const isExternal =
                    member.estadoVinculacion === "SOLO_CAMPAMENTO";
                  const menuOpen = openMenuUserId === member.usuarioId;
                  return (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[13px] font-bold text-[var(--primary)]">
                          {getInitials(member.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[14px] font-bold text-[var(--text)]">
                              {getDisplayName(member.email)}
                            </p>
                            {isExternal && (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                                Externo (Solo Campamento)
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[12px] text-[var(--text-muted)]">
                            {member.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${ROL_CHIP_STYLES[member.rolCampamento]}`}
                        >
                          {ROL_EQUIPO_LABELS[member.rolCampamento]}
                        </span>

                        {canManage && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuUserId(
                                  menuOpen ? null : member.usuarioId
                                )
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
                            >
                              <span>Gestionar</span>
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 top-[calc(100%+4px)] z-30 w-48 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg">
                                <button
                                  type="button"
                                  onClick={() => openChangeRole(member)}
                                  className="flex min-h-[40px] w-full items-center gap-2 px-3 text-left text-[13px] font-medium hover:bg-[var(--bg)]"
                                >
                                  <UserCog className="h-4 w-4 text-[var(--primary)]" />
                                  <span>Cambiar rol</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(member)}
                                  className="flex min-h-[40px] w-full items-center gap-2 px-3 text-left text-[13px] font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>Quitar del equipo</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span>
                Mostrando {startIdx}–{endIdx} de {filteredEquipo.length}
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Elementos por página"
                className="min-h-[34px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px]"
              >
                {PAGE_SIZE_OPTIONS.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} / pág
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Ant.</span>
              </button>
              <span className="px-1 font-semibold text-[var(--text)]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
              >
                <span>Sig.</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INVITACIONES EXTERNAS (SOLO_CAMPAMENTO) */}
      {tab === "invitaciones" && (
        <div className="space-y-3">
          {createdInviteUrl && (
            <Card className="space-y-3 border-[var(--primary)]/40 bg-[var(--primary-soft)]/50 p-4 shadow-none">
              <p className="text-[13px] font-bold text-[var(--primary)]">
                Enlace de invitación listo para compartir
              </p>
              <code className="block break-all rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12px]">
                {createdInviteUrl}
              </code>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText(createdInviteUrl, "Enlace copiado al portapapeles.")
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
                >
                  <Copy className="h-4 w-4" />
                  <span>Copiar enlace</span>
                </button>
                <button
                  type="button"
                  onClick={() => shareInviteWhatsApp(createdInviteUrl, invRol)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-[13px] font-semibold text-emerald-800"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Compartir por WhatsApp</span>
                </button>
              </div>
            </Card>
          )}

          <Card className="divide-y divide-[var(--border)] border-[var(--border)] bg-[var(--surface)] shadow-none">
            {invitaciones.length === 0 ? (
              <p className="p-8 text-center text-[14px] text-[var(--text-muted)]">
                No hay invitaciones externas activas. Generá un enlace para colaboradores externos sin cuenta en SAMI.
              </p>
            ) : (
              invitaciones.map((inv) => {
                const expired = new Date(inv.expiraEn).getTime() < Date.now();
                const statusLabel = inv.usadaEn
                  ? "Aceptada"
                  : expired
                    ? "Expirada"
                    : "Pendiente";
                const statusCls = inv.usadaEn
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : expired
                    ? "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border)]"
                    : "bg-amber-50 text-amber-800 border-amber-200";
                const emailLabel = inv.email ?? "Enlace abierto";

                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[14px] font-semibold">
                          {emailLabel}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusCls}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] tabular-nums text-[var(--text-muted)]">
                        {ROL_EQUIPO_LABELS[inv.rolCampamento]} · Vence{" "}
                        {formatDateAR(inv.expiraEn)}
                      </p>
                    </div>

                    {canManage && !inv.usadaEn && (
                      <button
                        type="button"
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 px-3 text-[12px] font-semibold text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Revocar</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: ROLES Y PERMISOS */}
      {tab === "roles" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ROLES_EQUIPO.map((r) => {
            const count = equipo.filter((m) => m.rolCampamento === r).length;
            const access = {
              Campamentistas: campPermisos.verCampers(r, false),
              Finanzas: campPermisos.verFinanzas(r, false),
              Salud: campPermisos.verSalud(r, false),
              Grupos: campPermisos.verGrupos(r, false),
              Transporte: campPermisos.verTransporte(r, false),
              Reportes: campPermisos.verReportes(r, false),
              Equipo: campPermisos.gestionarEquipo(r, false)
            };

            return (
              <Card
                key={r}
                className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${ROL_CHIP_STYLES[r]}`}
                  >
                    {ROL_EQUIPO_LABELS[r]}
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums text-[var(--text-muted)]">
                    {count} miembro{count === 1 ? "" : "s"}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  {ROLE_DESCRIPTIONS[r]}
                </p>
                <div className="flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-2.5">
                  {Object.entries(access).map(([label, allowed]) => (
                    <span
                      key={label}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        allowed
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] line-through opacity-60"
                      }`}
                    >
                      {allowed && <Check className="h-3 w-3" />}
                      {label}
                    </span>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Sumar de SAMI */}
      <BottomSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Sumar usuario de SAMI"
      >
        <form onSubmit={handleAssignExisting} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Usuario activo</label>
            <select
              required
              value={selUserId}
              onChange={(e) => setSelUserId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            >
              <option value="">Seleccioná una persona...</option>
              {availableIglesiaUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} ({u.rol})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Rol en el campamento</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROLES_EQUIPO.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelRol(r)}
                  className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3 text-[13px] font-semibold ${
                    selRol === r
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                  }`}
                >
                  <span>{ROL_EQUIPO_LABELS[r]}</span>
                  {selRol === r && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingAdd || !selUserId}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            {savingAdd ? "Agregando..." : "Agregar al equipo"}
          </button>
        </form>
      </BottomSheet>

      {/* Modal Cambiar Rol (Selector Custom) */}
      <BottomSheet
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={
          editingMember
            ? `Cambiar rol: ${getDisplayName(editingMember.email)}`
            : "Cambiar rol"
        }
      >
        {editingMember && (
          <div className="space-y-4">
            <p className="text-[13px] text-[var(--text-muted)]">
              {editingMember.email}
            </p>
            <div className="space-y-2">
              {ROLES_EQUIPO.map((r) => {
                const active = editRol === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setEditRol(r)}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[14px] font-bold ${
                          active ? "text-[var(--primary)]" : "text-[var(--text)]"
                        }`}
                      >
                        {ROL_EQUIPO_LABELS[r]}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        {ROLE_DESCRIPTIONS[r]}
                      </p>
                    </div>
                    {active && (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={savingEditRol}
              onClick={handleSaveRoleChange}
              className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {savingEditRol ? "Guardando..." : "Guardar rol"}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Modal Crear Invitación Externa */}
      <BottomSheet
        open={invOpen}
        onClose={() => setInvOpen(false)}
        title="Invitar colaborador externo"
      >
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <p className="text-[13px] text-[var(--text-muted)]">
            Crea un enlace de un solo uso con acceso exclusivo a este campamento (<code>SOLO_CAMPAMENTO</code>). No otorga acceso a SAMI ni a notas confidenciales.
          </p>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Correo electrónico</label>
            <input
              type="email"
              required
              value={invEmail}
              onChange={(e) => setInvEmail(e.target.value)}
              placeholder="colaborador@correo.com"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Rol asignado</label>
              <select
                value={invRol}
                onChange={(e) => setInvRol(e.target.value as RolEquipoCampamentoDto)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                {ROLES_EQUIPO.map((r) => (
                  <option key={r} value={r}>
                    {ROL_EQUIPO_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Vence en (días)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={invDias}
                onChange={(e) => setInvDias(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingInv}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
          >
            {savingInv ? "Generando enlace..." : "Generar invitación"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
