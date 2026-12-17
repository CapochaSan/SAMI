import {
  ConfiguracionPestanasMinisterio,
  Ministerio,
  MinisterioProps,
  OpcionesAsignarTitular
} from "../entities/ministerio.entity";
import { Persona } from "../entities/persona.entity";

export interface CrearMinisterioParams {
  id?: string;
  nombre: string;
  descripcion?: string;
  esSensible?: boolean;
  soloSiervos?: boolean;
  admiteSubgrupos?: boolean;
  configuracionPestanas?: ConfiguracionPestanasMinisterio | null;
  titular?: Persona;
  opcionesTitular?: OpcionesAsignarTitular;
}

export class MinisterioFactory {
  public static crear(params: CrearMinisterioParams): Ministerio {
    const ministerio = new Ministerio({
      id: params.id,
      nombre: params.nombre,
      descripcion: params.descripcion,
      esSensible: params.esSensible ?? false,
      soloSiervos: params.soloSiervos ?? false,
      admiteSubgrupos: params.admiteSubgrupos ?? false,
      configuracionPestanas: params.configuracionPestanas ?? null,
      activo: true
    });

    if (params.titular) {
      ministerio.asignarTitular(params.titular, params.opcionesTitular);
    }

    return ministerio;
  }

  public static reconstruir(props: MinisterioProps): Ministerio {
    return new Ministerio(props);
  }
}
