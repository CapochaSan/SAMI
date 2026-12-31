import { z } from "zod";
import type { ReunionCancionItemDto } from "./cancionero.schemas";

export const ROLES_TURNO_SUGERIDOS = [
  "Alabanza",
  "Sonido",
  "Multimedia",
  "Recepción",
  "Escuela Bíblica",
  "Limpieza",
  "Coordinación"
] as const;

export const EstadoAsignacionTurnoSchema = z.enum([
  "PENDIENTE",
  "CONFIRMADO",
  "RECHAZADO"
]);
export type EstadoAsignacionTurnoDto = z.infer<
  typeof EstadoAsignacionTurnoSchema
>;

export const CrearAsignacionTurnoSchema = z.object({
  personaId: z
    .string({ required_error: "Seleccioná una persona para el turno." })
    .trim()
    .min(1, "Seleccioná una persona para el turno."),
  rolTurno: z
    .string({ required_error: "Indicá el rol del turno." })
    .trim()
    .min(2, "El rol debe tener al menos 2 caracteres.")
    .max(80, "El rol no puede superar los 80 caracteres."),
  notas: z
    .string()
    .trim()
    .max(255, "Las notas no pueden superar los 255 caracteres.")
    .optional()
    .nullable(),
  grupoTareasId: z.string().trim().min(1).optional().nullable(),
  tareaPlantillaId: z.string().trim().min(1).optional().nullable(),
  ignorarConflictoHorario: z.boolean().optional().default(false)
});
export type CrearAsignacionTurnoDto = z.infer<
  typeof CrearAsignacionTurnoSchema
>;

export const ResponderTurnoSchema = z.object({
  estado: z.enum(["CONFIRMADO", "RECHAZADO"], {
    required_error: "Indicá si confirmás o no podés cubrir el turno."
  }),
  motivoRechazo: z
    .string()
    .trim()
    .max(200, "El motivo no puede superar los 200 caracteres.")
    .optional()
    .nullable()
});
export type ResponderTurnoDto = z.infer<typeof ResponderTurnoSchema>;

export const ConflictoHorarioTurnoSchema = z.object({
  asignacionId: z.string(),
  reunionAgendaId: z.string(),
  reunionTitulo: z.string(),
  rolTurno: z.string(),
  estado: EstadoAsignacionTurnoSchema,
  fechaInicio: z.string(),
  fechaFin: z.string()
});
export type ConflictoHorarioTurnoDto = z.infer<
  typeof ConflictoHorarioTurnoSchema
>;

export const TurnoReunionItemSchema = z.object({
  id: z.string(),
  reunionAgendaId: z.string(),
  personaId: z.string(),
  nombre: z.string(),
  apellido: z.string(),
  nombreCompleto: z.string(),
  telefono: z.string().nullable(),
  avatarUrl: z.string().nullable().optional(),
  rolTurno: z.string(),
  estado: EstadoAsignacionTurnoSchema,
  grupoTareasId: z.string().nullable().optional(),
  tareaPlantillaId: z.string().nullable().optional(),
  notas: z.string().nullable(),
  motivoRechazo: z.string().nullable(),
  confirmadoEn: z.string().nullable(),
  asignadoPorNombre: z.string()
});
export type TurnoReunionItemDto = z.infer<typeof TurnoReunionItemSchema>;

export const MiProximoTurnoItemSchema = z.object({
  id: z.string(),
  reunionAgendaId: z.string(),
  reunionTitulo: z.string(),
  fechaInicio: z.string(),
  fechaFin: z.string().nullable(),
  lugar: z.string(),
  ministerioId: z.string().nullable(),
  ministerioNombre: z.string().nullable(),
  ministerioColor: z.string().nullable(),
  rolTurno: z.string(),
  estado: EstadoAsignacionTurnoSchema,
  grupoTareasId: z.string().nullable().optional(),
  tareaPlantillaId: z.string().nullable().optional(),
  notas: z.string().nullable(),
  motivoRechazo: z.string().nullable(),
  confirmadoEn: z.string().nullable()
});
export type MiProximoTurnoItemDto = z.infer<typeof MiProximoTurnoItemSchema>;

export const CopiarTurnosResultadoSchema = z.object({
  reunionOrigenId: z.string().nullable(),
  reunionOrigenTitulo: z.string().nullable(),
  copiados: z.number().int().nonnegative(),
  omitidos: z.number().int().nonnegative(),
  conflictosDetectados: z.number().int().nonnegative(),
  turnos: z.array(TurnoReunionItemSchema)
});
export type CopiarTurnosResultadoDto = z.infer<
  typeof CopiarTurnosResultadoSchema
