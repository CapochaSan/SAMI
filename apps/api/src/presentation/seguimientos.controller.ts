import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiTags
} from "@nestjs/swagger";
import {
  ListarBandejaSeguimientoUseCase,
  RegistrarContactoOperativoUseCase
} from "@sami/application";
import {
  BandejaSeguimientoItemDto,
  ListarBandejaSeguimientoOutput,
  ListarBandejaSeguimientoSchema,
  RegistrarContactoOperativoOutput,
  RegistrarContactoOperativoSchema,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import {
  AcompananteSeguimientoDto,
  SuscripcionesSeguimientoService
} from "../infrastructure/auth/suscripciones-seguimiento.service";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { RegistrarContactoSwaggerDto } from "./swagger.dtos";

export type BandejaSeguimientoEnriquecidaItem = BandejaSeguimientoItemDto & {
  suscriptoPorMi: boolean;
  acompanantes: AcompananteSeguimientoDto[];
};

@ApiTags("Seguimiento Pastoral Operativo (RN-04)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("seguimientos")
export class SeguimientosController {
  constructor(
    @Inject(ListarBandejaSeguimientoUseCase)
    private readonly listarBandejaUseCase: ListarBandejaSeguimientoUseCase,
    @Inject(RegistrarContactoOperativoUseCase)
    private readonly registrarContactoUseCase: RegistrarContactoOperativoUseCase,
    @Inject(SuscripcionesSeguimientoService)
    private readonly suscripcionesService: SuscripcionesSeguimientoService
  ) {}

  @Get("bandeja")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Listar bandeja de seguimientos pendientes",
    description:
      "Devuelve los seguimientos operativos en estado PENDIENTE ordenados por antigüedad. Soporta alcance=MIS_SUSCRIPCIONES, DISPONIBLES o TODOS."
  })
  @ApiQuery({ name: "ministerioId", required: false, type: String })
  @ApiQuery({
    name: "alcance",
    required: false,
    enum: ["MIS_SUSCRIPCIONES", "DISPONIBLES", "TODOS"]
  })
  public async bandeja(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string,
    @Query("alcance") alcance?: string
  ): Promise<
    Omit<ListarBandejaSeguimientoOutput, "items"> & {
      items: BandejaSeguimientoEnriquecidaItem[];
      totalDisponiblesParaTomar: number;
    }
  > {
    const datos = validarConZod(ListarBandejaSeguimientoSchema, {
      actorUsuarioId: usuario.userId,
      ...(ministerioId ? { ministerioId } : {})
    });
    const base = await this.listarBandejaUseCase.ejecutar(datos);

    const personaIds = [...new Set(base.items.map((i) => i.personaId))];
    const [misIds, mapaAcompanantes] = await Promise.all([
      this.suscripcionesService.listarIdsPersonasSuscriptas(usuario.userId),
      this.suscripcionesService.listarSuscriptoresPorPersonas(personaIds)
    ]);

    const enriquecidos: BandejaSeguimientoEnriquecidaItem[] = base.items.map(
      (item) => ({
        ...item,
        suscriptoPorMi: misIds.has(item.personaId),
        acompanantes: mapaAcompanantes.get(item.personaId) ?? []
      })
    );

    const totalDisponiblesParaTomar = enriquecidos.filter(
      (i) => !i.suscriptoPorMi
    ).length;

    let itemsFiltrados = enriquecidos;
    if (alcance === "MIS_SUSCRIPCIONES") {
      itemsFiltrados = enriquecidos.filter((i) => i.suscriptoPorMi);
    } else if (alcance === "DISPONIBLES") {
      itemsFiltrados = enriquecidos.filter((i) => !i.suscriptoPorMi);
    }

    return {
      totalPendientes: itemsFiltrados.length,
      totalDisponiblesParaTomar,
      items: itemsFiltrados
    };
  }

  @Get("suscripciones/mias")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Listar IDs de personas a cuyo seguimiento estoy suscripto"
  })
  public async listarMisSuscripciones(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ personaIds: string[] }> {
    const ids = await this.suscripcionesService.listarIdsPersonasSuscriptas(
      usuario.userId
    );
    return { personaIds: [...ids] };
  }

  @Post("suscripciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Suscribirme al seguimiento pastoral de una persona"
  })
  public async suscribirse(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: { personaId?: string }
  ): Promise<{ personaId: string; suscripto: boolean; mensaje: string }> {
    const personaId =
      typeof body?.personaId === "string" ? body.personaId.trim() : "";
    if (!personaId) {
      throw new BadRequestException(
        "Indicá la persona a la que querés hacerle seguimiento."
      );
    }
    await this.suscripcionesService.suscribirse(
      usuario.iglesiaId ?? "iglesia-rio-de-vida-rio-ii",
      usuario.userId,
      personaId
    );
    return {
      personaId,
      suscripto: true,
      mensaje: "Te suscribiste al seguimiento de esta persona."
    };
  }

  @Delete("suscripciones/:personaId")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Desuscribirme del seguimiento pastoral de una persona"
  })
  public async desuscribirse(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("personaId") personaId: string
  ): Promise<{ personaId: string; suscripto: boolean; mensaje: string }> {
    await this.suscripcionesService.desuscribirse(usuario.userId, personaId);
    return {
      personaId,
      suscripto: false,
      mensaje: "Dejaste de seguir este seguimiento pendiente."
    };
  }

  @Post("suscripciones/lote")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Suscribir o desuscribir en lote personas a mi seguimiento pastoral"
  })
  public async actualizarSuscripcionesLote(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: { personaIds?: string[]; accion?: "SUSCRIBIR" | "DESUSCRIBIR" }
  ): Promise<{ totalAfectadas: number; mensaje: string }> {
    const personaIds = Array.isArray(body?.personaIds)
      ? body.personaIds.filter((x): x is string => typeof x === "string")
      : [];
    const accion =
      body?.accion === "DESUSCRIBIR" ? "DESUSCRIBIR" : "SUSCRIBIR";
    if (personaIds.length === 0) {
      throw new BadRequestException(
        "Seleccioná al menos una persona para actualizar tu seguimiento."
      );
    }
    const totalAfectadas = await this.suscripcionesService.actualizarLote(
      usuario.iglesiaId ?? "iglesia-rio-de-vida-rio-ii",
      usuario.userId,
      personaIds,
      accion
    );
    return {
      totalAfectadas,
      mensaje:
        accion === "SUSCRIBIR"
          ? `Se sumaron ${totalAfectadas} persona(s) a tu seguimiento.`
          : `Se quitaron ${totalAfectadas} persona(s) de tu seguimiento.`
    };
  }

  @Post("contacto")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Registrar contacto operativo y cerrar tarea pendiente (RN-04)",
    description:
      "Registra llamada, mensaje o visita, cierra el seguimiento pendiente, puede crear un próximo paso y promover de VISITANTE_NUEVO a ASISTENTE_RECURRENTE."
  })
  @ApiBody({ type: RegistrarContactoSwaggerDto })
  public async registrarContacto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<RegistrarContactoOperativoOutput> {
    const datos = validarConZod(RegistrarContactoOperativoSchema, {
      ...body,
      actorUsuarioId: usuario.userId
    });
    return this.registrarContactoUseCase.ejecutar(datos);
  }
}
