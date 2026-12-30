import { z } from "zod";
import { sanitizePhone } from "../utils/phone";

const FECHA_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function horaAMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

const TelefonoOpcionalSaneadoSchema = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((raw) => sanitizePhone(raw))
  .refine((val) => val === null || (val.length >= 6 && val.length <= 25), {
    message: "Ingresá un número de teléfono válido."
  });

const FechaIsoSchema = z
  .string({ required_error: "Indicá una fecha." })
  .trim()
  .regex(FECHA_ISO_RE, "La fecha debe tener formato YYYY-MM-DD.");

const HoraHHMMSchema = z
  .string({ required_error: "Indicá un horario." })
  .trim()
  .regex(HORA_HHMM_RE, "El horario debe tener formato HH:MM (00:00 a 23:59).");

const HoraOpcionalSchema = z
  .string()
  .trim()
  .regex(HORA_HHMM_RE, "El horario debe tener formato HH:MM.")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

const MontoNoNegativoSchema = z
  .number({
    required_error: "Ingresá un monto.",
    invalid_type_error: "El monto debe ser numérico."
  })
  .finite("Ingresá un monto válido.")
  .min(0, "El monto no puede ser negativo.")
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) <= 1e-6, {
    message: "El monto no puede tener más de 2 decimales."
  });

const MontoPositivoSchema = z
  .number({
    required_error: "Ingresá un monto.",
    invalid_type_error: "El monto debe ser numérico."
  })
  .finite("Ingresá un monto válido.")
  .gt(0, "El monto debe ser mayor a cero.")
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) <= 1e-6, {
    message: "El monto no puede tener más de 2 decimales."
  });

// --- Enums compartidos ---

export const EstadoCampamentoSchema = z.enum(
  ["BORRADOR", "ACTIVO", "FINALIZADO", "ARCHIVADO"],
  {
    errorMap: () => ({ message: "Seleccioná un estado de campamento válido." })
  }
);
export type EstadoCampamentoDto = z.infer<typeof EstadoCampamentoSchema>;

export const RolParticipanteCampamentoSchema = z.enum(
  ["ACAMPANTE", "PROFE", "COCINA", "ORGANIZADOR", "INVITADO"],
  {
    errorMap: () => ({ message: "Seleccioná un rol de participante válido." })
  }
);
export type RolParticipanteCampamentoDto = z.infer<
  typeof RolParticipanteCampamentoSchema
>;

export const RolEquipoCampamentoSchema = z.enum(
  [
    "ADMIN_CAMPAMENTO",
    "TESORERO",
    "PROFE",
    "COCINA",
    "LOGISTICA",
    "MEDICO",
    "PIEZAS",
    "SOLO_LECTURA"
  ],
  {
    errorMap: () => ({ message: "Seleccioná un rol de equipo válido." })
  }
);
export type RolEquipoCampamentoDto = z.infer<typeof RolEquipoCampamentoSchema>;

export const TipoMovimientoCajaCampamentoSchema = z.enum(
  ["VENTA", "OFRENDA", "EGRESO", "AJUSTE"],
  {
    errorMap: () => ({ message: "Seleccioná un tipo de movimiento válido." })
  }
);
export type TipoMovimientoCajaCampamentoDto = z.infer<
  typeof TipoMovimientoCajaCampamentoSchema
>;

export const TipoGrupoCampamentoSchema = z.enum([
  "EQUIPO",
  "HABITACION",
  "DEVOCIONAL",
  "SERVICIO",
  "OTRO"
]);
export type TipoGrupoCampamentoDto = z.infer<typeof TipoGrupoCampamentoSchema>;

export const TipoVehiculoCampamentoSchema = z.enum([
  "COLECTIVO",
  "TRAFIC",
  "COMBI",
  "AUTO",
  "OTRO"
]);
export type TipoVehiculoCampamentoDto = z.infer<
  typeof TipoVehiculoCampamentoSchema
>;

export const TramoVehiculoCampamentoSchema = z.enum(["IDA", "VUELTA", "AMBOS"]);
export type TramoVehiculoCampamentoDto = z.infer<
  typeof TramoVehiculoCampamentoSchema
>;

// --- 1. Campamento ---

export const CrearCampamentoSchema = z
  .object({
    nombre: z
      .string({ required_error: "Ingresá el nombre del campamento." })
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(160, "El nombre no puede superar los 160 caracteres."),
    descripcion: z.string().trim().max(2000).optional().default(""),
    lugar: z.string().trim().max(200).optional().default(""),
    ubicacionUrl: z.string().trim().max(500).optional().nullable(),
    coordenadas: z.string().trim().max(80).optional().nullable(),
    esGeneralIglesia: z.boolean().optional().default(true),
    sincronizarAgendaSami: z.boolean().optional().default(false),
    emergenciaInfo: z.record(z.unknown()).optional().nullable(),
    ministerioId: z.string().trim().min(1).optional().nullable(),
    fechaInicio: FechaIsoSchema,
    fechaFin: FechaIsoSchema,
    horaInicio: HoraOpcionalSchema,
    horaFin: HoraOpcionalSchema,
    costoBase: MontoNoNegativoSchema,
    costoProfe: MontoNoNegativoSchema,
    permitirSolapamientoCronograma: z.boolean().optional().default(true),
    hitosCronogramaPorDia: z.record(z.unknown()).optional().nullable()
  })
  .refine((data) => data.fechaFin >= data.fechaInicio, {
    message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    path: ["fechaFin"]
  });

export type CrearCampamentoInputDto = z.infer<typeof CrearCampamentoSchema>;

export const ActualizarCampamentoSchema = z
  .object({
    nombre: z.string().trim().min(2).max(160).optional(),
    descripcion: z.string().trim().max(2000).optional(),
    lugar: z.string().trim().max(200).optional(),
    ubicacionUrl: z.string().trim().max(500).optional().nullable(),
    coordenadas: z.string().trim().max(80).optional().nullable(),
    esGeneralIglesia: z.boolean().optional(),
    sincronizarAgendaSami: z.boolean().optional(),
    emergenciaInfo: z.record(z.unknown()).optional().nullable(),
    ministerioId: z.string().trim().min(1).optional().nullable(),
    fechaInicio: FechaIsoSchema.optional(),
    fechaFin: FechaIsoSchema.optional(),
    horaInicio: HoraOpcionalSchema,
    horaFin: HoraOpcionalSchema,
    costoBase: MontoNoNegativoSchema.optional(),
    costoProfe: MontoNoNegativoSchema.optional(),
    estado: EstadoCampamentoSchema.optional(),
    permitirSolapamientoCronograma: z.boolean().optional(),
    hitosCronogramaPorDia: z.record(z.unknown()).optional().nullable()
  })
  .refine(
    (data) =>
      !data.fechaInicio || !data.fechaFin || data.fechaFin >= data.fechaInicio,
    {
      message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
      path: ["fechaFin"]
    }
  );

