import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";

interface ZodIssueLike {
  path: Array<string | number>;
  message: string;
}

export interface SafeParseSchema<T> {
  safeParse(
    value: unknown
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: ZodIssueLike[] } };
}

export function validarConZod<T>(schema: SafeParseSchema<T>, value: unknown): T {
  const resultado = schema.safeParse(value);

  if (resultado.success) {
    return resultado.data;
  }

  const mensajes = resultado.error.issues.map((issue) => issue.message);
  const primerMensaje =
    mensajes[0] ?? "Por favor, revisá los datos ingresados.";

  throw new BadRequestException({
    statusCode: 400,
    message: primerMensaje,
    detail: mensajes.join(" ")
  });
}

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: SafeParseSchema<T>) {}

  public transform(value: unknown): T {
    return validarConZod(this.schema, value);
  }
}
