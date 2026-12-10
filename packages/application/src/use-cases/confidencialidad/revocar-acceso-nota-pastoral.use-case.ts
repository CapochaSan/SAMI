import {
  RevocarAccesoNotaPastoralInput,
  RevocarAccesoNotaPastoralOutput
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  ComparticionInvalidaError,
  DomainError,
  TipoEventoAuditoriaConfidencial,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

/**
 * RN-06: Revoca de forma inmediata el acceso compartido sobre una nota pastoral confidencial.
 * - Verifica existencia de nota, actor activo y destinatario.
 * - Delega propiedad exclusiva y sellado de revocación en `NotaPastoralConfidencial.revocarAcceso(...)`.
 * - Persiste cambios y registra `ACCESO_REVOCADO` en auditoría ciega dentro de `IUnitOfWork`.
 */
export class RevocarAccesoNotaPastoralUseCase
  implements
    UseCase<RevocarAccesoNotaPastoralInput, RevocarAccesoNotaPastoralOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: RevocarAccesoNotaPastoralInput
  ): Promise<RevocarAccesoNotaPastoralOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const [nota, actor, destinatario] = await Promise.all([
        repos.notasPastorales.buscarPorId(entrada.notaId),
        repos.usuarioRepository.buscarPorId(entrada.actorUsuarioId),
        repos.usuarioRepository.buscarPorId(entrada.destinatarioUsuarioId)
      ]);

      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario que intenta revocar el acceso."
        );
      }

      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede gestionar accesos confidenciales."
        );
      }

      if (!nota) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_NO_ENCONTRADA",
          "No se encontró la nota pastoral confidencial solicitada."
        );
      }

      if (!destinatario) {
        throw new ComparticionInvalidaError(
          "No se encontró el usuario al cual intentás revocar el acceso."
        );
      }

      const fechaRevocacion = entrada.fecha ?? new Date();
      const accesoRevocado = nota.revocarAcceso(
        actor.id,
        destinatario.id,
        entrada.motivo ?? null,
        fechaRevocacion
      );

      const auditoria = new AuditoriaAccesoConfidencial({
        notaId: nota.id,
        personaId: nota.personaId,
        actorUsuarioId: actor.id,
        destinatarioUsuarioId: destinatario.id,
        tipoEvento: TipoEventoAuditoriaConfidencial.ACCESO_REVOCADO,
        fecha: fechaRevocacion,
        motivoOperacion: accesoRevocado.motivoRevocacion
      });

      await repos.notasPastorales.guardar(nota);
      await repos.notasPastorales.registrarAuditoria(auditoria);

      return {
        accesoId: accesoRevocado.id,
        notaId: nota.id,
        destinatarioUsuarioId: accesoRevocado.destinatarioUsuarioId,
        activo: accesoRevocado.activo,
        fechaRevocacion: accesoRevocado.fechaRevocacion!.toISOString(),
        auditoriaId: auditoria.id,
        mensaje:
          "El acceso a esta nota pastoral fue revocado de inmediato."
      };
    });
  }
}
