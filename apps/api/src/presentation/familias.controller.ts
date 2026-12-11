import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { EstadoPersonaDto, RolFamiliarDto, RolSistema } from "@sami/contracts";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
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

@ApiTags("Familias (Consulta Pastoral)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("familias")
export class FamiliasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Get()
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Consultar y buscar grupos familiares de la congregación (solo Pastores/Ancianos/Admins)"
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

    const mapa = new Map<
      string,
      {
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
    >();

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
}
