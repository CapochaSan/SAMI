import {
  ConsultarNotasConfidencialesPersonaInput,
  ConsultarNotasConfidencialesPersonaOutput,
  NotaConfidencialVisibleDto
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  TipoEventoAuditoriaConfidencial,
  UsuarioInactivoError
} from "@sami/domain";
import { ICipherService } from "../../ports/cipher-service.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

/**
 * RN-06: Consulta de notas confidenciales de una persona aplicando Principio de Menor Privilegio.
 * - Filtra silenciosamente las notas donde `puedeLeer(solicitanteId)` es `false`
 *   (jamás revela la existencia de notas ocultas, incluso para administradores técnicos).
 * - Descifra únicamente las notas autorizadas mediante `ICipherService`.
 * - Registra el evento `LECTURA_CONSULTADA` en auditoría ciega por cada nota entregada.
 */
export class ConsultarNotasConfidencialesPersonaUseCase
  implements
    UseCase<
      ConsultarNotasConfidencialesPersonaInput,
      ConsultarNotasConfidencialesPersonaOutput
    >
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly cipherService: ICipherService
  ) {}

  public async ejecutar(
    entrada: ConsultarNotasConfidencialesPersonaInput
  ): Promise<ConsultarNotasConfidencialesPersonaOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const solicitante = await repos.usuarioRepository.buscarPorId(
        entrada.solicitanteUsuarioId
      );

      if (!solicitante) {
        throw new AccesoConfidencialDenegadoError(
          "No se pudo verificar tu identidad para realizar esta consulta."
        );
      }

      if (!solicitante.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede consultar notas confidenciales."
        );
      }

      // Filtrado doble: a nivel de repositorio (SQL) y validación en dominio (defensa en profundidad)
      const notasCandidatas =
        await repos.notasPastorales.buscarPorPersonaParaUsuario(
          entrada.personaId,
          solicitante.id
        );

      const notasAutorizadas = notasCandidatas.filter((nota) =>
        nota.puedeLeer(solicitante.id)
      );

      const fechaConsulta = entrada.fechaConsulta ?? new Date();
      const resultadoNotas: NotaConfidencialVisibleDto[] = [];

      for (const nota of notasAutorizadas) {
        const contenidoPlano = await this.cipherService.decrypt(
          nota.contenidoCifrado
        );

        const auditoriaLectura = new AuditoriaAccesoConfidencial({
          notaId: nota.id,
          personaId: nota.personaId,
          actorUsuarioId: solicitante.id,
          destinatarioUsuarioId: null,
          tipoEvento: TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA,
          fecha: fechaConsulta,
          motivoOperacion: null
        });

        await repos.notasPastorales.registrarAuditoria(auditoriaLectura);

        const esAutor = nota.autorUsuarioId === solicitante.id;

        resultadoNotas.push({
          notaId: nota.id,
          personaId: nota.personaId,
          autorUsuarioId: nota.autorUsuarioId,
          categoria: nota.categoria,
          contenido: contenidoPlano,
          fechaCreacion: nota.fechaCreacion.toISOString(),
          esAutor,
          accesosActivosCount: esAutor ? nota.accesosActivos.length : 0
        });
      }

      return {
        personaId: entrada.personaId,
        notas: resultadoNotas
      };
    });
  }
}