export type ActualizarCampamentoInputDto = z.infer<
  typeof ActualizarCampamentoSchema
>;

export interface CampamentoDto {
  id: string;
  iglesiaId: string;
  ministerioId: string | null;
  reunionAgendaId: string | null;
  nombre: string;
  descripcion: string;
  lugar: string;
  ubicacionUrl: string | null;
  coordenadas: string | null;
  esGeneralIglesia: boolean;
  sincronizarAgendaSami: boolean;
  emergenciaInfo: Record<string, unknown> | null;
  fechaInicio: string;
  fechaFin: string;
  horaInicio: string | null;
  horaFin: string | null;
  costoBase: number;
  costoProfe: number;
  estado: EstadoCampamentoDto;
  permitirSolapamientoCronograma: boolean;
  hitosCronogramaPorDia: Record<string, unknown> | null;
  mapaPredioUrl?: string | null;
  mapaPredioActualizadoEn?: string | null;
  clonadoDesdeCampamentoId?: string | null;
  legacySaacId: number | null;
  creadoEn: string;
  actualizadoEn: string;
}

// --- 2. Inscripción ---

export const CrearInscripcionCampamentoSchema = z.object({
  personaId: z
    .string({ required_error: "Seleccioná una persona para inscribir." })
    .trim()
    .min(1, "Seleccioná una persona para inscribir."),
  rol: RolParticipanteCampamentoSchema.default("ACAMPANTE"),
  asiste: z.boolean().optional().default(true),
  planCuotasId: z.string().trim().min(1).optional().nullable(),
  costoPersonalizado: MontoNoNegativoSchema.optional().nullable(),
  habitacion: z.string().trim().max(120).optional().nullable(),
  restriccionesAlimentarias: z.string().trim().max(500).optional().nullable(),
  alergias: z.string().trim().max(500).optional().nullable(),
  medicacion: z.string().trim().max(500).optional().nullable(),
  obraSocial: z.string().trim().max(160).optional().nullable(),
  grupoSanguineo: z.string().trim().max(20).optional().nullable(),
  observacionesMedicas: z.string().trim().max(1500).optional().nullable(),
  contactoEmergenciaNombre: z.string().trim().max(200).optional().nullable(),
  contactoEmergenciaTelefono: TelefonoOpcionalSaneadoSchema.optional()
});

export type CrearInscripcionCampamentoInputDto = z.infer<
  typeof CrearInscripcionCampamentoSchema
>;

export const ActualizarInscripcionCampamentoSchema =
  CrearInscripcionCampamentoSchema.omit({ personaId: true }).partial();

export type ActualizarInscripcionCampamentoInputDto = z.infer<
  typeof ActualizarInscripcionCampamentoSchema
>;

export interface InscripcionCampamentoDto {
  id: string;
  campamentoId: string;
  personaId: string;
  rol: RolParticipanteCampamentoDto;
  asiste: boolean;
  planCuotasId: string | null;
  costoPersonalizado: number | null;
  tarifaAplicable: number;
  totalPagado: number;
  saldoPendiente: number;
  habitacion: string | null;
  restriccionesAlimentarias: string | null;
  alergias: string | null;
  medicacion: string | null;
  obraSocial: string | null;
  grupoSanguineo: string | null;
  observacionesMedicas: string | null;
  contactoEmergenciaNombre: string | null;
  contactoEmergenciaTelefono: string | null;
  legacySaacId: number | null;
}

// --- 3. Plan de cuotas ---

export const CuotaPlanItemSchema = z.object({
  numero: z.number().int().min(1),
  descripcion: z.string().trim().min(1).max(120),
  monto: MontoPositivoSchema,
  vencimiento: FechaIsoSchema
});

export const CrearPlanCuotasCampamentoSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá un nombre para el plan de cuotas." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120),
  descripcion: z.string().trim().max(500).optional().default(""),
  cantidadCuotas: z.number().int().min(1).max(24),
  montoTotal: MontoNoNegativoSchema,
  detalleCuotas: z.array(CuotaPlanItemSchema).max(24).optional().nullable(),
  activo: z.boolean().optional().default(true)
});

export type CrearPlanCuotasCampamentoInputDto = z.infer<
  typeof CrearPlanCuotasCampamentoSchema
>;

export const ActualizarPlanCuotasCampamentoSchema =
  CrearPlanCuotasCampamentoSchema.partial();

export type ActualizarPlanCuotasCampamentoInputDto = z.infer<
  typeof ActualizarPlanCuotasCampamentoSchema
>;

export interface PlanCuotasCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  descripcion: string;
  cantidadCuotas: number;
  montoTotal: number;
  detalleCuotas: Array<{
    numero: number;
    descripcion: string;
    monto: number;
    vencimiento: string;
  }> | null;
  activo: boolean;
}

// --- 4. Pago ---

export const CrearPagoCampamentoSchema = z.object({
  inscripcionId: z
    .string({ required_error: "Seleccioná el participante del pago." })
    .trim()
    .min(1),
  monto: MontoPositivoSchema,
  fecha: FechaIsoSchema.optional(),
  medioPago: z.string().trim().max(60).optional().nullable(),
  concepto: z.string().trim().max(200).optional().nullable(),
  cuotaNumero: z.number().int().min(1).max(24).optional().nullable(),
  comprobante: z.string().trim().max(200).optional().nullable()
});

export type CrearPagoCampamentoInputDto = z.infer<
  typeof CrearPagoCampamentoSchema
>;

export interface PagoCampamentoDto {
  id: string;
  campamentoId: string;
  inscripcionId: string;
  monto: number;
  fecha: string;
  medioPago: string | null;
  concepto: string | null;
  cuotaNumero: number | null;
  comprobante?: string | null;
  registradoPorUsuarioId: string;
  legacySaacId: number | null;
}

// --- 5. Movimiento de caja ---

export const CrearMovimientoCajaCampamentoSchema = z.object({
  tipo: TipoMovimientoCajaCampamentoSchema,
  categoria: z.string().trim().max(80).optional().nullable(),
  descripcion: z
    .string({ required_error: "Ingresá una descripción del movimiento." })
    .trim()
    .min(2, "La descripción debe tener al menos 2 caracteres.")
    .max(300),
  monto: MontoPositivoSchema,
  fecha: FechaIsoSchema.optional(),
  medioPago: z.string().trim().max(60).optional().nullable()
});

export type CrearMovimientoCajaCampamentoInputDto = z.infer<
  typeof CrearMovimientoCajaCampamentoSchema
>;

