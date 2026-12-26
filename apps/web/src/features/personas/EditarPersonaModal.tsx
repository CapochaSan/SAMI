"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarPersonaSchema,
  EstadoCivilDto,
  PersonaDetalleDto,
  SexoDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface EditarPersonaModalProps {
  abierto: boolean;
  persona: PersonaDetalleDto;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

type EditPersonaTab = "basicos" | "fechas" | "nota";

const ETIQUETA_SEXO: Record<string, string> = {
  MASCULINO: "Masculino",
  FEMENINO: "Femenino"
};

const ETIQUETA_ESTADO_CIVIL: Record<string, string> = {
  SOLTERO: "Soltero/a",
  CASADO: "Casado/a",
  UNION_DE_HECHO: "Unión de hecho",
  DIVORCIADO: "Divorciado/a",
  VIUDO: "Viudo/a"
};

function isoAInputDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function formatearFechaCorta(yyyyMmDd: string): string {
  if (!yyyyMmDd) return "Sin cargar";
  const [y, m, d] = yyyyMmDd.split("-");
  if (!y || !m || !d) return yyyyMmDd;
  return `${d}/${m}/${y}`;
}

const INPUT_CLASS =
  "h-11 min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:bg-[var(--surface)] focus:outline-none";

const DATE_INPUT_CLASS =
  "ios-date-input w-full min-w-0 max-w-full appearance-none box-border h-11 min-h-[44px] px-3 text-[16px] tabular-nums rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] focus:border-[#005A70] focus:bg-[var(--surface)] focus:outline-none";

function mapearCampoATab(campo?: string | number): EditPersonaTab {
  const key = String(campo ?? "");
  if (
    key === "fechaNacimiento" ||
    key === "fechaVisita" ||
    key === "fechaBautismo" ||
    key === "barrioZona" ||
    key === "iglesiaOrigen"
  ) {
    return "fechas";
  }
  if (key === "nota") {
    return "nota";
  }
  return "basicos";
}

export function EditarPersonaModal({
  abierto,
  persona,
  onCerrar,
  onGuardado
}: EditarPersonaModalProps) {
  const [tabActiva, setTabActiva] = useState<EditPersonaTab>("basicos");
  const [erroresPorTab, setErroresPorTab] = useState<
    Partial<Record<EditPersonaTab, boolean>>
  >({});

  const [nombre, setNombre] = useState(persona.nombre);
  const [apellido, setApellido] = useState(persona.apellido);
  const [dni, setDni] = useState(persona.dni ?? "");
  const [telefono, setTelefono] = useState(persona.telefono ?? "");
  const [email, setEmail] = useState(persona.email ?? "");
  const [fechaNacimiento, setFechaNacimiento] = useState(
    isoAInputDate(persona.fechaNacimiento)
  );
  const [fechaVisita, setFechaVisita] = useState(
    isoAInputDate(persona.fechaVisita)
  );
  const [fechaBautismo, setFechaBautismo] = useState(
    isoAInputDate(persona.fechaBautismo)
  );
  const [iglesiaOrigen, setIglesiaOrigen] = useState(
    persona.iglesiaOrigen ?? ""
  );
  const [sexo, setSexo] = useState<SexoDto | "">(persona.sexo ?? "");
  const [estadoCivil, setEstadoCivil] = useState<EstadoCivilDto | "">(
    persona.estadoCivil ?? ""
  );
  const [barrioZona, setBarrioZona] = useState(persona.barrioZona ?? "");
  const [domicilio, setDomicilio] = useState(persona.domicilio ?? "");
  const [tutorNombre, setTutorNombre] = useState(persona.tutorNombre ?? "");
  const [telefonoEmergencia, setTelefonoEmergencia] = useState(
    persona.telefonoEmergencia ?? ""
  );
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto) {
      setTabActiva("basicos");
      setErroresPorTab({});
      setNombre(persona.nombre);
      setApellido(persona.apellido);
      setDni(persona.dni ?? "");
      setTelefono(persona.telefono ?? "");
      setEmail(persona.email ?? "");
      setFechaNacimiento(isoAInputDate(persona.fechaNacimiento));
      setFechaVisita(isoAInputDate(persona.fechaVisita));
      setFechaBautismo(isoAInputDate(persona.fechaBautismo));
      setIglesiaOrigen(persona.iglesiaOrigen ?? "");
      setSexo(persona.sexo ?? "");
      setEstadoCivil(persona.estadoCivil ?? "");
      setBarrioZona(persona.barrioZona ?? "");
      setDomicilio(persona.domicilio ?? "");
      setTutorNombre(persona.tutorNombre ?? "");
      setTelefonoEmergencia(persona.telefonoEmergencia ?? "");
      setNota("");
      setError(null);
    }
  }, [abierto, persona]);

  const cambiosPendientes = useMemo(() => {
    const lista: Array<{ campo: string; antes: string; despues: string }> = [];
    const comparar = (
      campo: string,
      antesRaw: string,
      despuesRaw: string,
      formatear?: (v: string) => string
    ) => {
      const a = antesRaw.trim();
      const b = despuesRaw.trim();
      if (a !== b) {
        const fmt = formatear ?? ((v: string) => v || "Sin cargar");
        lista.push({ campo, antes: fmt(a), despues: fmt(b) });
      }
    };

    comparar("Nombre", persona.nombre, nombre);
    comparar("Apellido", persona.apellido, apellido);
    comparar(
      "DNI",
      (persona.dni ?? "").replace(/\D/g, ""),
      dni.replace(/\D/g, "")
    );
    comparar("Teléfono", persona.telefono ?? "", telefono);
    comparar("Correo electrónico", persona.email ?? "", email);
    comparar("Sexo", persona.sexo ?? "", sexo, (v) =>
      v ? (ETIQUETA_SEXO[v] ?? v) : "Sin especificar"
    );
    comparar("Estado Civil", persona.estadoCivil ?? "", estadoCivil, (v) =>
      v ? (ETIQUETA_ESTADO_CIVIL[v] ?? v) : "Sin especificar"
    );
    comparar(
      "Fecha de nacimiento",
      isoAInputDate(persona.fechaNacimiento),
      fechaNacimiento,
      formatearFechaCorta
    );
    comparar(
      "Primera visita",
      isoAInputDate(persona.fechaVisita),
      fechaVisita,
      formatearFechaCorta
    );
    comparar(
      "Fecha de bautismo",
      isoAInputDate(persona.fechaBautismo),
      fechaBautismo,
      formatearFechaCorta
    );
    comparar("Barrio / Zona", persona.barrioZona ?? "", barrioZona);
    comparar("Domicilio", persona.domicilio ?? "", domicilio);
    comparar(
      "Padre / Madre / Tutor",
      persona.tutorNombre ?? "",
      tutorNombre
    );
    comparar(
      "Teléfono de emergencia",
      persona.telefonoEmergencia ?? "",
      telefonoEmergencia
    );
    comparar(
      "Iglesia de bautismo / origen",
      persona.iglesiaOrigen ?? "",
      iglesiaOrigen
    );

    return lista;
  }, [
    persona,
    nombre,
    apellido,
    dni,
    telefono,
    email,
    sexo,
    estadoCivil,
    fechaNacimiento,
    fechaVisita,
    fechaBautismo,
    barrioZona,
    domicilio,
    tutorNombre,
    telefonoEmergencia,
    iglesiaOrigen
  ]);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setErroresPorTab({});

    if (!nombre.trim()) {
      setErroresPorTab({ basicos: true });
      setTabActiva("basicos");
      setError("El nombre es obligatorio.");
      return;
    }

    if (!apellido.trim()) {
      setErroresPorTab({ basicos: true });
      setTabActiva("basicos");
      setError("El apellido es obligatorio.");
      return;
    }

    const dniSoloDigitos = dni.replace(/\D/g, "");
    if (
      dni.trim().length > 0 &&
      (dniSoloDigitos.length < 6 || dniSoloDigitos.length > 12)
    ) {
      setErroresPorTab({ basicos: true });
      setTabActiva("basicos");
      setError("El DNI debe tener entre 6 y 12 dígitos.");
      return;
    }

    const payloadCrudo = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      dni: dniSoloDigitos.length > 0 ? dniSoloDigitos : null,
      telefono: telefono.trim().length > 0 ? telefono.trim() : null,
      email: email.trim().length > 0 ? email.trim() : null,
      fechaNacimiento: fechaNacimiento
        ? new Date(`${fechaNacimiento}T12:00:00.000Z`)
        : null,
      fechaVisita: fechaVisita
        ? new Date(`${fechaVisita}T12:00:00.000Z`)
        : null,
      fechaBautismo: fechaBautismo
        ? new Date(`${fechaBautismo}T12:00:00.000Z`)
        : null,
      iglesiaOrigen:
        iglesiaOrigen.trim().length > 0 ? iglesiaOrigen.trim() : null,
      sexo: sexo || null,
      estadoCivil: estadoCivil || null,
      barrioZona: barrioZona.trim().length > 0 ? barrioZona.trim() : null,
      domicilio: domicilio.trim().length > 0 ? domicilio.trim() : null,
      tutorNombre: tutorNombre.trim().length > 0 ? tutorNombre.trim() : null,
      telefonoEmergencia:
        telefonoEmergencia.trim().length > 0
          ? telefonoEmergencia.trim()
          : null,
      nota: nota.trim().length > 0 ? nota.trim() : undefined
    };

    const validacion = ActualizarPersonaSchema.safeParse(payloadCrudo);
    if (!validacion.success) {
      const nextErrores: Partial<Record<EditPersonaTab, boolean>> = {};
      for (const issue of validacion.error.issues) {
        nextErrores[mapearCampoATab(issue.path[0])] = true;
      }
      const primerTab = mapearCampoATab(validacion.error.issues[0]?.path[0]);
      setErroresPorTab(nextErrores);
      setTabActiva(primerTab);
      setError(
        validacion.error.issues[0]?.message ??
          "Revisá los datos ingresados antes de guardar."
      );
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.actualizarPersona(
        persona.id,
        validacion.data
      );
      onGuardado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar los datos en este momento."
      );
    } finally {
      setGuardando(false);
    }
  }

  const tabsModal: Array<{ id: EditPersonaTab; label: string }> = [
    { id: "basicos", label: "Básicos" },
    { id: "fechas", label: "Fechas y Origen" },
    { id: "nota", label: "Nota" }
  ];

  return (
    <BottomSheet
      open={abierto}
      title="Editar datos personales"
      subtitle={persona.nombreCompleto}
      onClose={onCerrar}
      closeOnBackdropClick={false}
      maxWidthClass="lg:max-w-2xl"
      stickyLayout
      maxHeightClass="max-h-[90dvh]"
      headerExtra={
        <div
          role="tablist"
          aria-label="Secciones de edición de datos"
          className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1"
        >
          {tabsModal.map((tab) => {
            const activo = tabActiva === tab.id;
            const tieneError = Boolean(erroresPorTab[tab.id]);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => setTabActiva(tab.id)}
                className={`relative inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition sm:text-[14px] ${
                  activo
                    ? "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tieneError ? (
                  <span
                    aria-label="Hay un error en esta sección"
                    className="h-2 w-2 shrink-0 rounded-full bg-[#B91C1C]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-5 text-sm font-semibold text-[var(--text)] transition hover:opacity-85 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="editar-persona-form"
            disabled={guardando}
            className="min-h-[44px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            {guardando ? "Guardando cambios..." : "Guardar Cambios"}
          </button>
        </div>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      <form
        id="editar-persona-form"
        noValidate
        onSubmit={(e) => void manejarSubmit(e)}
        className="space-y-4"
      >
        {tabActiva === "basicos" ? (
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="edit-nombre"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nombre *
                </label>
                <input
                  id="edit-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="edit-apellido"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Apellido *
                </label>
                <input
                  id="edit-apellido"
                  type="text"
                  required
                  value={apellido}
                  onChange={(e) => setApellido(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="edit-dni"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  DNI (opcional)
                </label>
                <input
                  id="edit-dni"
                  type="text"
                  inputMode="numeric"
                  value={dni}
                  onChange={(e) =>
                    setDni(e.target.value.replace(/[^\d.\s]/g, ""))
                  }
                  placeholder="Ej. 51018253"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="edit-telefono"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Teléfono (opcional)
                </label>
                <input
                  id="edit-telefono"
                  type="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="Ej. +54 9 351 555-1234"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="edit-email"
                className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
              >
                Correo electrónico
              </label>
              <input
                id="edit-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="persona@ejemplo.com"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="edit-sexo"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Sexo
                </label>
                <select
                  id="edit-sexo"
                  value={sexo}
                  onChange={(e) => setSexo(e.target.value as SexoDto | "")}
                  className={INPUT_CLASS}
                >
                  <option value="">Sin especificar</option>
                  <option value="MASCULINO">Masculino</option>
                  <option value="FEMENINO">Femenino</option>
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="edit-estado-civil"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Estado Civil
                </label>
                <select
                  id="edit-estado-civil"
                  value={estadoCivil}
                  onChange={(e) =>
                    setEstadoCivil(e.target.value as EstadoCivilDto | "")
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">Sin especificar</option>
                  <option value="SOLTERO">Soltero/a</option>
                  <option value="CASADO">Casado/a</option>
                  <option value="UNION_DE_HECHO">Unión de hecho</option>
                  <option value="DIVORCIADO">Divorciado/a</option>
                  <option value="VIUDO">Viudo/a</option>
                </select>
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="edit-domicilio"
                className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
              >
                Domicilio (opcional)
              </label>
              <input
                id="edit-domicilio"
                type="text"
                maxLength={255}
                value={domicilio}
                onChange={(e) => setDomicilio(e.target.value)}
                placeholder="Ej. Av. San Martín 1234"
                className={INPUT_CLASS}
              />
            </div>

            <div className="border-t border-[var(--border)] pt-3.5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Contacto de emergencia / Tutor
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label
                    htmlFor="edit-tutor-nombre"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Padre / Madre / Tutor (opcional)
                  </label>
                  <input
                    id="edit-tutor-nombre"
                    type="text"
                    maxLength={200}
                    value={tutorNombre}
                    onChange={(e) => setTutorNombre(e.target.value)}
                    placeholder="Nombre del responsable"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor="edit-telefono-emergencia"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Teléfono de emergencia (opcional)
                  </label>
                  <input
                    id="edit-telefono-emergencia"
                    type="tel"
                    inputMode="tel"
                    maxLength={50}
                    value={telefonoEmergencia}
                    onChange={(e) => setTelefonoEmergencia(e.target.value)}
                    placeholder="Ej. 3572 555-1234"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {tabActiva === "fechas" ? (
          <div className="space-y-3.5">
            <div className="w-full min-w-0 overflow-hidden">
              <label
                htmlFor="edit-fecha-nac"
                className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
              >
                Fecha de nacimiento
              </label>
              <input
                id="edit-fecha-nac"
                type="date"
                value={fechaNacimiento}
                onChange={(e) => setFechaNacimiento(e.target.value)}
                className={DATE_INPUT_CLASS}
              />
            </div>

            <div className="w-full min-w-0 overflow-hidden">
              <div className="mb-1.5 flex min-h-[24px] items-center justify-between gap-2">
                <label
                  htmlFor="edit-fecha-visita"
                  className="text-sm font-semibold text-[var(--text)]"
                >
                  Primera visita (opcional)
                </label>
                {fechaVisita ? (
                  <button
                    type="button"
                    onClick={() => setFechaVisita("")}
                    className="shrink-0 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                  >
                    Dejar vacía
                  </button>
                ) : null}
              </div>
              <input
                id="edit-fecha-visita"
                type="date"
                value={fechaVisita}
                onChange={(e) => setFechaVisita(e.target.value)}
                className={DATE_INPUT_CLASS}
              />
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Podés dejarla vacía para miembros antiguos sin fecha registrada.
              </p>
            </div>

            <div className="w-full min-w-0 overflow-hidden">
              <div className="mb-1.5 flex min-h-[24px] items-center justify-between gap-2">
                <label
                  htmlFor="edit-fecha-bautismo"
                  className="text-sm font-semibold text-[var(--text)]"
                >
                  Fecha de bautismo (opcional)
                </label>
                {fechaBautismo ? (
                  <button
                    type="button"
                    onClick={() => setFechaBautismo("")}
                    className="shrink-0 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                  >
                    Dejar vacía
                  </button>
                ) : null}
              </div>
              <input
                id="edit-fecha-bautismo"
                type="date"
                value={fechaBautismo}
                onChange={(e) => setFechaBautismo(e.target.value)}
                className={DATE_INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="edit-barrio-zona"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Barrio / Zona (opcional)
                </label>
                <input
                  id="edit-barrio-zona"
                  type="text"
                  value={barrioZona}
                  onChange={(e) => setBarrioZona(e.target.value)}
                  placeholder="Ej. Centro, Barrio Norte, Pilar"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="edit-iglesia-origen"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Iglesia de bautismo / origen (opcional)
                </label>
                <input
                  id="edit-iglesia-origen"
                  type="text"
                  value={iglesiaOrigen}
                  onChange={(e) => setIglesiaOrigen(e.target.value)}
                  placeholder="Ej. Iglesia Cristiana Evangélica Río de Vida"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        ) : null}

        {tabActiva === "nota" ? (
          <div className="space-y-4">
            <div className="min-w-0">
              <label
                htmlFor="edit-nota"
                className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
              >
                Nota breve de actualización (opcional)
              </label>
              <textarea
                id="edit-nota"
                rows={3}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Ej. Actualizó teléfono y fecha de cumpleaños"
                className="w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2.5 text-[16px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:bg-[var(--surface)] focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Resumen de cambios (RN-04)
                </p>
                <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)] border border-[var(--border)]">
                  {cambiosPendientes.length}
                </span>
              </div>

              {cambiosPendientes.length === 0 ? (
                <p className="text-[13.5px] text-[var(--text-muted)]">
                  Todavía no modificaste ningún campo.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)] text-[13px]">
                  {cambiosPendientes.map((c) => (
                    <li key={c.campo} className="py-2 first:pt-0 last:pb-0">
                      <p className="font-semibold text-[var(--text)]">
                        {c.campo}
                      </p>
                      <p className="mt-0.5 break-words tabular-nums text-[var(--text-muted)]">
                        <span>{c.antes}</span>
                        <span className="mx-1.5 opacity-60">→</span>
                        <span className="font-medium text-[var(--text)]">
                          {c.despues}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </form>
    </BottomSheet>
  );
}
