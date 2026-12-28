import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { LogisticaCronogramaUseCases } from "@sami/application";
import {
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarActividadCronogramaCampamentoSchema,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoSchema,
  ActualizarConfigCronogramaInputDto,
  ActualizarConfigCronogramaSchema,
  ActualizarGrupoCampamentoInputDto,
  ActualizarGrupoCampamentoSchema,
  ActualizarVehiculoCampamentoInputDto,
  ActualizarVehiculoCampamentoSchema,
  AsignarGrupoCampamentoInputDto,
  AsignarGrupoCampamentoSchema,
  AsignarPasajeroVehiculoInputDto,
  AsignarPasajeroVehiculoSchema,
  AsignarPasajerosLoteVehiculoInputDto,
  AsignarPasajerosLoteVehiculoSchema,
  CrearActividadCronogramaCampamentoInputDto,
  CrearActividadCronogramaCampamentoSchema,
  CrearCategoriaActividadCampamentoInputDto,
  CrearCategoriaActividadCampamentoSchema,
  CrearGrupoCampamentoInputDto,
  CrearGrupoCampamentoSchema,
  CrearVehiculoCampamentoInputDto,
  CrearVehiculoCampamentoSchema,
  PaseListaVehiculoInputDto,
  PaseListaVehiculoSchema,
  TramoVehiculoCampamentoDto
} from "@sami/contracts";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

@ApiTags("Campamentos — Logística y Cronograma")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CampamentoAccesoGuard)
@Controller("campamentos/:campamentoId")
export class CampamentosLogisticaCronogramaController {
  constructor(
    @Inject(LogisticaCronogramaUseCases)
    private readonly useCases: LogisticaCronogramaUseCases
  ) {}

  // --- Grupos ---

  @Get("grupos")
  @ApiOperation({ summary: "Listar grupos N:M del campamento" })
  public listarGrupos(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarGrupos(campamentoId);
  }

