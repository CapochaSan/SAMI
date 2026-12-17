import {
  AccesoCompartidoNota as AccesoCompartidoNotaPrisma,
  AuditoriaAccesoConfidencial as AuditoriaAccesoConfidencialPrisma,
  CategoriaNotaConfidencialDb,
  NotaPastoralConfidencial as NotaPastoralConfidencialPrisma,
  ReglaComparticionConsejeriaRecord as ReglaComparticionPrisma,
  TipoAlcanceComparticionDb,
  TipoEventoAuditoriaConfidencialDb
} from "@prisma/client";
import {
  AccesoCompartido,
  AuditoriaAccesoConfidencial,
  CategoriaNotaConfidencial,
  NotaPastoralConfidencial,
  ReglaComparticionConsejeria,
  TipoAlcanceComparticion,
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
          reglaComparticionId: a.reglaComparticionId,
          motivo: a.motivo,
          fechaOtorgamiento: a.fechaOtorgamiento,
          fechaAceptacionConfidencialidad: a.fechaAceptacionConfidencialidad,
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
      procesoId: registro.procesoId,
      archivada: registro.archivada,
      fechaArchivado: registro.fechaArchivado,
      eliminada: registro.eliminada,
      fechaEliminacion: registro.fechaEliminacion,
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
      procesoId: nota.procesoId,
      contenidoCifrado: nota.contenidoCifrado,
      archivada: nota.archivada,
      fechaArchivado: nota.fechaArchivado,
      eliminada: nota.eliminada,
      fechaEliminacion: nota.fechaEliminacion,
      fechaCreacion: nota.fechaCreacion
    };
  }

  public static aPersistenciaAcceso(acceso: AccesoCompartido) {
    return {
      id: acceso.id,
      notaId: acceso.notaId,
      usuarioDestinatarioId: acceso.destinatarioUsuarioId,
      otorgadoPorUsuarioId: acceso.otorgadoPorUsuarioId,
      reglaComparticionId: acceso.reglaComparticionId,
      motivo: acceso.motivo,
      activo: acceso.activo,
      fechaOtorgamiento: acceso.fechaOtorgamiento,
      fechaAceptacionConfidencialidad: acceso.fechaAceptacionConfidencialidad,
      fechaRevocacion: acceso.fechaRevocacion,
      motivoRevocacion: acceso.motivoRevocacion
    };
  }

  public static reglaADominio(
    registro: ReglaComparticionPrisma
  ): ReglaComparticionConsejeria {
    return new ReglaComparticionConsejeria({
      id: registro.id,
      autorUsuarioId: registro.autorUsuarioId,
      destinatarioUsuarioId: registro.destinatarioUsuarioId,
      tipoAlcance: registro.tipoAlcance as TipoAlcanceComparticion,
      personaId: registro.personaId,
      ministerioId: registro.ministerioId,
      etiquetaResumen: registro.etiquetaResumen,
      incluirFuturasNotas: registro.incluirFuturasNotas,
      motivo: registro.motivo,
      activa: registro.activa,
      fechaCreacion: registro.fechaCreacion,
      fechaRevocacion: registro.fechaRevocacion,
      revocadoPorUsuarioId: registro.revocadoPorUsuarioId,
      motivoRevocacion: registro.motivoRevocacion,
      fechaAceptacionConfidencialidad: registro.fechaAceptacionConfidencialidad
    });
  }

  public static reglaAPersistencia(regla: ReglaComparticionConsejeria) {
    return {
      id: regla.id,
      autorUsuarioId: regla.autorUsuarioId,
      destinatarioUsuarioId: regla.destinatarioUsuarioId,
      tipoAlcance: regla.tipoAlcance as TipoAlcanceComparticionDb,
      personaId: regla.personaId,
      ministerioId: regla.ministerioId,
      etiquetaResumen: regla.etiquetaResumen,
      incluirFuturasNotas: regla.incluirFuturasNotas,
      motivo: regla.motivo,
      activa: regla.activa,
      fechaCreacion: regla.fechaCreacion,
      fechaRevocacion: regla.fechaRevocacion,
      revocadoPorUsuarioId: regla.revocadoPorUsuarioId,
      motivoRevocacion: regla.motivoRevocacion,
      fechaAceptacionConfidencialidad: regla.fechaAceptacionConfidencialidad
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
