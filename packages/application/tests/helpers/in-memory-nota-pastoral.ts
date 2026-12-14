import {
  AuditoriaAccesoConfidencial,
  INotaPastoralRepository,
  NotaPastoralConfidencial,
  ReglaComparticionConsejeria
} from "@sami/domain";
import { ICipherService } from "../../src";

export class InMemoryNotaPastoralRepository implements INotaPastoralRepository {
  private readonly notas = new Map<string, NotaPastoralConfidencial>();
  private readonly reglas = new Map<string, ReglaComparticionConsejeria>();
  private readonly auditorias: AuditoriaAccesoConfidencial[] = [];

  public async guardar(nota: NotaPastoralConfidencial): Promise<void> {
    this.notas.set(nota.id, nota);
  }

  public async buscarPorId(
    id: string
  ): Promise<NotaPastoralConfidencial | null> {
    return this.notas.get(id) ?? null;
  }

  public async listarPorPersona(
    personaId: string
  ): Promise<NotaPastoralConfidencial[]> {
    return [...this.notas.values()].filter((n) => n.personaId === personaId);
  }

  public async buscarPorPersonaParaUsuario(
    personaId: string,
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]> {
    return [...this.notas.values()].filter(
      (n) => n.personaId === personaId && n.puedeLeer(solicitanteId)
    );
  }

  public async buscarAutorizadasParaUsuario(
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]> {
    return [...this.notas.values()].filter((n) => n.puedeLeer(solicitanteId));
  }

  public async listarNotasPorIds(
    ids: string[]
  ): Promise<NotaPastoralConfidencial[]> {
    const setIds = new Set(ids);
    return [...this.notas.values()].filter((n) => setIds.has(n.id));
  }

  public async listarNotasPorReglaComparticion(
    reglaId: string
  ): Promise<NotaPastoralConfidencial[]> {
    return [...this.notas.values()].filter((n) =>
      n.accesosCompartidos.some((a) => a.reglaComparticionId === reglaId)
    );
  }

  public async guardarReglaComparticion(
    regla: ReglaComparticionConsejeria
  ): Promise<void> {
    this.reglas.set(regla.id, regla);
  }

  public async buscarReglaComparticionPorId(
    id: string
  ): Promise<ReglaComparticionConsejeria | null> {
    return this.reglas.get(id) ?? null;
  }

  public async listarReglasPorAutor(
    autorUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    return [...this.reglas.values()].filter(
      (r) => r.autorUsuarioId === autorUsuarioId
    );
  }

  public async listarReglasPorDestinatario(
    destinatarioUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    return [...this.reglas.values()].filter(
      (r) => r.destinatarioUsuarioId === destinatarioUsuarioId
    );
  }

  public async listarReglasFuturasActivas(
    autorUsuarioId: string,
    personaId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    return [...this.reglas.values()].filter(
      (r) =>
        r.activa &&
        r.incluirFuturasNotas &&
        r.autorUsuarioId === autorUsuarioId &&
        r.personaId === personaId
    );
  }

  public async registrarAuditoria(
    evento: AuditoriaAccesoConfidencial
  ): Promise<void> {
    this.auditorias.push(evento);
  }

  public async listarAuditoriaPorNota(
    notaId: string
  ): Promise<AuditoriaAccesoConfidencial[]> {
    return this.auditorias.filter((e) => e.notaId === notaId);
  }

  public listarTodaLaAuditoria(): readonly AuditoriaAccesoConfidencial[] {
    return [...this.auditorias];
  }
}

/**
 * Implementación de prueba reversible que garantiza que el texto persistido
 * en el repositorio nunca coincida con el texto plano.
 */
export class FakeCipherService implements ICipherService {
  private static readonly PREFIX = "CIPHER_V1::";

  public async encrypt(plainText: string): Promise<string> {
    const encoded = Buffer.from(plainText, "utf8").toString("base64");
    return `${FakeCipherService.PREFIX}${encoded}`;
  }

  public async decrypt(cipherText: string): Promise<string> {
    if (!cipherText.startsWith(FakeCipherService.PREFIX)) {
      throw new Error("Formato de texto cifrado inválido.");
    }
    const base64 = cipherText.slice(FakeCipherService.PREFIX.length);
    return Buffer.from(base64, "base64").toString("utf8");
  }
}
