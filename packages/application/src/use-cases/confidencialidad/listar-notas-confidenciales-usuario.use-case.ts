import {
  AccesoActivoNotaDto,
  ListarNotasConfidencialesUsuarioOutput,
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

export interface ListarNotasConfidencialesUsuarioInput {
  solicitanteUsuarioId: string;
  fechaConsulta?: Date;
}

/**
 * RN-06: Lista para la bóveda web (`/consejeria`) las notas propias del usuario
 * (`misNotas`) y aquellas compartidas explícitamente con él (`compartidasConmigo`).
 * Aplica filtrado silencioso doble (SQL + dominio) y registra `LECTURA_CONSULTADA`.
 */
export class ListarNotasConfidencialesUsuarioUseCase
  implements
    UseCase<
      ListarNotasConfidencialesUsuarioInput,
      ListarNotasConfidencialesUsuarioOutput
    >
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly cipherService: ICipherService
  ) {}

  public async ejecutar(
    entrada: ListarNotasConfidencialesUsuarioInput
  ): Promise<ListarNotasConfidencialesUsuarioOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const solicitante = await repos.usuarioRepository.buscarPorId(
        entrada.solicitanteUsuarioId
      );

      if (!solicitante) {
        throw new AccesoConfidencialDenegadoError(
          "No se pudo verificar tu identidad para consultar tus notas confidenciales."
        );
      }

      if (!solicitante.activo) {
        throw new UsuarioInactivoError();
      }

      const notasCandidatas =
        await repos.notasPastorales.buscarAutorizadasParaUsuario(
          solicitante.id
        );
      const notasAutorizadas = notasCandidatas.filter((n) =>
        n.puedeLeer(solicitante.id)
      );

      const fechaConsulta = entrada.fechaConsulta ?? new Date();
      const misNotas: NotaConfidencialVisibleDto[] = [];
      const compartidasConmigo: NotaConfidencialVisibleDto[] = [];

      const cacheEmails = new Map<string, string>();
      const cacheNombres = new Map<string, string>();

      async function obtenerEmail(userId: string): Promise<string> {
        const cached = cacheEmails.get(userId);
        if (cached) return cached;
        const u = await repos.usuarioRepository.buscarPorId(userId);
        const email = u ? u.email.valor : userId;
        cacheEmails.set(userId, email);
        return email;
      }

      async function obtenerNombrePersona(personaId: string): Promise<string> {
        const cached = cacheNombres.get(personaId);
        if (cached) return cached;
        const p = await repos.personaRepository.buscarPorId(personaId);
        const nombre = p ? p.nombreCompleto : "Persona";
        cacheNombres.set(personaId, nombre);
        return nombre;
      }

      for (const nota of notasAutorizadas) {
        const plain = await this.cipherService.decrypt(nota.contenidoCifrado);
        const { tituloResumen, contenido } =
          desempaquetarContenidoConfidencial(plain);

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

        const esAutor = nota.autorUsuarioId === solicitante.id;
        const [personaNombreCompleto, autorEmail] = await Promise.all([
          obtenerNombrePersona(nota.personaId),
          obtenerEmail(nota.autorUsuarioId)
        ]);

        let accesosActivos: AccesoActivoNotaDto[] | undefined;
        if (esAutor) {
          accesosActivos = [];
          for (const acc of nota.accesosActivos) {
            accesosActivos.push({
              accesoId: acc.id,
              destinatarioUsuarioId: acc.destinatarioUsuarioId,
              destinatarioEmail: await obtenerEmail(acc.destinatarioUsuarioId),
              motivo: acc.motivo,
              fechaOtorgamiento: acc.fechaOtorgamiento.toISOString()
            });
          }
        }

        const dto: NotaConfidencialVisibleDto = {
          notaId: nota.id,
          personaId: nota.personaId,
          personaNombreCompleto,
          autorUsuarioId: nota.autorUsuarioId,
          autorEmail,
          categoria: nota.categoria,
          tituloResumen,
          contenido,
          fechaCreacion: nota.fechaCreacion.toISOString(),
          esAutor,
          accesosActivosCount: esAutor ? nota.accesosActivos.length : 0,
          ...(accesosActivos ? { accesosActivos } : {})
        };

        if (esAutor) {
          misNotas.push(dto);
        } else {
          compartidasConmigo.push(dto);
        }
      }

      return { misNotas, compartidasConmigo };
    });
  }
}