export interface MovimientoCajaCampamentoDto {
  id: string;
  campamentoId: string;
  tipo: TipoMovimientoCajaCampamentoDto;
  categoria: string | null;
  descripcion: string;
  monto: number;
  fecha: string;
  medioPago: string | null;
  inscripcionId?: string | null;
  registradoPorUsuarioId: string;
  legacySaacId: number | null;
}

// --- 6. Grupos ---

export const CrearGrupoCampamentoSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre del grupo." })
    .trim()
    .min(2)
    .max(120),
  tipo: TipoGrupoCampamentoSchema.default("EQUIPO"),
  capacidad: z.number().int().min(1).max(500).optional().nullable(),
  restriccionSexo: z.enum(["M", "F", "MIXTO"]).optional().nullable(),
  color: z.string().trim().max(24).optional().nullable(),
  descripcion: z.string().trim().max(500).optional().default("")
});

export type CrearGrupoCampamentoInputDto = z.infer<
  typeof CrearGrupoCampamentoSchema
>;

export const ActualizarGrupoCampamentoSchema =
  CrearGrupoCampamentoSchema.partial();

export type ActualizarGrupoCampamentoInputDto = z.infer<
  typeof ActualizarGrupoCampamentoSchema
>;

export const AsignarGrupoCampamentoSchema = z.object({
  inscripcionId: z.string().trim().min(1),
  grupoId: z.string().trim().min(1),
  esCapitan: z.boolean().optional().default(false)
});

export type AsignarGrupoCampamentoInputDto = z.infer<
  typeof AsignarGrupoCampamentoSchema
>;

export interface GrupoCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: TipoGrupoCampamentoDto;
  capacidad: number | null;
  restriccionSexo: string | null;
  color: string | null;
  descripcion: string;
  legacySaacId: number | null;
}

// --- 7. Vehículos / Transporte ---

export const CrearVehiculoCampamentoSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre del vehículo." })
    .trim()
    .min(2)
    .max(120),
  tipo: TipoVehiculoCampamentoSchema.default("COLECTIVO"),
  capacidadAsientos: z.number().int().min(1).max(120),
  patente: z.string().trim().max(24).optional().nullable(),
  tramo: TramoVehiculoCampamentoSchema.default("AMBOS"),
  responsableInscripcionId: z.string().trim().min(1).optional().nullable(),
  responsableNombre: z.string().trim().max(160).optional().nullable(),
  responsableTelefono: TelefonoOpcionalSaneadoSchema.optional(),
  observaciones: z.string().trim().max(600).optional().nullable()
});

export type CrearVehiculoCampamentoInputDto = z.infer<
  typeof CrearVehiculoCampamentoSchema
>;

export const ActualizarVehiculoCampamentoSchema =
  CrearVehiculoCampamentoSchema.partial();

export type ActualizarVehiculoCampamentoInputDto = z.infer<
  typeof ActualizarVehiculoCampamentoSchema
>;

export const AsignarPasajeroVehiculoSchema = z.object({
  vehiculoId: z.string().trim().min(1),
  inscripcionId: z.string().trim().min(1),
  viajaIda: z.boolean().optional(),
  viajaVuelta: z.boolean().optional(),
  presenteIda: z.boolean().optional().default(false),
  presenteVuelta: z.boolean().optional().default(false),
  reemplazarExistente: z.boolean().optional().default(false)
});

export type AsignarPasajeroVehiculoInputDto = z.infer<
  typeof AsignarPasajeroVehiculoSchema
>;

export const AsignarPasajerosLoteVehiculoSchema = z.object({
  inscripcionIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos un participante.")
    .max(300, "Podés asignar hasta 300 participantes por vez."),
  tramo: TramoVehiculoCampamentoSchema,
  reemplazarExistente: z.boolean().optional().default(false)
});

export type AsignarPasajerosLoteVehiculoInputDto = z.infer<
  typeof AsignarPasajerosLoteVehiculoSchema
>;

export interface ConflictoTramoVehiculoItemDto {
  inscripcionId: string;
  nombreCompleto: string;
  tramo: "IDA" | "VUELTA";
  vehiculoActualId: string;
  vehiculoActualNombre: string;
}

export interface ConflictoTramoVehiculoErrorDto {
  code: "CONFLICTO_TRAMO_VEHICULO";
  message: string;
  conflictos: ConflictoTramoVehiculoItemDto[];
}

export interface VehiculoCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: TipoVehiculoCampamentoDto;
  capacidadAsientos: number;
  patente: string | null;
  tramo: TramoVehiculoCampamentoDto;
  responsableInscripcionId?: string | null;
  responsableNombre: string | null;
  responsableTelefono: string | null;
  observaciones: string | null;
  legacySaacId: number | null;
}

export interface VehiculoConAvisosDto extends VehiculoCampamentoDto {
  avisosAutoAsignacion?: string[];
}

// --- 8. Categoría de Actividad ---

export const CrearCategoriaActividadCampamentoSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre de la categoría." })
    .trim()
    .min(2)
    .max(80),
  color: z.string().trim().max(24).optional().default("#1F5E4B"),
  icono: z.string().trim().max(40).optional().nullable(),
  orden: z.number().int().min(0).max(999).optional().default(0)
});

export type CrearCategoriaActividadCampamentoInputDto = z.infer<
  typeof CrearCategoriaActividadCampamentoSchema
>;

export interface CategoriaActividadCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  color: string;
  icono: string | null;
  orden: number;
}

// --- 9. Actividad de Cronograma ---

export const CrearActividadCronogramaCampamentoSchema = z
  .object({
    categoriaId: z.string().trim().min(1).optional().nullable(),
    titulo: z
      .string({ required_error: "Ingresá el título de la actividad." })
      .trim()
      .min(2)
      .max(160),
    descripcion: z.string().trim().max(1500).optional().default(""),
    lugar: z.string().trim().max(160).optional().default(""),
    fecha: FechaIsoSchema,
    horaInicio: HoraHHMMSchema,
    horaFin: HoraHHMMSchema,
    responsable: z.string().trim().max(160).optional().nullable()
  })
  .refine((d) => horaAMinutos(d.horaFin) > horaAMinutos(d.horaInicio), {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["horaFin"]
  });

export type CrearActividadCronogramaCampamentoInputDto = z.infer<
  typeof CrearActividadCronogramaCampamentoSchema
>;

export const ActualizarActividadCronogramaCampamentoSchema = z
  .object({
    categoriaId: z.string().trim().min(1).optional().nullable(),
    titulo: z.string().trim().min(2).max(160).optional(),
    descripcion: z.string().trim().max(1500).optional(),
    lugar: z.string().trim().max(160).optional(),
    fecha: FechaIsoSchema.optional(),
    horaInicio: HoraHHMMSchema.optional(),
    horaFin: HoraHHMMSchema.optional(),
    responsable: z.string().trim().max(160).optional().nullable()
  })
  .refine(
    (d) =>
      !d.horaInicio ||
      !d.horaFin ||
      horaAMinutos(d.horaFin) > horaAMinutos(d.horaInicio),
    {
      message: "La hora de fin debe ser posterior a la hora de inicio.",
      path: ["horaFin"]
    }
  );