  @Post("grupos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear un grupo" })
  public crearGrupo(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearGrupoCampamentoSchema))
    body: CrearGrupoCampamentoInputDto
  ) {
    return this.useCases.crearGrupo(campamentoId, body);
  }

  @Patch("grupos/:grupoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS")
  @ApiOperation({ summary: "Actualizar un grupo" })
  public actualizarGrupo(
    @Param("campamentoId") campamentoId: string,
    @Param("grupoId") grupoId: string,
    @Body(new ZodValidationPipe(ActualizarGrupoCampamentoSchema))
    body: ActualizarGrupoCampamentoInputDto
  ) {
    return this.useCases.actualizarGrupo(campamentoId, grupoId, body);
  }

  @Delete("grupos/:grupoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Eliminar un grupo" })
  public eliminarGrupo(
    @Param("campamentoId") campamentoId: string,
    @Param("grupoId") grupoId: string
  ) {
    return this.useCases.eliminarGrupo(campamentoId, grupoId);
  }

  @Post("grupos/asignaciones")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Asignar una inscripción a un grupo" })
  public asignarGrupo(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(AsignarGrupoCampamentoSchema))
    body: AsignarGrupoCampamentoInputDto
  ) {
    return this.useCases.asignarGrupo(campamentoId, body);
  }

  @Delete("grupos/:grupoId/integrantes/:inscripcionId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS")
  @ApiOperation({ summary: "Quitar una inscripción de un grupo" })
  public quitarDeGrupo(
    @Param("campamentoId") campamentoId: string,
    @Param("grupoId") grupoId: string,
    @Param("inscripcionId") inscripcionId: string
  ) {
    return this.useCases.quitarDeGrupo(campamentoId, grupoId, inscripcionId);
  }

  // --- Vehículos y transporte ---

  @Get("vehiculos")
  @ApiOperation({ summary: "Listar vehículos y pasajeros asignados" })
  public listarVehiculos(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarVehiculos(campamentoId);
  }

  @Post("vehiculos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear vehículo de transporte" })
  public crearVehiculo(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearVehiculoCampamentoSchema))
    body: CrearVehiculoCampamentoInputDto
  ) {
    return this.useCases.crearVehiculo(campamentoId, body);
  }

  @Patch("vehiculos/:vehiculoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Actualizar vehículo de transporte" })
  public actualizarVehiculo(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string,
    @Body(new ZodValidationPipe(ActualizarVehiculoCampamentoSchema))
    body: ActualizarVehiculoCampamentoInputDto
  ) {
    return this.useCases.actualizarVehiculo(campamentoId, vehiculoId, body);
  }

  @Delete("vehiculos/:vehiculoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Eliminar vehículo de transporte" })
  public eliminarVehiculo(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string
  ) {
    return this.useCases.eliminarVehiculo(campamentoId, vehiculoId);
  }

  @Post("vehiculos/pasajeros")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Asignar pasajero a vehículo validando cupo y conflictos por tramo" })
  public asignarPasajero(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(AsignarPasajeroVehiculoSchema))
    body: AsignarPasajeroVehiculoInputDto
  ) {
    return this.useCases.asignarPasajero(campamentoId, body);
  }

  @Post("vehiculos/:vehiculoId/pasajeros")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Asignar pasajero a un vehículo específico validando cupo y conflictos" })
  public asignarPasajeroEnVehiculo(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string,
    @Body() rawBody: Record<string, unknown>
  ) {
    const body = AsignarPasajeroVehiculoSchema.parse({
      ...(rawBody ?? {}),
      vehiculoId
    });
    return this.useCases.asignarPasajero(campamentoId, body);
  }

  @Post("vehiculos/:vehiculoId/pasajeros/lote")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Asignar múltiples pasajeros a un vehículo en un tramo (con opción de traslado)" })
  public asignarPasajerosLote(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string,
    @Body(new ZodValidationPipe(AsignarPasajerosLoteVehiculoSchema))
    body: AsignarPasajerosLoteVehiculoInputDto
  ) {
    return this.useCases.asignarPasajerosLote(campamentoId, vehiculoId, body);
  }

  @Delete("vehiculos/:vehiculoId/pasajeros/:inscripcionId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Quitar pasajero de un vehículo (opcionalmente solo en IDA o VUELTA)" })
  public quitarPasajero(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @Query("tramo") tramo?: string
  ) {
    const tramoNorm =
      tramo === "IDA" || tramo === "VUELTA" || tramo === "AMBOS"
        ? (tramo as TramoVehiculoCampamentoDto)
        : undefined;
    return this.useCases.quitarPasajero(
      campamentoId,
      vehiculoId,
      inscripcionId,
      tramoNorm
    );
  }

  @Patch("vehiculos/:vehiculoId/pase-lista")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE")
  @ApiOperation({ summary: "Actualizar presente IDA/VUELTA en pase de lista" })
  public actualizarPaseLista(
    @Param("campamentoId") campamentoId: string,
    @Param("vehiculoId") vehiculoId: string,
    @Body(new ZodValidationPipe(PaseListaVehiculoSchema))
    body: PaseListaVehiculoInputDto
  ) {
    return this.useCases.actualizarPaseLista(campamentoId, vehiculoId, body);
  }

  // --- Cronograma ---

  @Get("cronograma/categorias")
  @ApiOperation({ summary: "Listar categorías de cronograma" })
  public listarCategorias(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarCategorias(campamentoId);
  }

  @Post("cronograma/categorias")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear categoría de cronograma" })
  public crearCategoria(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearCategoriaActividadCampamentoSchema))
    body: CrearCategoriaActividadCampamentoInputDto
  ) {
    return this.useCases.crearCategoria(campamentoId, body);
  }

  @Patch("cronograma/categorias/:categoriaId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @ApiOperation({ summary: "Actualizar categoría de cronograma" })
  public actualizarCategoria(
    @Param("campamentoId") campamentoId: string,
    @Param("categoriaId") categoriaId: string,
    @Body(new ZodValidationPipe(ActualizarCategoriaActividadCampamentoSchema))
    body: ActualizarCategoriaActividadCampamentoInputDto
  ) {
    return this.useCases.actualizarCategoria(campamentoId, categoriaId, body);
  }

  @Delete("cronograma/categorias/:categoriaId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @ApiOperation({ summary: "Eliminar categoría de cronograma" })
  public eliminarCategoria(
    @Param("campamentoId") campamentoId: string,
    @Param("categoriaId") categoriaId: string
  ) {
    return this.useCases.eliminarCategoria(campamentoId, categoriaId);
  }

  @Get("cronograma/actividades")
  @ApiOperation({ summary: "Listar actividades del cronograma (filtro opcional por fecha)" })
  public listarActividades(
    @Param("campamentoId") campamentoId: string,
    @Query("fecha") fecha?: string
  ) {
    return this.useCases.listarActividades(campamentoId, fecha);
  }

  @Post("cronograma/actividades")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear actividad en el cronograma (valida rango y solapamiento)" })
  public crearActividad(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearActividadCronogramaCampamentoSchema))
    body: CrearActividadCronogramaCampamentoInputDto
  ) {
    return this.useCases.crearActividad(campamentoId, body);
  }

  @Patch("cronograma/actividades/:actividadId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @ApiOperation({ summary: "Actualizar actividad del cronograma" })
  public actualizarActividad(
    @Param("campamentoId") campamentoId: string,
    @Param("actividadId") actividadId: string,
    @Body(new ZodValidationPipe(ActualizarActividadCronogramaCampamentoSchema))
    body: ActualizarActividadCronogramaCampamentoInputDto
  ) {
    return this.useCases.actualizarActividad(campamentoId, actividadId, body);
  }

  @Delete("cronograma/actividades/:actividadId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @ApiOperation({ summary: "Eliminar actividad del cronograma" })
  public eliminarActividad(
    @Param("campamentoId") campamentoId: string,
    @Param("actividadId") actividadId: string
  ) {
    return this.useCases.eliminarActividad(campamentoId, actividadId);
  }

  @Patch("cronograma/configuracion")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE")
  @ApiOperation({ summary: "Actualizar configuración de solapamiento e hitos por día" })
  public actualizarConfigCronograma(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(ActualizarConfigCronogramaSchema))
    body: ActualizarConfigCronogramaInputDto
  ) {
    return this.useCases.actualizarConfigCronograma(campamentoId, body);
  }
}
