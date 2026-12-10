import {
  EstadoPersonaDb,
  EstadoTareaSeguimientoDb,
  SeguimientoOperativo,
  TipoSeguimientoDb
} from "@prisma/client";
import { EstadoPersona, Seguimiento, TipoSeguimiento } from "@sami/domain";

export class SeguimientoMapper {
  public static aDominio(registro: SeguimientoOperativo): Seguimiento {
    return new Seguimiento({
      id: registro.id,
      personaId: registro.personaId,
      tipo: registro.tipo as TipoSeguimiento,
      fecha: registro.fecha,
      autorId: registro.autorId,
      nota: registro.nota,
      estadoAnterior: (registro.estadoAnterior as EstadoPersona | null) ?? null,
      estadoNuevo: (registro.estadoNuevo as EstadoPersona | null) ?? null,
      completado: registro.estadoTarea === EstadoTareaSeguimientoDb.COMPLETADA,
      fechaCompletado: registro.fechaCompletado
    });
  }

  public static aPersistencia(seguimiento: Seguimiento) {
    return {
      id: seguimiento.id,
      personaId: seguimiento.personaId,
      tipo: seguimiento.tipo as TipoSeguimientoDb,
      estadoTarea: seguimiento.completado
        ? EstadoTareaSeguimientoDb.COMPLETADA
        : EstadoTareaSeguimientoDb.PENDIENTE,
      fecha: seguimiento.fecha,
      autorId: seguimiento.autorId,
      nota: seguimiento.nota,
      estadoAnterior:
        (seguimiento.estadoAnterior as EstadoPersonaDb | null) ?? null,
      estadoNuevo: (seguimiento.estadoNuevo as EstadoPersonaDb | null) ?? null,
      fechaCompletado: seguimiento.fechaCompletado
    };
  }
}
