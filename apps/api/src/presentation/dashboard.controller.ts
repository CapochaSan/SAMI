import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Patch,
  Post,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import {
  ObtenerResumenDashboardUseCase,
  ProcesarRecordatoriosCumpleanosUseCase
} from "@sami/application";
import {
  ConfiguracionDashboardDto,
  ConfiguracionDashboardSchema,
  DashboardResumenOutput,
  ProcesarRecordatoriosCumpleanosOutput,
  RolSistema
} from "@sami/contracts";
import { IMinisterioRepository } from "@sami/domain";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { MINISTERIO_REPOSITORY } from "../infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

@ApiTags("Tablero Pastoral")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(
    @Inject(ObtenerResumenDashboardUseCase)
    private readonly obtenerResumenUseCase: ObtenerResumenDashboardUseCase,
    @Inject(ProcesarRecordatoriosCumpleanosUseCase)
    private readonly procesarCumpleanosUseCase: ProcesarRecordatoriosCumpleanosUseCase,
    @Inject(MINISTERIO_REPOSITORY)
    private readonly ministerioRepository: IMinisterioRepository,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen del tablero pastoral acotado al alcance del usuario",
    description:
      "ADMIN_PASTOR recibe vista global de la congregación; los líderes reciben únicamente datos, cumpleaños y seguimientos habilitados de sus ministerios."
  })
  public async resumen(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<
    DashboardResumenOutput & {
      alcance: "GLOBAL" | "MINISTERIOS_ASIGNADOS";
      mostrarSeguimientos: boolean;
      configuracionDashboard?: ConfiguracionDashboardDto | null;
    }
  > {
    const [base, alcance, mapaSeg, usuarioRow] = await Promise.all([
      this.obtenerResumenUseCase.ejecutar({
        actorUsuarioId: usuario.userId
      }),
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      this.permisosMinisterioService.obtenerMapaRequiereSeguimiento(),
      typeof this.prisma?.usuarioRecord?.findUnique === "function"
        ? this.prisma.usuarioRecord
            .findUnique({
              where: { id: usuario.userId },
              select: { configuracionDashboard: true }
            })
            .catch(() => null)
        : Promise.resolve(null)
    ]);

    const configuracionDashboard =
      (usuarioRow?.configuracionDashboard as ConfiguracionDashboardDto | null) ??
      null;

    if (alcance.esAdminGlobal) {
      return {
        ...base,
        alcance: "GLOBAL",
        // Para Pastores/Admins los seguimientos internos de cada ministerio no son invasivos
        mostrarSeguimientos: false,
        configuracionDashboard
      };
    }

    // Líder / usuario con acceso a ministerios específicos: filtrar cumpleaños a personas de sus ministerios
    const todosMinisterios = await this.ministerioRepository.listarActivos();
    const misMinisterios = todosMinisterios.filter((m) =>
      alcance.puedeVer(m.id)
    );
    const idsPersonasEnMisMinisterios = new Set<string>();
    let algunoRequiereSeguimiento = false;

    for (const m of misMinisterios) {
      if (mapaSeg.get(m.id) !== false) {
        algunoRequiereSeguimiento = true;
      }
      if (m.titularId) idsPersonasEnMisMinisterios.add(m.titularId);
      for (const i of m.integrantes) {
        if (i.activa) idsPersonasEnMisMinisterios.add(i.personaId);
      }
    }

    const cumpleanosFiltrados = base.cumpleanosDelMes.filter((c) =>
      idsPersonasEnMisMinisterios.has(c.personaId)
    );

    return {
      ...base,
      embudo: {
        ...base.embudo,
        totalActivos: idsPersonasEnMisMinisterios.size
      },
      totalSeguimientosPendientes: algunoRequiereSeguimiento
        ? base.totalSeguimientosPendientes
        : 0,
      cumpleanosDelMes: cumpleanosFiltrados,
      alcance: "MINISTERIOS_ASIGNADOS",
      mostrarSeguimientos: algunoRequiereSeguimiento,
      configuracionDashboard
    };
  }

  @Post("cumpleanos/notificar-ahora")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Disparar manualmente el envío de recordatorios de cumpleaños de hoy",
    description:
      "Ejecuta el mismo proceso que el cron diario de las 08:00 AM usando INotificationStrategy (SMTP o modo preview en consola si SMTP_HOST no está configurado)."
  })
  public async notificarCumpleanosAhora(): Promise<ProcesarRecordatoriosCumpleanosOutput> {
    return this.procesarCumpleanosUseCase.ejecutar();
  }
}

@ApiTags("Preferencias de Usuario")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("usuarios")
export class UsuariosPreferenciasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Patch("me/dashboard")
  @ApiOperation({
    summary: "Guardar configuración de widgets del dashboard del usuario actual"
  })
  public async guardarDashboard(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ConfiguracionDashboardSchema))
    body: ConfiguracionDashboardDto
  ): Promise<{ configuracionDashboard: ConfiguracionDashboardDto }> {
    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: {
        configuracionDashboard: body as unknown as Prisma.InputJsonValue
      }
    });
    return { configuracionDashboard: body };
  }
}
