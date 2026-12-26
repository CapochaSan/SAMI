import { z } from "zod";

export const RevertirAuditoriaSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, "Ingresá una justificación de al menos 5 caracteres")
    .max(500, "El motivo no puede superar los 500 caracteres.")
});

export type RevertirAuditoriaDto = z.infer<typeof RevertirAuditoriaSchema>;

export const ModoEntregaAlertaAuditoriaSchema = z.enum([
  "INMEDIATA",
  "DIGEST",
  "DESACTIVADA"
]);

export type ModoEntregaAlertaAuditoriaDto = z.infer<
  typeof ModoEntregaAlertaAuditoriaSchema
>;

export const CategoriaAlertaAuditoriaSchema = z.enum([
  "cambiosRolPermisos",
  "eliminacionPersonas",
  "reversionesAuditoria",
  "cambiosMinisteriosAgenda",
  "cambiosCelulasConfig"
]);

export type CategoriaAlertaAuditoriaDto = z.infer<
  typeof CategoriaAlertaAuditoriaSchema
>;

export const PreferenciasAlertasAuditoriaSchema = z.object({
  canalEmail: z.boolean(),
  canalPush: z.boolean(),
  categorias: z.object({
    cambiosRolPermisos: ModoEntregaAlertaAuditoriaSchema,
    eliminacionPersonas: ModoEntregaAlertaAuditoriaSchema,
    reversionesAuditoria: ModoEntregaAlertaAuditoriaSchema,
    cambiosMinisteriosAgenda: ModoEntregaAlertaAuditoriaSchema,
    cambiosCelulasConfig: ModoEntregaAlertaAuditoriaSchema
  })
});

export type PreferenciasAlertasAuditoriaDto = z.infer<
  typeof PreferenciasAlertasAuditoriaSchema
>;

export const ActualizarPreferenciasAlertasAuditoriaSchema = z.object({
  canalEmail: z.boolean().optional(),
  canalPush: z.boolean().optional(),
  categorias: z
    .object({
      cambiosRolPermisos: ModoEntregaAlertaAuditoriaSchema.optional(),
      eliminacionPersonas: ModoEntregaAlertaAuditoriaSchema.optional(),
      reversionesAuditoria: ModoEntregaAlertaAuditoriaSchema.optional(),
      cambiosMinisteriosAgenda: ModoEntregaAlertaAuditoriaSchema.optional(),
      cambiosCelulasConfig: ModoEntregaAlertaAuditoriaSchema.optional()
    })
    .optional()
});

export type ActualizarPreferenciasAlertasAuditoriaDto = z.infer<
  typeof ActualizarPreferenciasAlertasAuditoriaSchema
>;

export interface CambioAuditoriaItemDto {
  campo: string;
  antes: string;
  despues: string;
}

export interface AuditoriaSistemaItemDto {
  id: string;
  usuarioId: string | null;
  usuarioEmail: string;
  usuarioRol: string | null;
  accion: string;
  entidad: string;
  entidadId: string | null;
  resumen: string;
  metadata: Record<string, unknown> | null;
  reversible: boolean;
  revertido: boolean;
  revertidoEn: string | null;
  revertidoPorUsuarioId: string | null;
  eventoReversionId: string | null;
  puedeRevertirse?: boolean;
  cambiosInversos?: CambioAuditoriaItemDto[];
  revertidoPorEmail?: string | null;
  motivoReversion?: string | null;
  createdAt: string;
}

export interface RevertirAuditoriaResponseDto {
  eventoOriginalId: string;
  eventoReversionId: string;
  accionOriginal: string;
  entidad: string;
  entidadId: string;
  cambiosRestaurados: CambioAuditoriaItemDto[];
  mensaje: string;
}
