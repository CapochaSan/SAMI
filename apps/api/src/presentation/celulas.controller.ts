import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarCelulaSchema,
  ActualizarRolIntegranteCelulaSchema,
  AgregarIntegrantesCelulaSchema,
  CelulaDetalleDto,
  CelulaResumenDto,
  CrearCelulaSchema,
  CrearSeguimientoCelulaSchema,
  EstadoPersonaDto,
  FrecuenciaCelulaDto,
  IntegranteCelulaDto,
  RolEnCelulaDto,
  RolSistema,
  SeguimientoCelulaDto,
  TipoSeguimientoCelulaDto
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface CelulaRow {
  id: string;
  iglesia_id: string;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  ministerio_color: string | null;
  nombre: string;
  descripcion: string;
  dia_semana: number | null;
  horario: string | null;
  frecuencia: FrecuenciaCelulaDto;
  lugar: string;
  color_acento: string;
  activa: boolean;
}

interface IntegranteCelulaRow {
  celula_id: string;
  persona_id: string;
  rol_en_celula: RolEnCelulaDto;
  fecha_ingreso: Date;
  nombre: string;
  apellido: string;
  telefono_normalizado: string | null;
  estado: EstadoPersonaDto;
  fecha_nacimiento: Date | null;
}

interface SeguimientoCelulaRow {
  id: string;
  celula_id: string;
  persona_id: string | null;
  persona_nombre: string | null;
  autor_usuario_id: string;
  autor_email: string;
  tipo: TipoSeguimientoCelulaDto;
  fecha: Date;
  nota: string;
  creado_en: Date;
}

interface ConteoSegRow {
  celula_id: string;
  total: bigint | number;
}

function calcularEdad(fecha: Date | null): number | null {
  if (!fecha) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - fecha.getFullYear();
  const mes = hoy.getMonth() - fecha.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < fecha.getDate())) {
    edad -= 1;
  }
  return Math.max(0, edad);
}

