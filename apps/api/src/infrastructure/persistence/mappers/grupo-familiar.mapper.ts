import {
  GrupoFamiliarRecord,
  IntegranteFamiliaRecord,
  RolFamiliarDb
} from "@prisma/client";
import { GrupoFamiliar, RolFamiliar } from "@sami/domain";

export type GrupoFamiliarConIntegrantesRecord = GrupoFamiliarRecord & {
  integrantes: IntegranteFamiliaRecord[];
};

export class GrupoFamiliarMapper {
  public static aDominio(
    registro: GrupoFamiliarConIntegrantesRecord
  ): GrupoFamiliar {
    return new GrupoFamiliar({
      id: registro.id,
      apellidoFamilia: registro.apellidoFamilia,
      notas: registro.notas,
      creadoEn: registro.creadoEn,
      integrantes: registro.integrantes.map((i) => ({
        personaId: i.personaId,
        rolFamiliar: i.rolFamiliar as RolFamiliar,
        fechaVinculacion: i.fechaVinculacion
      }))
    });
  }

  public static rolADb(rol: RolFamiliar): RolFamiliarDb {
    return rol as RolFamiliarDb;
  }
}
