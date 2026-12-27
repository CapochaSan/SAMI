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
  presenteIda: z.boolean().optional().default(false),
  presenteVuelta: z.boolean().optional().default(false)
});

export type AsignarPasajeroVehiculoInputDto = z.infer<
  typeof AsignarPasajeroVehiculoSchema
>;

export interface VehiculoCampamentoDto {
  id: string;
  campamentoId: string;
  nombre: string;
  tipo: TipoVehiculoCampamentoDto;
  capacidadAsientos: number;
  patente: string | null;
  tramo: TramoVehiculoCampamentoDto;
  responsableNombre: string | null;
  responsableTelefono: string | null;
  observaciones: string | null;
  legacySaacId: number | null;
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

export const ActualizarConfigCronogramaSchema = z.object({
  permitirSolapamientoCronograma: z.boolean().optional(),
  hitosCronogramaPorDia: z
    .record(
      z.array(
        z.object({
          icono: z.string().trim().min(1).max(40),
          titulo: z.string().trim().min(1).max(80).optional(),
          color: z.string().trim().max(24).optional()
        })
      ).max(4, "Podés asignar hasta 4 hitos por día.")
    )
    .optional()
    .nullable()
});
export type ActualizarConfigCronogramaInputDto = z.infer<
  typeof ActualizarConfigCronogramaSchema
>;

export interface EstadoCuentaInscripcionDto {
  inscripcionId: string;
  personaId: string;
  nombreCompleto: string;
  dni: string | null;
  rol: RolParticipanteCampamentoDto;
  asiste: boolean;
  planCuotasId: string | null;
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
