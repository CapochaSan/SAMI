import { z } from "zod";

export const TipoNotificacionUsuarioSchema = z.enum([
  "MENSAJE_PASTORAL",
  "TURNO_ASIGNADO",
  "TURNO_RECHAZADO",
  "REUNION_ACTUALIZADA",
  "RECORDATORIO_SISTEMA"
]);
export type TipoNotificacionUsuarioDto = z.infer<
  typeof TipoNotificacionUsuarioSchema
>;

export const AlcanceNotificacionPastoralSchema = z.enum([
  "USUARIOS",
  "MINISTERIO",
  "TODA_IGLESIA"
]);
export type AlcanceNotificacionPastoralDto = z.infer<
  typeof AlcanceNotificacionPastoralSchema
>;

const RUTAS_RN06_PROHIBIDAS = [
  "/consejeria",
  "/notas-confidenciales",
  "/procesos-pastorales"
] as const;

export const EnlaceRutaInternaSeguraSchema = z
  .string()
  .trim()
  .max(255, "La ruta de enlace no puede superar los 255 caracteres.")
  .refine(
    (val) => {
      if (!val.startsWith("/") || val.startsWith("//")) return false;
      if (val.includes("..") || val.includes("\\")) return false;
      if (!/^\/[a-zA-Z0-9\-_/?=&%#]*$/.test(val)) return false;
      const lower = val.toLowerCase();
      if (
        lower.includes("http:") ||
        lower.includes("https:") ||
        lower.includes("javascript:") ||
        lower.includes("data:")
      ) {
        return false;
      }
      const pathSolo = lower.split(/[?#]/)[0] ?? "";
      return !RUTAS_RN06_PROHIBIDAS.some(
        (p) => pathSolo === p || pathSolo.startsWith(`${p}/`)
      );
    },
    {
      message: "La ruta de enlace debe ser una ruta interna válida y segura."
    }
  );

export const EnviarNotificacionPastoralSchema = z
  .object({
    alcance: AlcanceNotificacionPastoralSchema,
    destinatarioUsuarioIds: z
      .array(z.string().trim().min(1))
      .max(500)
      .optional(),
    ministerioId: z.string().trim().min(1).optional(),
    titulo: z
      .string({ required_error: "Ingresá un título para el aviso." })
      .trim()
      .min(3, "El título debe tener al menos 3 caracteres.")
      .max(120, "El título no puede superar los 120 caracteres."),
    cuerpo: z
      .string({ required_error: "Ingresá el mensaje del aviso." })
      .trim()
      .min(5, "El mensaje debe tener al menos 5 caracteres.")
      .max(500, "El mensaje no puede superar los 500 caracteres."),
    enlaceRuta: EnlaceRutaInternaSeguraSchema.nullable().optional(),
    enviarPush: z.boolean().optional().default(true)
  })
  .superRefine((val, ctx) => {
    if (
      val.alcance === "USUARIOS" &&
      (!val.destinatarioUsuarioIds || val.destinatarioUsuarioIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinatarioUsuarioIds"],
        message: "Seleccioná al menos un destinatario."
      });
    }
    if (val.alcance === "MINISTERIO" && !val.ministerioId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ministerioId"],
        message: "Seleccioná el ministerio destinatario."
      });
    }
  });
export type EnviarNotificacionPastoralDto = z.infer<
  typeof EnviarNotificacionPastoralSchema
>;

export interface TurnoPendienteBandejaDto {
  turnoId: string;
  reunionAgendaId: string;
  reunionTitulo: string;
  fechaHora: string;
  rolTurno: string;
  grupoNombre: string | null;
  estado: "PENDIENTE" | "CONFIRMADO" | "RECHAZADO";
  enlaceRuta: string;
}

export interface CelulaPendienteAsistenciaBandejaDto {
  celulaId: string;
  celulaNombre: string;
  diasSinRegistro: number;
  enlaceRuta: string;
}

export interface NotificacionPersistidaItemDto {
  id: string;
  tipo: TipoNotificacionUsuarioDto;
  titulo: string;
  cuerpo: string;
  enlaceRuta: string | null;
  emisorNombre: string | null;
  leidaEn: string | null;
  createdAt: string;
}

export interface RecordatorioEnVivoItemDto {
  id: string;
  titulo: string;
  subtitulo: string;
  fechaHora: string;
  enlaceRuta: string;
}

export interface ContadoresBandejaNotificacionesDto {
  pendientesAccion: number;
  turnosPorConfirmar: number;
  celulasSinAsistencia: number;
  avisosNoLeidos: number;
}

export interface BandejaNotificacionesDto {
  contadores: ContadoresBandejaNotificacionesDto;
  pendientes: {
    turnosPorConfirmar: TurnoPendienteBandejaDto[];
    proximosTurnosConfirmados: TurnoPendienteBandejaDto[];
    celulasPendientesAsistencia: CelulaPendienteAsistenciaBandejaDto[];
  };
  avisos: {
    persistidos: NotificacionPersistidaItemDto[];
    recordatoriosEnVivo: RecordatorioEnVivoItemDto[];
  };
}

export interface EnviarNotificacionPastoralResponseDto {
  enviados: number;
}
