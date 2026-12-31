import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  AlertaAusenciaItemDto,
  AlertasAusenciasResponseDto,
  AmbitoAlertaAusenciaDto,
  GestionarAlertaAusenciaDto,
  RolSistema
} from "@sami/contracts";
import {
  DetectorAusenciasConsecutivasStrategy,
  UMBRAL_AUSENCIAS_DEFAULT
} from "@sami/domain";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AlertasAusenciasService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  private async resolverAlcance(usuario: AuthenticatedUser): Promise<{
    esAdmin: boolean;
    celulasIdsPermitidas: Set<string>;
    ministeriosIdsPermitidos: Set<string>;
  }> {
    const esAdmin =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.esSuperAdmin === true;
    if (esAdmin) {
      return {
        esAdmin: true,
        celulasIdsPermitidas: new Set(),
        ministeriosIdsPermitidos: new Set()
      };
    }

    const celulasIdsPermitidas = new Set<string>();
    const ministeriosIdsPermitidos = new Set<string>();

    if (usuario.personaId && this.prisma.integranteCelulaRecord?.findMany) {
      const encargados = await this.prisma.integranteCelulaRecord.findMany({
        where: {
          personaId: usuario.personaId,
          activo: true,
          rolEnCelula: "ENCARGADO"
        },
        select: { celulaId: true }
      });
      for (const e of encargados) {
        celulasIdsPermitidas.add(e.celulaId);
      }
    }

    if (usuario.rol === RolSistema.LIDER_MINISTERIO) {
      const alcance =
        await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
      for (const id of alcance.idsPermitidos) {
        ministeriosIdsPermitidos.add(id);
      }
    }

    return { esAdmin: false, celulasIdsPermitidas, ministeriosIdsPermitidos };
  }

  public async listarAlertas(
    usuario: AuthenticatedUser,
    filtros?: { ambito?: AmbitoAlertaAusenciaDto; ambitoId?: string }
  ): Promise<AlertasAusenciasResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const iglesia = await this.prisma.iglesiaRecord.findUnique({
      where: { id: iglesiaId },
      select: { umbralAusenciasConsecutivas: true }
    });
    const umbralDefaultIglesia =
      iglesia?.umbralAusenciasConsecutivas ?? UMBRAL_AUSENCIAS_DEFAULT;

    const alcance = await this.resolverAlcance(usuario);

    if (
      !alcance.esAdmin &&
      alcance.celulasIdsPermitidas.size === 0 &&
      alcance.ministeriosIdsPermitidos.size === 0
    ) {
      return {
        umbralDefaultIglesia,
        totalAlertas: 0,
        alertas: []
      };
    }

    const incluirCelulas = !filtros?.ambito || filtros.ambito === "CELULA";
    const incluirSubgrupos = !filtros?.ambito || filtros.ambito === "SUBGRUPO";

    // Validar acceso explícito si se filtró por ambitoId
    if (filtros?.ambito && filtros.ambitoId && !alcance.esAdmin) {
      if (filtros.ambito === "CELULA") {
        const cel = await this.prisma.celulaRecord.findUnique({
          where: { id: filtros.ambitoId },
          select: { id: true, iglesiaId: true, ministerioId: true }
        });
        if (!cel || cel.iglesiaId !== iglesiaId) {
          throw new NotFoundException("La célula solicitada no existe.");
        }
        const ok =
          alcance.celulasIdsPermitidas.has(cel.id) ||
          (cel.ministerioId !== null &&
            alcance.ministeriosIdsPermitidos.has(cel.ministerioId));
        if (!ok) {
          throw new ForbiddenException(
            "No tenés permisos para consultar alertas de esta célula."
          );
        }
      } else {
        const sub = await this.prisma.subgrupoMinisterioRecord.findUnique({
          where: { id: filtros.ambitoId },
          select: { id: true, iglesiaId: true, ministerioId: true }
        });
        if (!sub || sub.iglesiaId !== iglesiaId) {
          throw new NotFoundException("La clase/subgrupo solicitado no existe.");
        }
        if (!alcance.ministeriosIdsPermitidos.has(sub.ministerioId)) {
          throw new ForbiddenException(
            "No tenés permisos para consultar alertas de esta clase."
          );
        }
      }
    }

    // Cargar gestiones previas en batch
    const gestionesRows = await this.prisma.alertaAusenciaGestionRecord.findMany({
      where: { iglesiaId },
      select: {
        ambito: true,
        ambitoId: true,
        personaId: true,
        ultimoEncuentroEvaluadoId: true
      }
    });
    const gestionesMap = new Map<string, { ultimoEncuentroEvaluadoId: string }>();
    for (const g of gestionesRows) {
      gestionesMap.set(`${g.ambito}::${g.ambitoId}::${g.personaId}`, {
        ultimoEncuentroEvaluadoId: g.ultimoEncuentroEvaluadoId
      });
    }

    const alertas: AlertaAusenciaItemDto[] = [];

    // 1. CÉLULAS (en batch sin N+1)
    if (incluirCelulas) {
      const celulas = await this.prisma.celulaRecord.findMany({
        where: {
          iglesiaId,
          activa: true,
          ...(filtros?.ambito === "CELULA" && filtros.ambitoId
            ? { id: filtros.ambitoId }
            : {}),
          ...(!alcance.esAdmin
            ? {
                OR: [
                  ...(alcance.celulasIdsPermitidas.size > 0
                    ? [{ id: { in: Array.from(alcance.celulasIdsPermitidas) } }]
                    : []),
                  ...(alcance.ministeriosIdsPermitidos.size > 0
                    ? [
                        {
                          ministerioId: {
                            in: Array.from(alcance.ministeriosIdsPermitidos)
                          }
                        }
                      ]
                    : [])
                ]
              }
            : {})
        },
        include: {
          integrantes: {
            where: { activo: true },
            select: {
              personaId: true,
              fechaIngreso: true
            }
          },
          encuentros: {
            orderBy: { fecha: "desc" },
            take: 15,
            include: {
              asistencias: {
                select: { personaId: true, presente: true }
              }
            }
          }
        }
      });

      const celPersonaIds = Array.from(
        new Set(celulas.flatMap((c) => c.integrantes.map((i) => i.personaId)))
      );
      const celPersonasMap = new Map<
        string,
        {
          id: string;
          nombre: string;
          apellido: string;
          telefonoNormalizado: string | null;
          eliminado: boolean;
          enDisciplina: boolean;
          estado: string;
        }
      >();
      if (celPersonaIds.length > 0) {
        const personas = await this.prisma.personaRecord.findMany({
          where: { id: { in: celPersonaIds } },
          select: {
            id: true,
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            eliminado: true,
            enDisciplina: true,
            estado: true
          }
        });
        for (const p of personas) {
          celPersonasMap.set(p.id, { ...p, estado: String(p.estado) });
        }
      }

      const minIds = Array.from(
        new Set(
          celulas.map((c) => c.ministerioId).filter((id): id is string => Boolean(id))
        )
      );
      const minNombresMap = new Map<string, string>();
      if (minIds.length > 0) {
        const mins = await this.prisma.ministerioRecord.findMany({
          where: { id: { in: minIds } },
          select: { id: true, nombre: true }
        });
        for (const m of mins) minNombresMap.set(m.id, m.nombre);
      }

      for (const cel of celulas) {
        const umbralEfectivo =
          DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
            umbralEntidad: cel.umbralAusenciasConsecutivas,
            umbralIglesia: umbralDefaultIglesia
          });

        for (const integ of cel.integrantes) {
          const persona = celPersonasMap.get(integ.personaId);
          if (!persona) continue;
          const gestionPrevia =
            gestionesMap.get(`CELULA::${cel.id}::${persona.id}`) ?? null;

          const res = DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
            persona,
            fechaAlta: integ.fechaIngreso,
            encuentros: cel.encuentros.map((enc) => {
              const marca = enc.asistencias.find(
                (a) => a.personaId === persona.id
              );
              return {
                id: enc.id,
                fecha: enc.fecha,
                totalAsistenciasRegistradas: enc.asistencias.length,
                presente: marca?.presente ?? false
              };
            }),
            gestionPrevia,
            umbralEfectivo
          });

          if (res) {
            alertas.push({
              ambito: "CELULA",
              ambitoId: cel.id,
              ambitoNombre: cel.nombre,
              ministerioNombre: cel.ministerioId
                ? (minNombresMap.get(cel.ministerioId) ?? null)
                : null,
              colorHex: cel.colorAcento,
              personaId: persona.id,
              nombreCompleto: `${persona.nombre} ${persona.apellido}`.trim(),
              telefono: persona.telefonoNormalizado,
              ...res
            });
          }
        }
      }
    }

    // 2. SUBGRUPOS / CLASES (en batch sin N+1)
    if (
      incluirSubgrupos &&
      (alcance.esAdmin || alcance.ministeriosIdsPermitidos.size > 0)
    ) {
      const subgrupos = await this.prisma.subgrupoMinisterioRecord.findMany({
        where: {
          iglesiaId,
          activo: true,
          ...(filtros?.ambito === "SUBGRUPO" && filtros.ambitoId
            ? { id: filtros.ambitoId }
            : {}),
          ...(!alcance.esAdmin
            ? {
                ministerioId: {
                  in: Array.from(alcance.ministeriosIdsPermitidos)
                }
              }
            : {})
        },
        include: {
          ministerio: { select: { nombre: true, colorAcento: true } },
          asignaciones: {
            where: { activo: true },
            select: { personaId: true, fechaAlta: true }
          },
          encuentros: {
            orderBy: { fecha: "desc" },
            take: 15,
            include: {
              asistencias: {
                select: { personaId: true, presente: true }
              }
            }
          }
        }
      });

      const subPersonaIds = Array.from(
        new Set(subgrupos.flatMap((s) => s.asignaciones.map((a) => a.personaId)))
      );
      const subPersonasMap = new Map<
        string,
        {
          id: string;
          nombre: string;
          apellido: string;
          telefonoNormalizado: string | null;
          eliminado: boolean;
          enDisciplina: boolean;
          estado: string;
        }
      >();
      if (subPersonaIds.length > 0) {
        const personas = await this.prisma.personaRecord.findMany({
          where: { id: { in: subPersonaIds } },
          select: {
            id: true,
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            eliminado: true,
            enDisciplina: true,
            estado: true
          }
        });
        for (const p of personas) {
          subPersonasMap.set(p.id, { ...p, estado: String(p.estado) });
        }
      }

      for (const sub of subgrupos) {
        const umbralEfectivo =
          DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
            umbralEntidad: sub.umbralAusenciasConsecutivas,
            umbralIglesia: umbralDefaultIglesia
          });

        // Deduplicar si una persona tiene dos roles en la misma clase (quedarse con fechaAlta más reciente)
        const fechaPorPersona = new Map<string, Date>();
        for (const asig of sub.asignaciones) {
          const prev = fechaPorPersona.get(asig.personaId);
          if (!prev || asig.fechaAlta > prev) {
            fechaPorPersona.set(asig.personaId, asig.fechaAlta);
          }
        }

        for (const [personaId, fechaAlta] of fechaPorPersona.entries()) {
          const persona = subPersonasMap.get(personaId);
          if (!persona) continue;
          const gestionPrevia =
            gestionesMap.get(`SUBGRUPO::${sub.id}::${persona.id}`) ?? null;

          const res = DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
            persona,
            fechaAlta,
            encuentros: sub.encuentros.map((enc) => {
              const marca = enc.asistencias.find(
                (a) => a.personaId === persona.id
              );
              return {
                id: enc.id,
                fecha: enc.fecha,
                totalAsistenciasRegistradas: enc.asistencias.length,
                presente: marca?.presente ?? false
              };
            }),
            gestionPrevia,
            umbralEfectivo
          });

          if (res) {
            alertas.push({
              ambito: "SUBGRUPO",
              ambitoId: sub.id,
              ambitoNombre: sub.nombre,
              ministerioNombre: sub.ministerio.nombre,
              colorHex: sub.ministerio.colorAcento,
              personaId: persona.id,
              nombreCompleto: `${persona.nombre} ${persona.apellido}`.trim(),
              telefono: persona.telefonoNormalizado,
              ...res
            });
          }
        }
      }
    }

    alertas.sort((a, b) => b.rachaAusencias - a.rachaAusencias);

    return {
      umbralDefaultIglesia,
      totalAlertas: alertas.length,
      alertas
    };
  }

  public async gestionarAlerta(
    usuario: AuthenticatedUser,
    dto: GestionarAlertaAusenciaDto
  ): Promise<{ ok: true; seguimientoId: string | null }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance = await this.resolverAlcance(usuario);

    let ambitoNombre = dto.ambitoId;

    if (dto.ambito === "CELULA") {
      const cel = await this.prisma.celulaRecord.findUnique({
        where: { id: dto.ambitoId },
        select: { id: true, iglesiaId: true, ministerioId: true, nombre: true }
      });
      if (!cel || cel.iglesiaId !== iglesiaId) {
        throw new NotFoundException("La célula solicitada no existe.");
      }
      ambitoNombre = cel.nombre;
      const ok =
        alcance.esAdmin ||
        alcance.celulasIdsPermitidas.has(cel.id) ||
        (cel.ministerioId !== null &&
          alcance.ministeriosIdsPermitidos.has(cel.ministerioId));
      if (!ok) {
        throw new ForbiddenException(
          "No tenés permisos para gestionar alertas de esta célula."
        );
      }
    } else {
      const sub = await this.prisma.subgrupoMinisterioRecord.findUnique({
        where: { id: dto.ambitoId },
        select: { id: true, iglesiaId: true, ministerioId: true, nombre: true }
      });
      if (!sub || sub.iglesiaId !== iglesiaId) {
        throw new NotFoundException("La clase/subgrupo solicitado no existe.");
      }
      ambitoNombre = sub.nombre;
      const ok =
        alcance.esAdmin || alcance.ministeriosIdsPermitidos.has(sub.ministerioId);
      if (!ok) {
        throw new ForbiddenException(
          "No tenés permisos para gestionar alertas de esta clase."
        );
      }
    }

    const ahora = new Date();
    let seguimientoId: string | null = null;

    await this.prisma.$transaction(async (tx) => {
      await tx.alertaAusenciaGestionRecord.upsert({
        where: {
          ambito_ambitoId_personaId: {
            ambito: dto.ambito,
            ambitoId: dto.ambitoId,
            personaId: dto.personaId
          }
        },
        create: {
          iglesiaId,
          ambito: dto.ambito,
          ambitoId: dto.ambitoId,
          personaId: dto.personaId,
          ultimoEncuentroEvaluadoId: dto.ultimoEncuentroEvaluadoId,
          accion: dto.accion,
          notaBreve: dto.notaBreve ?? null,
          gestionadaPorUsuarioId: usuario.userId,
          gestionadaEn: ahora
        },
        update: {
          ultimoEncuentroEvaluadoId: dto.ultimoEncuentroEvaluadoId,
          accion: dto.accion,
          notaBreve: dto.notaBreve ?? null,
          gestionadaPorUsuarioId: usuario.userId,
          gestionadaEn: ahora
        }
      });

      if (dto.registrarSeguimientoRn04) {
        const notaTxt =
          dto.notaBreve?.trim() ||
          `Contacto de acompañamiento realizado desde alerta de ausencias (${ambitoNombre}).`;
        const seg = await tx.seguimientoOperativo.create({
          data: {
            personaId: dto.personaId,
            tipo: "CONTACTO_PASTORAL",
            estadoTarea: "COMPLETADA",
            fecha: ahora,
            fechaCompletado: ahora,
            autorId: usuario.userId,
            nota: notaTxt
          }
        });
        seguimientoId = seg.id;
      }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "ACOMPANAMIENTO",
      accion: "ALERTA_AUSENCIA_GESTIONADA",
      entidad: "AlertaAusenciaGestion",
      entidadId: `${dto.ambito}:${dto.ambitoId}:${dto.personaId}`,
      resumen: `Se gestionó acompañamiento por ausencias en "${ambitoNombre}" (${dto.accion}).`
    });

    return { ok: true, seguimientoId };
  }
}
