import { AuditoriaConfidencialItemDto } from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  DomainError,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

export interface ConsultarAuditoriaNotaInput {
  notaId: string;
  solicitanteUsuarioId: string;
}

/**
 * RN-06: Devuelve la auditoría ciega (quién y cuándo, sin exponer jamás texto de la nota)
 * exclusivamente para el pastor o anciano autor de la nota.
 */
export class ConsultarAuditoriaNotaConfidencialUseCase
  implements UseCase<ConsultarAuditoriaNotaInput, AuditoriaConfidencialItemDto[]>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ConsultarAuditoriaNotaInput
  ): Promise<AuditoriaConfidencialItemDto[]> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const solicitante = await repos.usuarioRepository.buscarPorId(
        entrada.solicitanteUsuarioId
      );
      if (!solicitante) {
        throw new AccesoConfidencialDenegadoError();
      }
      if (!solicitante.activo) {
        throw new UsuarioInactivoError();
      }

      const nota = await repos.notasPastorales.buscarPorId(entrada.notaId);
      if (!nota) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_NO_ENCONTRADA",
          "No se encontró la nota pastoral solicitada."
        );
      }

      if (nota.autorUsuarioId !== solicitante.id) {
        throw new AccesoConfidencialDenegadoError(
          "Solo el pastor o anciano que creó esta nota puede consultar su auditoría de accesos."
        );
      }

      const eventos = await repos.notasPastorales.listarAuditoriaPorNota(
        nota.id
      );

      const cacheEmails = new Map<string, string>();
      async function obtenerEmail(id: string): Promise<string> {
        const cached = cacheEmails.get(id);
        if (cached) return cached;
        const u = await repos.usuarioRepository.buscarPorId(id);
        const email = u ? u.email.valor : id;
        cacheEmails.set(id, email);
        return email;
      }

      const items: AuditoriaConfidencialItemDto[] = [];
      for (const ev of eventos) {
        items.push({
          id: ev.id,
          notaId: ev.notaId,
          tipoEvento: ev.tipoEvento,
          actorUsuarioId: ev.actorUsuarioId,
          actorEmail: await obtenerEmail(ev.actorUsuarioId),
          destinatarioUsuarioId: ev.destinatarioUsuarioId,
          destinatarioEmail: ev.destinatarioUsuarioId
            ? await obtenerEmail(ev.destinatarioUsuarioId)
            : null,
          fecha: ev.fecha.toISOString(),
          motivoOperacion: ev.motivoOperacion
        });
      }

      return items;
    });
  }
}