export type ActualizarActividadCronogramaCampamentoInputDto = z.infer<
  typeof ActualizarActividadCronogramaCampamentoSchema
>;

export interface ActividadCronogramaCampamentoDto {
  id: string;
  campamentoId: string;
  categoriaId: string | null;
  titulo: string;
  descripcion: string;
  lugar: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  responsable: string | null;
  legacySaacId: number | null;
}

// --- 10. Equipo / Staff ---

export const AsignarEquipoCampamentoSchema = z.object({
  usuarioId: z
    .string({ required_error: "Seleccioná un usuario para el equipo." })
    .trim()
    .min(1),
  rolCampamento: RolEquipoCampamentoSchema,
  activo: z.boolean().optional().default(true)
});

export type AsignarEquipoCampamentoInputDto = z.infer<
  typeof AsignarEquipoCampamentoSchema
>;

export const ActualizarEquipoCampamentoSchema = z.object({
  rolCampamento: RolEquipoCampamentoSchema.optional(),
  activo: z.boolean().optional()
});

export type ActualizarEquipoCampamentoInputDto = z.infer<
  typeof ActualizarEquipoCampamentoSchema
>;

export interface EquipoCampamentoDto {
  id: string;
  campamentoId: string;
  usuarioId: string;
  rolCampamento: RolEquipoCampamentoDto;
  activo: boolean;
}

// --- 11. Invitación Externa ---

export const CrearInvitacionExternaCampamentoSchema = z.object({
  email: z
    .string({ required_error: "Ingresá el correo electrónico del colaborador." })
    .trim()
    .toLowerCase()
    .email("El correo electrónico ingresado no tiene un formato válido."),
  rolCampamento: RolEquipoCampamentoSchema,
  diasVigencia: z.number().int().min(1).max(30).optional().default(7)
});

export type CrearInvitacionExternaCampamentoInputDto = z.infer<
  typeof CrearInvitacionExternaCampamentoSchema
>;

export const AceptarInvitacionExternaCampamentoSchema = z.object({
  token: z
    .string({ required_error: "Falta el token de la invitación." })
    .trim()
    .min(8, "El enlace de invitación no es válido."),
  nombre: z.string().trim().min(2).max(120).optional(),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128)
    .optional()
});

export type AceptarInvitacionExternaCampamentoInputDto = z.infer<
  typeof AceptarInvitacionExternaCampamentoSchema
>;

export interface InvitacionExternaCampamentoDto {
  id: string;
  campamentoId: string;
  email: string;
  rolCampamento: RolEquipoCampamentoDto;
  expiraEn: string;
  usadaEn: string | null;
  revocada: boolean;
  creadaPorUsuarioId: string;
}

// --- 12. Esquemas y DTOs extendidos Fase 3 ---

export const CambiarEstadoCampamentoSchema = z.object({
  estado: EstadoCampamentoSchema
});
export type CambiarEstadoCampamentoInputDto = z.infer<
  typeof CambiarEstadoCampamentoSchema
>;

export const ContactoEmergenciaCampamentoSchema = z.object({
  nombre: z.string().trim().min(1).max(160),
  rol: z.string().trim().max(100).optional().default(""),
  telefono: TelefonoOpcionalSaneadoSchema.optional()
});

export const HospitalCampamentoSchema = z.object({
  nombre: z.string().trim().min(1).max(160),
  direccion: z.string().trim().max(240).optional().default(""),
  telefono: TelefonoOpcionalSaneadoSchema.optional(),
  coordenadas: z.string().trim().max(80).optional().nullable(),
  notas: z.string().trim().max(400).optional().default("")
});

export const ActualizarEmergenciaCampamentoSchema = z.object({
  hospitalCercano: z.string().trim().max(200).optional().nullable(),
  direccionPredio: z.string().trim().max(255).optional().nullable(),
  coordenadas: z.string().trim().max(80).optional().nullable(),
  contactos: z.array(ContactoEmergenciaCampamentoSchema).max(30).optional().default([]),
  hospitales: z.array(HospitalCampamentoSchema).max(20).optional().default([]),
  notas: z.string().trim().max(2000).optional().nullable()
});
export type ActualizarEmergenciaCampamentoInputDto = z.infer<
  typeof ActualizarEmergenciaCampamentoSchema
>;

export const PersonaNuevaInscripcionSchema = z.object({
  nombre: z.string().trim().min(1, "Ingresá el nombre.").max(100),
  apellido: z.string().trim().min(1, "Ingresá el apellido.").max(100),
  dni: z.string().trim().max(20).optional().nullable(),
  fechaNacimiento: FechaIsoSchema.optional().nullable(),
  sexo: z.enum(["MASCULINO", "FEMENINO", "M", "F"]).optional().nullable(),
  telefono: TelefonoOpcionalSaneadoSchema.optional(),
  domicilio: z.string().trim().max(255).optional().nullable(),
  tutorNombre: z.string().trim().max(200).optional().nullable(),
  telefonoEmergencia: TelefonoOpcionalSaneadoSchema.optional()
});

export const CrearInscripcionFlexibleSchema = z
  .object({
    personaId: z.string().trim().min(1).optional(),
    personaNueva: PersonaNuevaInscripcionSchema.optional(),
    rol: RolParticipanteCampamentoSchema.default("ACAMPANTE"),
    asiste: z.boolean().optional().default(true),
    costoPersonalizado: MontoNoNegativoSchema.optional().nullable(),
    habitacion: z.string().trim().max(120).optional().nullable(),
    restriccionesAlimentarias: z.string().trim().max(500).optional().nullable(),
    menuEspecial: z.string().trim().max(200).optional().nullable(),
    alergias: z.string().trim().max(500).optional().nullable(),
    medicacion: z.string().trim().max(500).optional().nullable(),
    obraSocial: z.string().trim().max(160).optional().nullable(),
    grupoSanguineo: z.string().trim().max(20).optional().nullable(),
    observacionesMedicas: z.string().trim().max(1500).optional().nullable(),
    contactoEmergenciaNombre: z.string().trim().max(200).optional().nullable(),
    contactoEmergenciaTelefono: TelefonoOpcionalSaneadoSchema.optional()
  })
  .refine((d) => Boolean(d.personaId) !== Boolean(d.personaNueva), {
    message:
      "Indicá una persona existente (personaId) o los datos para crear una nueva (personaNueva)."
  });
