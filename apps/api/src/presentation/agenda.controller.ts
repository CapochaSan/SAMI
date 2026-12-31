import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { randomBytes } from "node:crypto";

interface HttpRequestLike {
  headers: Record<string, string | string[] | undefined>;
  protocol?: string;
}
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
  ActualizarEspacioComunDto,
  ActualizarEspacioComunSchema,
  ActualizarNotaReunionDto,
  ActualizarNotaReunionSchema,
  ActualizarPeriodoRecesoDto,
  ActualizarPeriodoRecesoSchema,
  ActualizarReunionAgendaDto,
  ActualizarReunionAgendaSchema,
  CrearCronogramaDto,
  CrearCronogramaSchema,
  CrearEspacioComunDto,
  CrearEspacioComunSchema,
  CrearNotaReunionDto,
  CrearNotaReunionSchema,
  CrearPeriodoRecesoDto,
  CrearPeriodoRecesoSchema,
  CrearReunionAgendaDto,
  CrearReunionAgendaSchema,
  RolSistema,
  SuscribirMinisterioCronogramaDto,
  SuscribirMinisterioCronogramaSchema
} from "@sami/contracts";
import { AgendaService } from "../infrastructure/agenda/agenda.service";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

@ApiTags("Agenda y Cronogramas")
@ApiBearerAuth()
@Controller("agenda")
@UseGuards(JwtAuthGuard, RolesGuard, IglesiaActivaGuard)
export class AgendaController {
  constructor(
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  private esAdminOPastor(rol: RolSistema): boolean {
    return (
      rol === RolSistema.ADMIN_PASTOR ||
      rol === RolSistema.ADMIN_SISTEMA ||
      rol === RolSistema.PASTOR_ANCIANO
    );
  }

  private async resolverMinisterioDeCelula(
    celulaId?: string | null
  ): Promise<string | null> {
    if (!celulaId || typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{ ministerio_id: string | null }>
    >`
      SELECT ministerio_id FROM celulas WHERE id = ${celulaId} LIMIT 1
    `;
    return rows[0]?.ministerio_id ?? null;
  }

  private async asegurarPermisoGestionMinisterio(
    user: AuthenticatedUser,
    ministerioId?: string | null
  ): Promise<void> {
    if (this.esAdminOPastor(user.rol)) return;
    if (!ministerioId) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo los Pastores o Administradores pueden modificar actividades generales de la iglesia."
      });
    }
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(user);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Tu usuario tiene acceso de solo lectura en este ministerio y no puede modificar horarios ni reuniones."
      });
    }
  }

  private async obtenerMinisterioDeCronograma(
    cronogramaId: string
  ): Promise<string | null> {
    if (typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{ ministerio_id: string | null }>
    >`
      SELECT ministerio_id FROM cronogramas_actividad WHERE id = ${cronogramaId} LIMIT 1
    `;
    return rows[0]?.ministerio_id ?? null;
  }

  private async obtenerCronogramaSnapshot(cronogramaId: string): Promise<{
    ministerio_id: string | null;
    titulo: string;
    descripcion: string;
    frecuencia: string;
    dia_semana: number;
    semana_del_mes: number | null;
    semanas_excluidas: string;
    hora_inicio: string;
    duracion_minutos: number;
    lugar: string;
    lugar_libre: string;
    espacio_comun_id: string | null;
    visibilidad: string;
    activo: boolean;
  } | null> {
    if (typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{
        ministerio_id: string | null;
        titulo: string;
        descripcion: string;
        frecuencia: string;
        dia_semana: number;
        semana_del_mes: number | null;
        semanas_excluidas: string;
        hora_inicio: string;
        duracion_minutos: number;
        lugar: string;
        lugar_libre: string;
        espacio_comun_id: string | null;
        visibilidad: string;
        activo: boolean;
      }>
    >`
      SELECT
        ministerio_id, titulo, descripcion, frecuencia, dia_semana,
        semana_del_mes, semanas_excluidas, hora_inicio, duracion_minutos,
        lugar, lugar_libre, espacio_comun_id, visibilidad, activo
      FROM cronogramas_actividad
      WHERE id = ${cronogramaId}
      LIMIT 1
    `;
    return rows[0] ?? null;
  }

  private async obtenerReunionSnapshot(reunionId: string): Promise<{
    ministerio_id: string | null;
    titulo: string;
    tipo: string;
    estado: string;
    fecha_inicio: Date;
    lugar: string;
  } | null> {
    if (typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{
        ministerio_id: string | null;
        titulo: string;
        tipo: string;
        estado: string;
        fecha_inicio: Date;
        lugar: string;
      }>
    >`
      SELECT ministerio_id, titulo, tipo, estado, fecha_inicio, lugar
      FROM reuniones_agenda
      WHERE id = ${reunionId}
      LIMIT 1
    `;
    return rows[0] ?? null;
  }

  private async obtenerMinisterioDeReunion(
    reunionId: string
  ): Promise<string | null> {
    if (typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{ ministerio_id: string | null }>
    >`
      SELECT ministerio_id FROM reuniones_agenda WHERE id = ${reunionId} LIMIT 1
    `;
    return rows[0]?.ministerio_id ?? null;
  }

  private async obtenerMinisterioDeNota(notaId: string): Promise<string | null> {
    if (typeof this.prisma?.$queryRaw !== "function") return null;
    const rows = await this.prisma.$queryRaw<
      Array<{ ministerio_id: string | null }>
    >`
      SELECT r.ministerio_id
      FROM notas_reunion n
      INNER JOIN reuniones_agenda r ON r.id = n.reunion_id
      WHERE n.id = ${notaId}
      LIMIT 1
    `;
    return rows[0]?.ministerio_id ?? null;
  }

  private asegurarIglesia(user: AuthenticatedUser): string {
    if (!user.iglesiaId) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Tu usuario todavía no está vinculado a una iglesia activa."
      });
    }
    return user.iglesiaId;
  }

  @Get("calendario")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Obtener calendario expandido (cronogramas regulares, servicios generales suscriptos, reuniones de equipo, excepciones y suspensiones)"
  })
  public async obtenerCalendario(
    @CurrentUser() user: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("ministerioId") ministerioId?: string
  ) {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(user);
    return this.agendaService.obtenerCalendario({
      iglesiaId: this.asegurarIglesia(user),
      desde,
      hasta,
      ministerioId,
      ministeriosVisiblesIds:
        alcance.esAdminGlobal || alcance.verTodosMinisterios
          ? null
          : alcance.idsPermitidos
    });
  }

  @Post("cronogramas")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Crear horario fijo semanal o mensual (para la Iglesia General o un Ministerio)"
  })
  public async crearCronograma(
    @Body(new ZodValidationPipe(CrearCronogramaSchema))
    body: CrearCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    const res = await this.agendaService.crearCronograma({
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorRol: user.rol,
      datos: body
    });
    const creadoId =
      res && typeof res === "object" && "id" in res ? String(res.id) : null;
    void this.auditoriaService?.registrar({
      usuarioId: user.userId,
      modulo: "Agenda",
      accion: "HORARIO_MINISTERIO_CREADO",
      entidad: "CronogramaActividad",
      entidadId: creadoId,
      resumen: `${user.email} creó el horario fijo "${body.titulo}".`,
      reversible: false,
      snapshotDespues: {
        titulo: body.titulo,
        frecuencia: body.frecuencia,
        diaSemana: body.diaSemana,
        horaInicio: body.horaInicio,
        duracionMinutos: body.duracionMinutos
      }
    });
    return res;
  }

  @Patch("cronogramas/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Modificar horario fijo recurrente" })
  public async actualizarCronograma(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarCronogramaSchema))
    body: ActualizarCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const prev = await this.obtenerCronogramaSnapshot(id);
    const minId = prev?.ministerio_id ?? (await this.obtenerMinisterioDeCronograma(id));
    await this.asegurarPermisoGestionMinisterio(user, minId);
    const res = await this.agendaService.actualizarCronograma({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol,
      datos: body
    });
    const snapshotAntes = prev
      ? {
          titulo: prev.titulo,
          descripcion: prev.descripcion,
          frecuencia: prev.frecuencia,
          diaSemana: prev.dia_semana,
          semanaDelMes: prev.semana_del_mes,
          semanasExcluidas: prev.semanas_excluidas,
          horaInicio: prev.hora_inicio,
          duracionMinutos: prev.duracion_minutos,
          lugar: prev.lugar,
          lugarLibre: prev.lugar_libre,
          espacioComunId: prev.espacio_comun_id,
          visibilidad: prev.visibilidad,
          activo: prev.activo
        }
      : null;
    const snapshotDespues = prev
      ? {
          titulo: body.titulo ?? prev.titulo,
          descripcion: body.descripcion ?? prev.descripcion,
          frecuencia: body.frecuencia ?? prev.frecuencia,
          diaSemana: body.diaSemana ?? prev.dia_semana,
          semanaDelMes:
            body.semanaDelMes !== undefined
              ? body.semanaDelMes
              : prev.semana_del_mes,
          semanasExcluidas:
            body.semanasExcluidas !== undefined
              ? body.semanasExcluidas
              : prev.semanas_excluidas,
          horaInicio: body.horaInicio ?? prev.hora_inicio,
          duracionMinutos: body.duracionMinutos ?? prev.duracion_minutos,
          lugar: body.lugar ?? prev.lugar,
          lugarLibre: body.lugarLibre ?? prev.lugar_libre,
          espacioComunId:
            body.espacioComunId !== undefined
              ? body.espacioComunId
              : prev.espacio_comun_id,
          visibilidad: body.visibilidad ?? prev.visibilidad,
          activo: prev.activo
        }
      : null;
    const diff: Array<{ campo: string; antes: string; despues: string }> = [];
    if (snapshotAntes && snapshotDespues) {
      const pares: Array<[keyof typeof snapshotAntes, string]> = [
        ["titulo", "Título"],
        ["frecuencia", "Frecuencia"],
        ["diaSemana", "Día"],
        ["horaInicio", "Hora inicio"],
        ["duracionMinutos", "Duración (min)"],
        ["lugar", "Lugar"],
        ["visibilidad", "Visibilidad"]
      ];
      for (const [k, campo] of pares) {
        const a = String(snapshotAntes[k] ?? "—");
        const b = String(snapshotDespues[k] ?? "—");
        if (a !== b) diff.push({ campo, antes: a, despues: b });
      }
    }
    const esGeneral = prev ? prev.ministerio_id === null : minId === null;
    void this.auditoriaService?.registrar({
      usuarioId: user.userId,
      modulo: "Agenda",
      accion: esGeneral
        ? "REUNION_GENERAL_ACTUALIZADA"
        : "HORARIO_MINISTERIO_ACTUALIZADO",
      entidad: "CronogramaActividad",
      entidadId: id,
      resumen: `${user.email} actualizó el horario "${snapshotDespues?.titulo ?? body.titulo ?? "fijo"}".`,
      reversible: Boolean(prev),
      snapshotAntes,
      snapshotDespues,
      diff,
      metadata: diff.length > 0 ? { cambios: diff } : null
    });
    return res;
  }

  @Delete("cronogramas/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Desactivar horario fijo recurrente" })
  public async eliminarCronograma(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const prev = await this.obtenerCronogramaSnapshot(id);
    const minId = prev?.ministerio_id ?? (await this.obtenerMinisterioDeCronograma(id));
    await this.asegurarPermisoGestionMinisterio(user, minId);
    const res = await this.agendaService.eliminarCronograma({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol
    });
    const diffBaja = [{ campo: "Activo", antes: "Sí", despues: "No" }];
    void this.auditoriaService?.registrar({
      usuarioId: user.userId,
      modulo: "Agenda",
      accion: "HORARIO_MINISTERIO_ELIMINADO",
      entidad: "CronogramaActividad",
      entidadId: id,
      resumen: `${user.email} desactivó el horario fijo "${prev?.titulo ?? id}".`,
      reversible: Boolean(prev),
      snapshotAntes: prev
        ? {
            titulo: prev.titulo,
            frecuencia: prev.frecuencia,
            diaSemana: prev.dia_semana,
            horaInicio: prev.hora_inicio,
            duracionMinutos: prev.duracion_minutos,
            lugar: prev.lugar,
            visibilidad: prev.visibilidad,
            activo: true
          }
        : null,
      snapshotDespues: prev ? { activo: false } : null,
      diff: diffBaja,
      metadata: { cambios: diffBaja }
    });
    return res;
  }

  @Post("cronogramas/:id/suscripciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Suscribir un ministerio a una reunión general de la iglesia"
  })
  public async suscribirMinisterio(
    @Param("id") cronogramaId: string,
    @Body(new ZodValidationPipe(SuscribirMinisterioCronogramaSchema))
    body: SuscribirMinisterioCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    return this.agendaService.suscribirMinisterio({
      cronogramaId,
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      datos: body
    });
  }

  @Delete("cronogramas/:id/suscripciones/:ministerioId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Quitar la suscripción de un ministerio a una reunión general"
  })
  public async desuscribirMinisterio(
    @Param("id") cronogramaId: string,
    @Param("ministerioId") ministerioId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, ministerioId);
    return this.agendaService.desuscribirMinisterio({
      cronogramaId,
      ministerioId,
      iglesiaId: this.asegurarIglesia(user)
    });
  }

  @Post("reuniones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Crear reunión de equipo, actividad especial, reprogramación o suspensión (puntual o global)"
  })
  public async crearReunion(
    @Body(new ZodValidationPipe(CrearReunionAgendaSchema))
    body: CrearReunionAgendaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    if (body.cronogramaOrigenId) {
      const minCron = await this.obtenerMinisterioDeCronograma(
        body.cronogramaOrigenId
      );
      await this.asegurarPermisoGestionMinisterio(user, minCron);
    }
    return this.agendaService.crearReunion({
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorRol: user.rol,
      datos: body
    });
  }

  @Patch("reuniones/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Reprogramar fecha/hora, cancelar o editar una reunión o evento"
  })
  public async actualizarReunion(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarReunionAgendaSchema))
    body: ActualizarReunionAgendaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const prev = await this.obtenerReunionSnapshot(id);
    const minId = prev?.ministerio_id ?? (await this.obtenerMinisterioDeReunion(id));
    await this.asegurarPermisoGestionMinisterio(user, minId);
    const res = await this.agendaService.actualizarReunion({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol,
      datos: body
    });
    void this.auditoriaService?.registrar({
      usuarioId: user.userId,
      modulo: "Agenda",
      accion: "EVENTO_AGENDA_ACTUALIZADO",
      entidad: "ReunionAgenda",
      entidadId: id,
      resumen: `${user.email} actualizó el evento de agenda "${body.titulo ?? prev?.titulo ?? id}".`,
      reversible: false,
      snapshotAntes: prev
        ? {
            titulo: prev.titulo,
            tipo: prev.tipo,
            estado: prev.estado,
            fechaInicio: prev.fecha_inicio,
            lugar: prev.lugar
          }
        : null,
      snapshotDespues: {
        titulo: body.titulo ?? prev?.titulo ?? null,
        estado: body.estado ?? prev?.estado ?? null,
        lugar: body.lugar ?? prev?.lugar ?? null
      }
    });
    return res;
  }

  @Delete("reuniones/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una reunión o excepción de la agenda" })
  public async eliminarReunion(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const prev = await this.obtenerReunionSnapshot(id);
    const minId = prev?.ministerio_id ?? (await this.obtenerMinisterioDeReunion(id));
    await this.asegurarPermisoGestionMinisterio(user, minId);
    const res = await this.agendaService.eliminarReunion({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol
    });
    void this.auditoriaService?.registrar({
      usuarioId: user.userId,
      modulo: "Agenda",
      accion: "EVENTO_AGENDA_ELIMINADO",
      entidad: "ReunionAgenda",
      entidadId: id,
      resumen: `${user.email} eliminó el evento de agenda "${prev?.titulo ?? id}".`,
      reversible: false,
      snapshotAntes: prev
        ? {
            titulo: prev.titulo,
            tipo: prev.tipo,
            estado: prev.estado,
            fechaInicio: prev.fecha_inicio,
            lugar: prev.lugar
          }
        : null
    });
    return res;
  }

  @Post("reuniones/:id/notas")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Agregar una nota / acta a una reunión de equipo" })
  public async agregarNota(
    @Param("id") reunionId: string,
    @Body(new ZodValidationPipe(CrearNotaReunionSchema))
    body: CrearNotaReunionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const minId = await this.obtenerMinisterioDeReunion(reunionId);
    await this.asegurarPermisoGestionMinisterio(user, minId);
    return this.agendaService.agregarNota({
      reunionId,
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorEmail: user.email,
      datos: body
    });
  }

  @Patch("notas/:notaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Modificar una nota de reunión de equipo" })
  public async actualizarNota(
    @Param("notaId") notaId: string,
    @Body(new ZodValidationPipe(ActualizarNotaReunionSchema))
    body: ActualizarNotaReunionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const minId = await this.obtenerMinisterioDeNota(notaId);
    await this.asegurarPermisoGestionMinisterio(user, minId);
    return this.agendaService.actualizarNota({
      notaId,
      iglesiaId: this.asegurarIglesia(user),
      datos: body
    });
  }

  @Delete("notas/:notaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una nota de reunión de equipo" })
  public async eliminarNota(
    @Param("notaId") notaId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const minId = await this.obtenerMinisterioDeNota(notaId);
    await this.asegurarPermisoGestionMinisterio(user, minId);
    return this.agendaService.eliminarNota({
      notaId,
      iglesiaId: this.asegurarIglesia(user)
    });
  }

  // =========================================================================
  // ESPACIOS COMUNES (Solo ADMIN_PASTOR crea/edita/elimina)
  // =========================================================================

  @Get("espacios-comunes")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Listar espacios comunes activos de la iglesia" })
  public async listarEspaciosComunes(@CurrentUser() user: AuthenticatedUser) {
    return this.agendaService.listarEspaciosComunes(this.asegurarIglesia(user));
  }

  @Post("espacios-comunes")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({ summary: "Crear un espacio común (Solo Administrador/Pastor)" })
  public async crearEspacioComun(
    @Body(new ZodValidationPipe(CrearEspacioComunSchema))
    body: CrearEspacioComunDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.crearEspacioComun({
      iglesiaId: this.asegurarIglesia(user),
      datos: body
    });
  }

  @Patch("espacios-comunes/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({ summary: "Actualizar un espacio común" })
  public async actualizarEspacioComun(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarEspacioComunSchema))
    body: ActualizarEspacioComunDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.actualizarEspacioComun({
      id,
      iglesiaId: this.asegurarIglesia(user),
      datos: body
    });
  }

  @Delete("espacios-comunes/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({ summary: "Desactivar un espacio común" })
  public async eliminarEspacioComun(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.eliminarEspacioComun({
      id,
      iglesiaId: this.asegurarIglesia(user)
    });
  }

  // =========================================================================
  // PERÍODOS DE RECESO / VACACIONES
  // =========================================================================

  @Get("recesos")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Listar períodos de receso/vacaciones de la iglesia" })
  public async listarPeriodosReceso(@CurrentUser() user: AuthenticatedUser) {
    const iglesiaId = this.asegurarIglesia(user);
    const lista = await this.agendaService.listarPeriodosReceso(iglesiaId);
    if (this.esAdminOPastor(user.rol)) {
      return lista;
    }

    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(user);
    if (alcance.esAdminGlobal) {
      return lista;
    }

    const permitidos = new Set(alcance.idsPermitidos);
    let celulasPermitidas = new Set<string>();
    if (permitidos.size > 0 && typeof this.prisma?.$queryRaw === "function") {
      const celRows = await this.prisma.$queryRaw<
        Array<{ id: string; ministerio_id: string }>
      >`
        SELECT id, ministerio_id FROM celulas WHERE iglesia_id = ${iglesiaId}
      `;
      celulasPermitidas = new Set(
        celRows
          .filter((c) => permitidos.has(c.ministerio_id))
          .map((c) => c.id)
      );
    }

    return lista.filter((receso) => {
      if (receso.ministerioId && permitidos.has(receso.ministerioId)) {
        return true;
      }
      if (receso.celulaId && celulasPermitidas.has(receso.celulaId)) {
        return true;
      }
      return false;
    });
  }

  @Post("recesos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Crear un período de receso para ministerio/célula o general" })
  public async crearPeriodoReceso(
    @Body(new ZodValidationPipe(CrearPeriodoRecesoSchema))
    body: CrearPeriodoRecesoDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const ministerioEfectivo =
      body.ministerioId ?? (await this.resolverMinisterioDeCelula(body.celulaId));
    await this.asegurarPermisoGestionMinisterio(user, ministerioEfectivo);
    return this.agendaService.crearPeriodoReceso({
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      datos: body
    });
  }

  @Patch("recesos/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Editar un período de receso" })
  public async actualizarPeriodoReceso(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarPeriodoRecesoSchema))
    body: ActualizarPeriodoRecesoDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const iglesiaId = this.asegurarIglesia(user);
    if (typeof this.prisma?.$queryRaw === "function") {
      const rows = await this.prisma.$queryRaw<
        Array<{ ministerio_id: string | null; celula_id: string | null }>
      >`
        SELECT ministerio_id, celula_id FROM periodos_receso
        WHERE id = ${id} AND iglesia_id = ${iglesiaId}
        LIMIT 1
      `;
      if (!rows[0]) {
        throw new NotFoundException({
          statusCode: 404,
          message: "Período de receso no encontrado."
        });
      }
      const ministerioEfectivo =
        rows[0].ministerio_id ??
        (await this.resolverMinisterioDeCelula(rows[0].celula_id));
      await this.asegurarPermisoGestionMinisterio(user, ministerioEfectivo);
    }
    return this.agendaService.actualizarPeriodoReceso({
      id,
      iglesiaId,
      datos: body
    });
  }

  @Delete("recesos/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Eliminar un período de receso" })
  public async eliminarPeriodoReceso(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    const iglesiaId = this.asegurarIglesia(user);
    if (typeof this.prisma?.$queryRaw === "function") {
      const rows = await this.prisma.$queryRaw<
        Array<{ ministerio_id: string | null; celula_id: string | null }>
      >`
        SELECT ministerio_id, celula_id FROM periodos_receso
        WHERE id = ${id} AND iglesia_id = ${iglesiaId}
        LIMIT 1
      `;
      if (!rows[0]) {
        throw new NotFoundException({
          statusCode: 404,
          message: "Período de receso no encontrado."
        });
      }
      const ministerioEfectivo =
        rows[0].ministerio_id ??
        (await this.resolverMinisterioDeCelula(rows[0].celula_id));
      await this.asegurarPermisoGestionMinisterio(user, ministerioEfectivo);
    }
    return this.agendaService.eliminarPeriodoReceso({
      id,
      iglesiaId
    });
  }

  // =========================================================================
  // FEED .ICS (TOKEN REVOCABLE POR USUARIO)
  // =========================================================================

  private construirUrlIcs(req: HttpRequestLike, token: string): string {
    const protoHeader = req.headers["x-forwarded-proto"];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : protoHeader?.split(",")[0]?.trim() || req.protocol || "https";
    const hostHeader = req.headers["x-forwarded-host"] ?? req.headers.host;
    const host = Array.isArray(hostHeader)
      ? hostHeader[0]
      : hostHeader || "localhost:3001";
    const apiBase =
      process.env.PUBLIC_API_URL?.replace(/\/$/, "") || `${proto}://${host}`;
    return `${apiBase}/api/v1/agenda/calendario/${token}.ics`;
  }

  @Get("ics/token")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Obtener o generar el enlace .ics personal del usuario" })
  public async obtenerTokenIcs(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: HttpRequestLike
  ): Promise<{ token: string; url: string }> {
    if (!this.prisma) {
      throw new BadRequestException("Prisma no disponible.");
    }
    const existing = await this.prisma.usuarioRecord.findUnique({
      where: { id: user.userId },
      select: { tokenCalendarioIcs: true }
    });
    let token = existing?.tokenCalendarioIcs ?? null;
    if (!token) {
      token = randomBytes(24).toString("hex");
      await this.prisma.usuarioRecord.update({
        where: { id: user.userId },
        data: { tokenCalendarioIcs: token }
      });
    }
    return { token, url: this.construirUrlIcs(req, token) };
  }

  @Post("ics/regenerar")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Revocar el enlace .ics anterior y generar uno nuevo" })
  public async regenerarTokenIcs(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: HttpRequestLike
  ): Promise<{ token: string; url: string }> {
    if (!this.prisma) {
      throw new BadRequestException("Prisma no disponible.");
    }
    const token = randomBytes(24).toString("hex");
    await this.prisma.usuarioRecord.update({
      where: { id: user.userId },
      data: { tokenCalendarioIcs: token }
    });
    return { token, url: this.construirUrlIcs(req, token) };
  }
}

