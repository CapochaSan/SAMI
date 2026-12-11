import { ProcesarRecordatoriosCumpleanosOutput } from "@sami/contracts";
import { EstadoPersona, RolSistema } from "@sami/domain";
import {
  CumpleaneroNotificacion,
  INotificationStrategy
} from "../../ports/notification-strategy.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_DESTINATARIOS_RECORDATORIO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

export interface ProcesarRecordatoriosCumpleanosInput {
  fechaReferencia?: Date;
}

/**
 * Fase 3B: Consulta las personas activas que cumplen años en la fecha actual,
 * agrupa los destinatarios (pastores y líderes activos) y despacha la notificación
 * mediante INotificationStrategy. Si no hay cumpleaños hoy, finaliza silenciosamente
 * sin enviar correos vacíos.
 */
export class ProcesarRecordatoriosCumpleanosUseCase
  implements
    UseCase<
      ProcesarRecordatoriosCumpleanosInput,
      ProcesarRecordatoriosCumpleanosOutput
    >
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly notificationStrategy: INotificationStrategy
  ) {}

  public async ejecutar(
    entrada: ProcesarRecordatoriosCumpleanosInput = {}
  ): Promise<ProcesarRecordatoriosCumpleanosOutput> {
    const fechaRef = entrada.fechaReferencia ?? new Date();
    const anio = fechaRef.getUTCFullYear();
    const mes = fechaRef.getUTCMonth();
    const dia = fechaRef.getUTCDate();

    const { cumpleanerosDelDia, destinatarios } =
      await this.unitOfWork.runInTransaction(async (repos) => {
        const personas = await repos.personaRepository.listarTodas();

        const cumpleaneros: CumpleaneroNotificacion[] = personas
          .filter((p) => {
            if (p.estado === EstadoPersona.INACTIVO || !p.fechaNacimiento) {
              return false;
            }
            return (
              p.fechaNacimiento.getUTCMonth() === mes &&
              p.fechaNacimiento.getUTCDate() === dia
            );
          })
          .map((p) => ({
            personaId: p.id,
            nombreCompleto: p.nombreCompleto,
            telefono: p.telefono?.valor ?? "",
            edadQueCumple: Math.max(
              0,
              anio - p.fechaNacimiento!.getUTCFullYear()
            )
          }))
          .sort((a, b) =>
            a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
          );

        if (cumpleaneros.length === 0) {
          return { cumpleanerosDelDia: cumpleaneros, destinatarios: [] };
        }

        const usuariosActivos = await repos.usuarioRepository.listarActivos();
        const lideresYPastores = usuariosActivos
          .filter((u) => ROLES_DESTINATARIOS_RECORDATORIO.includes(u.rol))
          .map((u) => ({
            usuarioId: u.id,
            email: u.email.valor,
            rol: u.rol
          }));

        return {
          cumpleanerosDelDia: cumpleaneros,
          destinatarios: lideresYPastores
        };
      });

    if (cumpleanerosDelDia.length === 0) {
      return {
        fechaProcesada: fechaRef.toISOString(),
        totalCumpleaneros: 0,
        notificacionesEnviadas: 0,
        cumpleaneros: [],
        mensaje:
          "Hoy no hay cumpleaños registrados; no se enviaron notificaciones."
      };
    }

    for (const destinatario of destinatarios) {
      await this.notificationStrategy.enviarRecordatorioCumpleanos(
        destinatario,
        cumpleanerosDelDia
      );
    }

    return {
      fechaProcesada: fechaRef.toISOString(),
      totalCumpleaneros: cumpleanerosDelDia.length,
      notificacionesEnviadas: destinatarios.length,
      cumpleaneros: cumpleanerosDelDia,
      mensaje: `Se enviaron ${destinatarios.length} recordatorio(s) de cumpleaños para ${cumpleanerosDelDia.length} persona(s).`
    };
  }
}
