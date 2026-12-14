import { AuditoriaAccesoConfidencial } from "../entities/auditoria-acceso-confidencial.entity";
import { NotaPastoralConfidencial } from "../entities/nota-pastoral-confidencial.entity";
import { ReglaComparticionConsejeria } from "../entities/regla-comparticion-consejeria.entity";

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
  listarNotasPorIds(ids: string[]): Promise<NotaPastoralConfidencial[]>;
  listarNotasPorReglaComparticion(
    reglaId: string
  ): Promise<NotaPastoralConfidencial[]>;
  guardarReglaComparticion(regla: ReglaComparticionConsejeria): Promise<void>;
  buscarReglaComparticionPorId(
    id: string
  ): Promise<ReglaComparticionConsejeria | null>;
  listarReglasPorAutor(
    autorUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]>;
  listarReglasPorDestinatario(
    destinatarioUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]>;
  listarReglasFuturasActivas(
    autorUsuarioId: string,
    personaId: string
  ): Promise<ReglaComparticionConsejeria[]>;
  registrarAuditoria(evento: AuditoriaAccesoConfidencial): Promise<void>;
  listarAuditoriaPorNota(
    notaId: string
  ): Promise<AuditoriaAccesoConfidencial[]>;
}
