import {
  GrupoFamiliar,
  IGrupoFamiliarRepository,
  IMinisterioRepository,
  ISeguimientoRepository,
  Ministerio,
  OpcionesBusquedaDifusaMinisterio,
  ResultadoBusquedaDifusaMinisterio,
  Seguimiento
} from "@sami/domain";
import { IUnitOfWork, TransactionalRepositories } from "../../src";
import { evaluarCoincidenciaTexto } from "./fuzzy-match.helper";
import {
  InMemoryPersonaRepository,
  InMemoryUsuarioRepository
} from "./in-memory-auth.fakes";
import { InMemoryNotaPastoralRepository } from "./in-memory-nota-pastoral";

export class InMemoryMinisterioRepository implements IMinisterioRepository {
  private readonly ministerios = new Map<string, Ministerio>();

  public async guardar(ministerio: Ministerio): Promise<void> {
    this.ministerios.set(ministerio.id, ministerio);
  }

  public async buscarPorId(id: string): Promise<Ministerio | null> {
    return this.ministerios.get(id) ?? null;
  }

  public async buscarPorNombre(nombre: string): Promise<Ministerio | null> {
    const buscado = nombre.trim().toLowerCase();
    for (const ministerio of this.ministerios.values()) {
      if (ministerio.nombre.toLowerCase() === buscado) {
        return ministerio;
      }
    }
    return null;
  }

  public async listarActivos(): Promise<Ministerio[]> {
    return [...this.ministerios.values()].filter((m) => m.activo);
  }

  public async listarPorTitular(titularId: string): Promise<Ministerio[]> {
    return [...this.ministerios.values()].filter(
      (m) => m.titularId === titularId
    );
  }

  public async buscarDifuso(
    opciones: OpcionesBusquedaDifusaMinisterio
  ): Promise<ResultadoBusquedaDifusaMinisterio[]> {
    const incluirSensibles = opciones.incluirSensibles ?? true;
    const resultados: ResultadoBusquedaDifusaMinisterio[] = [];

    for (const ministerio of this.ministerios.values()) {
      if (!ministerio.activo) continue;
      if (!incluirSensibles && ministerio.esSensible) continue;

      const relevancia = evaluarCoincidenciaTexto(
        ministerio.nombre,
        opciones.termino
      );
      if (relevancia > 0) {
        resultados.push({ ministerio, relevancia });
      }
    }

    return resultados
      .sort((a, b) => b.relevancia - a.relevancia)
      .slice(0, opciones.limite);
  }
}

export class InMemorySeguimientoRepository implements ISeguimientoRepository {
  private readonly seguimientos = new Map<string, Seguimiento>();

  public async guardar(seguimiento: Seguimiento): Promise<void> {
    this.seguimientos.set(seguimiento.id, seguimiento);
  }

  public async buscarPorId(id: string): Promise<Seguimiento | null> {
    return this.seguimientos.get(id) ?? null;
  }

  public async listarPorPersona(personaId: string): Promise<Seguimiento[]> {
    return [...this.seguimientos.values()].filter(
      (s) => s.personaId === personaId
    );
  }

  public async listarPorPersonas(personaIds: string[]): Promise<Seguimiento[]> {
    const ids = new Set(personaIds);
    return [...this.seguimientos.values()].filter((s) => ids.has(s.personaId));
  }

  public async listarPendientes(): Promise<Seguimiento[]> {
    return [...this.seguimientos.values()].filter((s) => !s.completado);
  }
}

export class InMemoryGrupoFamiliarRepository
  implements IGrupoFamiliarRepository
{
  private readonly grupos = new Map<string, GrupoFamiliar>();

  public async guardar(grupo: GrupoFamiliar): Promise<void> {
    this.grupos.set(grupo.id, grupo);
  }

  public async buscarPorId(id: string): Promise<GrupoFamiliar | null> {
    return this.grupos.get(id) ?? null;
  }

  public async buscarPorPersonaId(
    personaId: string
  ): Promise<GrupoFamiliar | null> {
    for (const grupo of this.grupos.values()) {
      if (grupo.tieneIntegrante(personaId)) {
        return grupo;
      }
    }
    return null;
  }

  public async listarTodos(): Promise<GrupoFamiliar[]> {
    return [...this.grupos.values()];
  }

  public async eliminar(id: string): Promise<void> {
    this.grupos.delete(id);
  }
}

export class FakeUnitOfWork implements IUnitOfWork {
  public transaccionesIniciadas = 0;
  public transaccionesConfirmadas = 0;
  public transaccionesRevertidas = 0;

  public readonly repos: TransactionalRepositories;

  constructor(repos?: Partial<TransactionalRepositories>) {
    this.repos = {
      personaRepository:
        repos?.personaRepository ?? new InMemoryPersonaRepository(),
      ministerioRepository:
        repos?.ministerioRepository ?? new InMemoryMinisterioRepository(),
      seguimientoRepository:
        repos?.seguimientoRepository ?? new InMemorySeguimientoRepository(),
      usuarioRepository:
        repos?.usuarioRepository ?? new InMemoryUsuarioRepository(),
      notasPastorales:
        repos?.notasPastorales ?? new InMemoryNotaPastoralRepository(),
      grupoFamiliarRepository:
        repos?.grupoFamiliarRepository ?? new InMemoryGrupoFamiliarRepository()
    };
  }

  public async runInTransaction<T>(
    work: (repos: TransactionalRepositories) => Promise<T>
  ): Promise<T> {
    this.transaccionesIniciadas += 1;
    try {
      const resultado = await work(this.repos);
      this.transaccionesConfirmadas += 1;
      return resultado;
    } catch (error) {
      this.transaccionesRevertidas += 1;
      throw error;
    }
  }
}
