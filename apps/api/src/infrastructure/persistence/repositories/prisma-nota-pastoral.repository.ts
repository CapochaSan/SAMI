import { Inject, Injectable } from "@nestjs/common";
import {
  AuditoriaAccesoConfidencial,
  INotaPastoralRepository,
  NotaPastoralConfidencial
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
        contenidoCifrado: notaData.contenidoCifrado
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
    return registro ? NotaPastoralMapper.aDominio(registro) : null;
  }

  public async listarPorPersona(
    personaId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: { personaId },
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
        personaId,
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

  public async buscarAutorizadasParaUsuario(
    solicitanteId: string
  ): Promise<NotaPastoralConfidencial[]> {
    const registros = await this.prisma.notaPastoralConfidencial.findMany({
      where: {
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
