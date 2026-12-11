import { Inject, Injectable } from "@nestjs/common";
import { EstadoInvitacionDb, RolSistemaDb } from "@prisma/client";
import {
  CodigoVerificacionEmail,
  Email,
  EstadoInvitacion,
  ICodigoVerificacionRepository,
  Iglesia,
  IIglesiaRepository,
  IInvitacionIglesiaRepository,
  InvitacionIglesia,
  RolSistema
} from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaIglesiaRepository implements IIglesiaRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(iglesia: Iglesia): Promise<void> {
    await this.prisma.iglesiaRecord.upsert({
      where: { id: iglesia.id },
      create: {
        id: iglesia.id,
        nombre: iglesia.nombre,
        localidad: iglesia.localidad,
        activo: iglesia.activo,
        creadoEn: iglesia.creadoEn
      },
      update: {
        nombre: iglesia.nombre,
        localidad: iglesia.localidad,
        activo: iglesia.activo
      }
    });
  }

  public async buscarPorId(id: string): Promise<Iglesia | null> {
    const r = await this.prisma.iglesiaRecord.findUnique({ where: { id } });
    if (!r) return null;
    return new Iglesia({
      id: r.id,
      nombre: r.nombre,
      localidad: r.localidad,
      activo: r.activo,
      creadoEn: r.creadoEn
    });
  }

  public async listarActivas(): Promise<Iglesia[]> {
    const registros = await this.prisma.iglesiaRecord.findMany({
      where: { activo: true },
      orderBy: { nombre: "asc" }
    });
    return registros.map(
      (r) =>
        new Iglesia({
          id: r.id,
          nombre: r.nombre,
          localidad: r.localidad,
          activo: r.activo,
          creadoEn: r.creadoEn
        })
    );
  }
}

@Injectable()
export class PrismaInvitacionIglesiaRepository
  implements IInvitacionIglesiaRepository
{
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  private mapear(r: {
    id: string;
    emailInvitado: string;
    iglesiaId: string;
    rolAsignado: RolSistemaDb;
    personaIdOpcional: string | null;
    invitadoPorUsuarioId: string;
    token: string;
    estado: EstadoInvitacionDb;
    fechaExpiracion: Date;
    creadoEn: Date;
  }): InvitacionIglesia {
    return new InvitacionIglesia({
      id: r.id,
      emailInvitado: Email.crear(r.emailInvitado),
      iglesiaId: r.iglesiaId,
      rolAsignado: r.rolAsignado as RolSistema,
      personaIdOpcional: r.personaIdOpcional,
      invitadoPorUsuarioId: r.invitadoPorUsuarioId,
      token: r.token,
      estado: r.estado as EstadoInvitacion,
      fechaExpiracion: r.fechaExpiracion,
      creadoEn: r.creadoEn
    });
  }

  public async guardar(inv: InvitacionIglesia): Promise<void> {
    await this.prisma.invitacionIglesiaRecord.upsert({
      where: { id: inv.id },
      create: {
        id: inv.id,
        emailInvitado: inv.emailInvitado.valor,
        iglesiaId: inv.iglesiaId,
        rolAsignado: inv.rolAsignado as RolSistemaDb,
        personaIdOpcional: inv.personaIdOpcional,
        invitadoPorUsuarioId: inv.invitadoPorUsuarioId,
        token: inv.token,
        estado: inv.estado as EstadoInvitacionDb,
        fechaExpiracion: inv.fechaExpiracion,
        creadoEn: inv.creadoEn
      },
      update: {
        estado: inv.estado as EstadoInvitacionDb
      }
    });
  }

  public async buscarPorId(id: string): Promise<InvitacionIglesia | null> {
    const r = await this.prisma.invitacionIglesiaRecord.findUnique({
      where: { id }
    });
    return r ? this.mapear(r) : null;
  }

  public async buscarPorToken(
    token: string
  ): Promise<InvitacionIglesia | null> {
    const r = await this.prisma.invitacionIglesiaRecord.findUnique({
      where: { token }
    });
    return r ? this.mapear(r) : null;
  }

  public async buscarPendientesPorEmail(
    email: Email
  ): Promise<InvitacionIglesia[]> {
    const registros = await this.prisma.invitacionIglesiaRecord.findMany({
      where: {
        emailInvitado: email.valor,
        estado: EstadoInvitacionDb.PENDIENTE
      },
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => this.mapear(r));
  }

  public async listarPorIglesia(
    iglesiaId: string
  ): Promise<InvitacionIglesia[]> {
    const registros = await this.prisma.invitacionIglesiaRecord.findMany({
      where: { iglesiaId },
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => this.mapear(r));
  }
}

@Injectable()
export class PrismaCodigoVerificacionRepository
  implements ICodigoVerificacionRepository
{
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(codigo: CodigoVerificacionEmail): Promise<void> {
    await this.prisma.codigoVerificacionEmailRecord.upsert({
      where: { id: codigo.id },
      create: {
        id: codigo.id,
        email: codigo.email.valor,
        codigoHash: codigo.codigoHash,
        expiracion: codigo.expiracion,
        intentos: codigo.intentos,
        usado: codigo.usado,
        creadoEn: codigo.creadoEn
      },
      update: {
        intentos: codigo.intentos,
        usado: codigo.usado
      }
    });
  }

  public async buscarUltimoActivoPorEmail(
    email: Email
  ): Promise<CodigoVerificacionEmail | null> {
    const r = await this.prisma.codigoVerificacionEmailRecord.findFirst({
      where: {
        email: email.valor,
        usado: false
      },
      orderBy: { creadoEn: "desc" }
    });
    if (!r) return null;
    return new CodigoVerificacionEmail({
      id: r.id,
      email: Email.crear(r.email),
      codigoHash: r.codigoHash,
      expiracion: r.expiracion,
      intentos: r.intentos,
      usado: r.usado,
      creadoEn: r.creadoEn
    });
  }

  public async contarSolicitudesRecientes(
    email: Email,
    desde: Date
  ): Promise<number> {
    return this.prisma.codigoVerificacionEmailRecord.count({
      where: {
        email: email.valor,
        creadoEn: { gte: desde }
      }
    });
  }
}
