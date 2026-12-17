import { Inject, Injectable } from "@nestjs/common";
import {
  AuditoriaAccesoConfidencial,
  INotaPastoralRepository,
  NotaPastoralConfidencial,
  ReglaComparticionConsejeria
} from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { NotaPastoralMapper } from "../mappers/nota-pastoral.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaNotaPastoralRepository implements INotaPastoralRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(nota: NotaPastoralConfidencial): Promise<void> {
    const notaData = NotaPastoralMapper.aPersistenciaNota(nota);

    await this.prisma.notaPastoralConfidencial.upsert({
      where: { id: notaData.id },
      create: notaData,
      update: {
        categoria: notaData.categoria,
        procesoId: notaData.procesoId,
        contenidoCifrado: notaData.contenidoCifrado,
        archivada: notaData.archivada,
        fechaArchivado: notaData.fechaArchivado,
        eliminada: notaData.eliminada,
        fechaEliminacion: notaData.fechaEliminacion
      }
    });

    // Sincronizar historial inmutable de ACL (borrado lógico vía activo=false + fechaRevocacion)
    for (const acceso of nota.accesosCompartidos) {
      const accesoData = NotaPastoralMapper.aPersistenciaAcceso(acceso);
      await this.prisma.accesoCompartidoNota.upsert({
        where: { id: accesoData.id },
        create: accesoData,
        update: {
          activo: accesoData.activo,
          reglaComparticionId: accesoData.reglaComparticionId,
          fechaAceptacionConfidencialidad:
            accesoData.fechaAceptacionConfidencialidad,
          fechaRevocacion: accesoData.fechaRevocacion,
          motivoRevocacion: accesoData.motivoRevocacion
        }
      });
    }
  }

  public async buscarPorId(
    id: string
  ): Promise<NotaPastoralConfidencial | null> {
    const registro = await this.prisma.notaPastoralConfidencial.findUnique({
      where: { id },
      include: { accesosCompartidos: true }
    });
    return registro && !registro.eliminada
      ? NotaPastoralMapper.aDominio(registro)
      : null;
  }

  public async listarPorPersona(
    personaId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: { personaId, eliminada: false },
      include: { accesosCompartidos: true },
      orderBy: { fechaCreacion: "desc" }
    });
    return registros.map((r) => NotaPastoralMapper.aDominio(r));
  }

  /**
   * RN-06: Filtra directamente a nivel de consulta SQL/Prisma para traer únicamente notas donde
   * el solicitante es el autor exclusivo o posee un AccesoCompartidoNota con activo = true.
   */
  public async buscarPorPersonaParaUsuario(
    personaId: string,
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: {
        eliminada: false,
        AND: [
          {
            OR: [
              { personaId },
              {
                proceso: {
                  participantes: {
                    some: { personaId }
                  }
                }
              }
            ]
          },
          {
            OR: [
              { autorUsuarioId: solicitanteId },
              {
                accesosCompartidos: {
                  some: {
                    usuarioDestinatarioId: solicitanteId,
                    activo: true
                  }
                }
              }
            ]
          }
        ]
      },
      include: { accesosCompartidos: true },
      orderBy: { fechaCreacion: "desc" }
    });

    return registros.map((r) => NotaPastoralMapper.aDominio(r));
  }

  public async buscarAutorizadasParaUsuario(
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: {
        eliminada: false,
        OR: [
          { autorUsuarioId: solicitanteId },
          {
            accesosCompartidos: {
              some: {
                usuarioDestinatarioId: solicitanteId,
                activo: true
              }
            }
          }
        ]
      },
      include: { accesosCompartidos: true },
      orderBy: { fechaCreacion: "desc" }
    });

    return registros.map((r) => NotaPastoralMapper.aDominio(r));
  }

  public async listarNotasPorIds(
    ids: string[]
  ): Promise<NotaPastoralConfidencial[]> {
    if (ids.length === 0) return [];
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: { id: { in: ids }, eliminada: false },
      include: { accesosCompartidos: true }
    });
    return registros.map((r) => NotaPastoralMapper.aDominio(r));
  }

  public async listarNotasPorReglaComparticion(
    reglaId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: {
        accesosCompartidos: {
          some: { reglaComparticionId: reglaId }
        }
      },
      include: { accesosCompartidos: true }
    });
    return registros.map((r) => NotaPastoralMapper.aDominio(r));
  }

  public async guardarReglaComparticion(
    regla: ReglaComparticionConsejeria
  ): Promise<void> {
    const data = NotaPastoralMapper.reglaAPersistencia(regla);
    await this.prisma.reglaComparticionConsejeriaRecord.upsert({
      where: { id: data.id },
      create: data,
      update: {
        activa: data.activa,
        fechaRevocacion: data.fechaRevocacion,
        revocadoPorUsuarioId: data.revocadoPorUsuarioId,
        motivoRevocacion: data.motivoRevocacion,
        fechaAceptacionConfidencialidad: data.fechaAceptacionConfidencialidad
      }
    });
  }

  public async buscarReglaComparticionPorId(
    id: string
  ): Promise<ReglaComparticionConsejeria | null> {
    const registro =
      await this.prisma.reglaComparticionConsejeriaRecord.findUnique({
        where: { id }
      });
    return registro ? NotaPastoralMapper.reglaADominio(registro) : null;
  }

  public async listarReglasPorAutor(
    autorUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    const registros =
      await this.prisma.reglaComparticionConsejeriaRecord.findMany({
        where: { autorUsuarioId },
        orderBy: { fechaCreacion: "desc" }
      });
    return registros.map((r) => NotaPastoralMapper.reglaADominio(r));
  }

  public async listarReglasPorDestinatario(
    destinatarioUsuarioId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    const registros =
      await this.prisma.reglaComparticionConsejeriaRecord.findMany({
        where: { destinatarioUsuarioId },
        orderBy: { fechaCreacion: "desc" }
      });
    return registros.map((r) => NotaPastoralMapper.reglaADominio(r));
  }

  public async listarReglasFuturasActivas(
    autorUsuarioId: string,
    personaId: string
  ): Promise<ReglaComparticionConsejeria[]> {
    const registros =
      await this.prisma.reglaComparticionConsejeriaRecord.findMany({
        where: {
          autorUsuarioId,
          personaId,
          incluirFuturasNotas: true,
          activa: true
        }
      });
    return registros.map((r) => NotaPastoralMapper.reglaADominio(r));
  }

  public async registrarAuditoria(
    evento: AuditoriaAccesoConfidencial
  ): Promise<void> {
    const data = NotaPastoralMapper.auditoriaAPersistencia(evento);
    await this.prisma.auditoriaAccesoConfidencial.create({ data });
  }

  public async listarAuditoriaPorNota(
    notaId: string
  ): Promise<AuditoriaAccesoConfidencial[]> {
    const registros = await this.prisma.auditoriaAccesoConfidencial.findMany({
      where: { notaId },
      orderBy: { fechaEvento: "asc" }
    });
    return registros.map((r) => NotaPastoralMapper.auditoriaADominio(r));
  }
}
