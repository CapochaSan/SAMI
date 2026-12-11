import { z } from "zod";
import { EstadoPersonaSchema } from "./persona.schemas";

export const BusquedaGlobalQuerySchema = z.object({
  q: z
    .string({
      required_error: "Escribí al menos 2 caracteres para buscar."
    })
    .trim()
    .min(2, "Escribí al menos 2 caracteres para buscar.")
    .max(100, "El texto de búsqueda es demasiado largo (máximo 100 caracteres)."),
  limite: z.coerce
    .number({
      invalid_type_error: "El límite de resultados debe ser un número."
    })
    .int("El límite de resultados debe ser un número entero.")
    .min(1, "El límite mínimo de resultados es 1.")
    .max(20, "El límite máximo permitido es de 20 resultados por grupo.")
    .optional()
    .default(10),
  estado: EstadoPersonaSchema.optional()
});

export type BusquedaGlobalQueryInput = z.infer<
  typeof BusquedaGlobalQuerySchema
>;

export const ResultadoBusquedaPersonaSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  apellido: z.string(),
  nombreCompleto: z.string(),
  telefono: z.string().nullable(),
  email: z.string().nullable(),
  estado: EstadoPersonaSchema,
  fechaVisita: z.string().nullable(),
  relevancia: z.number().min(0).max(1)
});

export type ResultadoBusquedaPersonaDto = z.infer<
  typeof ResultadoBusquedaPersonaSchema
>;

export const ResultadoBusquedaMinisterioSchema = z.object({
  id: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
  esSensible: z.boolean(),
  cantidadIntegrantes: z.number().int().nonnegative(),
  relevancia: z.number().min(0).max(1)
});

export type ResultadoBusquedaMinisterioDto = z.infer<
  typeof ResultadoBusquedaMinisterioSchema
>;

export const BusquedaGlobalResponseSchema = z.object({
  termino: z.string(),
  total: z.number().int().nonnegative(),
  personas: z.array(ResultadoBusquedaPersonaSchema),
  ministerios: z.array(ResultadoBusquedaMinisterioSchema)
});

export type BusquedaGlobalResponseDto = z.infer<
  typeof BusquedaGlobalResponseSchema
>;
