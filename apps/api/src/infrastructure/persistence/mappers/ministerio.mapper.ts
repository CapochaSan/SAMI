import {
  AsignacionMinisterioRecord,
  MinisterioRecord
} from "@prisma/client";
import {
  AsignacionMinisterio,
  ConfiguracionPestanasMinisterio,
  Ministerio,
  MinisterioFactory,
  normalizarRolEnMinisterio
} from "@sami/domain";

export type MinisterioConAsignacionesRecord = MinisterioRecord & {
  asignaciones: AsignacionMinisterioRecord[];
};

export class MinisterioMapper {
  public static aDominio(
    registro: MinisterioConAsignacionesRecord
  ): Ministerio {
    const integrantes: AsignacionMinisterio[] = registro.asignaciones.map(
      (a) => ({
        personaId: a.personaId,
        ministerioId: a.ministerioId,
        rolEnMinisterio: normalizarRolEnMinisterio(a.rolEnMinisterio),
        fechaAsignacion: a.fechaAsignacion,
        asignadoPorId: a.asignadoPorId,
        esExcepcionAutorizada: a.esExcepcionAutorizada,
        autorizadoPorAdminId: a.autorizadoPorAdminId,
        justificacionExcepcion: a.justificacionExcepcion,
        activa: a.activa,
        suspendidaPorDisciplina: a.suspendidaPorDisciplina
      })
    );

    return MinisterioFactory.reconstruir({
      id: registro.id,
      nombre: registro.nombre,
      descripcion: registro.descripcion,
      activo: registro.activo,
      esSensible: registro.esSensible,
      soloSiervos: registro.soloSiervos,
      admiteSubgrupos: registro.admiteSubgrupos,
      configuracionPestanas:
        (registro.configuracionPestanas as ConfiguracionPestanasMinisterio | null) ??
        null,
      colorAcento: registro.colorAcento,
      logoUrl: registro.logoUrl,
      titularId: registro.titularId,
      titularEsExcepcionAdmin: registro.titularEsExcepcionAdmin,
      excepcionAprobadaPorAdminId: registro.excepcionAprobadaPorAdminId,
      excepcionMotivo: registro.excepcionMotivo,
      integrantes
    });
  }

  public static aPersistencia(ministerio: Ministerio) {
    return {
      id: ministerio.id,
      nombre: ministerio.nombre,
      descripcion: ministerio.descripcion,
      activo: ministerio.activo,
      esSensible: ministerio.esSensible,
      soloSiervos: ministerio.soloSiervos,
      admiteSubgrupos: ministerio.admiteSubgrupos,
      configuracionPestanas: ministerio.configuracionPestanas ?? undefined,
      colorAcento: ministerio.colorAcento,
      logoUrl: ministerio.logoUrl,
      titularId: ministerio.titularId,
      titularEsExcepcionAdmin: ministerio.titularEsExcepcionAdmin,
      excepcionAprobadaPorAdminId: ministerio.excepcionAprobadaPorAdminId,
      excepcionMotivo: ministerio.excepcionMotivo
    };
  }
}
