import {
  PromoverAMiembroInput,
  PromoverAMiembroOutput
} from "@sami/contracts";
import {
  DomainError,
  PermisoDenegadoError,
  RolSistema,
  TipoIncorporacion,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_APROBADORES_MEMBRESIA: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

/**
 * Caso de uso central: Promoción oficial a Miembro Bautizado (RN-02 + RN-04).
 * - Valida que el usuario aprobador exista, esté activo y tenga rol ADMIN_PASTOR o LIDER_MINISTERIO.
 * - Delega las reglas espirituales y de estado (bautismo/traslado, fecha no futura, bloqueo
 *   si ya es miembro o está INACTIVO) a Persona.promoverAMiembro(...).
 * - Persiste la entidad y la nota pastoral obligatoria atómicamente vía IUnitOfWork.
 */
export class PromoverAMiembroUseCase
  implements UseCase<PromoverAMiembroInput, PromoverAMiembroOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: PromoverAMiembroInput
  ): Promise<PromoverAMiembroOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const aprobador = await repos.usuarioRepository.buscarPorId(
        entrada.aprobadorUsuarioId
      );

      if (!aprobador) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario aprobador indicado."
        );
      }

      if (!aprobador.activo) {
        throw new UsuarioInactivoError(
          "El usuario aprobador está inactivo y no puede aprobar membresías."
        );
      }

      if (!ROLES_APROBADORES_MEMBRESIA.includes(aprobador.rol)) {
        throw new PermisoDenegadoError(
          "Solo un Pastor/Administrador o un Líder de Ministerio activo puede aprobar el paso a Miembro Bautizado."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );

      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona que querés promover a miembro."
        );
      }

      const estadoAnterior = persona.estado;

      const seguimientoAuditado = persona.promoverAMiembro({
        tipoIncorporacion: entrada.tipoIncorporacion as TipoIncorporacion,
        fechaBautismo: entrada.fechaBautismo ?? null,
        iglesiaOrigen: entrada.iglesiaOrigen ?? null,
        aprobadorId: aprobador.id,
        notaPastoral: entrada.notaPastoral,
        fecha: entrada.fechaRegistro
      });

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimientoAuditado);

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        estadoAnterior,
        estadoNuevo: persona.estado,
        tipoIncorporacion: entrada.tipoIncorporacion,
        fechaBautismo: persona.fechaBautismo?.toISOString() ?? null,
        iglesiaOrigen: persona.iglesiaOrigen,
        aprobadorUsuarioId: aprobador.id,
        seguimientoId: seguimientoAuditado.id,
        mensaje: `${persona.nombreCompleto} fue incorporado/a oficialmente como Miembro Bautizado.`
      };
    });
  }
}
