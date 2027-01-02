import { z } from "zod";
import { EnlaceRutaInternaSeguraSchema } from "./notificaciones-usuario.schemas";
import type { MiProximoTurnoItemDto } from "./turnos-y-ausencias.schemas";

const REGEX_URL_HTTPS_SEGURA =
  /^https:\/\/([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)(?::\d{1,5})?(?:[/?#][^\s\u0000-\u001F\u007F]*)?$/i;

export function validarUrlHttpsSegura(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || /[\u0000-\u001F\u007F\s]/.test(trimmed)) return false;
  return REGEX_URL_HTTPS_SEGURA.test(trimmed);
}

export const UrlHttpsSeguraSchema = z
  .string()
  .trim()
  .max(500, "El enlace no puede superar los 500 caracteres.")
  .refine(
    (v) => v === "" || validarUrlHttpsSegura(v),
    "El enlace externo debe comenzar con https:// y ser una URL válida."
  );

export const HorarioHabitualIglesiaSchema = z.object({
  dia: z
    .string()
    .trim()
    .min(1, "Ingresá el día de reunión.")
    .max(40, "El día no puede superar los 40 caracteres."),
  horario: z
    .string()
    .trim()
    .min(1, "Ingresá el horario.")
    .max(40, "El horario no puede superar los 40 caracteres."),
  titulo: z
    .string()
    .trim()
    .min(1, "Ingresá el nombre de la reunión.")
    .max(100, "El nombre no puede superar los 100 caracteres."),
  lugar: z
    .string()
    .trim()
    .max(120, "El lugar no puede superar los 120 caracteres.")
    .nullable()
    .optional()
});

export type HorarioHabitualIglesiaDto = z.infer<
  typeof HorarioHabitualIglesiaSchema
>;

export const InfoPortalIglesiaSchema = z.object({
  direccion: z
    .string()
    .trim()
    .max(240, "La dirección no puede superar los 240 caracteres.")
    .nullable()
    .optional(),
  mapaUrl: z
    .string()
    .trim()
    .max(500, "El enlace del mapa no puede superar los 500 caracteres.")
    .refine(
      (v) => v === "" || validarUrlHttpsSegura(v),
      "El enlace de Google Maps debe ser una URL válida que comience con https://."
    )
    .nullable()
    .optional(),
  horariosHabituales: z.array(HorarioHabitualIglesiaSchema).max(20).default([])
});

export type InfoPortalIglesiaDto = z.infer<typeof InfoPortalIglesiaSchema>;

export const CrearAnuncioIglesiaSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(1, "Ingresá un título para el anuncio.")
    .max(140, "El título no puede superar los 140 caracteres."),
  cuerpo: z
    .string()
    .trim()
    .min(1, "Ingresá el mensaje del anuncio.")
    .max(1000, "El mensaje no puede superar los 1000 caracteres."),
  fijado: z.boolean().optional().default(false),
  visible: z.boolean().optional().default(true),
  expiraEn: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      (v) => !v || !Number.isNaN(Date.parse(v)),
      "La fecha de expiración no es válida."
    ),
  enlaceRuta: z
    .string()
    .trim()
    .max(255)
    .nullable()
    .optional()
    .refine(
      (v) => !v || EnlaceRutaInternaSeguraSchema.safeParse(v).success,
      "El enlace interno debe comenzar con '/' y no apuntar a rutas restringidas."
    )
});

export type CrearAnuncioIglesiaDto = z.infer<typeof CrearAnuncioIglesiaSchema>;

export const ActualizarAnuncioIglesiaSchema =
  CrearAnuncioIglesiaSchema.partial();

export type ActualizarAnuncioIglesiaDto = z.infer<
  typeof ActualizarAnuncioIglesiaSchema
>;

export interface AnuncioIglesiaDto {
  id: string;
  iglesiaId: string;
  titulo: string;
  cuerpo: string;
  fijado: boolean;
  visible: boolean;
  expiraEn: string | null;
  enlaceRuta: string | null;
  createdAt: string;
  updatedAt: string;
}

export const CrearContactoIglesiaSchema = z.object({
  area: z
    .string()
    .trim()
    .min(1, "Ingresá el área o ministerio de contacto.")
    .max(80, "El área no puede superar los 80 caracteres."),
  nombre: z
    .string()
    .trim()
    .max(100, "El nombre no puede superar los 100 caracteres.")
    .nullable()
    .optional(),
  telefono: z
    .string()
    .trim()
    .max(40, "El teléfono no puede superar los 40 caracteres.")
    .nullable()
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .max(40, "El WhatsApp no puede superar los 40 caracteres.")
    .nullable()
    .optional(),
  email: z
    .string()
    .trim()
    .max(120, "El correo no puede superar los 120 caracteres.")
    .refine(
      (v) => v === "" || z.string().email().safeParse(v).success,
      "Ingresá un correo electrónico válido."
    )
    .nullable()
    .optional(),
  descripcion: z
    .string()
    .trim()
    .max(200, "La descripción no puede superar los 200 caracteres.")
    .nullable()
    .optional(),
  orden: z.number().int().min(0).max(9999).optional().default(0),
  visible: z.boolean().optional().default(true)
});

export type CrearContactoIglesiaDto = z.infer<
  typeof CrearContactoIglesiaSchema
>;

export const ActualizarContactoIglesiaSchema =
  CrearContactoIglesiaSchema.partial();

export type ActualizarContactoIglesiaDto = z.infer<
  typeof ActualizarContactoIglesiaSchema
>;

export interface ContactoIglesiaDto {
  id: string;
  iglesiaId: string;
  area: string;
  nombre: string | null;
  telefono: string | null;
  whatsapp: string | null;
  email: string | null;
  descripcion: string | null;
  orden: number;
  visible: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PortalActividadPublicaDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  fecha: string;
  fechaHora: string;
  horaInicio: string;
  horaFin: string | null;
  lugar: string | null;
  tipo: string;
  ministerioNombre: string | null;
  esEspecial: boolean;
}

export interface PortalInicioResponseDto {
  iglesia: {
    nombre: string;
    infoPortal: InfoPortalIglesiaDto;
  };
  anuncios: AnuncioIglesiaDto[];
  proximasActividades: PortalActividadPublicaDto[];
  misTurnos: MiProximoTurnoItemDto[];
}

export interface PortalAgendaResponseDto {
  desde: string;
  hasta: string;
  actividades: PortalActividadPublicaDto[];
}

export interface PortalInfoResponseDto {
  iglesiaNombre: string;
  infoPortal: InfoPortalIglesiaDto;
  contactos: ContactoIglesiaDto[];
}
