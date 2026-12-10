import {
  AccesoActivoNotaDto,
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
import { desempaquetarContenidoConfidencial } from "./payload-nota-confidencial";

/**
 * RN-06: Consulta de notas confidenciales de una persona aplicando Principio de Menor Privilegio.
 * - Doble filtrado silencioso (SQL + dominio) sin revelar existencia de notas ocultas.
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
      const emailPorUsuario = new Map<string, string>();

      async function obtenerEmailUsuario(id: string): Promise<string> {
        const cached = emailPorUsuario.get(id);
        if (cached) return cached;
        const u = await repos.usuarioRepository.buscarPorId(id);
        const email = u ? u.email.valor : id;
        emailPorUsuario.set(id, email);
        return email;
      }

      for (const nota of notasAutorizadas) {
        const textoDescifrado = await this.cipherService.decrypt(
          nota.contenidoCifrado
        );
        const { tituloResumen, contenido } =
          desempaquetarContenidoConfidencial(textoDescifrado);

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
        const autorEmail = await obtenerEmailUsuario(nota.autorUsuarioId);

        let accesosActivos: AccesoActivoNotaDto[] | undefined;
        if (esAutor) {
          accesosActivos = [];
          for (const acc of nota.accesosActivos) {
            accesosActivos.push({
              accesoId: acc.id,
              destinatarioUsuarioId: acc.destinatarioUsuarioId,
              destinatarioEmail: await obtenerEmailUsuario(
                acc.destinatarioUsuarioId
              ),
              motivo: acc.motivo,
              fechaOtorgamiento: acc.fechaOtorgamiento.toISOString()
            });
          }
        }

        resultadoNotas.push({
          notaId: nota.id,
          personaId: nota.personaId,
          autorUsuarioId: nota.autorUsuarioId,
          autorEmail,
          categoria: nota.categoria,
          tituloResumen,
          contenido,
          fechaCreacion: nota.fechaCreacion.toISOString(),
          esAutor,
          accesosActivosCount: esAutor ? nota.accesosActivos.length : 0,
          ...(accesosActivos ? { accesosActivos } : {})
        });
      }

      return {
        personaId: entrada.personaId,
        notas: resultadoNotas
      };
    });
  }
}
