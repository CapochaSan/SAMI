import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { EstadoVinculacionDb, RolSistemaDb } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export const PRIMARY_SUPER_ADMIN_EMAIL = "santyvagnich@gmail.com";

@Injectable()
export class SuperAdminBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(SuperAdminBootstrapService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  public async onModuleInit(): Promise<void> {
    try {
      await this.asegurarPrivilegiosSuperAdmin();
    } catch (error) {
      this.logger.warn(
        `No se pudo verificar el bootstrap de Super-Admin (${PRIMARY_SUPER_ADMIN_EMAIL}): ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  public async asegurarPrivilegiosSuperAdmin(
    emailObjetivo: string = PRIMARY_SUPER_ADMIN_EMAIL
  ): Promise<boolean> {
    const emailNormalizado = emailObjetivo.trim().toLowerCase();
    const existente = await this.prisma.usuarioRecord.findFirst({
      where: {
        email: {
          equals: emailNormalizado,
          mode: "insensitive"
        }
      },
      select: {
        id: true,
        rol: true,
        esSuperAdmin: true,
        esAncianoOPastor: true,
        activo: true,
        iglesiaId: true,
        estadoVinculacion: true
      }
    });

    if (!existente) {
      return false;
    }

    let iglesiaIdFinal = existente.iglesiaId;
    if (!iglesiaIdFinal) {
      const iglesia =
        (await this.prisma.iglesiaRecord.findUnique({
          where: { id: "iglesia-rio-de-vida-rio-ii" },
          select: { id: true }
        })) ??
        (await this.prisma.iglesiaRecord.findFirst({
          where: { activo: true },
          orderBy: { creadoEn: "asc" },
          select: { id: true }
        }));
      iglesiaIdFinal = iglesia?.id ?? null;
    }

    const necesitaActualizar =
      existente.rol !== RolSistemaDb.ADMIN_PASTOR ||
      !existente.esSuperAdmin ||
      !existente.esAncianoOPastor ||
      !existente.activo ||
      (Boolean(iglesiaIdFinal) &&
        (existente.iglesiaId !== iglesiaIdFinal ||
          existente.estadoVinculacion !== EstadoVinculacionDb.ACTIVO_EN_IGLESIA));

    if (!necesitaActualizar) {
      return true;
    }

    await this.prisma.usuarioRecord.update({
      where: { id: existente.id },
      data: {
        rol: RolSistemaDb.ADMIN_PASTOR,
        esSuperAdmin: true,
        esAncianoOPastor: true,
        activo: true,
        ...(iglesiaIdFinal
          ? {
              iglesiaId: iglesiaIdFinal,
              estadoVinculacion: EstadoVinculacionDb.ACTIVO_EN_IGLESIA
            }
          : {})
      }
    });

    this.logger.log(
      `Privilegios Super-Admin y Pastor/Anciano verificados para ${emailNormalizado}.`
    );
    return true;
  }
}