function escaparIcsTexto(valor: string): string {
  return valor
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function fechaIcsCordoba(fechaYmd: string, horaHm: string, sumarMinutos = 0): string {
  const [y, m, d] = fechaYmd.split("-").map(Number);
  const [hh, mm] = horaHm.split(":").map(Number);
  const dt = new Date(
    Date.UTC(y || 2026, (m || 1) - 1, d || 1, hh || 0, (mm || 0) + sumarMinutos, 0)
  );
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const da = String(dt.getUTCDate()).padStart(2, "0");
  const ho = String(dt.getUTCHours()).padStart(2, "0");
  const mi = String(dt.getUTCMinutes()).padStart(2, "0");
  return `${yy}${mo}${da}T${ho}${mi}00`;
}

function fechaCordobaOffsetYmd(diasOffset: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(Date.now() + diasOffset * 86_400_000));
}

@ApiTags("Agenda Pública (.ics)")
@Controller("agenda")
export class AgendaPublicaIcsController {
  constructor(
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Get("calendario/:tokenIcs")
  @Header("Content-Type", "text/calendar; charset=utf-8")
  @Header("Content-Disposition", 'inline; filename="sami-agenda.ics"')
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Feed público RFC 5545 (.ics) por token revocable" })
  public async descargarCalendarioIcs(
    @Param("tokenIcs") tokenIcs: string
  ): Promise<string> {
    const token = tokenIcs.replace(/\.ics$/i, "").trim();
    if (!token) {
      throw new NotFoundException("Enlace de calendario inválido.");
    }

    const usuarioRow = await this.prisma.usuarioRecord.findUnique({
      where: { tokenCalendarioIcs: token },
      select: {
        id: true,
        email: true,
        rol: true,
        activo: true,
        personaId: true,
        iglesiaId: true
      }
    });

    if (!usuarioRow || !usuarioRow.activo || !usuarioRow.iglesiaId) {
      throw new NotFoundException(
        "El enlace de calendario no existe o fue revocado."
      );
    }

    const usuarioAuth: AuthenticatedUser = {
      userId: usuarioRow.id,
      email: usuarioRow.email,
      rol: usuarioRow.rol as unknown as RolSistema,
      personaId: usuarioRow.personaId,
      iglesiaId: usuarioRow.iglesiaId,
      estadoVinculacion: "ACTIVO_EN_IGLESIA",
      esSuperAdmin: false
    };

    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuarioAuth);

    const desdeYmd = fechaCordobaOffsetYmd(-7);
    const hastaYmd = fechaCordobaOffsetYmd(90);

    const calendario = await this.agendaService.obtenerCalendario({
      iglesiaId: usuarioRow.iglesiaId,
      desde: desdeYmd,
      hasta: hastaYmd,
      ministeriosVisiblesIds: alcance.esAdminGlobal
        ? null
        : alcance.idsPermitidos
    });

    // Fase 15: enriquecer el feed .ics con turnos activos (PENDIENTE / CONFIRMADO) del servidor
    type TurnoIcsInfo = {
      id: string;
      reunionAgendaId: string;
      rolTurno: string;
      estado: string;
      notas: string | null;
      reunionTitulo: string;
      fechaHoraInicio: Date;
      fechaHoraFin: Date | null;
      lugar: string;
      descripcion: string;
      ministerioNombre: string | null;
    };
    const turnosPorReunionId = new Map<string, TurnoIcsInfo[]>();
    const todosTurnosIcs: TurnoIcsInfo[] = [];

    if (usuarioRow.personaId) {
      const desdeFecha = new Date(`${desdeYmd}T00:00:00-03:00`);
      const hastaFecha = new Date(`${hastaYmd}T23:59:59-03:00`);
      const asignaciones =
        await this.prisma.asignacionTurnoReunionRecord.findMany({
          where: {
            iglesiaId: usuarioRow.iglesiaId,
            personaId: usuarioRow.personaId,
            estado: { in: ["PENDIENTE", "CONFIRMADO"] },
            reunionAgenda: {
              fechaInicio: { gte: desdeFecha, lte: hastaFecha },
              estado: { not: "CANCELADA" }
            }
          },
          include: {
            reunionAgenda: {
              include: {
                ministerio: { select: { nombre: true } }
              }
            }
          }
        });

      for (const a of asignaciones) {
        const info: TurnoIcsInfo = {
          id: a.id,
          reunionAgendaId: a.reunionAgendaId,
          rolTurno: a.rolTurno,
          estado: a.estado,
          notas: a.notas ?? null,
          reunionTitulo: a.reunionAgenda.titulo,
          fechaHoraInicio: a.reunionAgenda.fechaInicio,
          fechaHoraFin: a.reunionAgenda.fechaFin ?? null,
          lugar: a.reunionAgenda.lugar,
          descripcion: a.reunionAgenda.descripcion,
          ministerioNombre: a.reunionAgenda.ministerio?.nombre ?? null
        };
        todosTurnosIcs.push(info);
        const lista = turnosPorReunionId.get(info.reunionAgendaId) ?? [];
        lista.push(info);
        turnosPorReunionId.set(info.reunionAgendaId, lista);
      }
    }

    const formatearCordobaPartes = (d: Date) => {
      const ymd = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Cordoba",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(d);
      const hm = new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Argentina/Cordoba",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(d);
      return { ymd, hm };
    };

    const lineas: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//SAMI//Iglesia Rio de Vida//ES",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:SAMI · Agenda",
      "X-WR-TIMEZONE:America/Argentina/Cordoba",
      "BEGIN:VTIMEZONE",
      "TZID:America/Argentina/Cordoba",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:-0300",
      "TZOFFSETTO:-0300",
      "TZNAME:ART",
      "END:STANDARD",
      "END:VTIMEZONE"
    ];

