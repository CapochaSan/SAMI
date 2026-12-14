import {
  CompartirNotaPastoralInput,
  CompartirNotaPastoralOutput
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  ComparticionInvalidaError,
  DomainError,
  RolSistema,
  TipoEventoAuditoriaConfidencial,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

/**
 * RN-06: Otorga acceso individual a una nota pastoral confidencial.
 * - Verifica existencia de la nota y que actor y destinatario existan y estén activos.
 * - Delega la propiedad exclusiva (bloqueando re-compartición transitiva) y validaciones
 *   en `NotaPastoralConfidencial.compartirCon(...)`.
 * - Persiste la nota y registra `ACCESO_OTORGADO` en auditoría ciega dentro de `IUnitOfWork`.
 */
export class CompartirNotaPastoralUseCase
  implements UseCase<CompartirNotaPastoralInput, CompartirNotaPastoralOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: CompartirNotaPastoralInput
  ): Promise<CompartirNotaPastoralOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const [nota, actor, destinatario] = await Promise.all([
        repos.notasPastorales.buscarPorId(entrada.notaId),
        repos.usuarioRepository.buscarPorId(entrada.actorUsuarioId),
        repos.usuarioRepository.buscarPorId(entrada.destinatarioUsuarioId)
      ]);

      if (!actor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario que intenta compartir esta nota."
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
          "No se encontró el usuario con quien querés compartir la nota."
        );
      }

      if (!destinatario.activo) {
        throw new ComparticionInvalidaError(
          "No se puede compartir la nota con una cuenta de usuario que está inactiva."
        );
      }

      if (
        destinatario.rol !== RolSistema.ADMIN_PASTOR &&
        destinatario.rol !== RolSistema.LIDER_MINISTERIO
      ) {
        throw new ComparticionInvalidaError(
          "Solo podés compartir notas confidenciales con Pastores/Ancianos o Líderes/Encargados habilitados."
        );
      }

      const fechaOperacion = entrada.fecha ?? new Date();
      const acceso = nota.compartirCon(
        actor.id,
        destinatario.id,
        entrada.motivo,
        fechaOperacion
      );

      const auditoria = new AuditoriaAccesoConfidencial({
        notaId: nota.id,
        personaId: nota.personaId,
        actorUsuarioId: actor.id,
        destinatarioUsuarioId: destinatario.id,
        tipoEvento: TipoEventoAuditoriaConfidencial.ACCESO_OTORGADO,
        fecha: fechaOperacion,
        motivoOperacion: acceso.motivo
      });

      await repos.notasPastorales.guardar(nota);
      await repos.notasPastorales.registrarAuditoria(auditoria);

      return {
        accesoId: acceso.id,
        notaId: nota.id,
        destinatarioUsuarioId: acceso.destinatarioUsuarioId,
        motivo: acceso.motivo,
        fechaOtorgamiento: acceso.fechaOtorgamiento.toISOString(),
        activo: acceso.activo,
        auditoriaId: auditoria.id,
        mensaje:
          "Se otorgó acceso confidencial a la persona seleccionada. Podrás revocarlo en cualquier momento."
      };
    });
  }
}
