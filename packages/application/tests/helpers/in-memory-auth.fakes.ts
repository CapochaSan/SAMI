import {
  Email,
  EstadoPersona,
  IPersonaRepository,
  OpcionesBusquedaDifusaPersona,
  Persona,
  ResultadoBusquedaDifusaPersona,
  Telefono,
  Usuario
} from "@sami/domain";
import {
  evaluarCoincidenciaTexto,
  extraerDigitos
} from "./fuzzy-match.helper";
import {
  IPasswordHasher,
  ITokenService,
  IUsuarioRepository,
  ParTokens,
  TokenPayload
} from "../src";

export class InMemoryUsuarioRepository implements IUsuarioRepository {
  private readonly usuarios = new Map<string, Usuario>();

  public async guardar(usuario: Usuario): Promise<void> {
    this.usuarios.set(usuario.id, usuario);
  }

  public async buscarPorId(id: string): Promise<Usuario | null> {
    return this.usuarios.get(id) ?? null;
  }

  public async buscarPorEmail(email: Email): Promise<Usuario | null> {
    for (const usuario of this.usuarios.values()) {
      if (usuario.email.equals(email)) {
        return usuario;
      }
    }
    return null;
  }

  public async buscarPorPersonaId(personaId: string): Promise<Usuario | null> {
    for (const usuario of this.usuarios.values()) {
      if (usuario.personaId === personaId) {
        return usuario;
      }
    }
    return null;
  }

  public async listarActivos(): Promise<Usuario[]> {
    return [...this.usuarios.values()].filter((u) => u.activo);
  }
}

export class InMemoryPersonaRepository implements IPersonaRepository {
  private readonly personas = new Map<string, Persona>();

  public async guardar(persona: Persona): Promise<void> {
    this.personas.set(persona.id, persona);
  }

  public async buscarPorId(id: string): Promise<Persona | null> {
    return this.personas.get(id) ?? null;
  }

  public async buscarPorTelefono(telefono: Telefono): Promise<Persona | null> {
    for (const persona of this.personas.values()) {
      if (persona.telefono.equals(telefono)) {
        return persona;
      }
    }
    return null;
  }

  public async buscarPorEmail(email: Email): Promise<Persona | null> {
    for (const persona of this.personas.values()) {
      if (persona.email?.equals(email)) {
        return persona;
      }
    }
    return null;
  }

  public async listarPorEstado(estado: EstadoPersona): Promise<Persona[]> {
    return [...this.personas.values()].filter((p) => p.estado === estado);
  }

  public async listarTodas(): Promise<Persona[]> {
    return [...this.personas.values()];
  }

  public async buscarDifuso(
    opciones: OpcionesBusquedaDifusaPersona
  ): Promise<ResultadoBusquedaDifusaPersona[]> {
    const digitosConsulta = extraerDigitos(opciones.termino);
    const resultados: ResultadoBusquedaDifusaPersona[] = [];

    for (const persona of this.personas.values()) {
      if (opciones.soloActivos && persona.estado === EstadoPersona.INACTIVO) {
        continue;
      }
      if (opciones.estado && persona.estado !== opciones.estado) {
        continue;
      }

      let relevancia = Math.max(
        evaluarCoincidenciaTexto(persona.nombre, opciones.termino),
        evaluarCoincidenciaTexto(persona.apellido, opciones.termino),
        evaluarCoincidenciaTexto(persona.nombreCompleto, opciones.termino)
      );

      if (digitosConsulta.length >= 3) {
        const digitosTel = extraerDigitos(persona.telefono.valor);
        if (digitosTel.includes(digitosConsulta)) {
          relevancia = Math.max(relevancia, 0.92);
        }
      }

      if (relevancia > 0) {
        resultados.push({ persona, relevancia });
      }
    }

    return resultados
      .sort((a, b) => b.relevancia - a.relevancia)
      .slice(0, opciones.limite);
  }
}

export class FakePasswordHasher implements IPasswordHasher {
  public async hash(passwordPlano: string): Promise<string> {
    return `hashed::${passwordPlano}`;
  }

  public async comparar(
    passwordPlano: string,
    passwordHash: string
  ): Promise<boolean> {
    return passwordHash === `hashed::${passwordPlano}`;
  }
}

export class FakeTokenService implements ITokenService {
  public ultimoPayloadEmitido: TokenPayload | null = null;

  public async generarTokens(payload: TokenPayload): Promise<ParTokens> {
    this.ultimoPayloadEmitido = payload;
    return {
      accessToken: `access.${payload.sub}.${payload.rol}`,
      refreshToken: `refresh.${payload.sub}.${payload.rol}`,
      expiresIn: 900
    };
  }

  public async verificarAccessToken(_token: string): Promise<TokenPayload> {
    if (!this.ultimoPayloadEmitido) {
      throw new Error("Token inválido");
    }
    return this.ultimoPayloadEmitido;
  }
}