>;

// ============================================================================
// BLOQUE B — Alertas por Ausencias Consecutivas Configurables
// ============================================================================

export const AmbitoAlertaAusenciaSchema = z.enum(["CELULA", "SUBGRUPO"]);
export type AmbitoAlertaAusenciaDto = z.infer<
  typeof AmbitoAlertaAusenciaSchema
>;

export const AccionAlertaAusenciaSchema = z.enum([
  "CONTACTADO_WHATSAPP",
  "SEGUIMIENTO_RN04",
  "ATENDIDA"
]);
export type AccionAlertaAusenciaDto = z.infer<
  typeof AccionAlertaAusenciaSchema
>;

export const ConfigurarUmbralAusenciasSchema = z.object({
  umbralAusenciasConsecutivas: z
    .number({
      required_error: "Indicá la cantidad de ausencias consecutivas."
    })
    .int("El umbral debe ser un número entero.")
    .min(2, "El umbral mínimo es 2 ausencias seguidas.")
    .max(10, "El umbral máximo es 10 ausencias seguidas.")
});
export type ConfigurarUmbralAusenciasDto = z.infer<
  typeof ConfigurarUmbralAusenciasSchema
>;

export const GestionarAlertaAusenciaSchema = z.object({
  ambito: AmbitoAlertaAusenciaSchema,
  ambitoId: z.string().trim().min(1),
  personaId: z.string().trim().min(1),
  ultimoEncuentroEvaluadoId: z.string().trim().min(1),
  accion: AccionAlertaAusenciaSchema,
  notaBreve: z
    .string()
    .trim()
    .max(200, "La nota no puede superar los 200 caracteres.")
    .optional()
    .nullable(),
  registrarSeguimientoRn04: z.boolean().optional().default(false)
});
export type GestionarAlertaAusenciaDto = z.infer<
  typeof GestionarAlertaAusenciaSchema
>;

export const AlertaAusenciaItemSchema = z.object({
  ambito: AmbitoAlertaAusenciaSchema,
  ambitoId: z.string(),
  ambitoNombre: z.string(),
  ministerioNombre: z.string().nullable().optional(),
  colorHex: z.string().nullable().optional(),
  personaId: z.string(),
  nombreCompleto: z.string(),
  telefono: z.string().nullable(),
  rachaAusencias: z.number().int().min(2),
  umbralAplicado: z.number().int().min(2).max(10),
  ultimoEncuentroId: z.string(),
  ultimaFechaEncuentro: z.string(),
  ultimaAsistenciaFecha: z.string().nullable()
});
export type AlertaAusenciaItemDto = z.infer<typeof AlertaAusenciaItemSchema>;

export const AlertasAusenciasResponseSchema = z.object({
  umbralDefaultIglesia: z.number().int().min(2).max(10),
  totalAlertas: z.number().int().nonnegative(),
  alertas: z.array(AlertaAusenciaItemSchema)
});
export type AlertasAusenciasResponseDto = z.infer<
  typeof AlertasAusenciasResponseSchema
>;

// ============================================================================
// FASE 16 (v2.10.0) — Plantillas de Turnos, Grupos de Tareas y Delegación
// ============================================================================

export const FechaYmdSchema = z
  .string({ required_error: "Indicá una fecha válida." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usá el formato de fecha AAAA-MM-DD.");

export const TareaTurnoPlantillaSchema = z.object({
  id: z.string(),
  grupoTareasId: z.string(),
  nombre: z.string(),
  cupoMaximo: z.number().int().min(1).max(30).nullable(),
  orden: z.number().int().nonnegative(),
  activa: z.boolean()
});
export type TareaTurnoPlantillaDto = z.infer<typeof TareaTurnoPlantillaSchema>;

export const CrearTareaTurnoPlantillaSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá el nombre de la tarea." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  cupoMaximo: z
    .number()
    .int("El cupo debe ser un número entero.")
    .min(1, "El cupo mínimo es 1 persona.")
    .max(30, "El cupo máximo permitido es 30 personas.")
    .nullable()
    .optional()
    .default(1),
  orden: z.number().int().nonnegative().optional()
});
export type CrearTareaTurnoPlantillaDto = z.infer<
  typeof CrearTareaTurnoPlantillaSchema
>;

export const ActualizarTareaTurnoPlantillaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100, "El nombre no puede superar los 100 caracteres.")
    .optional(),
  cupoMaximo: z
    .number()
    .int("El cupo debe ser un número entero.")
    .min(1, "El cupo mínimo es 1 persona.")
    .max(30, "El cupo máximo permitido es 30 personas.")
    .nullable()
    .optional(),
  orden: z.number().int().nonnegative().optional(),
  activa: z.boolean().optional()
});
export type ActualizarTareaTurnoPlantillaDto = z.infer<
  typeof ActualizarTareaTurnoPlantillaSchema
