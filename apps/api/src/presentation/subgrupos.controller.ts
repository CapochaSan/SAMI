import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarSubgrupoSchema,
  AsignarIntegrantesSubgrupoSchema,
  CrearEncuentroSubgrupoSchema,
  CrearSubgrupoSchema,
  EncuentroSubgrupoDto,
  EstadoPersonaDto,
  IntegranteSubgrupoDto,
  RolEnSubgrupoDto,
  RolSistema,
  SubgrupoDetalleDto,
  SubgrupoResumenDto
} from "@sami/contracts";
import { obtenerFechaHoyArgentina } from "@sami/domain";
import { randomUUID } from "node:crypto";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

function calcularEdadArgentina(fecha: Date | null): number | null {
  if (!fecha) return null;
  const hoy = obtenerFechaHoyArgentina();
  let edad = hoy.anio - fecha.getUTCFullYear();
  const mes = hoy.mes - (fecha.getUTCMonth() + 1);
  if (mes < 0 || (mes === 0 && hoy.dia < fecha.getUTCDate())) {
    edad -= 1;
  }
  return Math.max(0, edad);
}

function parsearFechaEncuentro(raw: string): Date {
  const limpio = raw.trim();
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(limpio);
  const sinZona = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(limpio);
  const d = new Date(
    soloFecha
      ? `${limpio}T12:00:00-03:00`
      : sinZona
        ? `${limpio}-03:00`
        : limpio
  );
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException("La fecha indicada no es válida.");
  }
  return d;
}

