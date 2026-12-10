import {
  DomainError,
  IPersonaRepository,
  ISeguimientoRepository,
  Persona,
  Seguimiento,
  SolicitudTransicionEstado
} from "@sami/domain";
import { UseCase } from "../use-case.interface";

export interface TransicionarEstadoPersonaInput
  extends SolicitudTransicionEstado {
  personaId: string;
}

export interface TransicionarEstadoPersonaOutput {
  persona: Persona;
  seguimientoAuditado: Seguimiento;
}

export class TransicionarEstadoPersonaUseCase
  implements
    UseCase<TransicionarEstadoPersonaInput, TransicionarEstadoPersonaOutput>
{
  constructor(
    private readonly personaRepository: IPersonaRepository,
    private readonly seguimientoRepository: ISeguimientoRepository
  ) {}

  public async ejecutar(
    entrada: TransicionarEstadoPersonaInput
  ): Promise<TransicionarEstadoPersonaOutput> {
    const persona = await this.personaRepository.buscarPorId(entrada.personaId);

    if (!persona) {
      throw new DomainError(
        "PERSONA_INVALIDA",
        "No se encontró la persona indicada."
      );
    }

    const seguimientoAuditado = persona.transicionarEstado({
      destino: entrada.destino,
      autorId: entrada.autorId,
      nota: entrada.nota,
      fecha: entrada.fecha,
      fechaBautismo: entrada.fechaBautismo,
      bautismoAprobadoPorId: entrada.bautismoAprobadoPorId
    });

    await this.personaRepository.guardar(persona);
    await this.seguimientoRepository.guardar(seguimientoAuditado);

    return {
      persona,
      seguimientoAuditado
    };
  }
}