    const dtstamp = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

    const reunionesIncluidas = new Set<string>();

    for (const oc of calendario.ocurrencias) {
      if (oc.suspendido || oc.estado === "CANCELADA") continue;
      if (oc.reunionId) {
        reunionesIncluidas.add(oc.reunionId);
      }
      const turnosOc = oc.reunionId
        ? (turnosPorReunionId.get(oc.reunionId) ?? [])
        : [];

      const dtStart = fechaIcsCordoba(oc.fecha, oc.horaInicio, 0);
      const dtEnd = fechaIcsCordoba(oc.fecha, oc.horaInicio, 90);
      const tituloBase = oc.ministerioNombre
        ? `[${oc.ministerioNombre}] ${oc.titulo}`
        : oc.titulo;
      const resumen =
        turnosOc.length > 0
          ? `[Turno · ${turnosOc.map((t) => t.rolTurno).join(" / ")}] ${tituloBase}`
          : tituloBase;

      const descripcionPartes: string[] = [];
      if (oc.descripcion) descripcionPartes.push(oc.descripcion);
      for (const t of turnosOc) {
        const estadoTxt =
          t.estado === "CONFIRMADO" ? "Confirmado" : "Pendiente de confirmación";
        descripcionPartes.push(
          `Turno asignado: ${t.rolTurno} (${estadoTxt})${t.notas ? ` — ${t.notas}` : ""}`
        );
      }

      lineas.push("BEGIN:VEVENT");
      lineas.push(`UID:${escaparIcsTexto(oc.clave)}@sami.iglesiariodevida.org`);
      lineas.push(`DTSTAMP:${dtstamp}`);
      lineas.push(`DTSTART;TZID=America/Argentina/Cordoba:${dtStart}`);
      lineas.push(`DTEND;TZID=America/Argentina/Cordoba:${dtEnd}`);
      lineas.push(`SUMMARY:${escaparIcsTexto(resumen)}`);
      if (oc.lugar) {
        lineas.push(`LOCATION:${escaparIcsTexto(oc.lugar)}`);
      }
      if (descripcionPartes.length > 0) {
        lineas.push(
          `DESCRIPTION:${escaparIcsTexto(descripcionPartes.join("\n"))}`
        );
      }
      lineas.push("END:VEVENT");
    }