@ApiTags("Células y Grupos Pequeños")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("celulas")
export class CelulasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  private async hidratarDetalle(
    iglesiaId: string,
    celulaId: string
  ): Promise<CelulaDetalleDto | null> {
    const celulaRows = await this.prisma.$queryRaw<CelulaRow[]>`
      SELECT
        c.id,
        c.iglesia_id,
        c.ministerio_id,
        m.nombre AS ministerio_nombre,
        m.color_acento AS ministerio_color,
        c.nombre,
        c.descripcion,
        c.dia_semana,
        c.horario,
        c.frecuencia,
        c.lugar,
        c.color_acento,
        c.activa
      FROM celulas c
      LEFT JOIN ministerios m ON m.id = c.ministerio_id
      WHERE c.id = ${celulaId}
        AND c.iglesia_id = ${iglesiaId}
        AND c.activa = true
      LIMIT 1
    `;

    const c = celulaRows[0];
    if (!c) return null;

    const [intRows, segRows] = await Promise.all([
      this.prisma.$queryRaw<IntegranteCelulaRow[]>`
        SELECT
          ic.celula_id,
          ic.persona_id,
          ic.rol_en_celula,
          ic.fecha_ingreso,
          p.nombre,
          p.apellido,
          p.telefono_normalizado,
          p.estado,
          p.fecha_nacimiento
        FROM integrantes_celula ic
        INNER JOIN personas p ON p.id = ic.persona_id
        WHERE ic.celula_id = ${celulaId}
          AND ic.activo = true
          AND p.eliminado = false
        ORDER BY p.nombre ASC, p.apellido ASC
      `,
      this.prisma.$queryRaw<SeguimientoCelulaRow[]>`
        SELECT
          s.id,
          s.celula_id,
          s.persona_id,
          CASE WHEN p.id IS NOT NULL THEN p.nombre || ' ' || p.apellido ELSE NULL END AS persona_nombre,
          s.autor_usuario_id,
          s.autor_email,
          s.tipo,
          s.fecha,
          s.nota,
          s.creado_en
        FROM seguimientos_celula s
        LEFT JOIN personas p ON p.id = s.persona_id
        WHERE s.celula_id = ${celulaId}
        ORDER BY s.fecha DESC, s.creado_en DESC
        LIMIT 100
      `
    ]);

    const encargadosDetalle: IntegranteCelulaDto[] = [];
    const asistentesDetalle: IntegranteCelulaDto[] = [];

    for (const r of intRows) {
      const dto: IntegranteCelulaDto = {
        personaId: r.persona_id,
        nombreCompleto: `${r.nombre} ${r.apellido}`,
        telefono: r.telefono_normalizado,
        estado: r.estado,
        edad: calcularEdad(r.fecha_nacimiento),
        rolEnCelula: r.rol_en_celula,
        fechaIngreso: r.fecha_ingreso.toISOString()
      };
      if (r.rol_en_celula === "ENCARGADO") {
        encargadosDetalle.push(dto);
      } else {
        asistentesDetalle.push(dto);
      }
    }

    const seguimientos: SeguimientoCelulaDto[] = segRows.map((s) => ({
      id: s.id,
      celulaId: s.celula_id,
      personaId: s.persona_id,
      personaNombre: s.persona_nombre,
      autorUsuarioId: s.autor_usuario_id,
      autorEmail: s.autor_email,
      tipo: s.tipo,
      fecha: s.fecha.toISOString(),
      nota: s.nota,
      creadoEn: s.creado_en.toISOString()
    }));

    return {
      id: c.id,
      nombre: c.nombre,
      descripcion: c.descripcion,
      ministerioId: c.ministerio_id,
      ministerioNombre: c.ministerio_nombre,
      ministerioColor: c.ministerio_color,
      diaSemana: c.dia_semana,
      horario: c.horario,
      frecuencia: c.frecuencia,
      lugar: c.lugar,
      colorAcento: c.color_acento || "#005A70",
      activa: c.activa,
      encargados: encargadosDetalle.map((e) => ({
        personaId: e.personaId,
        nombreCompleto: e.nombreCompleto
      })),
      totalEncargados: encargadosDetalle.length,
      totalAsistentes: asistentesDetalle.length,
      totalSeguimientos: seguimientos.length,
      encargadosDetalle,
      asistentesDetalle,
      seguimientos
    };
  }

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Listar células y grupos pequeños activos de la congregación"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: CelulaResumenDto[] }> {
    const iglesiaId = usuario.iglesiaId!;

    const [celulaRows, intRows, segCountRows] = await Promise.all([
      this.prisma.$queryRaw<CelulaRow[]>`
        SELECT
          c.id,
          c.iglesia_id,
          c.ministerio_id,
          m.nombre AS ministerio_nombre,
          m.color_acento AS ministerio_color,
          c.nombre,
          c.descripcion,
          c.dia_semana,
          c.horario,
          c.frecuencia,
          c.lugar,
          c.color_acento,
          c.activa
        FROM celulas c
        LEFT JOIN ministerios m ON m.id = c.ministerio_id
        WHERE c.iglesia_id = ${iglesiaId}
          AND c.activa = true
        ORDER BY c.nombre ASC
      `,
      this.prisma.$queryRaw<IntegranteCelulaRow[]>`
        SELECT
          ic.celula_id,
          ic.persona_id,
          ic.rol_en_celula,
          ic.fecha_ingreso,
          p.nombre,
          p.apellido,
          p.telefono_normalizado,
          p.estado,
          p.fecha_nacimiento
        FROM integrantes_celula ic
        INNER JOIN celulas c ON c.id = ic.celula_id
        INNER JOIN personas p ON p.id = ic.persona_id
        WHERE c.iglesia_id = ${iglesiaId}
          AND c.activa = true
          AND ic.activo = true
          AND p.eliminado = false
        ORDER BY p.nombre ASC
      `,
      this.prisma.$queryRaw<ConteoSegRow[]>`
        SELECT s.celula_id, COUNT(*)::int AS total
        FROM seguimientos_celula s
        INNER JOIN celulas c ON c.id = s.celula_id
        WHERE c.iglesia_id = ${iglesiaId} AND c.activa = true
        GROUP BY s.celula_id
      `
    ]);

    const encPorCelula = new Map<
      string,
      Array<{ personaId: string; nombreCompleto: string }>
    >();
    const asistCountPorCelula = new Map<string, number>();

    for (const r of intRows) {
      if (r.rol_en_celula === "ENCARGADO") {
        const lista = encPorCelula.get(r.celula_id) ?? [];
        lista.push({
          personaId: r.persona_id,
          nombreCompleto: `${r.nombre} ${r.apellido}`
        });
        encPorCelula.set(r.celula_id, lista);
      } else {
        asistCountPorCelula.set(
          r.celula_id,
          (asistCountPorCelula.get(r.celula_id) ?? 0) + 1
        );
      }
    }

    const segCountPorCelula = new Map<string, number>();
    for (const sc of segCountRows) {
      segCountPorCelula.set(sc.celula_id, Number(sc.total));
    }

    let items: CelulaResumenDto[] = celulaRows.map((c) => {
      const encargados = encPorCelula.get(c.id) ?? [];
      return {
        id: c.id,
        nombre: c.nombre,
        descripcion: c.descripcion,
        ministerioId: c.ministerio_id,
        ministerioNombre: c.ministerio_nombre,
        ministerioColor: c.ministerio_color,
        diaSemana: c.dia_semana,
        horario: c.horario,
        frecuencia: c.frecuencia,
        lugar: c.lugar,
        colorAcento: c.color_acento || "#005A70",
        activa: c.activa,
        encargados,
        totalEncargados: encargados.length,
        totalAsistentes: asistCountPorCelula.get(c.id) ?? 0,
        totalSeguimientos: segCountPorCelula.get(c.id) ?? 0
      };
    });

    const minFiltro = ministerioId?.trim();
    if (minFiltro === "SIN_MINISTERIO") {
      items = items.filter((c) => c.ministerioId === null);
    } else if (minFiltro) {
      items = items.filter((c) => c.ministerioId === minFiltro);
    }

    return {
      total: items.length,
      items
    };
  }

  @Get(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Obtener detalle completo de una célula" })
  public async obtenerDetalle(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<CelulaDetalleDto> {
    const detalle = await this.hidratarDetalle(usuario.iglesiaId!, id);
    if (!detalle) {
      throw new NotFoundException("No se encontró la célula solicitada.");
    }
    return detalle;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Crear una nueva célula o grupo pequeño" })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearCelulaSchema, body);
    const id = randomUUID();
    const ahora = new Date();
    const iglesiaId = usuario.iglesiaId!;

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO celulas (
          id, iglesia_id, ministerio_id, nombre, descripcion,
          dia_semana, horario, frecuencia, lugar, color_acento,
          activa, creado_en, actualizado_en
        ) VALUES (
          ${id},
          ${iglesiaId},
          ${dto.ministerioId ?? null},
          ${dto.nombre},
          ${dto.descripcion ?? ""},
          ${dto.diaSemana ?? null},
          ${dto.horario ?? null},
          ${dto.frecuencia}::"FrecuenciaCelulaDb",
          ${dto.lugar ?? ""},
          ${dto.colorAcento ?? "#005A70"},
          true,
          ${ahora},
          ${ahora}
        )
      `;

      const rolesPorPersona = new Map<string, RolEnCelulaDto>();
      for (const pId of dto.asistentesIds) {
        rolesPorPersona.set(pId, "ASISTENTE");
      }
      for (const pId of dto.encargadosIds) {
        rolesPorPersona.set(pId, "ENCARGADO");
      }

      for (const [personaId, rol] of rolesPorPersona.entries()) {
        await tx.$executeRaw`
          INSERT INTO integrantes_celula (
            id, celula_id, persona_id, rol_en_celula, activo, fecha_ingreso
          ) VALUES (
            ${randomUUID()},
            ${id},
            ${personaId},
            ${rol}::"RolEnCelulaDb",
            true,
            ${ahora}
          )
          ON CONFLICT (celula_id, persona_id) DO UPDATE
          SET rol_en_celula = EXCLUDED.rol_en_celula, activo = true
        `;
      }
    });

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: `¡Célula "${dto.nombre}" creada correctamente!`
    };
  }

  @Patch(":id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Actualizar datos, día, horario, período o ministerio de una célula"
  })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    const ahora = new Date();
    await this.prisma.$executeRaw`
      UPDATE celulas
      SET
        nombre = ${dto.nombre ?? actual.nombre},
        descripcion = ${dto.descripcion ?? actual.descripcion},
        ministerio_id = ${dto.ministerioId !== undefined ? dto.ministerioId : actual.ministerioId},
        dia_semana = ${dto.diaSemana !== undefined ? dto.diaSemana : actual.diaSemana},
        horario = ${dto.horario !== undefined ? dto.horario : actual.horario},
        frecuencia = ${dto.frecuencia ?? actual.frecuencia}::"FrecuenciaCelulaDb",
        lugar = ${dto.lugar ?? actual.lugar},
        color_acento = ${dto.colorAcento ?? actual.colorAcento},
        actualizado_en = ${ahora}
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: "Datos de la célula actualizados correctamente."
    };
  }

  @Post(":id/integrantes")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Sumar encargados o asistentes en lote a una célula"
  })
  public async agregarIntegrantes(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(AgregarIntegrantesCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.integrantes) {
        await tx.$executeRaw`
          INSERT INTO integrantes_celula (
            id, celula_id, persona_id, rol_en_celula, activo, fecha_ingreso
          ) VALUES (
            ${randomUUID()},
            ${id},
            ${item.personaId},
            ${item.rolEnCelula}::"RolEnCelulaDb",
            true,
            ${ahora}
          )
          ON CONFLICT (celula_id, persona_id) DO UPDATE
          SET rol_en_celula = EXCLUDED.rol_en_celula, activo = true
        `;
      }
    });

    const celula = await this.hidratarDetalle(iglesiaId, id);
    const cant = dto.integrantes.length;
    return {
      celula,
      mensaje:
        cant === 1
          ? "Se sumó 1 persona a la célula."
          : `Se sumaron ${cant} personas a la célula.`
    };
  }

  @Patch(":id/integrantes/:personaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Cambiar rol de un integrante entre Encargado y Asistente"
  })
  public async actualizarRolIntegrante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("personaId") personaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarRolIntegranteCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    await this.prisma.$executeRaw`
      UPDATE integrantes_celula
      SET rol_en_celula = ${dto.rolEnCelula}::"RolEnCelulaDb"
      WHERE celula_id = ${id} AND persona_id = ${personaId} AND activo = true
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: "Rol actualizado en la célula."
    };
  }

  @Delete(":id/integrantes/:personaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Quitar un integrante de la célula" })
  public async quitarIntegrante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("personaId") personaId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    await this.prisma.$executeRaw`
      DELETE FROM integrantes_celula
      WHERE celula_id = ${id} AND persona_id = ${personaId}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: "Persona retirada de la célula."
    };
  }

  @Post(":id/seguimientos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Registrar una nota de juntada, oración o seguimiento personal dentro de la célula"
  })
  public async crearSeguimiento(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearSeguimientoCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    let fechaRegistro = new Date();
    if (dto.fecha) {
      const limpia = dto.fecha.trim();
      const sinZona = /^\d{4}-\d{2}-\d{2}$/.test(limpia);
      const parsed = new Date(sinZona ? `${limpia}T12:00:00-03:00` : limpia);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException("La fecha ingresada no es válida.");
      }
      fechaRegistro = parsed;
    }

    const segId = randomUUID();
    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO seguimientos_celula (
        id, celula_id, persona_id, autor_usuario_id, autor_email,
        tipo, fecha, nota, creado_en
      ) VALUES (
        ${segId},
        ${id},
        ${dto.personaId ?? null},
        ${usuario.userId},
        ${usuario.email},
        ${dto.tipo}::"TipoSeguimientoCelulaDb",
        ${fechaRegistro},
        ${dto.nota},
        ${ahora}
      )
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: "Seguimiento registrado en la célula."
    };
  }

  @Delete(":id/seguimientos/:seguimientoId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una nota de seguimiento de la célula" })
  public async eliminarSeguimiento(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("seguimientoId") seguimientoId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    await this.prisma.$executeRaw`
      DELETE FROM seguimientos_celula
      WHERE id = ${seguimientoId} AND celula_id = ${id}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id);
    return {
      celula,
      mensaje: "Nota eliminada."
    };
  }

  @Delete(":id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una célula" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }

    await this.prisma.$executeRaw`
      DELETE FROM celulas
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    return {
      eliminada: true,
      id,
      mensaje: `Célula "${actual.nombre}" eliminada.`
    };
  }
}