export type CrearInscripcionFlexibleInputDto = z.infer<
  typeof CrearInscripcionFlexibleSchema
>;

export const ActualizarIdentidadInscripcionSchema = z.object({
  nombre: z.string().trim().min(1).max(100).optional(),
  apellido: z.string().trim().min(1).max(100).optional(),
  dni: z.string().trim().max(20).optional().nullable(),
  fechaNacimiento: FechaIsoSchema.optional().nullable(),
  sexo: z.enum(["MASCULINO", "FEMENINO", "M", "F"]).optional().nullable(),
  telefono: TelefonoOpcionalSaneadoSchema.optional(),
  domicilio: z.string().trim().max(255).optional().nullable(),
  tutorNombre: z.string().trim().max(200).optional().nullable(),
  telefonoEmergencia: TelefonoOpcionalSaneadoSchema.optional()
});
export type ActualizarIdentidadInscripcionInputDto = z.infer<
  typeof ActualizarIdentidadInscripcionSchema
>;

export const ActualizarSaludInscripcionSchema = z.object({
  obraSocial: z.string().trim().max(160).optional().nullable(),
  grupoSanguineo: z.string().trim().max(20).optional().nullable(),
  alergias: z.string().trim().max(500).optional().nullable(),
  restriccionesAlimentarias: z.string().trim().max(500).optional().nullable(),
  menuEspecial: z.string().trim().max(200).optional().nullable(),
  medicacion: z.string().trim().max(500).optional().nullable(),
  observacionesMedicas: z.string().trim().max(1500).optional().nullable()
});
export type ActualizarSaludInscripcionInputDto = z.infer<
  typeof ActualizarSaludInscripcionSchema
>;

export const ActualizarHabitacionInscripcionSchema = z.object({
  habitacion: z.string().trim().max(120).nullable()
});
export type ActualizarHabitacionInscripcionInputDto = z.infer<
  typeof ActualizarHabitacionInscripcionSchema
>;

export const ImportarInscripcionesLoteSchema = z.object({
  filas: z
    .array(
      PersonaNuevaInscripcionSchema.extend({
        rol: RolParticipanteCampamentoSchema.optional().default("ACAMPANTE"),
        obraSocial: z.string().trim().max(160).optional().nullable(),
        grupoSanguineo: z.string().trim().max(20).optional().nullable(),
        alergias: z.string().trim().max(500).optional().nullable(),
        restriccionesAlimentarias: z
          .string()
          .trim()
          .max(500)
          .optional()
          .nullable(),
        menuEspecial: z.string().trim().max(200).optional().nullable(),
        medicacion: z.string().trim().max(500).optional().nullable()
      })
    )
    .min(1, "Ingresá al menos una fila para importar.")
    .max(500, "El máximo por lote es de 500 filas.")
});
export type ImportarInscripcionesLoteInputDto = z.infer<
  typeof ImportarInscripcionesLoteSchema
>;

export const AnularPagoCampamentoSchema = z.object({
  motivo: z
    .string({ required_error: "Ingresá el motivo de la anulación." })
    .trim()
    .min(3, "Ingresá un motivo de al menos 3 caracteres.")
    .max(400)
});
export type AnularPagoCampamentoInputDto = z.infer<
  typeof AnularPagoCampamentoSchema
>;

export const CrearMovimientoCajaExtendidoSchema =
  CrearMovimientoCajaCampamentoSchema.extend({
    inscripcionId: z.string().trim().min(1).optional().nullable(),
    esSubsidioOfrenda: z.boolean().optional().default(false)
  });
export type CrearMovimientoCajaExtendidoInputDto = z.infer<
  typeof CrearMovimientoCajaExtendidoSchema
>;

export const AsignarPlanCuotasMasivoSchema = z.object({
  inscripcionIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos una inscripción.")
    .max(500),
  planCuotasId: z.string().trim().min(1).nullable()
});
export type AsignarPlanCuotasMasivoInputDto = z.infer<
  typeof AsignarPlanCuotasMasivoSchema
>;

export const PaseListaVehiculoSchema = z.object({
  inscripcionId: z.string().trim().min(1),
  presenteIda: z.boolean().optional(),
  presenteVuelta: z.boolean().optional()
});
export type PaseListaVehiculoInputDto = z.infer<
  typeof PaseListaVehiculoSchema
>;

export const ActualizarCategoriaActividadCampamentoSchema =
  CrearCategoriaActividadCampamentoSchema.partial();
export type ActualizarCategoriaActividadCampamentoInputDto = z.infer<
  typeof ActualizarCategoriaActividadCampamentoSchema
>;

export const HitoCronogramaItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  icono: z.string().trim().min(1).max(40),
  etiqueta: z.string().trim().max(80).default(""),
  color: z.string().trim().max(24).optional()
});

export type HitoCronogramaItemDto = z.infer<typeof HitoCronogramaItemSchema>;

export const HitosDiaCronogramaSchema = z.object({
  ocultarEtiquetas: z.boolean().default(false),
  hitos: z
    .array(HitoCronogramaItemSchema)
    .max(4, "Podés asignar hasta 4 hitos por día.")
    .default([])
});

export type HitosDiaCronogramaDto = z.infer<typeof HitosDiaCronogramaSchema>;

const HitoDiaLegacyArraySchema = z
  .array(
    z.union([
      z.string().trim().min(1).max(40),
      z.object({
        id: z.string().trim().min(1).max(80).optional(),
        icono: z.string().trim().min(1).max(40),
        titulo: z.string().trim().max(80).optional(),
        etiqueta: z.string().trim().max(80).optional(),
        color: z.string().trim().max(24).optional()
      })
    ])
  )
  .max(4, "Podés asignar hasta 4 hitos por día.");

/**
 * Normaliza de forma retrocompatible cualquier formato guardado en `hitos_cronograma_por_dia`:
 * - Nuevo objeto: { ocultarEtiquetas: boolean, hitos: Array<{ id, icono, etiqueta }> }
 * - Legacy array de objetos: [{ icono, titulo? }]
 * - Legacy array de strings: ["Flame", "Waves"]
 */
