import { z } from "zod";

export const RolSistema = {
  ADMIN_PASTOR: "ADMIN_PASTOR",
  ADMIN_SISTEMA: "ADMIN_SISTEMA",
  PASTOR_ANCIANO: "PASTOR_ANCIANO",
  LIDER_MINISTERIO: "LIDER_MINISTERIO",
  SERVIDOR: "SERVIDOR",
  MIEMBRO: "MIEMBRO"
} as const;

export type RolSistema = (typeof RolSistema)[keyof typeof RolSistema];

export const RolSistemaSchema = z.enum(
  [
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR,
    RolSistema.MIEMBRO
  ],
  {
    errorMap: () => ({
      message:
        "El rol seleccionado no es válido. Debe ser Pastor/Administrador, Administrador de Sistema, Pastor/Anciano, Líder de Ministerio, Servidor o Miembro."
    })
  }
);

export const LoginRequestSchema = z.object({
  email: z
    .string({
      required_error: "Por favor, ingresá tu correo electrónico."
    })
    .trim()
    .toLowerCase()
    .email(
      "El correo electrónico ingresado no tiene un formato válido. Ejemplo: nombre@iglesia.org."
    ),
  password: z
    .string({
      required_error: "Por favor, ingresá tu contraseña."
    })
    .min(1, "Por favor, ingresá tu contraseña.")
});

export type LoginRequestDto = z.infer<typeof LoginRequestSchema>;

export const CreateUsuarioSchema = z.object({
  email: z
    .string({
      required_error: "Por favor, ingresá el correo electrónico del usuario."
    })
    .trim()
    .toLowerCase()
    .email(
      "El correo electrónico ingresado no tiene un formato válido. Ejemplo: nombre@iglesia.org."
    ),
  password: z
    .string({
      required_error: "Por favor, ingresá una contraseña."
    })
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128, "La contraseña no puede superar los 128 caracteres."),
  rol: RolSistemaSchema,
  personaId: z
    .string()
    .trim()
    .min(1, "El identificador de persona no puede estar vacío.")
    .optional()
    .nullable(),
  activo: z.boolean().optional().default(true)
});

export type CreateUsuarioDto = z.infer<typeof CreateUsuarioSchema>;

export const ProveedorAuthSchema = z.enum(["LOCAL", "GOOGLE"]);
export type ProveedorAuthDto = z.infer<typeof ProveedorAuthSchema>;

export const EstadoVinculacionSchema = z.enum([
  "SIN_IGLESIA",
  "PENDIENTE_APROBACION",
  "ACTIVO_EN_IGLESIA",
  "SOLO_CAMPAMENTO"
]);
export type EstadoVinculacionDto = z.infer<typeof EstadoVinculacionSchema>;

export const UsuarioPerfilSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  rol: RolSistemaSchema,
  activo: z.boolean(),
  esAncianoOPastor: z.boolean().optional().default(false),
  esSuperAdmin: z.boolean().optional().default(false),
  personaId: z.string().nullable(),
  iglesiaId: z.string().nullable().optional().default(null),
  proveedorAuth: ProveedorAuthSchema.optional().default("LOCAL"),
  estadoVinculacion: EstadoVinculacionSchema.optional().default("SIN_IGLESIA"),
  avatarUrl: z.string().nullable().optional().default(null)
});

export type UsuarioPerfilDto = z.infer<typeof UsuarioPerfilSchema>;

export const AuthResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
  usuario: UsuarioPerfilSchema
});

export type AuthResponseDto = z.infer<typeof AuthResponseSchema>;

export interface JwtPayload {
  sub: string;
  email: string;
  rol: RolSistema;
  personaId: string | null;
  iglesiaId: string | null;
  estadoVinculacion: EstadoVinculacionDto;
  esSuperAdmin?: boolean;
  tipo?: "access" | "refresh";
  iat?: number;
  exp?: number;
}

export const ResetearPasswordUsuarioSchema = z.object({
  nuevaPassword: z
    .string({
      required_error: "Por favor, ingresá la nueva contraseña temporal."
    })
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128, "La contraseña no puede superar los 128 caracteres.")
});

export type ResetearPasswordUsuarioDto = z.infer<
  typeof ResetearPasswordUsuarioSchema
>;

export const CambiarEstadoUsuarioSchema = z.object({
  activo: z.boolean({
    required_error: "Debés indicar si la cuenta quedará activa o inactiva."
  })
});

export type CambiarEstadoUsuarioDto = z.infer<
  typeof CambiarEstadoUsuarioSchema
>;

export const ActualizarRolUsuarioSchema = z.object({
  rol: RolSistemaSchema,
  esAncianoOPastor: z.boolean().optional()
});

export type ActualizarRolUsuarioDto = z.infer<
  typeof ActualizarRolUsuarioSchema
>;

export const NivelAccesoMinisterioSchema = z.enum(["GESTION", "SOLO_LECTURA"]);
export type NivelAccesoMinisterioDto = z.infer<
  typeof NivelAccesoMinisterioSchema
>;

export interface PermisoMinisterioUsuarioDto {
  ministerioId: string;
  ministerioNombre?: string;
  nivelAcceso: NivelAccesoMinisterioDto;
}

export const ActualizarPermisosUsuarioSchema = z.object({
  verTodosMinisterios: z.boolean().optional(),
  puedeModificarPersonas: z.boolean().optional(),
  verTodasCelulas: z.boolean().optional(),
  permisosMinisterios: z.array(
    z.object({
      ministerioId: z.string().trim().min(1),
      nivelAcceso: NivelAccesoMinisterioSchema
    })
  )
});

export type ActualizarPermisosUsuarioDto = z.infer<
  typeof ActualizarPermisosUsuarioSchema
>;
