import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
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
  ActualizarFamiliaSchema,
  ActualizarRolIntegranteFamiliaSchema,
  AgregarIntegrantesFamiliaSchema,
  CrearFamiliaDirectaSchema,
  EstadoPersonaDto,
  RolFamiliarDto,
  RolSistema
} from "@sami/contracts";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface FamiliaIntegranteQueryRow {
  grupo_id: string;
  apellido_familia: string;
  notas: string | null;
  creado_en: Date;
  persona_id: string | null;
  rol_familiar: RolFamiliarDto | null;
  nombre: string | null;
  apellido: string | null;
  telefono_normalizado: string | null;
  estado: EstadoPersonaDto | null;
  fecha_nacimiento: Date | null;
  eliminado: boolean | null;
}

export interface FamiliaRespuestaItem {
  id: string;
  apellidoFamilia: string;
  notas: string | null;
  creadoEn: string;
  integrantes: Array<{
    personaId: string;
    nombreCompleto: string;
    rolFamiliar: RolFamiliarDto;
    estado: EstadoPersonaDto;
    edad: number | null;
    telefono: string;
  }>;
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

@ApiTags("Familias (Gestión y Consulta Pastoral)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("familias")
export class FamiliasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  private async hidratarFamiliaPorId(
    grupoId: string
  ): Promise<FamiliaRespuestaItem | null> {
    const rows = await this.prisma.$queryRaw<FamiliaIntegranteQueryRow[]>`
      SELECT
        gf.id AS grupo_id,
        gf.apellido_familia,
        gf.notas,
        gf.creado_en,
        ifam.persona_id,
        ifam.rol_familiar,
        p.nombre,
        p.apellido,
        p.telefono_normalizado,
        p.estado,
        p.fecha_nacimiento,
        p.eliminado
      FROM grupos_familiares gf
      LEFT JOIN integrantes_familia ifam ON ifam.grupo_familiar_id = gf.id
      LEFT JOIN personas p ON p.id = ifam.persona_id
      WHERE gf.id = ${grupoId}
      ORDER BY p.nombre ASC, p.apellido ASC
    `;

    if (rows.length === 0) return null;

    const first = rows[0]!;
    const familia: FamiliaRespuestaItem = {
      id: first.grupo_id,
      apellidoFamilia: first.apellido_familia,
      notas: first.notas,
      creadoEn: first.creado_en.toISOString(),
      integrantes: []
    };

    for (const r of rows) {
      if (
        r.persona_id &&
        r.rol_familiar &&
        r.nombre &&
        r.apellido &&
        r.estado &&
        !r.eliminado
      ) {
        familia.integrantes.push({
          personaId: r.persona_id,
          nombreCompleto: `${r.nombre} ${r.apellido}`,
          rolFamiliar: r.rol_familiar,
          estado: r.estado,
          edad: calcularEdad(r.fecha_nacimiento),
          telefono: r.telefono_normalizado ?? ""
        });
      }
    }

    return familia;
  }

  @Get()
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Consultar y buscar grupos familiares de la congregación"
  })
  public async listar(@Query("q") q?: string) {
    if (typeof this.prisma?.$queryRaw !== "function") {
      return { total: 0, items: [] };
    }

    const rows = await this.prisma.$queryRaw<FamiliaIntegranteQueryRow[]>`
      SELECT
        gf.id AS grupo_id,
        gf.apellido_familia,
        gf.notas,
        gf.creado_en,
        ifam.persona_id,
        ifam.rol_familiar,
        p.nombre,
        p.apellido,
        p.telefono_normalizado,
        p.estado,
        p.fecha_nacimiento,
        p.eliminado
      FROM grupos_familiares gf
      LEFT JOIN integrantes_familia ifam ON ifam.grupo_familiar_id = gf.id
      LEFT JOIN personas p ON p.id = ifam.persona_id
      ORDER BY gf.apellido_familia ASC, p.nombre ASC
    `;

    const mapa = new Map<string, FamiliaRespuestaItem>();

    for (const r of rows) {
      let grupo = mapa.get(r.grupo_id);
      if (!grupo) {
        grupo = {
          id: r.grupo_id,
          apellidoFamilia: r.apellido_familia,
          notas: r.notas,
          creadoEn: r.creado_en.toISOString(),
          integrantes: []
        };
        mapa.set(r.grupo_id, grupo);
      }

      if (
        r.persona_id &&
        r.rol_familiar &&
        r.nombre &&
        r.apellido &&
        r.estado &&
        !r.eliminado
      ) {
        grupo.integrantes.push({
          personaId: r.persona_id,
          nombreCompleto: `${r.nombre} ${r.apellido}`,
          rolFamiliar: r.rol_familiar,
          estado: r.estado,
          edad: calcularEdad(r.fecha_nacimiento),
          telefono: r.telefono_normalizado ?? ""
        });
      }
    }

    let items = Array.from(mapa.values());
    const termino = q?.trim().toLowerCase();
    if (termino) {
      const norm = (s: string) =>
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
      const qNorm = norm(termino);
      items = items.filter(
        (g) =>
          norm(g.apellidoFamilia).includes(qNorm) ||
          (g.notas && norm(g.notas).includes(qNorm)) ||
          g.integrantes.some(
            (i) =>
              norm(i.nombreCompleto).includes(qNorm) ||
              i.telefono.includes(termino)
          )
      );
    }

    return {
      total: items.length,
      items
    };
  }

  @Post()
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Crear un grupo familiar directamente con uno o varios integrantes seleccionados"
  })
  public async crear(@Body() body: unknown) {
    const dto = validarConZod(CrearFamiliaDirectaSchema, body);
    const notasLimpias = dto.notas?.trim() || null;

    const creadoId = await this.prisma.$transaction(async (tx) => {
      const grupo = await tx.grupoFamiliarRecord.create({
        data: {
          apellidoFamilia: dto.apellidoFamilia,
          notas: notasLimpias
        }
      });

      const unicos = new Map<string, RolFamiliarDto>();
      for (const item of dto.integrantes) {
        unicos.set(item.personaId, item.rolFamiliar);
      }

      if (unicos.size > 0) {
        const personaIds = Array.from(unicos.keys());
        const existentes = await tx.integranteFamiliaRecord.findMany({
          where: { personaId: { in: personaIds } },
          include: {
            persona: { select: { nombre: true, apellido: true } },
            grupoFamiliar: { select: { apellidoFamilia: true } }
          }
        });

        if (existentes.length > 0 && !dto.moverSiEstabaEnOtraFamilia) {
          const detalle = existentes
            .map(
              (e) =>
                `${e.persona.nombre} ${e.persona.apellido} (en "${e.grupoFamiliar.apellidoFamilia}")`
            )
            .join(", ");
          throw new BadRequestException(
            `Ya pertenecen a otra familia: ${detalle}. Activá "Mover desde su familia anterior" para reubicarlos.`
          );
        }

        if (existentes.length > 0 && dto.moverSiEstabaEnOtraFamilia) {
          await tx.integranteFamiliaRecord.deleteMany({
            where: { personaId: { in: personaIds } }
          });
        }

        const personasValidas = await tx.personaRecord.findMany({
          where: { id: { in: personaIds }, eliminado: false },
          select: { id: true }
        });

        for (const p of personasValidas) {
          await tx.integranteFamiliaRecord.create({
            data: {
              grupoFamiliarId: grupo.id,
              personaId: p.id,
              rolFamiliar: unicos.get(p.id) ?? "INTEGRANTE"
            }
          });
        }
      }

      return grupo.id;
    });

    const familia = await this.hidratarFamiliaPorId(creadoId);
    return {
      familia,
      mensaje: `¡Familia "${dto.apellidoFamilia}" creada correctamente!`
    };
  }

  @Patch(":id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Renombrar un grupo familiar o actualizar sus notas"
  })
  public async actualizar(@Param("id") id: string, @Body() body: unknown) {
    const dto = validarConZod(ActualizarFamiliaSchema, body);
    const existe = await this.prisma.grupoFamiliarRecord.findUnique({
      where: { id }
    });
    if (!existe) {
      throw new NotFoundException("No se encontró el grupo familiar.");
    }

    await this.prisma.grupoFamiliarRecord.update({
      where: { id },
      data: {
        apellidoFamilia: dto.apellidoFamilia,
        notas: dto.notas !== undefined ? dto.notas?.trim() || null : existe.notas
      }
    });

    const familia = await this.hidratarFamiliaPorId(id);
    return {
      familia,
      mensaje: `Grupo familiar actualizado a "${dto.apellidoFamilia}".`
    };
  }

  @Post(":id/integrantes")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Sumar uno o varios integrantes en lote a un grupo familiar existente"
  })
  public async agregarIntegrantes(
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(AgregarIntegrantesFamiliaSchema, body);
    const grupo = await this.prisma.grupoFamiliarRecord.findUnique({
      where: { id },
      include: { integrantes: true }
    });
    if (!grupo) {
      throw new NotFoundException("No se encontró el grupo familiar.");
    }

    const yaEnEsteGrupo = new Set(grupo.integrantes.map((i) => i.personaId));
    const nuevosMap = new Map<string, RolFamiliarDto>();
    for (const item of dto.integrantes) {
      if (!yaEnEsteGrupo.has(item.personaId)) {
        nuevosMap.set(item.personaId, item.rolFamiliar);
      }
    }

    if (nuevosMap.size === 0) {
      const familia = await this.hidratarFamiliaPorId(id);
      return {
        familia,
        agregados: 0,
        movidos: 0,
        mensaje:
          "Las personas seleccionadas ya forman parte de este grupo familiar."
      };
    }

    const { agregados, movidos } = await this.prisma.$transaction(
      async (tx) => {
        const personaIds = Array.from(nuevosMap.keys());
        const enOtras = await tx.integranteFamiliaRecord.findMany({
          where: {
            personaId: { in: personaIds },
            grupoFamiliarId: { not: id }
          },
          include: {
            persona: { select: { nombre: true, apellido: true } },
            grupoFamiliar: { select: { apellidoFamilia: true } }
          }
        });

        if (enOtras.length > 0 && !dto.moverSiEstabaEnOtraFamilia) {
          const detalle = enOtras
            .map(
              (e) =>
                `${e.persona.nombre} ${e.persona.apellido} (en "${e.grupoFamiliar.apellidoFamilia}")`
            )
            .join(", ");
          throw new BadRequestException(
            `Ya pertenecen a otra familia: ${detalle}. Activá "Mover desde su familia anterior" si querés reubicarlos.`
          );
        }

        let cantMovidos = 0;
        if (enOtras.length > 0 && dto.moverSiEstabaEnOtraFamilia) {
          await tx.integranteFamiliaRecord.deleteMany({
            where: {
              personaId: { in: enOtras.map((e) => e.personaId) },
              grupoFamiliarId: { not: id }
            }
          });
          cantMovidos = enOtras.length;
        }

        const personasValidas = await tx.personaRecord.findMany({
          where: { id: { in: personaIds }, eliminado: false },
          select: { id: true }
        });

        let cantAgregados = 0;
        for (const p of personasValidas) {
          await tx.integranteFamiliaRecord.create({
            data: {
              grupoFamiliarId: id,
              personaId: p.id,
              rolFamiliar: nuevosMap.get(p.id) ?? "INTEGRANTE"
            }
          });
          cantAgregados += 1;
        }

        return { agregados: cantAgregados, movidos: cantMovidos };
      }
    );

    const familia = await this.hidratarFamiliaPorId(id);
    const sufijoMovidos =
      movidos > 0
        ? ` (${movidos} reubicado${movidos === 1 ? "" : "s"} desde otra familia)`
        : "";
    return {
      familia,
      agregados,
      movidos,
      mensaje:
        agregados === 1
          ? `Se sumó 1 integrante a "${grupo.apellidoFamilia}"${sufijoMovidos}.`
          : `Se sumaron ${agregados} integrantes a "${grupo.apellidoFamilia}"${sufijoMovidos}.`
    };
  }

  @Patch(":id/integrantes/:personaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Cambiar el rol familiar de un integrante"
  })
  public async actualizarRolIntegrante(
    @Param("id") id: string,
    @Param("personaId") personaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarRolIntegranteFamiliaSchema, body);
    const vinculo = await this.prisma.integranteFamiliaRecord.findUnique({
      where: {
        grupoFamiliarId_personaId: {
          grupoFamiliarId: id,
          personaId
        }
      }
    });

    if (!vinculo) {
      throw new NotFoundException(
        "Esa persona no figura en este grupo familiar."
      );
    }

    await this.prisma.integranteFamiliaRecord.update({
      where: {
        grupoFamiliarId_personaId: {
          grupoFamiliarId: id,
          personaId
        }
      },
      data: { rolFamiliar: dto.rolFamiliar }
    });

    const familia = await this.hidratarFamiliaPorId(id);
    return {
      familia,
      mensaje: "Rol familiar actualizado correctamente."
    };
  }

  @Delete(":id/integrantes/:personaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Desvincular un integrante de un grupo familiar"
  })
  public async quitarIntegrante(
    @Param("id") id: string,
    @Param("personaId") personaId: string
  ) {
    const vinculo = await this.prisma.integranteFamiliaRecord.findUnique({
      where: {
        grupoFamiliarId_personaId: {
          grupoFamiliarId: id,
          personaId
        }
      }
    });

    if (!vinculo) {
      throw new NotFoundException(
        "Esa persona no figura en este grupo familiar."
      );
    }

    await this.prisma.integranteFamiliaRecord.delete({
      where: {
        grupoFamiliarId_personaId: {
          grupoFamiliarId: id,
          personaId
        }
      }
    });

    const familia = await this.hidratarFamiliaPorId(id);
    return {
      familia,
      mensaje: "Integrante desvinculado del grupo familiar."
    };
  }

  @Delete(":id")
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Eliminar un grupo familiar completo (solo desvincula integrantes, no borra personas)"
  })
  public async eliminarGrupo(@Param("id") id: string) {
    const grupo = await this.prisma.grupoFamiliarRecord.findUnique({
      where: { id }
    });
    if (!grupo) {
      throw new NotFoundException("No se encontró el grupo familiar.");
    }

    await this.prisma.grupoFamiliarRecord.delete({ where: { id } });
    return {
      eliminada: true,
      id,
      mensaje: `Grupo familiar "${grupo.apellidoFamilia}" eliminado.`
    };
  }
}
