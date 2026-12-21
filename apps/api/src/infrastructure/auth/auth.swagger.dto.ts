import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { RolSistema } from "@sami/contracts";

export class LoginSwaggerDto {
  @ApiProperty({
    example: "admin@sami.local",
    description: "Correo electrónico registrado del usuario"
  })
  public email!: string;

  @ApiProperty({
    example: "AdminSami2026!",
    description: "Contraseña de acceso"
  })
  public password!: string;
}

export class CreateUsuarioSwaggerDto {
  @ApiProperty({
    example: "lider.jovenes@iglesia.org",
    description: "Correo electrónico único del nuevo usuario"
  })
  public email!: string;

  @ApiProperty({
    example: "ClaveSegura2026!",
    minLength: 8,
    description: "Contraseña inicial (mínimo 8 caracteres)"
  })
  public password!: string;

  @ApiProperty({
    enum: Object.values(RolSistema),
    example: RolSistema.LIDER_MINISTERIO,
    description: "Rol asignado dentro del sistema"
  })
  public rol!: RolSistema;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
    description: "ID opcional de la Persona vinculada (relación 1:1)"
  })
  public personaId?: string | null;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: "Indica si la cuenta queda activa inmediatamente"
  })
  public activo?: boolean;
}

export class UsuarioPerfilSwaggerDto {
  @ApiProperty({ example: "b29a6cf5-1234-4a5b-9f01-aabbccddeeff" })
  public id!: string;

  @ApiProperty({ example: "admin@sami.local" })
  public email!: string;

  @ApiProperty({
    enum: Object.values(RolSistema),
    example: RolSistema.ADMIN_PASTOR
  })
  public rol!: RolSistema;

  @ApiProperty({ example: true })
  public activo!: boolean;

  @ApiPropertyOptional({ example: null, nullable: true })
  public personaId!: string | null;

  @ApiPropertyOptional({ example: null, nullable: true })
  public avatarUrl?: string | null;
}

export class AuthResponseSwaggerDto {
  @ApiProperty({ description: "JWT de acceso de corta duración" })
  public accessToken!: string;

  @ApiProperty({ description: "Token de renovación de sesión" })
  public refreshToken!: string;

  @ApiProperty({
    example: 900,
    description: "Tiempo de expiración del accessToken en segundos"
  })
  public expiresIn!: number;

  @ApiProperty({ type: UsuarioPerfilSwaggerDto })
  public usuario!: UsuarioPerfilSwaggerDto;
}
