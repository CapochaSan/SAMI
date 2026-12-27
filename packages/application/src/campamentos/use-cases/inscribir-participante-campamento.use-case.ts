import { CrearInscripcionCampamentoInputDto } from "@sami/contracts";
import {
  DomainError,
  InscripcionCampamento,
  InscripcionCampamentoFactory,
  RolParticipanteCampamento
} from "@sami/domain";
import { UseCase } from "../../use-case.interface";
import { ICampamentosUnitOfWork } from "../ports/campamentos-unit-of-work.port";

export interface InscribirParticipanteCampamentoInput {
  campamentoId: string;
  datos: CrearInscripcionCampamentoInputDto;
}

export class InscribirParticipanteCampamentoUseCase
  implements UseCase<InscribirParticipanteCampamentoInput, InscripcionCampamento>
{
  constructor(private readonly uow: ICampamentosUnitOfWork) {}

  public async ejecutar(
    entrada: InscribirParticipanteCampamentoInput
  ): Promise<InscripcionCampamento> {
    return this.uow.runInTransaction(async (repos) => {
      const campamento = await repos.campamentoRepository.buscarPorId(
        entrada.campamentoId
      );
      if (!campamento) {
        throw new DomainError(
          "CAMPAMENTO_INVALIDO",
          "No se encontró el campamento indicado."
        );
      }

      campamento.asegurarModificable();

      const existente =
        await repos.inscripcionRepository.buscarPorCampamentoYPersona(
          entrada.campamentoId,
          entrada.datos.personaId
        );
      if (existente) {
        throw new DomainError(
          "INSCRIPCION_CAMPAMENTO_INVALIDA",
          "Esta persona ya se encuentra inscripta en este campamento."
        );
      }

      const inscripcion = InscripcionCampamentoFactory.crear({
        campamentoId: entrada.campamentoId,
        personaId: entrada.datos.personaId,
        rol: entrada.datos.rol as RolParticipanteCampamento,
        asiste: entrada.datos.asiste,
        costoPersonalizado: entrada.datos.costoPersonalizado ?? null,
        habitacion: entrada.datos.habitacion ?? null,
        restriccionesAlimentarias:
          entrada.datos.restriccionesAlimentarias ?? null,
        alergias: entrada.datos.alergias ?? null,
        medicacion: entrada.datos.medicacion ?? null,
        obraSocial: entrada.datos.obraSocial ?? null,
        grupoSanguineo: entrada.datos.grupoSanguineo ?? null,
        observacionesMedicas: entrada.datos.observacionesMedicas ?? null,
        contactoEmergenciaNombre:
          entrada.datos.contactoEmergenciaNombre ?? null,
        contactoEmergenciaTelefono:
          entrada.datos.contactoEmergenciaTelefono ?? null
      });

      if (entrada.datos.planCuotasId) {
        inscripcion.asignarPlanCuotas(entrada.datos.planCuotasId);
      }

      await repos.inscripcionRepository.guardar(inscripcion);
      return inscripcion;
    });
  }
}
