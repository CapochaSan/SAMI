import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export const RolFamiliar = {
  PADRE: "PADRE",
  MADRE: "MADRE",
  ESPOSO: "ESPOSO",
  ESPOSA: "ESPOSA",
  HIJO: "HIJO",
  INTEGRANTE: "INTEGRANTE"
} as const;

export type RolFamiliar = (typeof RolFamiliar)[keyof typeof RolFamiliar];

export interface IntegranteFamilia {
  readonly personaId: string;
  readonly rolFamiliar: RolFamiliar;
  readonly fechaVinculacion: Date;
}

export interface GrupoFamiliarProps {
  id?: string;
  apellidoFamilia: string;
  notas?: string | null;
  integrantes?: IntegranteFamilia[];
  creadoEn?: Date;
}

export class GrupoFamiliar {
  public readonly id: string;
  private _apellidoFamilia: string;
  private _notas: string | null;
  private readonly _integrantes: IntegranteFamilia[];
  public readonly creadoEn: Date;

  constructor(props: GrupoFamiliarProps) {
    const apellidoLimpio = props.apellidoFamilia?.trim() ?? "";
    if (apellidoLimpio.length < 2) {
      throw new DomainError(
        "GRUPO_FAMILIAR_INVALIDO",
        "Por favor, ingresá el apellido o nombre de la familia (al menos 2 caracteres)."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this._apellidoFamilia = apellidoLimpio;
    this._notas = props.notas?.trim() || null;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
    this._integrantes = [];

    if (props.integrantes) {
      for (const integrante of props.integrantes) {
        this.agregarIntegrante(
          integrante.personaId,
          integrante.rolFamiliar,
          integrante.fechaVinculacion
        );
      }
    }
  }

  public get apellidoFamilia(): string {
    return this._apellidoFamilia;
  }

  public get notas(): string | null {
    return this._notas;
  }

  public get integrantes(): readonly IntegranteFamilia[] {
    return [...this._integrantes];
  }

  public tieneIntegrante(personaId: string): boolean {
    return this._integrantes.some((i) => i.personaId === personaId);
  }

  public actualizarDatos(datos: {
    apellidoFamilia?: string;
    notas?: string | null;
  }): void {
    if (datos.apellidoFamilia !== undefined) {
      const limpio = datos.apellidoFamilia.trim();
      if (limpio.length < 2) {
        throw new DomainError(
          "GRUPO_FAMILIAR_INVALIDO",
          "El apellido o nombre de la familia debe tener al menos 2 caracteres."
        );
      }
      this._apellidoFamilia = limpio;
    }

    if (datos.notas !== undefined) {
      this._notas = datos.notas?.trim() || null;
    }
  }

  public agregarIntegrante(
    personaId: string,
    rolFamiliar: RolFamiliar,
    fechaVinculacion: Date = new Date()
  ): IntegranteFamilia {
    const idLimpio = personaId?.trim() ?? "";
    if (!idLimpio) {
      throw new DomainError(
        "GRUPO_FAMILIAR_INVALIDO",
        "Debés indicar una persona válida para sumar al grupo familiar."
      );
    }

    if (this.tieneIntegrante(idLimpio)) {
      throw new DomainError(
        "INTEGRANTE_FAMILIA_DUPLICADO",
        `Esta persona ya forma parte del grupo familiar "${this._apellidoFamilia}".`
      );
    }

    const nuevo: IntegranteFamilia = {
      personaId: idLimpio,
      rolFamiliar,
      fechaVinculacion: new Date(fechaVinculacion.getTime())
    };

    this._integrantes.push(nuevo);
    return nuevo;
  }

  public actualizarRolIntegrante(
    personaId: string,
    nuevoRol: RolFamiliar
  ): IntegranteFamilia {
    const idx = this._integrantes.findIndex((i) => i.personaId === personaId);
    if (idx === -1) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        `La persona indicada no pertenece al grupo familiar "${this._apellidoFamilia}".`
      );
    }

    const actual = this._integrantes[idx]!;
    const actualizado: IntegranteFamilia = {
      ...actual,
      rolFamiliar: nuevoRol
    };
    this._integrantes[idx] = actualizado;
    return actualizado;
  }

  public quitarIntegrante(personaId: string): void {
    const idx = this._integrantes.findIndex((i) => i.personaId === personaId);
    if (idx === -1) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        `La persona indicada no pertenece al grupo familiar "${this._apellidoFamilia}".`
      );
    }
    this._integrantes.splice(idx, 1);
  }
}
