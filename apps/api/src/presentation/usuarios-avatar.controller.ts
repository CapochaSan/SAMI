import {
  BadRequestException,
  Controller,
  Delete,
  Inject,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags
} from "@nestjs/swagger";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import { SupabaseStorageService } from "../infrastructure/storage/supabase-storage.service";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MIMES_PERMITIDOS = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

function esImagenValidaPorFirma(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

@ApiTags("Avatar de Usuario")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("usuarios")
export class UsuariosAvatarController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SupabaseStorageService)
    private readonly storage: SupabaseStorageService
  ) {}

  @Post("me/avatar")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_AVATAR_BYTES }
    })
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" }
      },
      required: ["file"]
    }
  })
  @ApiOperation({
    summary: "Subir o actualizar la foto de perfil del usuario actual"
  })
  public async subirAvatar(
    @CurrentUser() usuario: AuthenticatedUser,
    @UploadedFile() file?: ArchivoSubido
  ): Promise<{ avatarUrl: string }> {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Debés seleccionar una imagen válida para subir."
      });
    }

    if (file.size > MAX_AVATAR_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        message: "La imagen supera el tamaño máximo permitido de 2 MB."
      });
    }

    if (!MIMES_PERMITIDOS.has(file.mimetype)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Formato no permitido. Usá imágenes JPG, PNG o WebP."
      });
    }

    if (!esImagenValidaPorFirma(file.buffer, file.mimetype)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El archivo no corresponde a una imagen válida."
      });
    }

    const actual = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuario.userId },
      select: { avatarUrl: true }
    });

    const nuevaUrl = await this.storage.subirAvatar(
      usuario.userId,
      file.buffer,
      file.mimetype
    );

    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: { avatarUrl: nuevaUrl }
    });

    if (actual?.avatarUrl && actual.avatarUrl !== nuevaUrl) {
      await this.storage.eliminarAvatarPorUrl(actual.avatarUrl);
    }

    return { avatarUrl: nuevaUrl };
  }

  @Delete("me/avatar")
  @ApiOperation({
    summary: "Eliminar la foto de perfil del usuario actual"
  })
  public async eliminarAvatar(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ avatarUrl: null }> {
    const actual = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuario.userId },
      select: { avatarUrl: true }
    });

    if (actual?.avatarUrl) {
      await this.storage.eliminarAvatarPorUrl(actual.avatarUrl);
    }

    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: { avatarUrl: null }
    });

    return { avatarUrl: null };
  }
}
