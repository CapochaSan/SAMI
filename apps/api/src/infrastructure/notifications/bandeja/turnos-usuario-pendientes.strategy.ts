import { Inject, Injectable } from "@nestjs/common";
import { TurnoPendienteBandejaDto } from "@sami/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ContextoRecordatorioUsuario,
  IRecordatorioUsuarioStrategy
} from "./recordatorio-usuario.strategy";

export interface ResultadoTurnosUsuarioPendientes {
  turnosPorConfirmar: TurnoPendienteBandejaDto[];
  proximosTurnosConfirmados: TurnoPendienteBandejaDto[];
}

const MS_DIA = 86_400_000;

@Injectable()
export class TurnosUsuarioPendientesStrategy
  implements IRecordatorioUsuarioStrategy<ResultadoTurnosUsuarioPendientes>
{
  public readonly clave = "turnos-usuario-pendientes";

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async proyectar(
    ctx: ContextoRecordatorioUsuario
  ): Promise<ResultadoTurnosUsuarioPendientes> {
    if (!ctx.personaId || !ctx.esPersonaElegible) {
      return { turnosPorConfirmar: [], proximosTurnosConfirmados: [] };
    }

    const desde = new Date(ctx.ahora.getTime() - 2 * 60 * 60 * 1000);
    const hasta21 = new Date(ctx.ahora.getTime() + 21 * MS_DIA);
    const limiteConfirmadosMs = ctx.ahora.getTime() + 14 * MS_DIA;

    const rows = await this.prisma.asignacionTurnoReunionRecord.findMany({
      where: {
        iglesiaId: ctx.iglesiaId,
        personaId: ctx.personaId,
        estado: { in: ["PENDIENTE", "CONFIRMADO"] },
        reunionAgenda: {
          estado: { not: "CANCELADA" },
          fechaInicio: {
            gte: desde,
            lte: hasta21
          }
        }
      },
      orderBy: {
        reunionAgenda: {
          fechaInicio: "asc"
        }
      },
      select: {
        id: true,
        reunionAgendaId: true,
        rolTurno: true,
        estado: true,
        grupoTareas: { select: { nombre: true } },
        reunionAgenda: {
          select: {
            titulo: true,
            fechaInicio: true
          }
        }
      }
    });

    const turnosPorConfirmar: TurnoPendienteBandejaDto[] = [];
    const proximosTurnosConfirmados: TurnoPendienteBandejaDto[] = [];

    for (const r of rows) {
      const dto: TurnoPendienteBandejaDto = {
        turnoId: r.id,
        reunionAgendaId: r.reunionAgendaId,
        reunionTitulo: r.reunionAgenda.titulo,
        fechaHora: r.reunionAgenda.fechaInicio.toISOString(),
        rolTurno: r.rolTurno,
        grupoNombre: r.grupoTareas?.nombre ?? null,
        estado: r.estado as TurnoPendienteBandejaDto["estado"],
        enlaceRuta: `/agenda/reuniones/${r.reunionAgendaId}`
      };

      if (r.estado === "PENDIENTE") {
        turnosPorConfirmar.push(dto);
      } else if (
        r.estado === "CONFIRMADO" &&
        r.reunionAgenda.fechaInicio.getTime() <= limiteConfirmadosMs &&
        proximosTurnosConfirmados.length < 8
      ) {
        proximosTurnosConfirmados.push(dto);
      }
    }

    return { turnosPorConfirmar, proximosTurnosConfirmados };
  }
}
