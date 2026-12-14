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
  Usuario,
  UsuarioInactivoError
} from "@sami/domain";
import { ICipherService } from "../../ports/cipher-service.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { desempaquetarContenidoConfidencial } from "./payload-nota-confidencial";

/**
 * RN-06: Consulta de notas confidenciales de una persona aplicando Principio de Menor Privilegio.
 * - Doble filtrado silencioso (SQL + dominio) sin revelar existencia de notas ocultas.
 * - Exige aceptación explícita de confidencialidad antes de descifrar notas compartidas.
 * - Separa notas archivadas propias en `archivadasCount` / `notasArchivadas` para mantener limpia la vista principal.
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

      const [notasCandidatas, persona] = await Promise.all([
        repos.notasPastorales.buscarPorPersonaParaUsuario(
          entrada.personaId,
          solicitante.id
        ),
        repos.personaRepository.buscarPorId(entrada.personaId)
      ]);

      const notasAutorizadas = notasCandidatas.filter((nota) =>
        nota.puedeLeer(solicitante.id)
      );

      const fechaConsulta = entrada.fechaConsulta ?? new Date();
      const resultadoNotas: NotaConfidencialVisibleDto[] = [];
      const notasArchivadas: NotaConfidencialVisibleDto[] = [];
      const cacheUsuarios = new Map<string, Usuario | null>();

      async function obtenerUsuario(id: string): Promise<Usuario | null> {
        if (cacheUsuarios.has(id)) return cacheUsuarios.get(id) ?? null;
        const u = await repos.usuarioRepository.buscarPorId(id);
        cacheUsuarios.set(id, u);
        return u;
      }

      for (const nota of notasAutorizadas) {
        const esAutor = nota.autorUsuarioId === solicitante.id;
        if (!esAutor && nota.archivada) {
          continue;
        }

        const autorUsuario = await obtenerUsuario(nota.autorUsuarioId);
        const autorEmail = autorUsuario?.email.valor ?? nota.autorUsuarioId;

        const accesoActivoMio = !esAutor
          ? nota.accesosActivos.find(
              (a) => a.destinatarioUsuarioId === solicitante.id
            )
          : undefined;

        const requiereAceptacion =
          !esAutor &&
          Boolean(accesoActivoMio) &&
          accesoActivoMio!.fechaAceptacionConfidencialidad === null;

        let tituloResumen: string | null = null;
        let contenido = "";

        if (!requiereAceptacion) {
          const textoDescifrado = await this.cipherService.decrypt(
            nota.contenidoCifrado
          );
          const desempaquetado =
            desempaquetarContenidoConfidencial(textoDescifrado);
          tituloResumen = desempaquetado.tituloResumen;
          contenido = desempaquetado.contenido;

          await repos.notasPastorales.registrarAuditoria(
            new AuditoriaAccesoConfidencial({
              notaId: nota.id,
              personaId: nota.personaId,
              actorUsuarioId: solicitante.id,
              destinatarioUsuarioId: null,
              tipoEvento: TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA,
              fecha: fechaConsulta,
              motivoOperacion: null
            })
          );
        }

        let accesosActivos: AccesoActivoNotaDto[] | undefined;
        if (esAutor) {
          accesosActivos = [];
          for (const acc of nota.accesosActivos) {
            const destUsr = await obtenerUsuario(acc.destinatarioUsuarioId);
            accesosActivos.push({
              accesoId: acc.id,
              destinatarioUsuarioId: acc.destinatarioUsuarioId,
              destinatarioEmail:
                destUsr?.email.valor ?? acc.destinatarioUsuarioId,
              motivo: acc.motivo,
              fechaOtorgamiento: acc.fechaOtorgamiento.toISOString()
            });
          }
        }

        const dto: NotaConfidencialVisibleDto = {
          notaId: nota.id,
          personaId: nota.personaId,
          personaNombreCompleto: persona?.nombreCompleto,
          autorUsuarioId: nota.autorUsuarioId,
          autorEmail,
          categoria: nota.categoria,
          tituloResumen,
          contenido,
          fechaCreacion: nota.fechaCreacion.toISOString(),
          archivada: nota.archivada,
          fechaArchivado: nota.fechaArchivado?.toISOString() ?? null,
          esAutor,
          accesosActivosCount: esAutor ? nota.accesosActivos.length : 0,
          ...(accesosActivos ? { accesosActivos } : {}),
          requiereAceptacionConfidencialidad: requiereAceptacion,
          reglaComparticionId: accesoActivoMio?.reglaComparticionId ?? null,
          accesoIdDestinatario: accesoActivoMio?.id ?? null
        };

        if (esAutor && nota.archivada) {
          notasArchivadas.push(dto);
        } else {
          resultadoNotas.push(dto);
        }
      }

      return {
        personaId: entrada.personaId,
        notas: resultadoNotas,
        archivadasCount: notasArchivadas.length,
        notasArchivadas
      };
    });
  }
}
