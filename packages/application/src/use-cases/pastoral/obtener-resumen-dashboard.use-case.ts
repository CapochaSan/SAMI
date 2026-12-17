import {
  CumpleaneroDelMesDto,
  DashboardResumenOutput
} from "@sami/contracts";
import {
  PermisoDenegadoError,
  RolSistema,
  UsuarioInactivoError,
  esEstadoActivo,
  obtenerFechaHoyArgentina
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const NOMBRES_MESES: readonly string[] = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];

const ROLES_DASHBOARD: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];

export interface ObtenerResumenDashboardInput {
  actorUsuarioId: string;
  fechaReferencia?: Date;
}

/**
 * Fase 3A: Calcula los KPIs del embudo espiritual, el conteo de seguimientos
 * operativos pendientes y los cumpleaños del mes ordenados por día.
 */
export class ObtenerResumenDashboardUseCase
  implements UseCase<ObtenerResumenDashboardInput, DashboardResumenOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ObtenerResumenDashboardInput
  ): Promise<DashboardResumenOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );

      if (!actor) {
        throw new PermisoDenegadoError(
          "No se pudo verificar tu usuario para consultar el tablero pastoral."
        );
      }

      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      if (!ROLES_DASHBOARD.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para acceder al tablero pastoral."
        );
      }

      const [personas, pendientes] = await Promise.all([
        repos.personaRepository.listarTodas(),
        repos.seguimientoRepository.listarPendientes()
      ]);

      const fechaRef = entrada.fechaReferencia ?? new Date();
      const {
        anio: anioActual,
        mesIndice: mesActual,
        dia: diaActual
      } = obtenerFechaHoyArgentina(fechaRef);

      const embudo = {
        VISITANTE_NUEVO: 0,
        ASISTENTE_RECURRENTE: 0,
        EN_DISCIPULADO: 0,
        MIEMBRO_BAUTIZADO: 0,
        INACTIVO: 0,
        TRASLADADO: 0,
        FALLECIDO: 0,
        totalActivos: 0
      };

      const cumpleanosDelMes: CumpleaneroDelMesDto[] = [];

      for (const persona of personas) {
        embudo[persona.estado] += 1;
        if (esEstadoActivo(persona.estado)) {
          embudo.totalActivos += 1;
        }

        const fechaNac = persona.fechaNacimiento;
        if (
          esEstadoActivo(persona.estado) &&
          fechaNac &&
          fechaNac.getUTCMonth() === mesActual
        ) {
          const diaDelMes = fechaNac.getUTCDate();
          const edadQueCumple = Math.max(
            0,
            anioActual - fechaNac.getUTCFullYear()
          );

          cumpleanosDelMes.push({
            personaId: persona.id,
            nombreCompleto: persona.nombreCompleto,
            telefono: persona.telefono?.valor ?? "",
            diaDelMes,
            fechaNacimiento: fechaNac.toISOString(),
            edadQueCumple,
            esHoy: diaDelMes === diaActual,
            estado: persona.estado
          });
        }
      }

      cumpleanosDelMes.sort((a, b) => {
        if (a.diaDelMes !== b.diaDelMes) {
          return a.diaDelMes - b.diaDelMes;
        }
        return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
      });

      return {
        mesActualNumero: mesActual + 1,
        mesActualNombre: NOMBRES_MESES[mesActual] ?? "Mes actual",
        embudo,
        totalSeguimientosPendientes: pendientes.length,
        cumpleanosDelMes
      };
    });
  }
}
