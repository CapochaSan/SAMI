import {
  AccesoCompartidoNota as AccesoCompartidoNotaPrisma,
  AuditoriaAccesoConfidencial as AuditoriaAccesoConfidencialPrisma,
  CategoriaNotaConfidencialDb,
  NotaPastoralConfidencial as NotaPastoralConfidencialPrisma,
  TipoEventoAuditoriaConfidencialDb
} from "@prisma/client";
import {
  AccesoCompartido,
  AuditoriaAccesoConfidencial,
  CategoriaNotaConfidencial,
  NotaPastoralConfidencial,
  TipoEventoAuditoriaConfidencial
} from "@sami/domain";

export type NotaConfidencialConAccesosPrisma = NotaPastoralConfidencialPrisma & {
  accesosCompartidos: AccesoCompartidoNotaPrisma[];
};

export class NotaPastoralMapper {
  public static aDominio(
    registro: NotaConfidencialConAccesosPrisma
  ): NotaPastoralConfidencial {
    const accesos = registro.accesosCompartidos.map(
      (a) =>
        new AccesoCompartido({
          id: a.id,
          notaId: a.notaId,
          destinatarioUsuarioId: a.usuarioDestinatarioId,
          otorgadoPorUsuarioId: a.otorgadoPorUsuarioId,
          motivo: a.motivo,
          fechaOtorgamiento: a.fechaOtorgamiento,
          activo: a.activo,
          fechaRevocacion: a.fechaRevocacion,
          motivoRevocacion: a.motivoRevocacion
        })
    );

    return new NotaPastoralConfidencial({
      id: registro.id,
      personaId: registro.personaId,
      autorUsuarioId: registro.autorUsuarioId,
      contenidoCifrado: registro.contenidoCifrado,
      categoria: registro.categoria as CategoriaNotaConfidencial,
      fechaCreacion: registro.fechaCreacion,
      accesosCompartidos: accesos
    });
  }

  public static aPersistenciaNota(nota: NotaPastoralConfidencial) {
    return {
      id: nota.id,
      personaId: nota.personaId,
      autorUsuarioId: nota.autorUsuarioId,
      categoria: nota.categoria as CategoriaNotaConfidencialDb,
      contenidoCifrado: nota.contenidoCifrado,
      fechaCreacion: nota.fechaCreacion
    };
  }

  public static aPersistenciaAcceso(acceso: AccesoCompartido) {
    return {
      id: acceso.id,
      notaId: acceso.notaId,
      usuarioDestinatarioId: acceso.destinatarioUsuarioId,
      otorgadoPorUsuarioId: acceso.otorgadoPorUsuarioId,
      motivo: acceso.motivo,
      activo: acceso.activo,
      fechaOtorgamiento: acceso.fechaOtorgamiento,
      fechaRevocacion: acceso.fechaRevocacion,
      motivoRevocacion: acceso.motivoRevocacion
    };
  }

  public static auditoriaADominio(
    registro: AuditoriaAccesoConfidencialPrisma
  ): AuditoriaAccesoConfidencial {
    return new AuditoriaAccesoConfidencial({
      id: registro.id,
      notaId: registro.notaId,
      personaId: registro.personaId,
      actorUsuarioId: registro.actorUsuarioId,
      destinatarioUsuarioId: registro.destinatarioUsuarioId,
      tipoEvento: registro.tipoEvento as TipoEventoAuditoriaConfidencial,
      fecha: registro.fechaEvento,
      motivoOperacion: registro.motivoOperacion
    });
  }

  public static auditoriaAPersistencia(evento: AuditoriaAccesoConfidencial) {
    return {
      id: evento.id,
      notaId: evento.notaId,
      personaId: evento.personaId,
      actorUsuarioId: evento.actorUsuarioId,
      destinatarioUsuarioId: evento.destinatarioUsuarioId,
      tipoEvento: evento.tipoEvento as TipoEventoAuditoriaConfidencialDb,
      fechaEvento: evento.fecha,
      motivoOperacion: evento.motivoOperacion
    };
  }
}
