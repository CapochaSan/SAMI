import { Inject, Injectable } from "@nestjs/common";
import { IUsuarioRepository } from "@sami/application";
import { Email, Usuario } from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { UsuarioMapper } from "../mappers/usuario.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaUsuarioRepository implements IUsuarioRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(usuario: Usuario): Promise<void> {
    const data = UsuarioMapper.aPersistencia(usuario);
    await this.prisma.usuarioRecord.upsert({
      where: { id: data.id },
      create: data,
      update: {
        email: data.email,
        passwordHash: data.passwordHash,
        rol: data.rol,
        activo: data.activo,
        esAncianoOPastor: data.esAncianoOPastor,
        personaId: data.personaId,
        iglesiaId: data.iglesiaId,
        proveedorAuth: data.proveedorAuth,
        googleSub: data.googleSub,
        avatarUrl: data.avatarUrl,
        estadoVinculacion: data.estadoVinculacion
      }
    });
  }

  public async buscarPorId(id: string): Promise<Usuario | null> {
    const registro = await this.prisma.usuarioRecord.findUnique({
      where: { id }
    });
    return registro ? UsuarioMapper.aDominio(registro) : null;
  }

  public async buscarPorEmail(email: Email): Promise<Usuario | null> {
    const registro = await this.prisma.usuarioRecord.findUnique({
      where: { email: email.valor }
    });
    return registro ? UsuarioMapper.aDominio(registro) : null;
  }

  public async buscarPorGoogleSub(googleSub: string): Promise<Usuario | null> {
    const registro = await this.prisma.usuarioRecord.findUnique({
      where: { googleSub }
    });
    return registro ? UsuarioMapper.aDominio(registro) : null;
  }

  public async buscarPorPersonaId(personaId: string): Promise<Usuario | null> {
    const registro = await this.prisma.usuarioRecord.findUnique({
      where: { personaId }
    });
    return registro ? UsuarioMapper.aDominio(registro) : null;
  }

  public async listarActivos(): Promise<Usuario[]> {
    const registros = await this.prisma.usuarioRecord.findMany({
      where: { activo: true },
      orderBy: { email: "asc" }
    });
    return registros.map((r) => UsuarioMapper.aDominio(r));
  }

  public async listarPorIglesia(iglesiaId: string): Promise<Usuario[]> {
    const registros = await this.prisma.usuarioRecord.findMany({
      where: { iglesiaId },
      orderBy: { email: "asc" }
    });
    return registros.map((r) => UsuarioMapper.aDominio(r));
  }
}
