import {
  CrearNotaConfidencialInput,
  CrearNotaConfidencialOutput
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  AuditoriaAccesoConfidencial,
  CategoriaNotaConfidencial,
  DomainError,
  NotaPastoralConfidencial,
  TipoEventoAuditoriaConfidencial,
  UsuarioInactivoError
} from "@sami/domain";
import { ICipherService } from "../../ports/cipher-service.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { empaquetarContenidoConfidencial } from "./payload-nota-confidencial";

/**
 * RN-06: Creación de nota pastoral confidencial aislada del seguimiento público (RN-04).
 * - Valida que el autor exista, esté activo y tenga habilitación pastoral (`esAncianoOPastor`).
 * - Cifra el contenido mediante `ICipherService` antes de instanciar/persistir el agregado.
 * - Persiste la nota y registra el evento `CREACION` en auditoría ciega dentro de `IUnitOfWork`
 *   sin escribir jamás en `seguimientoRepository`.
 */
export class CrearNotaPastoralConfidencialUseCase
  implements UseCase<CrearNotaConfidencialInput, CrearNotaConfidencialOutput>
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly cipherService: ICipherService
  ) {}

  public async ejecutar(
    entrada: CrearNotaConfidencialInput
  ): Promise<CrearNotaConfidencialOutput> {
    const contenidoLimpio = entrada.contenido?.trim() ?? "";
    if (contenidoLimpio.length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "Por favor, escribí el contenido de la nota pastoral confidencial."
      );
    }

    return this.unitOfWork.runInTransaction(async (repos) => {
      const autor = await repos.usuarioRepository.buscarPorId(
        entrada.autorUsuarioId
      );

      if (!autor) {
        throw new AccesoConfidencialDenegadoError(
          "No se encontró el usuario autor indicado."
        );
      }

      if (!autor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede registrar notas confidenciales."
        );
      }

      if (!autor.esAncianoOPastor) {
        throw new AccesoConfidencialDenegadoError(
          "Solo un pastor o anciano con habilitación pastoral puede registrar notas confidenciales."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );

      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona a la que querés asociar esta nota confidencial."
        );
      }

      const textoParaCifrar = empaquetarContenidoConfidencial(
        contenidoLimpio,
        entrada.tituloResumen
      );
      const contenidoCifrado =
        await this.cipherService.encrypt(textoParaCifrar);
      const fechaCreacion = entrada.fechaCreacion ?? new Date();
      const categoria = (entrada.categoria ??
        CategoriaNotaConfidencial.ACOMPANAMIENTO) as CategoriaNotaConfidencial;

      const nota = new NotaPastoralConfidencial({
        personaId: persona.id,
        autorUsuarioId: autor.id,
        contenidoCifrado,
        categoria,
        procesoId: entrada.procesoId ?? null,
        fechaCreacion
      });

      const auditoria = new AuditoriaAccesoConfidencial({
        notaId: nota.id,
        personaId: persona.id,
        actorUsuarioId: autor.id,
        destinatarioUsuarioId: null,
        tipoEvento: TipoEventoAuditoriaConfidencial.CREACION,
        fecha: fechaCreacion,
        motivoOperacion: null
      });

      const auditoriasExtra: AuditoriaAccesoConfidencial[] = [];
      const reglasFuturas = await repos.notasPastorales.listarReglasFuturasActivas(
        autor.id,
        persona.id
      );
      for (const regla of reglasFuturas) {
        if (!regla.activa || !regla.incluirFuturasNotas) continue;
        if (regla.destinatarioUsuarioId === autor.id) continue;
        const acceso = nota.compartirCon(
          autor.id,
          regla.destinatarioUsuarioId,
          regla.motivo,
          fechaCreacion,
          regla.id,
          regla.fechaAceptacionConfidencialidad
        );
        auditoriasExtra.push(
          new AuditoriaAccesoConfidencial({
            notaId: nota.id,
            personaId: persona.id,
            actorUsuarioId: autor.id,
            destinatarioUsuarioId: acceso.destinatarioUsuarioId,
            tipoEvento: TipoEventoAuditoriaConfidencial.ACCESO_OTORGADO,
            fecha: fechaCreacion,
            motivoOperacion: `Regla continua: ${regla.motivo}`
          })
        );
      }

      await repos.notasPastorales.guardar(nota);
      await repos.notasPastorales.registrarAuditoria(auditoria);
      for (const aud of auditoriasExtra) {
        await repos.notasPastorales.registrarAuditoria(aud);
      }

      return {
        notaId: nota.id,
        personaId: nota.personaId,
        autorUsuarioId: nota.autorUsuarioId,
        categoria: nota.categoria,
        fechaCreacion: nota.fechaCreacion.toISOString(),
        auditoriaId: auditoria.id,
        mensaje:
          "La nota pastoral confidencial se guardó de forma cifrada y privada."
      };
    });
  }
}