export function normalizarHitosDiaCronograma(
  raw: unknown,
  defaultLabelResolver?: (icono: string) => string
): HitosDiaCronogramaDto {
  const resolveLabel = (icono: string, explicit?: string) => {
    const clean = (explicit ?? "").trim();
    if (clean) return clean;
    return defaultLabelResolver ? defaultLabelResolver(icono) : icono;
  };

  if (Array.isArray(raw)) {
    const hitos: HitoCronogramaItemDto[] = [];
    for (let i = 0; i < Math.min(raw.length, 4); i += 1) {
      const entry = raw[i];
      if (typeof entry === "string" && entry.trim()) {
        const icono = entry.trim();
        hitos.push({
          id: `${icono}-${i}`,
          icono,
          etiqueta: resolveLabel(icono)
        });
      } else if (entry && typeof entry === "object" && "icono" in entry) {
        const obj = entry as {
          id?: unknown;
          icono?: unknown;
          etiqueta?: unknown;
          titulo?: unknown;
          color?: unknown;
        };
        const icono = String(obj.icono ?? "").trim();
        if (!icono) continue;
        hitos.push({
          id:
            typeof obj.id === "string" && obj.id.trim()
              ? obj.id.trim()
              : `${icono}-${i}`,
          icono,
          etiqueta: resolveLabel(
            icono,
            typeof obj.etiqueta === "string"
              ? obj.etiqueta
              : typeof obj.titulo === "string"
                ? obj.titulo
                : undefined
          ),
          ...(typeof obj.color === "string" && obj.color.trim()
            ? { color: obj.color.trim() }
            : {})
        });
      }
    }
    return { ocultarEtiquetas: false, hitos };
  }

  if (raw && typeof raw === "object" && "hitos" in raw) {
    const obj = raw as { ocultarEtiquetas?: unknown; hitos?: unknown };
    const inner = normalizarHitosDiaCronograma(obj.hitos, defaultLabelResolver);
    return {
      ocultarEtiquetas: Boolean(obj.ocultarEtiquetas),
      hitos: inner.hitos
    };
  }

  return { ocultarEtiquetas: false, hitos: [] };
}

export const ActualizarConfigCronogramaSchema = z.object({
  permitirSolapamientoCronograma: z.boolean().optional(),
  hitosCronogramaPorDia: z
    .record(z.union([HitosDiaCronogramaSchema, HitoDiaLegacyArraySchema]))
    .optional()
    .nullable()
});
export type ActualizarConfigCronogramaInputDto = z.infer<
  typeof ActualizarConfigCronogramaSchema
>;

// --- Tarifas Diferenciadas y Asignación Individual/Masiva ---

export const CrearTarifaDiferenciadaSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre de la tarifa." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(120),
  descripcion: z.string().trim().max(255).optional().nullable(),
  monto: MontoNoNegativoSchema,
  activa: z.boolean().optional().default(true)
});
export type CrearTarifaDiferenciadaInputDto = z.infer<
  typeof CrearTarifaDiferenciadaSchema
>;

export const ActualizarTarifaDiferenciadaSchema =
  CrearTarifaDiferenciadaSchema.partial();
export type ActualizarTarifaDiferenciadaInputDto = z.infer<
  typeof ActualizarTarifaDiferenciadaSchema
>;

export interface TarifaDiferenciadaCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  descripcion: string | null;
  monto: string;
  activa: boolean;
  cantidadInscriptos?: number;
}

export const ActualizarTarifaInscripcionSchema = z
  .object({
    modo: z.enum(["BASE", "CATALOGO", "MANUAL"]).optional(),
    tarifaDiferenciadaId: z.string().trim().min(1).nullable().optional(),
    costoPersonalizado: z
      .number({ invalid_type_error: "Ingresá un monto numérico válido." })
      .finite()
      .min(0, "El monto no puede ser negativo.")
      .max(999999999)
      .nullable()
      .optional(),
    motivoCostoPersonalizado: z.string().trim().max(300).nullable().optional()
  })
  .superRefine((data, ctx) => {
    const esCatalogo =
      data.modo === "CATALOGO" ||
      (data.modo === undefined && Boolean(data.tarifaDiferenciadaId));
    const esManual =
      data.modo === "MANUAL" ||
      (data.modo === undefined &&
        data.costoPersonalizado !== null &&
        data.costoPersonalizado !== undefined &&
        !data.tarifaDiferenciadaId);

    if (esCatalogo && !data.tarifaDiferenciadaId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tarifaDiferenciadaId"],
        message: "Seleccioná una tarifa del catálogo."
      });
    }

    if (esManual) {
      if (
        data.costoPersonalizado === null ||
        data.costoPersonalizado === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["costoPersonalizado"],
          message: "Ingresá el monto de la tarifa personalizada."
        });
      }
      const motivo = (data.motivoCostoPersonalizado ?? "").trim();
      if (motivo.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["motivoCostoPersonalizado"],
          message:
            "Ingresá un motivo o justificación de al menos 5 caracteres para la tarifa manual."
        });
      }
    }
  });
export type ActualizarTarifaInscripcionInputDto = z.infer<
  typeof ActualizarTarifaInscripcionSchema
>;

export const AsignarTarifaMasivaSchema = z.object({
  inscripcionIds: z
    .array(z.string().trim().min(1))
    .min(1, "Seleccioná al menos un participante.")
    .max(500),
  tarifaDiferenciadaId: z.string().trim().min(1).nullable()
});
export type AsignarTarifaMasivaInputDto = z.infer<
  typeof AsignarTarifaMasivaSchema
>;

export interface EstadoCuentaInscripcionDto {
  inscripcionId: string;
  personaId: string;
  nombreCompleto: string;
  dni: string | null;
  rol: RolParticipanteCampamentoDto;
  asiste: boolean;
  planCuotasId: string | null;
  tarifaDiferenciadaId?: string | null;
  tarifaDiferenciadaNombre?: string | null;
  motivoCostoPersonalizado?: string | null;
  origenTarifa?: "BASE" | "CATALOGO" | "MANUAL";
  tarifaAplicable: string;
  pagosDirectos: string;
  ventasAsignadas: string;
  subsidiosOfrendaAsignados: string;
  totalCreditos: string;
  saldoPendiente: string;
  excedente: string;
  porcentajeCubierto: number;
  estadoPago: "COMPLETAMENTE_PAGO" | "PARCIALMENTE_PAGO" | "SIN_SALDO_A_FAVOR";
}

export interface ResumenFinancieroCampamentoDto {
  campamentoId: string;
  nombre: string;
  costoBase: string;
  costoProfe: string;
  totalInscriptos: number;
  totalPagos: string;
  totalVentas: string;
  totalOfrendasPozo: string;
  totalSubsidiosAsignados: string;
  saldoDisponiblePozoOfrendas: string;
  totalEgresos: string;
  totalAjustesOtros: string;
  saldoCaja: string;
  totalPresupuesto: string;
  totalRecaudadoImputado: string;
  saldoPendienteGlobal: string;
  totalPagosEfectivo?: string;
  totalPagosTransferencia?: string;
  egresosEfectivo?: string;
  egresosTransferencia?: string;
  estadoCuotasResumen?: {
    alDia: number;
    conPagosParciales: number;
    conCuotasVencidas: number;
    sinPlanAsignado: number;
  };
  estadosCuenta: EstadoCuentaInscripcionDto[];
}