@ApiTags("Subgrupos y Escuela Bíblica")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, IglesiaActivaGuard)
@Controller("ministerios/:ministerioId/subgrupos")
export class SubgruposController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService
  ) {}

  private async resolverPermisosSubgrupo(
    usuario: AuthenticatedUser,
    ministerioId: string,
    subgrupoId?: string
  ): Promise<{
    esAdminOEncargadoMinisterio: boolean;
    esEncargadoClase: boolean;
    esMaestro: boolean;
    puedeVer: boolean;
    puedeGestionar: boolean;
    puedeRegistrarEncuentro: boolean;
  }> {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const esAdminGlobal =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;
    const esEncargadoMin = alcance.puedeGestionar(ministerioId);

    if (esAdminGlobal || esEncargadoMin) {
      return {
        esAdminOEncargadoMinisterio: true,
        esEncargadoClase: false,
        esMaestro: false,
        puedeVer: true,
        puedeGestionar: true,
        puedeRegistrarEncuentro: true
      };
    }

    let esEncargadoClase = false;
    let esMaestro = false;

    if (subgrupoId && usuario.personaId) {
      const roles = await this.prisma.asignacionSubgrupoRecord.findMany({
        where: {
          subgrupoId,
          personaId: usuario.personaId,
          activo: true
        },
        select: { rol: true }
      });
      esEncargadoClase = roles.some((r) => r.rol === "ENCARGADO_CLASE");
      esMaestro = roles.some((r) => r.rol === "MAESTRO");
    }

    const puedeVerMinisterio = alcance.puedeVer(ministerioId);
    const puedeGestionar = esEncargadoClase;
    const puedeRegistrarEncuentro = esEncargadoClase || esMaestro;

    return {
      esAdminOEncargadoMinisterio: false,
      esEncargadoClase,
      esMaestro,
      puedeVer: puedeVerMinisterio || esEncargadoClase || esMaestro,
      puedeGestionar,
      puedeRegistrarEncuentro
    };
  }

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar subgrupos activos del ministerio con conteos y último tema bíblico"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string
  ): Promise<{ total: number; items: SubgrupoResumenDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const esAdminGlobal =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;

    const subgrupos = await this.prisma.subgrupoMinisterioRecord.findMany({
      where: { iglesiaId, ministerioId, activo: true },
      include: {
        espacioComun: { select: { id: true, nombre: true } },
        asignaciones: {
          where: { activo: true },
          select: { personaId: true, rol: true }
        },
        encuentros: {
          orderBy: { fecha: "desc" },
          take: 1,
          select: { temaBiblico: true, fecha: true }
        }
      },
      orderBy: { nombre: "asc" }
    });

    const visibles = subgrupos.filter((sg) => {
      if (esAdminGlobal || alcance.puedeVer(ministerioId)) return true;
      if (!usuario.personaId) return false;
      return sg.asignaciones.some(
        (a) =>
          a.personaId === usuario.personaId &&
          (a.rol === "ENCARGADO_CLASE" || a.rol === "MAESTRO")
      );
    });

    const items: SubgrupoResumenDto[] = visibles.map((sg) => ({
      id: sg.id,
      ministerioId: sg.ministerioId,
      nombre: sg.nombre,
      descripcion: sg.descripcion,
      edadMinima: sg.edadMinima,
      edadMaxima: sg.edadMaxima,
      espacioComunId: sg.espacioComunId,
      espacioComunNombre: sg.espacioComun?.nombre ?? null,
      lugarLibre: sg.lugarLibre,
      umbralAusenciasConsecutivas: sg.umbralAusenciasConsecutivas ?? null,
      activo: sg.activo,
      totalEncargados: sg.asignaciones.filter((a) => a.rol === "ENCARGADO_CLASE")
        .length,
      totalMaestros: sg.asignaciones.filter((a) => a.rol === "MAESTRO").length,
      totalAlumnos: sg.asignaciones.filter((a) => a.rol === "ALUMNO").length,
      ultimoTemaBiblico: sg.encuentros[0]?.temaBiblico || null,
      ultimaFechaEncuentro: sg.encuentros[0]?.fecha.toISOString() ?? null
    }));

    return { total: items.length, items };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Crear un subgrupo/clase dentro del ministerio" })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Body() body: Record<string, unknown>
  ): Promise<SubgrupoResumenDto> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(usuario, ministerioId);
    if (!perm.esAdminOEncargadoMinisterio) {
      throw new ForbiddenException(
        "Solo el encargado del ministerio o un administrador puede crear subgrupos."
      );
    }

    const ministerio = await this.prisma.ministerioRecord.findUnique({
      where: { id: ministerioId },
      select: { id: true, nombre: true, admiteSubgrupos: true, activo: true }
    });
    if (!ministerio || !ministerio.activo) {
      throw new NotFoundException("No se encontró el ministerio indicado.");
    }
    if (!ministerio.admiteSubgrupos) {
      throw new BadRequestException(
        `El ministerio "${ministerio.nombre}" no tiene habilitada la opción "Admite subgrupos / Escuela Bíblica".`
      );
    }

    const datos = validarConZod(CrearSubgrupoSchema, body);
    const espacioComunId = datos.espacioComunId?.trim() || null;

    if (espacioComunId) {
      const espacio = await this.prisma.espacioComunRecord.findFirst({
        where: { id: espacioComunId, iglesiaId, activo: true }
      });
      if (!espacio) {
        throw new BadRequestException(
          "El espacio común seleccionado no existe o está inactivo."
        );
      }
      const ocupadoPorOtro =
        await this.prisma.subgrupoMinisterioRecord.findFirst({
          where: {
            iglesiaId,
            ministerioId,
            espacioComunId,
            activo: true
          },
          select: { nombre: true }
        });
      if (ocupadoPorOtro) {
        throw new BadRequestException(
          `El espacio "${espacio.nombre}" ya está asignado al subgrupo "${ocupadoPorOtro.nombre}" en este ministerio.`
        );
      }
    }

    const creado = await this.prisma.subgrupoMinisterioRecord.create({
      data: {
        id: randomUUID(),
        iglesiaId,
        ministerioId,
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? "",
        edadMinima: datos.edadMinima ?? null,
        edadMaxima: datos.edadMaxima ?? null,
        espacioComunId,
        lugarLibre: espacioComunId ? "" : (datos.lugarLibre ?? ""),
        umbralAusenciasConsecutivas: datos.umbralAusenciasConsecutivas ?? null,
        activo: true
      },
      include: {
        espacioComun: { select: { nombre: true } }
      }
    });

    return {
      id: creado.id,
      ministerioId: creado.ministerioId,
      nombre: creado.nombre,
      descripcion: creado.descripcion,
      edadMinima: creado.edadMinima,
      edadMaxima: creado.edadMaxima,
      espacioComunId: creado.espacioComunId,
      espacioComunNombre: creado.espacioComun?.nombre ?? null,
      lugarLibre: creado.lugarLibre,
      umbralAusenciasConsecutivas: creado.umbralAusenciasConsecutivas ?? null,
      activo: creado.activo,
      totalEncargados: 0,
      totalMaestros: 0,
      totalAlumnos: 0,
      ultimoTemaBiblico: null,
      ultimaFechaEncuentro: null
    };
  }

  @Get(":subgrupoId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Obtener detalle completo de un subgrupo con integrantes por rol"
  })
  public async obtenerDetalle(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string
  ): Promise<SubgrupoDetalleDto> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeVer) {
      throw new ForbiddenException(
        "No tenés permisos para consultar este subgrupo."
      );
    }

    const sg = await this.prisma.subgrupoMinisterioRecord.findFirst({
      where: { id: subgrupoId, iglesiaId, ministerioId, activo: true },
      include: {
        espacioComun: { select: { nombre: true } },
        asignaciones: {
          where: { activo: true },
          include: {
            persona: {
              select: {
                id: true,
                nombre: true,
                apellido: true,
                fechaNacimiento: true,
                estado: true,
                telefonoNormalizado: true,
                eliminado: true
              }
            }
          },
          orderBy: { fechaAlta: "asc" }
        },
        encuentros: {
          orderBy: { fecha: "desc" },
          take: 1,
          select: { temaBiblico: true, fecha: true }
        }
      }
    });

    if (!sg) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }

    const mapIntegrante = (
      a: (typeof sg.asignaciones)[number]
    ): IntegranteSubgrupoDto => ({
      id: a.id,
      personaId: a.persona.id,
      nombreCompleto: `${a.persona.nombre} ${a.persona.apellido}`.trim(),
      edad: calcularEdadArgentina(a.persona.fechaNacimiento),
      estado: a.persona.estado as EstadoPersonaDto,
      telefono: a.persona.telefonoNormalizado,
      rol: a.rol as RolEnSubgrupoDto,
      activo: a.activo,
      fechaAlta: a.fechaAlta.toISOString()
    });

    const activasValidas = sg.asignaciones.filter((a) => !a.persona.eliminado);
    const encargados = activasValidas
      .filter((a) => a.rol === "ENCARGADO_CLASE")
      .map(mapIntegrante);
    const maestros = activasValidas
      .filter((a) => a.rol === "MAESTRO")
      .map(mapIntegrante);
    const alumnos = activasValidas
      .filter((a) => a.rol === "ALUMNO")
      .map(mapIntegrante);

    return {
      id: sg.id,
      ministerioId: sg.ministerioId,
      nombre: sg.nombre,
      descripcion: sg.descripcion,
      edadMinima: sg.edadMinima,
      edadMaxima: sg.edadMaxima,
      espacioComunId: sg.espacioComunId,
      espacioComunNombre: sg.espacioComun?.nombre ?? null,
      lugarLibre: sg.lugarLibre,
      umbralAusenciasConsecutivas: sg.umbralAusenciasConsecutivas ?? null,
      activo: sg.activo,
      totalEncargados: encargados.length,
      totalMaestros: maestros.length,
      totalAlumnos: alumnos.length,
      ultimoTemaBiblico: sg.encuentros[0]?.temaBiblico || null,
      ultimaFechaEncuentro: sg.encuentros[0]?.fecha.toISOString() ?? null,
      encargados,
      maestros,
      alumnos,
      puedeGestionar: perm.puedeGestionar,
      puedeRegistrarEncuentro: perm.puedeRegistrarEncuentro
    };
  }

  @Patch(":subgrupoId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Actualizar datos de un subgrupo" })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string,
    @Body() body: Record<string, unknown>
  ): Promise<{ id: string; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeGestionar) {
      throw new ForbiddenException(
        "Solo el encargado del ministerio o de esta clase puede modificar el subgrupo."
      );
    }

    const actual = await this.prisma.subgrupoMinisterioRecord.findFirst({
      where: { id: subgrupoId, iglesiaId, ministerioId }
    });
    if (!actual) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }

    const datos = validarConZod(ActualizarSubgrupoSchema, body);
    const nextEspacio =
      datos.espacioComunId !== undefined
        ? datos.espacioComunId?.trim() || null
        : actual.espacioComunId;

    if (nextEspacio && nextEspacio !== actual.espacioComunId) {
      const espacio = await this.prisma.espacioComunRecord.findFirst({
        where: { id: nextEspacio, iglesiaId, activo: true }
      });
      if (!espacio) {
        throw new BadRequestException("El espacio común no existe.");
      }
      const ocupado = await this.prisma.subgrupoMinisterioRecord.findFirst({
        where: {
          iglesiaId,
          ministerioId,
          espacioComunId: nextEspacio,
          activo: true,
          id: { not: subgrupoId }
        },
        select: { nombre: true }
      });
      if (ocupado) {
        throw new BadRequestException(
          `El espacio "${espacio.nombre}" ya está asignado a "${ocupado.nombre}".`
        );
      }
    }

    await this.prisma.subgrupoMinisterioRecord.update({
      where: { id: subgrupoId },
      data: {
        nombre: datos.nombre ?? actual.nombre,
        descripcion: datos.descripcion ?? actual.descripcion,
        edadMinima:
          datos.edadMinima !== undefined ? datos.edadMinima : actual.edadMinima,
        edadMaxima:
          datos.edadMaxima !== undefined ? datos.edadMaxima : actual.edadMaxima,
        espacioComunId: nextEspacio,
        lugarLibre: nextEspacio
          ? ""
          : (datos.lugarLibre ?? actual.lugarLibre),
        umbralAusenciasConsecutivas:
          datos.umbralAusenciasConsecutivas !== undefined
            ? datos.umbralAusenciasConsecutivas
            : actual.umbralAusenciasConsecutivas,
        activo: datos.activo ?? actual.activo
      }
    });

    return { id: subgrupoId, mensaje: "Subgrupo actualizado correctamente." };
  }

  @Delete(":subgrupoId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Dar de baja lógica un subgrupo (activo = false)" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string
  ): Promise<{ mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeGestionar) {
      throw new ForbiddenException(
        "No tenés permisos para dar de baja este subgrupo."
      );
    }

    const res = await this.prisma.subgrupoMinisterioRecord.updateMany({
      where: { id: subgrupoId, iglesiaId, ministerioId },
      data: { activo: false }
    });
    if (res.count === 0) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }
    return { mensaje: "Subgrupo dado de baja correctamente." };
  }

  @Post(":subgrupoId/asignaciones")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Asignar uno o múltiples integrantes (ENCARGADO_CLASE, MAESTRO, ALUMNO)"
  })
  public async asignarIntegrantes(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string,
    @Body() body: Record<string, unknown>
  ): Promise<{ asignados: number; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeGestionar) {
      throw new ForbiddenException(
        "Solo el encargado del ministerio o de la clase puede asignar integrantes."
      );
    }

    const sg = await this.prisma.subgrupoMinisterioRecord.findFirst({
      where: { id: subgrupoId, iglesiaId, ministerioId, activo: true }
    });
    if (!sg) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }

    const datos = validarConZod(AsignarIntegrantesSubgrupoSchema, body);
    const ahora = new Date();

    await this.prisma.$transaction(async (tx) => {
      for (const item of datos.asignaciones) {
        await tx.asignacionSubgrupoRecord.upsert({
          where: {
            subgrupoId_personaId_rol: {
              subgrupoId,
              personaId: item.personaId,
              rol: item.rol
            }
          },
          create: {
            id: randomUUID(),
            subgrupoId,
            personaId: item.personaId,
            rol: item.rol,
            activo: true,
            suspendidaPorDisciplina: false,
            fechaAlta: ahora
          },
          update: {
            activo: true,
            suspendidaPorDisciplina: false,
            fechaBaja: null
          }
        });
      }
    });

    return {
      asignados: datos.asignaciones.length,
      mensaje: `Se asignaron ${datos.asignaciones.length} integrante(s) a "${sg.nombre}".`
    };
  }

  @Delete(":subgrupoId/asignaciones/:personaId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Dar de baja a una persona de este subgrupo" })
  public async quitarIntegrante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string,
    @Param("personaId") personaId: string
  ): Promise<{ mensaje: string }> {
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeGestionar) {
      throw new ForbiddenException(
        "Solo el encargado del ministerio o de la clase puede quitar integrantes."
      );
    }

    await this.prisma.asignacionSubgrupoRecord.updateMany({
      where: { subgrupoId, personaId, activo: true },
      data: { activo: false, fechaBaja: new Date() }
    });

    return { mensaje: "Integrante dado de baja del subgrupo." };
  }

  @Get(":subgrupoId/encuentros")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Listar historial de clases/encuentros del subgrupo con % de asistencia"
  })
  public async listarEncuentros(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string
  ): Promise<{ total: number; items: EncuentroSubgrupoDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeVer) {
      throw new ForbiddenException(
        "No tenés permisos para consultar los encuentros de este subgrupo."
      );
    }

    const sg = await this.prisma.subgrupoMinisterioRecord.findFirst({
      where: { id: subgrupoId, iglesiaId, ministerioId },
      select: { id: true }
    });
    if (!sg) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }

    const rows = await this.prisma.encuentroSubgrupoRecord.findMany({
      where: { subgrupoId },
      include: {
        asistencias: {
          include: {
            persona: { select: { id: true, nombre: true, apellido: true } }
          }
        }
      },
      orderBy: { fecha: "desc" },
      take: 100
    });

    const items: EncuentroSubgrupoDto[] = rows.map((e) => {
      const totalAsistencias = e.asistencias.length;
      const totalPresentes = e.asistencias.filter((a) => a.presente).length;
      const porcentajeAsistencia =
        totalAsistencias > 0
          ? Math.round((totalPresentes / totalAsistencias) * 100)
          : 0;
      return {
        id: e.id,
        subgrupoId: e.subgrupoId,
        fecha: e.fecha.toISOString(),
        temaBiblico: e.temaBiblico,
        notaGeneral: e.notaGeneral,
        creadoPorId: e.creadoPorId,
        creadoEn: e.creadoEn.toISOString(),
        totalPresentes,
        totalAsistencias,
        porcentajeAsistencia,
        asistencias: e.asistencias.map((a) => ({
          personaId: a.personaId,
          nombreCompleto: `${a.persona.nombre} ${a.persona.apellido}`.trim(),
          presente: a.presente
        }))
      };
    });

    return { total: items.length, items };
  }

  @Post(":subgrupoId/encuentros")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Registrar clase/encuentro de subgrupo con tema bíblico, nota operativa y asistencia"
  })
  public async registrarEncuentro(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string,
    @Param("subgrupoId") subgrupoId: string,
    @Body() body: Record<string, unknown>
  ): Promise<EncuentroSubgrupoDto> {
    const iglesiaId = usuario.iglesiaId!;
    const perm = await this.resolverPermisosSubgrupo(
      usuario,
      ministerioId,
      subgrupoId
    );
    if (!perm.puedeRegistrarEncuentro) {
      throw new ForbiddenException(
        "Solo el encargado del ministerio, encargado de clase o maestro puede registrar encuentros."
      );
    }

    const sg = await this.prisma.subgrupoMinisterioRecord.findFirst({
      where: { id: subgrupoId, iglesiaId, ministerioId, activo: true },
      select: { id: true }
    });
    if (!sg) {
      throw new NotFoundException("No se encontró el subgrupo solicitado.");
    }

    const datos = validarConZod(CrearEncuentroSubgrupoSchema, body);
    const fecha = parsearFechaEncuentro(datos.fecha);
    const encuentroId = randomUUID();

    const creado = await this.prisma.$transaction(async (tx) => {
      await tx.encuentroSubgrupoRecord.create({
        data: {
          id: encuentroId,
          subgrupoId,
          fecha,
          temaBiblico: datos.temaBiblico ?? "",
          notaGeneral: datos.notaGeneral ?? "",
          creadoPorId: usuario.userId
        }
      });

      if (datos.asistencias.length > 0) {
        await tx.asistenciaSubgrupoRecord.createMany({
          data: datos.asistencias.map((a) => ({
            id: randomUUID(),
            encuentroId,
            personaId: a.personaId,
            presente: a.presente
          })),
          skipDuplicates: true
        });
      }

      return tx.encuentroSubgrupoRecord.findUniqueOrThrow({
        where: { id: encuentroId },
        include: {
          asistencias: {
            include: {
              persona: { select: { id: true, nombre: true, apellido: true } }
            }
          }
        }
      });
    });

    const totalAsistencias = creado.asistencias.length;
    const totalPresentes = creado.asistencias.filter((a) => a.presente).length;

    return {
      id: creado.id,
      subgrupoId: creado.subgrupoId,
      fecha: creado.fecha.toISOString(),
      temaBiblico: creado.temaBiblico,
      notaGeneral: creado.notaGeneral,
      creadoPorId: creado.creadoPorId,
      creadoEn: creado.creadoEn.toISOString(),
      totalPresentes,
      totalAsistencias,
      porcentajeAsistencia:
        totalAsistencias > 0
          ? Math.round((totalPresentes / totalAsistencias) * 100)
          : 0,
      asistencias: creado.asistencias.map((a) => ({
        personaId: a.personaId,
        nombreCompleto: `${a.persona.nombre} ${a.persona.apellido}`.trim(),
        presente: a.presente
      }))
    };
  }
}
