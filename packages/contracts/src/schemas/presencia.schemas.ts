import { z } from "zod";

export const AppPresenciaSchema = z.enum(["SAMI", "SAAC"]);
export type AppPresenciaDto = z.infer<typeof AppPresenciaSchema>;

/**
 * Heartbeat liviano de presencia.
 * `.strict()` garantiza que nunca se acepten campos extra como `pathname`, `url`
 * o identificadores sensibles (blindaje estricto RN-06).
 */
export const HeartbeatSchema = z
  .object({
    app: AppPresenciaSchema.optional().default("SAMI")
  })
  .strict();

export type HeartbeatDto = z.infer<typeof HeartbeatSchema>;

export const UsuarioPresenciaActivaSchema = z.object({
  usuarioId: z.string(),
  nombreCompleto: z.string(),
  email: z.string().email(),
  rol: z.string(),
  app: AppPresenciaSchema,
  lastSeenAt: z.string()
});

export type UsuarioPresenciaActivaDto = z.infer<
  typeof UsuarioPresenciaActivaSchema
>;

export const PresenciaActivaResponseSchema = z.object({
  cantidadEnLinea: z.number().int().nonnegative(),
  umbralSegundos: z.number().int().positive(),
  medidoEn: z.string(),
  usuariosEnLinea: z.array(UsuarioPresenciaActivaSchema)
});

export type PresenciaActivaResponseDto = z.infer<
  typeof PresenciaActivaResponseSchema
>;

export const EstadoPresenciaUsuarioSchema = z.object({
  enLinea: z.boolean(),
  lastSeenAt: z.string().nullable(),
  appActiva: AppPresenciaSchema.nullable().optional()
});

export type EstadoPresenciaUsuarioDto = z.infer<
  typeof EstadoPresenciaUsuarioSchema
>;