>;

export const TareaRutinaConfigItemSchema = z.object({
  tareaPlantillaId: z.string().trim().min(1, "Falta el identificador de la tarea."),
  habilitada: z.boolean(),
  cupoMaximoOverride: z
    .number()
    .int("El cupo debe ser un número entero.")
    .min(1, "El cupo mínimo es 1 persona.")
    .max(30, "El cupo máximo es 30 personas.")
    .nullable()
    .optional()
    .default(null)
});
export type TareaRutinaConfigItemDto = z.infer<
  typeof TareaRutinaConfigItemSchema
>;

export const ConfigurarTareasRutinaSchema = z.object({
  tareas: z.array(TareaRutinaConfigItemSchema)
});
export type ConfigurarTareasRutinaDto = z.infer<
  typeof ConfigurarTareasRutinaSchema
>;

export const GrupoTareasTurnoSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  colorHex: z.string().nullable(),
  orden: z.number().int().nonnegative(),
  activo: z.boolean(),
  ministerioId: z.string().nullable(),
  ministerio: z
    .object({
      id: z.string(),
      nombre: z.string(),
      colorHex: z.string().nullable()
    })
    .nullable(),
  tareas: z.array(TareaTurnoPlantillaSchema),
  cronogramasSuscriptosIds: z.array(z.string()),
  cronogramasSuscriptosConfigs: z
    .record(z.string(), z.array(TareaRutinaConfigItemSchema))
    .optional()
    .default({}),
  puedeEditarPlantilla: z.boolean(),
  puedeGestionarTurnos: z.boolean()
});
export type GrupoTareasTurnoDto = z.infer<typeof GrupoTareasTurnoSchema>;

export const CrearGrupoTareasTurnoSchema = z.object({
  nombre: z
    .string({ required_error: "Ingresá un nombre para el grupo." })
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  descripcion: z
    .string()
    .trim()
    .max(200, "La descripción no puede superar los 200 caracteres.")
    .optional()
    .nullable(),
  ministerioId: z.string().trim().min(1).optional().nullable(),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Ingresá un color hexadecimal válido (#RRGGBB).")
    .optional()
    .nullable(),
  orden: z.number().int().nonnegative().optional()
});
export type CrearGrupoTareasTurnoDto = z.infer<
  typeof CrearGrupoTareasTurnoSchema
>;

export const ActualizarGrupoTareasTurnoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres.")
    .max(100, "El nombre no puede superar los 100 caracteres.")
    .optional(),
  descripcion: z
    .string()
    .trim()
    .max(200, "La descripción no puede superar los 200 caracteres.")
    .optional()
    .nullable(),
  ministerioId: z.string().trim().min(1).optional().nullable(),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Ingresá un color hexadecimal válido (#RRGGBB).")
    .optional()
    .nullable(),
  orden: z.number().int().nonnegative().optional(),
  activo: z.boolean().optional()
});
export type ActualizarGrupoTareasTurnoDto = z.infer<
  typeof ActualizarGrupoTareasTurnoSchema
>;

export const SuscribirGruposCronogramaSchema = z.object({
  grupoTareasIds: z.array(z.string().trim().min(1))
});
export type SuscribirGruposCronogramaDto = z.infer<
  typeof SuscribirGruposCronogramaSchema
>;

export const DelegarGestionTurnosSchema = z.object({
  puedeGestionarTurnos: z.boolean({
    required_error: "Indicá si el siervo puede gestionar turnos."
  })
});
export type DelegarGestionTurnosDto = z.infer<
  typeof DelegarGestionTurnosSchema
>;

export const MaterializarOcurrenciaSchema = z.object({
  cronogramaId: z.string().trim().min(1, "Falta la rutina fija."),
  fecha: FechaYmdSchema
});
export type MaterializarOcurrenciaDto = z.infer<
  typeof MaterializarOcurrenciaSchema
>;

export const CrearTurnoOcurrenciaSchema = CrearAsignacionTurnoSchema.extend({
  cronogramaId: z.string().trim().min(1, "Falta la rutina fija."),
  fecha: FechaYmdSchema
});
export type CrearTurnoOcurrenciaDto = z.infer<
  typeof CrearTurnoOcurrenciaSchema
>;

export const CopiarTurnosInputSchema = z.object({
  grupoTareasId: z.string().trim().min(1).optional().nullable()
});
export type CopiarTurnosInputDto = z.infer<typeof CopiarTurnosInputSchema>;

