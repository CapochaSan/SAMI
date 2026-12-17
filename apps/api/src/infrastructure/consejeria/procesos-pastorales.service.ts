import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  CompartirLoteNotasConfidencialesUseCase,
  ICipherService,
  IUsuarioRepository
} from "@sami/application";
import {
  ActualizarProcesoPastoralDto,
  ConcluirProcesoPastoralDto,
  CrearProcesoPastoralDto,
  ProcesoPastoralResumenDto
} from "@sami/contracts";
import {
  AccesoConfidencialDenegadoError,
  DomainError,
  EstadoProcesoPastoral,
  ProcesoPastoral
} from "@sami/domain";
import { USUARIO_REPOSITORY } from "../auth/auth.tokens";
import { CIPHER_SERVICE } from "../persistence/persistence.tokens";
import { PrismaService } from "../prisma/prisma.service";

function parsearFechaOpcional(raw?: string | null): Date | null {
  if (!raw || !raw.trim()) return null;
  const limpio = raw.trim();
  const sinZona = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(limpio);
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(limpio);
  const d = new Date(
    soloFecha
      ? `${limpio}T12:00:00-03:00`
      : sinZona
        ? `${limpio}-03:00`
        : limpio
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

@Injectable()
export class ProcesosPastoralesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CIPHER_SERVICE) private readonly cipher: ICipherService,
    @Inject(CompartirLoteNotasConfidencialesUseCase)
    private readonly compartirLoteUseCase: CompartirLoteNotasConfidencialesUseCase,
    @Optional()
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository?: IUsuarioRepository
  ) {}

  private async verificarAutorAncianoOPastor(usuarioId: string) {
    if (!this.usuarioRepository) return;
    const usuario = await this.usuarioRepository.buscarPorId(usuarioId);
    if (!usuario || !usuario.activo || !usuario.esAncianoOPastor) {
      throw new AccesoConfidencialDenegadoError(
        "Solo un Pastor o Anciano habilitado puede crear o gestionar procesos pastorales."
      );
    }
  }

  public async listarParaUsuario(
    solicitanteUsuarioId: string,
    iglesiaId: string
  ): Promise<ProcesoPastoralResumenDto[]> {
    if (typeof this.prisma?.procesoPastoralRecord?.findMany !== "function") {
      return [];
    }

    const registros = await this.prisma.procesoPastoralRecord.findMany({
      where: {
        iglesiaId,
        OR: [
          { autorUsuarioId: solicitanteUsuarioId },
          {
            notas: {
              some: {
                eliminada: false,
                accesosCompartidos: {
                  some: {
                    usuarioDestinatarioId: solicitanteUsuarioId,
                    activo: true
                  }
                }
              }
            }
          }
        ]
      },
      include: {
        participantes: {
          include: {
            persona: {
              select: { id: true, nombre: true, apellido: true }
            }
          }
        },
        _count: {
          select: {
            notas: { where: { eliminada: false } }
          }
        }
      },
      orderBy: [{ estado: "asc" }, { actualizadoEn: "desc" }]
    });

    const salida: ProcesoPastoralResumenDto[] = [];
    for (const r of registros) {
      let conclusion: string | null = null;
      if (r.conclusionCifrada) {
        try {
          conclusion = await this.cipher.decrypt(r.conclusionCifrada);
        } catch {
          conclusion = null;
        }
      }
      salida.push({
        id: r.id,
        titulo: r.titulo,
        estado: r.estado as "EN_CURSO" | "CONCLUIDO",
        conclusion,
        fechaInicio: r.fechaInicio?.toISOString() ?? null,
        fechaFin: r.fechaFin?.toISOString() ?? null,
        fechaConclusion: r.fechaConclusion?.toISOString() ?? null,
        autorUsuarioId: r.autorUsuarioId,
        esAutor: r.autorUsuarioId === solicitanteUsuarioId,
        participantes: r.participantes.map((p) => ({
          personaId: p.persona.id,
          nombreCompleto: `${p.persona.nombre} ${p.persona.apellido}`.trim()
        })),
        totalNotas: r._count.notas,
        creadoEn: r.creadoEn.toISOString(),
        actualizadoEn: r.actualizadoEn.toISOString()
      });
    }
    return salida;
  }

  public async crear(
    actorUsuarioId: string,
    iglesiaId: string,
    datos: CrearProcesoPastoralDto
  ): Promise<ProcesoPastoralResumenDto> {
    await this.verificarAutorAncianoOPastor(actorUsuarioId);

    const fechaInicio = parsearFechaOpcional(datos.fechaInicio);
    const fechaFin = parsearFechaOpcional(datos.fechaFin);

    const proceso = new ProcesoPastoral({
      iglesiaId,
      autorUsuarioId: actorUsuarioId,
      titulo: datos.titulo,
      fechaInicio,
      fechaFin,
      participantesIds: datos.participantesIds
    });

    const creado = await this.prisma.procesoPastoralRecord.create({
      data: {
        id: proceso.id,
        iglesiaId: proceso.iglesiaId,
        autorUsuarioId: proceso.autorUsuarioId,
        titulo: proceso.titulo,
        estado: proceso.estado,
        fechaInicio: proceso.fechaInicio,
        fechaFin: proceso.fechaFin,
        participantes: {
          create: proceso.participantesIds.map((personaId) => ({ personaId }))
        }
      },
      include: {
        participantes: {
          include: {
            persona: { select: { id: true, nombre: true, apellido: true } }
          }
        },
        _count: { select: { notas: { where: { eliminada: false } } } }
      }
    });

    return {
      id: creado.id,
      titulo: creado.titulo,
      estado: creado.estado as "EN_CURSO" | "CONCLUIDO",
      conclusion: null,
      fechaInicio: creado.fechaInicio?.toISOString() ?? null,
      fechaFin: creado.fechaFin?.toISOString() ?? null,
      fechaConclusion: null,
      autorUsuarioId: creado.autorUsuarioId,
      esAutor: true,
      participantes: creado.participantes.map((p) => ({
        personaId: p.persona.id,
        nombreCompleto: `${p.persona.nombre} ${p.persona.apellido}`.trim()
      })),
      totalNotas: creado._count.notas,
      creadoEn: creado.creadoEn.toISOString(),
      actualizadoEn: creado.actualizadoEn.toISOString()
    };
  }

  public async actualizar(
    procesoId: string,
    actorUsuarioId: string,
    datos: ActualizarProcesoPastoralDto
  ): Promise<{ id: string; mensaje: string }> {
    const reg = await this.prisma.procesoPastoralRecord.findUnique({
      where: { id: procesoId },
      include: { participantes: true }
    });
    if (!reg) {
      throw new DomainError(
        "NOTA_NO_ENCONTRADA",
        "No se encontró el proceso pastoral solicitado."
      );
    }

    const proceso = new ProcesoPastoral({
      id: reg.id,
      iglesiaId: reg.iglesiaId,
      autorUsuarioId: reg.autorUsuarioId,
      titulo: reg.titulo,
      estado: reg.estado as EstadoProcesoPastoral,
      conclusionCifrada: reg.conclusionCifrada,
      fechaInicio: reg.fechaInicio,
      fechaFin: reg.fechaFin,
      fechaConclusion: reg.fechaConclusion,
      participantesIds: reg.participantes.map((p) => p.personaId)
    });

    proceso.actualizar(actorUsuarioId, {
      titulo: datos.titulo,
      participantesIds: datos.participantesIds,
      ...(datos.fechaInicio !== undefined
        ? { fechaInicio: parsearFechaOpcional(datos.fechaInicio) }
        : {}),
      ...(datos.fechaFin !== undefined
        ? { fechaFin: parsearFechaOpcional(datos.fechaFin) }
        : {})
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.procesoPastoralRecord.update({
        where: { id: proceso.id },
        data: {
          titulo: proceso.titulo,
          fechaInicio: proceso.fechaInicio,
          fechaFin: proceso.fechaFin
        }
      });
      if (datos.participantesIds !== undefined) {
        await tx.procesoPastoralParticipanteRecord.deleteMany({
          where: { procesoId: proceso.id }
        });
        await tx.procesoPastoralParticipanteRecord.createMany({
          data: proceso.participantesIds.map((personaId) => ({
            procesoId: proceso.id,
            personaId
          }))
        });
      }
    });

    return {
      id: proceso.id,
      mensaje: "Proceso pastoral actualizado."
    };
  }

  public async concluir(
    procesoId: string,
    actorUsuarioId: string,
    datos: ConcluirProcesoPastoralDto
  ): Promise<{ id: string; estado: "CONCLUIDO"; mensaje: string }> {
    const reg = await this.prisma.procesoPastoralRecord.findUnique({
      where: { id: procesoId },
      include: { participantes: true }
    });
    if (!reg) {
      throw new DomainError(
        "NOTA_NO_ENCONTRADA",
        "No se encontró el proceso pastoral solicitado."
      );
    }

    const conclusionCifrada = datos.conclusion
      ? await this.cipher.encrypt(datos.conclusion.trim())
      : null;

    const proceso = new ProcesoPastoral({
      id: reg.id,
      iglesiaId: reg.iglesiaId,
      autorUsuarioId: reg.autorUsuarioId,
      titulo: reg.titulo,
      estado: reg.estado as EstadoProcesoPastoral,
      conclusionCifrada: reg.conclusionCifrada,
      fechaConclusion: reg.fechaConclusion,
      participantesIds: reg.participantes.map((p) => p.personaId)
    });

    proceso.concluir(actorUsuarioId, conclusionCifrada);

    await this.prisma.procesoPastoralRecord.update({
      where: { id: proceso.id },
      data: {
        estado: "CONCLUIDO",
        conclusionCifrada: proceso.conclusionCifrada,
        fechaConclusion: proceso.fechaConclusion
      }
    });

    return {
      id: proceso.id,
      estado: "CONCLUIDO",
      mensaje: "Proceso pastoral marcado como concluido."
    };
  }

  public async reabrir(
    procesoId: string,
    actorUsuarioId: string
  ): Promise<{ id: string; estado: "EN_CURSO"; mensaje: string }> {
    const reg = await this.prisma.procesoPastoralRecord.findUnique({
      where: { id: procesoId },
      include: { participantes: true }
    });
    if (!reg) {
      throw new DomainError(
        "NOTA_NO_ENCONTRADA",
        "No se encontró el proceso pastoral solicitado."
      );
    }

    const proceso = new ProcesoPastoral({
      id: reg.id,
      iglesiaId: reg.iglesiaId,
      autorUsuarioId: reg.autorUsuarioId,
      titulo: reg.titulo,
      estado: reg.estado as EstadoProcesoPastoral,
      conclusionCifrada: reg.conclusionCifrada,
      fechaInicio: reg.fechaInicio,
      fechaFin: reg.fechaFin,
      fechaConclusion: reg.fechaConclusion,
      participantesIds: reg.participantes.map((p) => p.personaId)
    });

    proceso.reabrir(actorUsuarioId);

    await this.prisma.procesoPastoralRecord.update({
      where: { id: proceso.id },
      data: {
        estado: "EN_CURSO",
        fechaConclusion: null
      }
    });

    return {
      id: proceso.id,
      estado: "EN_CURSO",
      mensaje: "Proceso pastoral reabierto."
    };
  }

  public async obtenerPorId(
    procesoId: string,
    solicitanteUsuarioId: string,
    iglesiaId: string
  ): Promise<ProcesoPastoralResumenDto> {
    const todos = await this.listarParaUsuario(solicitanteUsuarioId, iglesiaId);
    const encontrado = todos.find((p) => p.id === procesoId);
    if (!encontrado) {
      throw new DomainError(
        "NOTA_NO_ENCONTRADA",
        "No se encontró el proceso pastoral solicitado o no tenés acceso."
      );
    }
    return encontrado;
  }

  public async obtenerPrimerParticipante(
    procesoId: string
  ): Promise<string | null> {
    const row = await this.prisma.procesoPastoralParticipanteRecord.findFirst({
      where: { procesoId },
      select: { personaId: true }
    });
    return row?.personaId ?? null;
  }

  public async compartirProceso(
    procesoId: string,
    actorUsuarioId: string,
    body: { destinatarioUsuarioId: string; motivo: string }
  ) {
    const reg = await this.prisma.procesoPastoralRecord.findUnique({
      where: { id: procesoId },
      include: {
        notas: {
          where: { eliminada: false, autorUsuarioId: actorUsuarioId },
          select: { id: true }
        }
      }
    });
    if (!reg) {
      throw new DomainError(
        "NOTA_NO_ENCONTRADA",
        "No se encontró el proceso pastoral solicitado."
      );
    }
    if (reg.autorUsuarioId !== actorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano autor puede compartir este proceso pastoral."
      );
    }
    if (reg.notas.length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "Este proceso todavía no tiene notas activas para compartir."
      );
    }

    return this.compartirLoteUseCase.ejecutar({
      actorUsuarioId,
      datos: {
        notaIds: reg.notas.map((n) => n.id),
        destinatarioUsuarioId: body.destinatarioUsuarioId,
        tipoAlcance: "PROCESO",
        etiquetaResumen: `Proceso: ${reg.titulo} (${reg.notas.length} nota/s)`,
        incluirFuturasNotas: false,
        motivo: body.motivo
      }
    });
  }
}
