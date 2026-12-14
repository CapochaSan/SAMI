import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RegistrarVisitanteSwaggerDto {
  @ApiProperty({ example: "Sofía", description: "Nombre del visitante" })
  public nombre!: string;

  @ApiProperty({ example: "Fernández", description: "Apellido del visitante" })
  public apellido!: string;

  @ApiProperty({
    example: "+54 9 11 5555-1234",
    description: "Teléfono de contacto (se normaliza automáticamente)"
  })
  public telefono!: string;

  @ApiProperty({
    example: "2026-04-12T10:30:00.000Z",
    description: "Fecha de la visita en formato ISO"
  })
  public fechaVisita!: string;

  @ApiPropertyOptional({
    example: "sofia@ejemplo.com",
    nullable: true,
    description: "Correo electrónico (opcional en alta rápida RN-01)"
  })
  public email?: string | null;

  @ApiPropertyOptional({
    example: "1992-08-20",
    nullable: true,
    description: "Fecha de nacimiento opcional"
  })
  public fechaNacimiento?: string | null;

  @ApiPropertyOptional({
    example: "Vino invitada por la familia Gómez.",
    description: "Nota opcional de recepción"
  })
  public notaVisita?: string;
}

export class PromoverAMiembroSwaggerDto {
  @ApiProperty({
    enum: ["BAUTISMO_LOCAL", "TRASLADO_CERTIFICADO"],
    example: "BAUTISMO_LOCAL"
  })
  public tipoIncorporacion!: string;

  @ApiProperty({
    example: "2026-05-10T11:00:00.000Z",
    description: "Fecha de bautismo (no puede ser futura)"
  })
  public fechaBautismo!: string;

  @ApiPropertyOptional({
    example: "Iglesia Evangélica Central",
    nullable: true,
    description: "Obligatoria cuando tipoIncorporacion es TRASLADO_CERTIFICADO"
  })
  public iglesiaOrigen?: string | null;

  @ApiProperty({
    example: "Completó el discipulado y dio testimonio público.",
    description: "Nota pastoral obligatoria (RN-04)"
  })
  public notaPastoral!: string;
}

export class CrearMinisterioSwaggerDto {
  @ApiProperty({ example: "Alabanza y Adoración" })
  public nombre!: string;

  @ApiPropertyOptional({
    example: "Equipo musical y dirección de adoración en los cultos."
  })
  public descripcion?: string;

  @ApiPropertyOptional({
    example: false,
    description:
      "Si es true (ej. Niños), exige Miembro Bautizado o Líder Activo sin excepciones."
  })
  public esSensible?: boolean;
}

export class AsignarAMinisterioSwaggerDto {
  @ApiProperty({ example: "uuid-de-la-persona" })
  public personaId!: string;

  @ApiProperty({
    enum: ["TITULAR_LIDER", "SERVIDOR_COLABORADOR", "ASISTENTE_MINISTERIO"],
    example: "SERVIDOR_COLABORADOR"
  })
  public rolEnMinisterio!: string;

  @ApiPropertyOptional({
    example: false,
    description: "Solo ADMIN_PASTOR puede autorizar excepciones (RN-03)"
  })
  public esExcepcionAutorizada?: boolean;

  @ApiPropertyOptional({
    example: "Experiencia técnica mientras finaliza discipulado.",
    nullable: true
  })
  public justificacionExcepcion?: string | null;

  @ApiPropertyOptional({
    example: "Se integra al equipo de sonido los domingos."
  })
  public notaAuditoria?: string;
}

export class RegistrarContactoSwaggerDto {
  @ApiProperty({ example: "uuid-de-la-persona" })
  public personaId!: string;

  @ApiPropertyOptional({ example: "uuid-del-seguimiento-pendiente" })
  public seguimientoPendienteId?: string | null;

  @ApiPropertyOptional({
    enum: ["LLAMADA", "MENSAJE", "VISITA_PRESENCIAL", "OTRO"],
    example: "LLAMADA"
  })
  public canalContacto?: string;

  @ApiProperty({
    example: "Conversamos por teléfono, confirmó que volverá el próximo domingo."
  })
  public nota!: string;

  @ApiPropertyOptional({
    example: true,
    description:
      "Si es true y la persona es VISITANTE_NUEVO, transiciona a ASISTENTE_RECURRENTE."
  })
  public confirmarAsistenteRecurrente?: boolean;

  @ApiPropertyOptional({ example: false })
  public crearProximoSeguimiento?: boolean;

  @ApiPropertyOptional({
    example: "Llamar nuevamente la próxima semana para invitar al grupo de discipulado."
  })
  public notaProximoSeguimiento?: string | null;
}

export class CrearNotaConfidencialSwaggerDto {
  @ApiProperty({ example: "uuid-de-la-persona" })
  public personaId!: string;

  @ApiProperty({
    example: "Conversación pastoral confidencial sobre proceso familiar.",
    description: "Se cifra automáticamente con AES-256-GCM antes de persistir."
  })
  public contenido!: string;

  @ApiPropertyOptional({
    enum: [
      "ACOMPANAMIENTO",
      "MATRIMONIAL_FAMILIAR",
      "CRISIS_SALUD",
      "DISCIPLINA",
      "SEGUIMIENTO_PASTORAL"
    ],
    example: "ACOMPANAMIENTO"
  })
  public categoria?: string;
}

export class CompartirNotaSwaggerDto {
  @ApiProperty({ example: "uuid-usuario-destinatario" })
  public destinatarioUsuarioId!: string;

  @ApiProperty({
    example: "Acompañamiento pastoral conjunto autorizado por la familia."
  })
  public motivo!: string;
}

export class RevocarAccesoNotaSwaggerDto {
  @ApiProperty({ example: "uuid-usuario-destinatario" })
  public destinatarioUsuarioId!: string;

  @ApiPropertyOptional({
    example: "Finalizó el período de acompañamiento conjunto.",
    nullable: true
  })
  public motivo?: string | null;
}