export interface PersonaDisponibleCampamentoDto {
  personaId: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  dni: string | null;
  fechaNacimiento: string | null;
  sexo: string | null;
  telefono: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
  yaInscripta: boolean;
  inscripcionId: string | null;
  sugerenciaMedica: {
    obraSocial: string | null;
    grupoSanguineo: string | null;
    alergias: string | null;
    restriccionesAlimentarias: string | null;
    menuEspecial: string | null;
    medicacion: string | null;
  } | null;
}

export interface InvitacionExternaPublicaDto {
  campamentoId: string;
  campamentoNombre: string;
  rolCampamento: RolEquipoCampamentoDto;
  expiraEn: string;
  estado: "VIGENTE" | "USADA" | "REVOCADA" | "EXPIRADA";
}

export interface ReporteSeguroDto {
  campamentoId: string;
  nombre: string;
  totalAsistentes: number;
  items: Array<{
    inscripcionId: string;
    personaId: string;
    apellido: string;
    nombre: string;
    dni: string | null;
    fechaNacimiento: string | null;
    edad: number | null;
    sexo: string | null;
    rol: RolParticipanteCampamentoDto;
  }>;
}

export interface ReporteMedicoDto {
  campamentoId: string;
  nombre: string;
  total: number;
  items: Array<{
    inscripcionId: string;
    apellido: string;
    nombre: string;
    rol: RolParticipanteCampamentoDto;
    obraSocial: string | null;
    grupoSanguineo: string | null;
    alergias: string | null;
    medicacion: string | null;
    observacionesMedicas: string | null;
    contactoEmergenciaNombre: string | null;
    contactoEmergenciaTelefono: string | null;
  }>;
}

export interface ReporteCocinaDto {
  campamentoId: string;
  nombre: string;
  totalComensales: number;
  totalConRestriccion: number;
  conteoPorMenuEspecial: Record<string, number>;
  items: Array<{
    inscripcionId: string;
    apellido: string;
    nombre: string;
    rol: RolParticipanteCampamentoDto;
    restriccionesAlimentarias: string | null;
    alergias: string | null;
    menuEspecial: string | null;
  }>;
}

export interface ReporteFinancieroDto {
  resumen: ResumenFinancieroCampamentoDto;
  deudores: EstadoCuentaInscripcionDto[];
  pagos: PagoCampamentoDto[];
  movimientos: MovimientoCajaCampamentoDto[];
}

export interface ReporteHabitacionesDto {
  campamentoId: string;
  nombre: string;
  habitaciones: Array<{
    habitacion: string;
    cantidad: number;
    integrantes: Array<{
      inscripcionId: string;
      apellido: string;
      nombre: string;
      sexo: string | null;
      rol: RolParticipanteCampamentoDto;
    }>;
  }>;
  sinAsignar: Array<{
    inscripcionId: string;
    apellido: string;
    nombre: string;
    sexo: string | null;
    rol: RolParticipanteCampamentoDto;
  }>;
}

// --- 9. Mapa Interactivo del Predio, Lienzo 2D y Clonar Estructura (v2.6.0 / Fase 13) ---

export const ModoMapaPredioSchema = z.enum(["IMAGEN", "LIENZO"], {
  errorMap: () => ({ message: "Seleccioná un modo de mapa válido (IMAGEN o LIENZO)." })
});
export type ModoMapaPredioDto = z.infer<typeof ModoMapaPredioSchema>;

export const ICONOS_PIN_MAPA_PERMITIDOS = [
  "BedDouble",
  "Home",
  "Tent",
  "Building2",
  "KeyRound",
  "Utensils",
  "Coffee",
  "Flame",
  "ChefHat",
  "Apple",
  "Trophy",
  "Waves",
  "CircleDot",
  "Dumbbell",
  "Bike",
  "AlertTriangle",
  "ShieldAlert",
  "HeartPulse",
  "Flag",
  "Bell",
  "Bath",
  "Droplets",
  "Zap",
  "Wifi",
  "Trash2",
  "Bus",
  "Car",
  "Package",
  "Music",
  "Camera",
  "MapPin",
  "Compass",
  "Trees"
] as const;

export const IconoPinMapaSchema = z.enum(ICONOS_PIN_MAPA_PERMITIDOS, {
  errorMap: () => ({ message: "El ícono seleccionado no está permitido." })
});
export type IconoPinMapaDto = z.infer<typeof IconoPinMapaSchema>;

export const TIPOS_ELEMENTO_MAPA_SVG = [
  "salon_sum",
  "pieza",
  "cabana",
  "pabellon",
  "edificio_planta",
  "banos_pieza",
  "bano_afuera",
  "pileta",
  "cancha_futbol",
  "cancha_voley",
  "fogon",
  "gradas",
  "pino",
  "bosque_pinos",
  "rio",
  "lago",
  "escalera",
  "entrada",
  "estacionamiento"
] as const;

export const TipoElementoMapaSvgSchema = z.enum(TIPOS_ELEMENTO_MAPA_SVG, {
  errorMap: () => ({ message: "El tipo de elemento del plano no es válido." })
});
export type TipoElementoMapaSvgDto = z.infer<typeof TipoElementoMapaSvgSchema>;

const ColorHexOpcionalSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe tener formato #RRGGBB.")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

export const TipoPinMapaPredioSchema = z.enum(
  [
    "HABITACION",
    "COMEDOR",
    "SUM",
    "PILETA",
    "CANCHA",
    "BOTIQUIN",
    "BANOS",
    "PUNTO_ENCUENTRO",
    "DEPORTES",
    "ACTIVIDAD",
    "RESTRINGIDA",
    "PERSONALIZADO",
    "OTRO"
  ],
  {
    errorMap: () => ({ message: "Seleccioná un tipo de pin válido." })
  }
);
export type TipoPinMapaPredioDto = z.infer<typeof TipoPinMapaPredioSchema>;

const CoordenadaPorcentajeSchema = z
  .number({
    required_error: "Indicá la posición del pin en el mapa.",
    invalid_type_error: "La posición del pin debe ser numérica."
  })
  .finite("La posición del pin no es válida.")
  .min(0, "La coordenada debe estar entre 0 y 100%.")
  .max(100, "La coordenada debe estar entre 0 y 100%.");

