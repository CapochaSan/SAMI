import { randomUUID } from "node:crypto";
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PushNotificationService } from "../infrastructure/notifications/push-notification.service";
import {
  ActualizarAsignacionTareaSchema,
  ActualizarTipoTareaMinisterioSchema,
  AsignacionTareaMinisterioDto,
  CrearAsignacionTareaSchema,
  CrearTipoTareaMinisterioSchema,
  EstadoAsignacionTareaDto,
  RolSistema,
  TipoTareaMinisterioDto
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface TipoTareaRow {
  id: string;
  ministerio_id: string;
  nombre: string;
  descripcion: string;
  color: string;
  icono: string;
  activo: boolean;
  total_asignaciones: bigint | number;
}

interface AsignacionRow {
  id: string;
  ministerio_id: string;
  ministerio_nombre: string;
  tipo_tarea_id: string;
  tipo_tarea_nombre: string;
  tipo_tarea_color: string;
  tipo_tarea_icono: string;
  persona_id: string;
  persona_nombre: string;
  fecha: Date;
  hora_inicio: string | null;
  titulo_evento: string;
  notas: string;
  estado: EstadoAsignacionTareaDto;
  creado_en: Date;
}

function parsearFechaSoloDia(valor: string): Date {
  const limpio = valor.trim().slice(0, 10);
  const [y, m, d] = limpio.split("-").map(Number);
  if (y && m && d) {
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? new Date() : f;
}

function formatearIsoDia(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

@ApiTags("Tareas de Ministerio")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("ministerios/:ministerioId/tareas")
export class TareasMinisterioController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService
  ) {}

  @Get("tipos")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Listar tipos de tarea configurados para un ministerio" })
  public async listarTipos(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string
  ): Promise<{ items: TipoTareaMinisterioDto[]; puedeGestionar: boolean }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeVer(ministerioId)) {
      throw new ForbiddenException(
        "No tenés acceso a las tareas de este ministerio."
      );
    }

    const rows = await this.prisma.$queryRaw<TipoTareaRow[]>`
      SELECT
        t.id,
        t.ministerio_id,
        t.nombre,
        t.descripcion,
        t.color,
        t.icono,
        t.activo,
        COUNT(a.id) AS total_asignaciones
      FROM tipos_tarea_ministerio t
      LEFT JOIN asignaciones_tarea_ministerio a ON a.tipo_tarea_id = t.id
      WHERE t.iglesia_id = ${iglesiaId}
        AND t.ministerio_id = ${ministerioId}
        AND t.activo = true
      GROUP BY t.id
      ORDER BY t.nombre ASC
    `;

    return {
      puedeGestionar: alcance.puedeGestionar(ministerioId),
      items: rows.map((r) => ({
        id: r.id,
        ministerioId: r.ministerio_id,
        nombre: r.nombre,
        descripcion: r.descripcion,
        color: r.color,
        icono: r.icono,
        activo: r.activo,
        totalAsignaciones: Number(r.total_asignaciones ?? 0)
      }))
    };
  }

  @Post("tipos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Crear un tipo de tarea para el equipo del ministerio" })
  public async crearTipo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearTipoTareaMinisterioSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio para crear tareas."
      );
    }

    const id = randomUUID();
    await this.prisma.$executeRaw`
      INSERT INTO tipos_tarea_ministerio (
        id, iglesia_id, ministerio_id, nombre, descripcion, color, icono, activo, creado_en, actualizado_en
      ) VALUES (
        ${id},
        ${iglesiaId},
        ${ministerioId},
        ${dto.nombre},
        ${dto.descripcion},
        ${dto.color},
        ${dto.icono},
        true,
        NOW(),
        NOW()
      )
    `;

    return {
      item: {
        id,
        ministerioId,
        nombre: dto.nombre,
        descripcion: dto.descripcion,
        color: dto.color,
        icono: dto.icono,
        activo: true,
        totalAsignaciones: 0
      },
      mensaje: `Tarea "${dto.nombre}" creada correctamente.`
    };
  }

  @Patch("tipos/:tipoId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Actualizar un tipo de tarea de ministerio" })
  public async actualizarTipo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("tipoId") tipoId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarTipoTareaMinisterioSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio."
      );
    }

    const actuales = await this.prisma.$queryRaw<
      Array<{
        id: string;
        nombre: string;
        descripcion: string;
        color: string;
        icono: string;
      }>
    >`
      SELECT id, nombre, descripcion, color, icono
      FROM tipos_tarea_ministerio
      WHERE id = ${tipoId} AND ministerio_id = ${ministerioId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = actuales[0];
    if (!actual) {
      throw new NotFoundException("No encontramos el tipo de tarea.");
    }

    await this.prisma.$executeRaw`
      UPDATE tipos_tarea_ministerio
      SET
        nombre = ${dto.nombre ?? actual.nombre},
        descripcion = ${dto.descripcion ?? actual.descripcion},
        color = ${dto.color ?? actual.color},
        icono = ${dto.icono ?? actual.icono},
        actualizado_en = NOW()
      WHERE id = ${tipoId} AND iglesia_id = ${iglesiaId}
    `;

    return { id: tipoId, mensaje: "Tipo de tarea actualizado correctamente." };
  }

  @Delete("tipos/:tipoId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Desactivar / eliminar un tipo de tarea de ministerio" })
  public async eliminarTipo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("tipoId") tipoId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio."
      );
    }

    await this.prisma.$executeRaw`
      UPDATE tipos_tarea_ministerio
      SET activo = false, actualizado_en = NOW()
      WHERE id = ${tipoId} AND ministerio_id = ${ministerioId} AND iglesia_id = ${iglesiaId}
    `;

    return { eliminado: true, mensaje: "Tipo de tarea eliminado." };
  }

  @Get("asignaciones")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar asignaciones de tareas del ministerio (con filtro opcional por rango, persona y tipo)"
  })
  public async listarAsignaciones(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("personaId") personaId?: string,
    @Query("tipoTareaId") tipoTareaId?: string
  ): Promise<{
    items: AsignacionTareaMinisterioDto[];
    puedeGestionar: boolean;
  }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeVer(ministerioId)) {
      throw new ForbiddenException(
        "No tenés acceso a las tareas de este ministerio."
      );
    }

    const desdeDate = desde?.trim() ? parsearFechaSoloDia(desde) : null;
    const hastaDate = hasta?.trim() ? parsearFechaSoloDia(hasta) : null;
    const personaFiltro = personaId?.trim() || null;
    const tipoFiltro = tipoTareaId?.trim() || null;

    const rows = await this.prisma.$queryRaw<AsignacionRow[]>`
      SELECT
        a.id,
        a.ministerio_id,
        m.nombre AS ministerio_nombre,
        a.tipo_tarea_id,
        t.nombre AS tipo_tarea_nombre,
        t.color AS tipo_tarea_color,
        t.icono AS tipo_tarea_icono,
        a.persona_id,
        p.nombre || ' ' || p.apellido AS persona_nombre,
        a.fecha,
        a.hora_inicio,
        a.titulo_evento,
        a.notas,
        a.estado,
        a.creado_en
      FROM asignaciones_tarea_ministerio a
      INNER JOIN tipos_tarea_ministerio t ON t.id = a.tipo_tarea_id
      INNER JOIN personas p ON p.id = a.persona_id
      INNER JOIN ministerios m ON m.id = a.ministerio_id
      WHERE a.iglesia_id = ${iglesiaId}
        AND a.ministerio_id = ${ministerioId}
        AND (${desdeDate}::date IS NULL OR a.fecha >= ${desdeDate}::date)
        AND (${hastaDate}::date IS NULL OR a.fecha <= ${hastaDate}::date)
        AND (${personaFiltro}::text IS NULL OR a.persona_id = ${personaFiltro})
        AND (${tipoFiltro}::text IS NULL OR a.tipo_tarea_id = ${tipoFiltro})
      ORDER BY a.fecha ASC, COALESCE(a.hora_inicio, '23:59') ASC, t.nombre ASC
      LIMIT 500
    `;

    return {
      puedeGestionar: alcance.puedeGestionar(ministerioId),
      items: rows.map((r) => ({
        id: r.id,
        ministerioId: r.ministerio_id,
        ministerioNombre: r.ministerio_nombre,
        tipoTareaId: r.tipo_tarea_id,
        tipoTareaNombre: r.tipo_tarea_nombre,
        tipoTareaColor: r.tipo_tarea_color,
        tipoTareaIcono: r.tipo_tarea_icono,
        personaId: r.persona_id,
        personaNombre: r.persona_nombre,
        fecha: formatearIsoDia(r.fecha),
        horaInicio: r.hora_inicio,
        tituloEvento: r.titulo_evento,
        notas: r.notas,
        estado: r.estado,
        creadoEn: r.creado_en.toISOString()
      }))
    };
  }

  @Post("asignaciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Asignar una tarea de equipo a una o más personas en una fecha"
  })
  public async crearAsignacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearAsignacionTareaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio para asignar tareas."
      );
    }

    const tipoRows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM tipos_tarea_ministerio
      WHERE id = ${dto.tipoTareaId} AND ministerio_id = ${ministerioId} AND iglesia_id = ${iglesiaId} AND activo = true
      LIMIT 1
    `;
    if (!tipoRows[0]) {
      throw new NotFoundException(
        "El tipo de tarea seleccionado no existe en este ministerio."
      );
    }

    const fecha = parsearFechaSoloDia(dto.fecha);
    const idsUnicos = [...new Set(dto.personaIds)];
    const creados: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const personaId of idsUnicos) {
        const id = randomUUID();
        await tx.$executeRaw`
          INSERT INTO asignaciones_tarea_ministerio (
            id, iglesia_id, ministerio_id, tipo_tarea_id, persona_id,
            fecha, hora_inicio, titulo_evento, notas, estado,
            creado_por_id, creado_en, actualizado_en
          ) VALUES (
            ${id},
            ${iglesiaId},
            ${ministerioId},
            ${dto.tipoTareaId},
            ${personaId},
            ${fecha}::date,
            ${dto.horaInicio ?? null},
            ${dto.tituloEvento},
            ${dto.notas},
            ${dto.estado}::"EstadoAsignacionTareaDb",
            ${usuario.userId},
            NOW(),
            NOW()
          )
        `;
        creados.push(id);
      }
    });

    if (this.pushService && dto.personaIds.length > 0) {
      void Promise.all(
        dto.personaIds.map((pid) =>
          this.pushService!.enviarAPersona(pid, {
            title: "Nueva tarea de ministerio",
            body: `Tenés una nueva asignación operativa para el ${dto.fecha}.`,
            url: `/ministerios/${ministerioId}`,
            categoria: "tareasAsignadas"
          }).catch(() => undefined)
        )
      );
    }

    return {
      ids: creados,
      mensaje:
        creados.length === 1
          ? "Tarea asignada correctamente."
          : `Se asignó la tarea a ${creados.length} personas correctamente.`
    };
  }

  @Patch("asignaciones/:asigId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Actualizar una asignación de tarea (fecha, persona, estado, notas)" })
  public async actualizarAsignacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("asigId") asigId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarAsignacionTareaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio."
      );
    }

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        tipo_tarea_id: string;
        persona_id: string;
        fecha: Date;
        hora_inicio: string | null;
        titulo_evento: string;
        notas: string;
        estado: EstadoAsignacionTareaDto;
      }>
    >`
      SELECT id, tipo_tarea_id, persona_id, fecha, hora_inicio, titulo_evento, notas, estado
      FROM asignaciones_tarea_ministerio
      WHERE id = ${asigId} AND ministerio_id = ${ministerioId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No encontramos la asignación de tarea.");
    }

    const nuevaFecha = dto.fecha
      ? parsearFechaSoloDia(dto.fecha)
      : actual.fecha;

    await this.prisma.$executeRaw`
      UPDATE asignaciones_tarea_ministerio
      SET
        tipo_tarea_id = ${dto.tipoTareaId ?? actual.tipo_tarea_id},
        persona_id = ${dto.personaId ?? actual.persona_id},
        fecha = ${nuevaFecha}::date,
        hora_inicio = ${dto.horaInicio !== undefined ? dto.horaInicio : actual.hora_inicio},
        titulo_evento = ${dto.tituloEvento ?? actual.titulo_evento},
        notas = ${dto.notas ?? actual.notas},
        estado = ${dto.estado ?? actual.estado}::"EstadoAsignacionTareaDb",
        actualizado_en = NOW()
      WHERE id = ${asigId} AND iglesia_id = ${iglesiaId}
    `;

    return { id: asigId, mensaje: "Asignación actualizada correctamente." };
  }

  @Delete("asignaciones/:asigId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una asignación de tarea" })
  public async eliminarAsignacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("asigId") asigId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión en este ministerio."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM asignaciones_tarea_ministerio
      WHERE id = ${asigId} AND ministerio_id = ${ministerioId} AND iglesia_id = ${iglesiaId}
    `;

    return { eliminada: true, mensaje: "Asignación eliminada." };
  }
}
