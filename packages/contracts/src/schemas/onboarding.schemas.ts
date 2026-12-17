import { z } from "zod";
import { RolSistemaSchema } from "./auth.schemas";

export const VigenciaCodigoUnionSchema = z.enum(["2h", "24h", "7d"]);
export type VigenciaCodigoUnionDto = z.infer<typeof VigenciaCodigoUnionSchema>;

export const CrearCodigoUnionSchema = z.object({
  vigencia: VigenciaCodigoUnionSchema.default("24h"),
  maxUsos: z.number().int().min(1).max(1000).nullable().optional(),
  requiereAprobacion: z.boolean().optional().default(false)
});
export type CrearCodigoUnionDto = z.infer<typeof CrearCodigoUnionSchema>;

export const UnirsePorCodigoSchema = z.object({
  codigo: z
    .string({ required_error: "Ingresá el código de unión." })
    .trim()
    .toUpperCase()
    .min(4, "El código ingresado es demasiado corto.")
    .max(24)
});
export type UnirsePorCodigoDto = z.infer<typeof UnirsePorCodigoSchema>;

export interface CodigoUnionIglesiaDto {
  id: string;
  iglesiaId: string;
  codigo: string;
  creadoPorId: string;
  expiraEn: string;
  maxUsos: number | null;
  usosActuales: number;
  requiereAprobacion: boolean;
  activo: boolean;
  creadoEn: string;
}

export const EstadoInvitacionSchema = z.enum([
  "PENDIENTE",
  "ACEPTADA",
  "REVOCADA",
  "EXPIRADA"
]);

export type EstadoInvitacionDto = z.infer<typeof EstadoInvitacionSchema>;

export const SolicitarCodigoRegistroSchema = z.object({
  email: z
    .string({
      required_error: "Por favor, ingresá tu correo electrónico."
    })
    .trim()
    .toLowerCase()
    .email(
      "El correo electrónico ingresado no tiene un formato válido. Ejemplo: nombre@iglesia.org."
    )
});

export type SolicitarCodigoRegistroDto = z.infer<
  typeof SolicitarCodigoRegistroSchema
>;

export const VerificarCodigoYCrearUsuarioSchema = z.object({
  email: z
    .string({
      required_error: "Por favor, ingresá tu correo electrónico."
    })
    .trim()
    .toLowerCase()
    .email("El correo electrónico ingresado no tiene un formato válido."),
  codigo: z
    .string({
      required_error: "Por favor, ingresá el código de 6 dígitos."
    })
    .trim()
    .regex(/^\d{6}$/, "El código debe tener exactamente 6 dígitos numéricos."),
  password: z
    .string({
      required_error: "Por favor, elegí una contraseña para tu cuenta."
    })
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128, "La contraseña no puede superar los 128 caracteres.")
});

export type VerificarCodigoYCrearUsuarioDto = z.infer<
  typeof VerificarCodigoYCrearUsuarioSchema
>;

export const LoginGoogleSchema = z.object({
  idToken: z
    .string({
      required_error: "No se recibió la credencial de Google."
    })
    .trim()
    .min(10, "La credencial de Google recibida no es válida.")
});

export type LoginGoogleDto = z.infer<typeof LoginGoogleSchema>;

export const CrearInvitacionSchema = z.object({
  emailInvitado: z
    .string({
      required_error: "Por favor, ingresá el correo electrónico del invitado."
    })
    .trim()
    .toLowerCase()
    .email("El correo electrónico del invitado no tiene un formato válido."),
  rolAsignado: RolSistemaSchema,
  personaIdOpcional: z.string().trim().min(1).optional().nullable()
});

export type CrearInvitacionDto = z.infer<typeof CrearInvitacionSchema>;

export const AceptarInvitacionSchema = z.object({
  token: z
    .string({
      required_error: "Por favor, ingresá el código o token de invitación."
    })
    .trim()
    .min(8, "El código de invitación ingresado no es válido.")
});

export type AceptarInvitacionDto = z.infer<typeof AceptarInvitacionSchema>;

export const InicializarIglesiaSchema = z.object({
  nombre: z
    .string({
      required_error: "Por favor, ingresá el nombre de tu iglesia."
    })
    .trim()
    .min(3, "El nombre de la iglesia debe tener al menos 3 caracteres.")
    .max(160, "El nombre de la iglesia es demasiado largo."),
  localidad: z
    .string()
    .trim()
    .max(120, "La localidad es demasiado larga.")
    .optional()
    .default("")
});

export type InicializarIglesiaDto = z.infer<typeof InicializarIglesiaSchema>;

export interface InvitacionResumenDto {
  id: string;
  emailInvitado: string;
  iglesiaId: string;
  iglesiaNombre?: string;
  rolAsignado: string;
  personaIdOpcional: string | null;
  token: string;
  estado: EstadoInvitacionDto;
  fechaExpiracion: string;
  creadoEn: string;
  enlaceAceptacion?: string;
}
