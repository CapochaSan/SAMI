import {
  RegistrarVisitanteInput,
  RegistrarVisitanteOutput
} from "@sami/contracts";
import { PersonaFactory, Telefono } from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

/**
 * Caso de uso central: Alta rápida de visitante nuevo en recepción (RN-01).
 * - Normaliza el teléfono mediante el Value Object Telefono.
 * - Si el teléfono ya existe, evita duplicar la persona y registra una nota de
 *   visita/reingreso en ISeguimientoRepository (RN-04) retornando esReingresoOExistente = true.
 * - Si no existe, delega en PersonaFactory.crearVisitanteNuevo(...) y persiste
 *   atómico junto con su seguimiento inicial pendiente usando IUnitOfWork.
 */
export class RegistrarVisitanteUseCase
  implements UseCase<RegistrarVisitanteInput, RegistrarVisitanteOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: RegistrarVisitanteInput
  ): Promise<RegistrarVisitanteOutput> {
    const telefonoNormalizado = Telefono.crearOpcional(entrada.telefono);

    return this.unitOfWork.runInTransaction(async (repos) => {
      const personaExistente = telefonoNormalizado
        ? await repos.personaRepository.buscarPorTelefono(telefonoNormalizado)
        : null;

      if (personaExistente) {
        const seguimientoReingreso = personaExistente.registrarVisitaExistente({
          autorId: entrada.autorId,
          fechaVisita: entrada.fechaVisita,
          nota: entrada.notaVisita
        });

        await repos.personaRepository.guardar(personaExistente);
        await repos.seguimientoRepository.guardar(seguimientoReingreso);

        return {
          personaId: personaExistente.id,
          nombreCompleto: personaExistente.nombreCompleto,
          telefonoNormalizado: personaExistente.telefono?.valor ?? null,
          estado: personaExistente.estado,
          esReingresoOExistente: true,
          seguimientoId: seguimientoReingreso.id,
          mensaje:
            "Esta persona ya estaba registrada; se agregó una nueva visita a su historial."
        };
      }

      const { persona, seguimientoInicial } =
        PersonaFactory.crearVisitanteNuevo({
          nombre: entrada.nombre,
          apellido: entrada.apellido,
          telefono: telefonoNormalizado,
          fechaVisita: entrada.fechaVisita,
          email: entrada.email ?? null,
          fechaNacimiento: entrada.fechaNacimiento ?? null,
          autorId: entrada.autorId,
          notaSeguimientoInicial: entrada.notaVisita
        });

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimientoInicial);

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        telefonoNormalizado: persona.telefono?.valor ?? null,
        estado: persona.estado,
        esReingresoOExistente: false,
        seguimientoId: seguimientoInicial.id,
        mensaje:
          "Visitante registrado correctamente con su seguimiento inicial pendiente."
      };
    });
  }
}