export interface TareaTurnosInstanciaDto {
  tareaPlantillaId: string | null;
  nombre: string;
  cupoMaximo: number | null;
  orden: number;
  esPuntual: boolean;
  fueraDeRutinaActual?: boolean;
  cupoModificado?: boolean;
  ocupados: number;
  asignaciones: TurnoReunionItemDto[];
}

export interface GrupoTurnosInstanciaDto {
  grupoTareasId: string;
  nombre: string;
  descripcion: string | null;
  colorHex: string | null;
  orden: number;
  ministerioId: string | null;
  ministerioNombre: string | null;
  ministerioColor: string | null;
  puedeEditarEsteGrupo: boolean;
  puedeEditarPlantilla: boolean;
  ocupados: number;
  cupoTotal: number | null;
  confirmados: number;
  pendientes: number;
  rechazados: number;
  tareas: TareaTurnosInstanciaDto[];
}

export interface NotaDetalleReunionTurnoDto {
  id: string;
  reunionId: string;
  autorUsuarioId: string;
  autorEmail: string;
  titulo: string;
  contenido: string;
  creadoEn: string;
  actualizadoEn: string;
}

export interface DetalleTurnosReunionDto {
  reunionAgendaId: string | null;
  cronogramaId: string | null;
  fecha: string;
  titulo: string;
  descripcion: string;
  horaInicio: string;
  horaFin: string | null;
  lugar: string;
  espacioComunId: string | null;
  tipo: string;
  estado: string;
  soloTurnos: boolean;
  motivoCambio: string | null;
  esRutinaFija: boolean;
  ministerioId: string | null;
  ministerioNombre: string | null;
  puedeEditarReunion: boolean;
  puedeAdministrarGrupos: boolean;
  prevFechaOcurrencia: string | null;
  nextFechaOcurrencia: string | null;
  cobertura: {
    ocupados: number;
    cupoTotal: number | null;
    confirmados: number;
    pendientes: number;
    rechazados: number;
  };
  grupos: GrupoTurnosInstanciaDto[];
  turnosSinGrupo: TurnoReunionItemDto[];
  notas: NotaDetalleReunionTurnoDto[];
  canciones?: ReunionCancionItemDto[];
  puedeEditarCancionero?: boolean;
}

// ============================================================================
// FASE 17 (v2.11.0) — Proyección unificada Turnos y Tareas por Ministerio
// ============================================================================

export interface TareaEfectivaResumenMinisterioDto {
  tareaPlantillaId: string | null;
  nombre: string;
  cupoEfectivo: number | null;
  cupoModificado?: boolean;
  esPuntual?: boolean;
  fueraDeRutinaActual?: boolean;
  asignaciones: TurnoReunionItemDto[];
}

export interface GrupoResumenMinisterioEventoDto {
  grupoTareasId: string;
  nombre: string;
  colorHex: string | null;
  tareasEfectivas: TareaEfectivaResumenMinisterioDto[];
}

export interface EventoTurnosMinisterioResumenDto {
  key: string;
  reunionAgendaId: string | null;
  cronogramaActividadId: string | null;
  fecha: string;
  horaInicio: string;
  horaFin: string | null;
  titulo: string;
  lugar: string;
  esRutinaFija: boolean;
  puestosCubiertos: number;
  puestosTotales: number | null;
  confirmados: number;
  pendientes: number;
  rechazados: number;
  grupos: GrupoResumenMinisterioEventoDto[];
}

export interface DetalleTurnoPersonaResumenDto {
  turnoId: string;
  fecha: string;
  horaInicio: string;
  eventoTitulo: string;
  grupoNombre: string;
  rolTurno: string;
  estado: EstadoAsignacionTurnoDto;
  reunionAgendaId: string | null;
  cronogramaActividadId: string | null;
}

export interface CargaPersonaMinisterioResumenDto {
  personaId: string;
  nombreCompleto: string;
  esIntegranteMinisterio: boolean;
  totalTurnos: number;
  confirmados: number;
  pendientes: number;
  rechazados: number;
  detalle: DetalleTurnoPersonaResumenDto[];
}

export interface MinisterioTurnosResumenResponseDto {
  ministerioId: string;
  desde: string;
  hasta: string;
  puedeGestionarTurnos: boolean;
  tieneGruposConfigurados: boolean;
  gruposDisponibles: Array<{
    id: string;
    nombre: string;
    colorHex: string | null;
    cantidadTareas: number;
  }>;
  eventos: EventoTurnosMinisterioResumenDto[];
  cargaPorPersona: CargaPersonaMinisterioResumenDto[];
}
