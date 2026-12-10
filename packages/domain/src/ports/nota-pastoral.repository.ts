import { AuditoriaAccesoConfidencial } from "../entities/auditoria-acceso-confidencial.entity";
import { NotaPastoralConfidencial } from "../entities/nota-pastoral-confidencial.entity";

export interface INotaPastoralRepository {
  guardar(nota: NotaPastoralConfidencial): Promise<void>;
  buscarPorId(id: string): Promise<NotaPastoralConfidencial | null>;
  listarPorPersona(personaId: string): Promise<NotaPastoralConfidencial[]>;
  buscarPorPersonaParaUsuario(
    personaId: string,
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]>;
  buscarAutorizadasParaUsuario(
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]>;
  registrarAuditoria(evento: AuditoriaAccesoConfidencial): Promise<void>;
  listarAuditoriaPorNota(
    notaId: string
  ): Promise<AuditoriaAccesoConfidencial[]>;
}
