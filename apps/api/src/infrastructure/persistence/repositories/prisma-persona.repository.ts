import { Inject, Injectable } from "@nestjs/common";
import { EstadoPersonaDb } from "@prisma/client";
import {
  Email,
  EstadoPersona,
  IPersonaRepository,
  Persona,
  Telefono
} from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { PersonaMapper } from "../mappers/persona.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaPersonaRepository implements IPersonaRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(persona: Persona): Promise<void> {
    const data = PersonaMapper.aPersistencia(persona);
    await this.prisma.personaRecord.upsert({
      where: { id: data.id },
      create: data,
      update: {
        nombre: data.nombre,
        apellido: data.apellido,
        telefonoNormalizado: data.telefonoNormalizado,
        email: data.email,
        fechaNacimiento: data.fechaNacimiento,
        estado: data.estado,
        estadoPrevio: data.estadoPrevio,
        fechaBautismo: data.fechaBautismo,
        bautismoAprobadoPorId: data.bautismoAprobadoPorId,
        tipoIncorporacion: data.tipoIncorporacion,
        iglesiaOrigen: data.iglesiaOrigen
      }
    });
  }

  public async buscarPorId(id: string): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findUnique({
      where: { id }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async buscarPorTelefono(telefono: Telefono): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findFirst({
      where: { telefonoNormalizado: telefono.valor }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async buscarPorEmail(email: Email): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findUnique({
      where: { email: email.valor }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async listarPorEstado(estado: EstadoPersona): Promise<Persona[]> {
    const registros = await this.prisma.personaRecord.findMany({
      where: { estado: estado as EstadoPersonaDb },
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => PersonaMapper.aDominio(r));
  }

  public async listarTodas(): Promise<Persona[]> {
    const registros = await this.prisma.personaRecord.findMany({
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => PersonaMapper.aDominio(r));
  }
}