export const CrearPinMapaSchema = z
  .object({
    tipo: TipoPinMapaPredioSchema,
    grupoId: z.string().trim().min(1).optional().nullable(),
    titulo: z
      .string({ required_error: "Ingresá un título para el pin." })
      .trim()
      .min(1, "Ingresá un título para el pin.")
      .max(100, "El título del pin no puede superar los 100 caracteres."),
    nota: z
      .string()
      .trim()
      .max(255, "La nota del pin no puede superar los 255 caracteres.")
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    iconoPersonalizado: IconoPinMapaSchema.optional().nullable(),
    colorHex: ColorHexOpcionalSchema,
    xPct: CoordenadaPorcentajeSchema,
    yPct: CoordenadaPorcentajeSchema
  })
  .superRefine((data, ctx) => {
    if (data.tipo === "HABITACION" && !data.grupoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["grupoId"],
        message: "Seleccioná la habitación que querés ubicar en el mapa."
      });
    }
  });
export type CrearPinMapaInputDto = z.infer<typeof CrearPinMapaSchema>;

export const ActualizarPinMapaSchema = z.object({
  tipo: TipoPinMapaPredioSchema.optional(),
  grupoId: z.string().trim().min(1).optional().nullable(),
  titulo: z
    .string()
    .trim()
    .min(1, "Ingresá un título para el pin.")
    .max(100, "El título del pin no puede superar los 100 caracteres.")
    .optional(),
  nota: z
    .string()
    .trim()
    .max(255, "La nota del pin no puede superar los 255 caracteres.")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  iconoPersonalizado: IconoPinMapaSchema.optional().nullable(),
  colorHex: ColorHexOpcionalSchema,
  xPct: CoordenadaPorcentajeSchema.optional(),
  yPct: CoordenadaPorcentajeSchema.optional()
});
export type ActualizarPinMapaInputDto = z.infer<typeof ActualizarPinMapaSchema>;

export const MapElementSchema = z.object({
  id: z.string().trim().min(1).max(80),
  tipo: TipoElementoMapaSvgSchema,
  xPct: CoordenadaPorcentajeSchema,
  yPct: CoordenadaPorcentajeSchema,
  widthPct: z.number().finite().min(2).max(100),
  heightPct: z.number().finite().min(2).max(100),
  rotation: z.number().finite().min(0).max(360).default(0),
  zIndex: z.number().int().min(0).max(500).default(1),
  etiqueta: z
    .string()
    .trim()
    .max(60, "La etiqueta no puede superar los 60 caracteres.")
    .optional()
    .nullable(),
  colorOverride: ColorHexOpcionalSchema
});
export type MapElementDto = z.infer<typeof MapElementSchema>;

export const MapaConfigSchema = z.object({
  gridSnap: z.boolean().optional(),
  gridSize: z.number().finite().min(1).max(20).optional(),
  anchoBase: z.number().int().min(400).max(2400).optional(),
  altoBase: z.number().int().min(300).max(1800).optional(),
  colorFondo: ColorHexOpcionalSchema
});
export type MapaConfigDto = z.infer<typeof MapaConfigSchema>;

export const ActualizarLienzoMapaSchema = z.object({
  mapaModo: ModoMapaPredioSchema.optional(),
  mapaElementos: z
    .array(MapElementSchema)
    .max(150, "El plano no puede superar los 150 elementos.")
    .optional(),
  mapaConfig: MapaConfigSchema.optional().nullable()
});
export type ActualizarLienzoMapaInputDto = z.infer<
  typeof ActualizarLienzoMapaSchema
>;

export interface MapaPredioHabitacionIntegranteDto {
  inscripcionId: string;
  nombre: string;
  apellido: string;
  rol: RolParticipanteCampamentoDto;
  esEncargado: boolean;
}

export interface MapaPredioHabitacionResumenDto {
  id: string;
  nombre: string;
  capacidad: number | null;
  ocupantesCount: number;
  restriccionSexo: string | null;
  color: string | null;
  encargados: string[];
  integrantes: MapaPredioHabitacionIntegranteDto[];
}

export interface MapaPredioPinDto {
  id: string;
  campamentoId: string;
  tipo: TipoPinMapaPredioDto;
  grupoId: string | null;
  titulo: string;
  nota: string | null;
  iconoPersonalizado: IconoPinMapaDto | null;
  colorHex: string | null;
  xPct: number;
  yPct: number;
  createdAt: string;
  updatedAt: string;
  habitacion: MapaPredioHabitacionResumenDto | null;
}

export interface MapaPredioResponseDto {
  mapaModo: ModoMapaPredioDto;
  mapaPredioUrl: string | null;
  mapaPredioActualizadoEn: string | null;
  mapaElementos: MapElementDto[];
  mapaConfig: MapaConfigDto | null;
  pines: MapaPredioPinDto[];
}

export const OpcionesClonadoCampamentoSchema = z.object({
  clonarGrupos: z.boolean().default(true),
  clonarMapaYPines: z.boolean().default(true),
  clonarTarifasDiferenciadas: z.boolean().default(true),
  clonarCronogramaCategorias: z.boolean().default(true),
  clonarCronogramaActividades: z.boolean().default(false),
  clonarStaff: z.boolean().default(false)
});
export type OpcionesClonadoCampamentoDto = z.infer<
  typeof OpcionesClonadoCampamentoSchema
>;

export const ClonarEstructuraCampamentoSchema = z
  .object({
    nombre: z
      .string({ required_error: "Ingresá el nombre del nuevo campamento." })
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres.")
      .max(160, "El nombre no puede superar los 160 caracteres."),
    descripcion: z.string().trim().max(2000).optional().default(""),
    lugar: z.string().trim().max(200).optional().default(""),
    ubicacionUrl: z.string().trim().max(500).optional().nullable(),
    coordenadas: z.string().trim().max(80).optional().nullable(),
    esGeneralIglesia: z.boolean().optional().default(true),
    sincronizarAgendaSami: z.boolean().optional().default(false),
    ministerioId: z.string().trim().min(1).optional().nullable(),
    fechaInicio: FechaIsoSchema,
    fechaFin: FechaIsoSchema,
    horaInicio: HoraOpcionalSchema,
    horaFin: HoraOpcionalSchema,
    costoBase: MontoNoNegativoSchema,
    costoProfe: MontoNoNegativoSchema,
    permitirSolapamientoCronograma: z.boolean().optional().default(true),
    opcionesClonado: OpcionesClonadoCampamentoSchema.default({})
  })
  .refine((data) => data.fechaFin >= data.fechaInicio, {
    message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    path: ["fechaFin"]
  });
export type ClonarEstructuraCampamentoInputDto = z.infer<
  typeof ClonarEstructuraCampamentoSchema
>;

export interface ResumenClonadoCampamentoDto {
  gruposClonados: number;
  pinesClonados: number;
  mapaImagenCopiada: boolean;
  tarifasClonadas: number;
  categoriasClonadas: number;
  actividadesClonadas: number;
  staffClonado: number;
}

export interface ClonarCampamentoResultadoDto {
  campamento: CampamentoDto;
  resumen: ResumenClonadoCampamentoDto;
  avisos: string[];
}
