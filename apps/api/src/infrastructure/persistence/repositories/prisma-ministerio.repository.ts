import { Inject, Injectable } from "@nestjs/common";
import { RolEnMinisterioDb } from "@prisma/client";
import { IMinisterioRepository, Ministerio } from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { MinisterioMapper } from "../mappers/ministerio.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaMinisterioRepository implements IMinisterioRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(ministerio: Ministerio): Promise<void> {
    const data = MinisterioMapper.aPersistencia(ministerio);

    await this.prisma.ministerioRecord.upsert({
      where: { id: data.id },
      create: data,
      update: {
        nombre: data.nombre,
        descripcion: data.descripcion,
        activo: data.activo,
        esSensible: data.esSensible,
        titularId: data.titularId,
        titularEsExcepcionAdmin: data.titularEsExcepcionAdmin,
        excepcionAprobadaPorAdminId: data.excepcionAprobadaPorAdminId,
        excepcionMotivo: data.excepcionMotivo
      }
    });

    // Sincronizar nuevas asignaciones activas sin eliminar el historial existente
    const existentes = await this.prisma.asignacionMinisterioRecord.findMany({
      where: { ministerioId: ministerio.id, activa: true }
    });
    const personasActivasEnDb = new Set(existentes.map((e) => e.personaId));

    for (const integrante of ministerio.integrantes) {
      if (integrante.activa && !personasActivasEnDb.has(integrante.personaId)) {
        await this.prisma.asignacionMinisterioRecord.create({
          data: {
            personaId: integrante.personaId,
            ministerioId: ministerio.id,
            rolEnMinisterio: integrante.rolEnMinisterio as RolEnMinisterioDb,
            activa: integrante.activa,
            fechaAsignacion: integrante.fechaAsignacion,
            asignadoPorId: integrante.asignadoPorId,
            esExcepcionAutorizada: integrante.esExcepcionAutorizada,
            autorizadoPorAdminId: integrante.autorizadoPorAdminId,
            justificacionExcepcion: integrante.justificacionExcepcion
          }
        });
      }
    }
  }

  public async buscarPorId(id: string): Promise<Ministerio | null> {
    const registro = await this.prisma.ministerioRecord.findUnique({
      where: { id },
      include: { asignaciones: true }
    });
    return registro ? MinisterioMapper.aDominio(registro) : null;
  }

  public async buscarPorNombre(nombre: string): Promise<Ministerio | null> {
    const registro = await this.prisma.ministerioRecord.findUnique({
      where: { nombre: nombre.trim() },
      include: { asignaciones: true }
    });
    return registro ? MinisterioMapper.aDominio(registro) : null;
  }

  public async listarActivos(): Promise<Ministerio[]> {
    const registros = await this.prisma.ministerioRecord.findMany({
      where: { activo: true },
      include: { asignaciones: true },
      orderBy: { nombre: "asc" }
    });
    return registros.map((r) => MinisterioMapper.aDominio(r));
  }

  public async listarPorTitular(titularId: string): Promise<Ministerio[]> {
    const registros = await this.prisma.ministerioRecord.findMany({
      where: { titularId, activo: true },
      include: { asignaciones: true },
      orderBy: { nombre: "asc" }
    });
    return registros.map((r) => MinisterioMapper.aDominio(r));
  }
}