    // Agregar turnos de reuniones que no aparecieron en el calendario del usuario (ej. otro ministerio)
    const turnosSinEventoPorReunion = new Map<string, TurnoIcsInfo[]>();
    for (const t of todosTurnosIcs) {
      if (reunionesIncluidas.has(t.reunionAgendaId)) continue;
      const lista = turnosSinEventoPorReunion.get(t.reunionAgendaId) ?? [];
      lista.push(t);
      turnosSinEventoPorReunion.set(t.reunionAgendaId, lista);
    }

    for (const [reunionId, lista] of turnosSinEventoPorReunion.entries()) {
      const ref = lista[0]!;
      const ini = formatearCordobaPartes(ref.fechaHoraInicio);
      const dtStart = fechaIcsCordoba(ini.ymd, ini.hm, 0);
      const dtEnd = ref.fechaHoraFin
        ? (() => {
            const fin = formatearCordobaPartes(ref.fechaHoraFin);
            return fechaIcsCordoba(fin.ymd, fin.hm, 0);
          })()
        : fechaIcsCordoba(ini.ymd, ini.hm, 90);
      const tituloBase = ref.ministerioNombre
        ? `[${ref.ministerioNombre}] ${ref.reunionTitulo}`
        : ref.reunionTitulo;
      const resumen = `[Turno · ${lista.map((t) => t.rolTurno).join(" / ")}] ${tituloBase}`;
      const desc = [
        ref.descripcion,
        ...lista.map(
          (t) =>
            `Turno asignado: ${t.rolTurno} (${t.estado === "CONFIRMADO" ? "Confirmado" : "Pendiente de confirmación"})${t.notas ? ` — ${t.notas}` : ""}`
        )
      ]
        .filter(Boolean)
        .join("\n");

      lineas.push("BEGIN:VEVENT");
      lineas.push(`UID:turno-${escaparIcsTexto(reunionId)}@sami.iglesiariodevida.org`);
      lineas.push(`DTSTAMP:${dtstamp}`);
      lineas.push(`DTSTART;TZID=America/Argentina/Cordoba:${dtStart}`);
      lineas.push(`DTEND;TZID=America/Argentina/Cordoba:${dtEnd}`);
      lineas.push(`SUMMARY:${escaparIcsTexto(resumen)}`);
      if (ref.lugar) {
        lineas.push(`LOCATION:${escaparIcsTexto(ref.lugar)}`);
      }
      if (desc) {
        lineas.push(`DESCRIPTION:${escaparIcsTexto(desc)}`);
      }
      lineas.push("END:VEVENT");
    }

    lineas.push("END:VCALENDAR");
    return `${lineas.join("\r\n")}\r\n`;
  }
}
