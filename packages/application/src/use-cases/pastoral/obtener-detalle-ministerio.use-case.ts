import {
  CumpleaneroMinisterioDto,
  DetalleMinisterioOutput,
  IntegranteDetalleMinisterioDto
} from "@sami/contracts";
import {
  DomainError,
  IMinisterioRepository,
  IPersonaRepository,
  normalizarRolEnMinisterio,
  obtenerFechaHoyArgentina,
  RolEnMinisterio
} from "@sami/domain";
import { UseCase } from "../../use-case.interface";

export interface ObtenerDetalleMinisterioInput {
  ministerioId: string;
  fechaReferencia?: Date;
}

/**
 * Obtiene el detalle completo de un Ministerio para su portal dedicado (/ministerios/[id]):
 * KPIs, listado separado en Titulares/Líderes, Servidores/Colaboradores y Asistentes,
 * y cumpleaños del mes actual dentro del ministerio.
 */
export class ObtenerDetalleMinisterioUseCase
  implements UseCase<ObtenerDetalleMinisterioInput, DetalleMinisterioOutput>
{
  constructor(
    private readonly ministerioRepository: IMinisterioRepository,
    private readonly personaRepository: IPersonaRepository
  ) {}

  public async ejecutar(
    entrada: ObtenerDetalleMinisterioInput
  ): Promise<DetalleMinisterioOutput> {
    const ministerio = await this.ministerioRepository.buscarPorId(
      entrada.ministerioId
    );
    if (!ministerio) {
      throw new DomainError(
        "MINISTERIO_NO_ENCONTRADO",
        "No se encontró el ministerio solicitado."
      );
    }

    const ahora = entrada.fechaReferencia ?? new Date();
    const {
      mesIndice: mesActual,
      dia: diaActual,
      anio: anioActual
    } = obtenerFechaHoyArgentina(ahora);

    const asignacionesActivas = ministerio.integrantes.filter((i) => i.activa);

    const titulares: IntegranteDetalleMinisterioDto[] = [];
    const servidores: IntegranteDetalleMinisterioDto[] = [];
    const asistentes: IntegranteDetalleMinisterioDto[] = [];
    const cumpleanosDelMes: CumpleaneroMinisterioDto[] = [];

    const personasResueltas = await Promise.all(
      asignacionesActivas.map(async (asig) => ({
        asig,
        persona: await this.personaRepository.buscarPorId(asig.personaId)
      }))
    );

    for (const { asig, persona } of personasResueltas) {
      if (!persona) continue;

      const rolNormalizado = normalizarRolEnMinisterio(asig.rolEnMinisterio);
      const rango = persona.calcularRangoEtario(ahora);
      const fechaNac = persona.fechaNacimiento;

      const item: IntegranteDetalleMinisterioDto = {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        telefono: persona.telefono?.valor ?? "",
        email: persona.email?.valor ?? null,
        estado: persona.estado,
        sexo: persona.sexo,
        edad: rango?.edad ?? null,
        fechaNacimiento: fechaNac ? fechaNac.toISOString() : null,
        rolEnMinisterio: rolNormalizado,
        esEncargado: rolNormalizado === RolEnMinisterio.TITULAR_LIDER,
        esExcepcionAutorizada: asig.esExcepcionAutorizada,
        justificacionExcepcion: asig.justificacionExcepcion,
        fechaAsignacion: asig.fechaAsignacion.toISOString()
      };

      if (rolNormalizado === RolEnMinisterio.TITULAR_LIDER) {
        titulares.push(item);
      } else if (rolNormalizado === RolEnMinisterio.SERVIDOR_COLABORADOR) {
        servidores.push(item);
      } else {
        asistentes.push(item);
      }

      if (fechaNac && fechaNac.getUTCMonth() === mesActual) {
        const diaDelMes = fechaNac.getUTCDate();
        const edadQueCumple = Math.max(0, anioActual - fechaNac.getUTCFullYear());
        cumpleanosDelMes.push({
          personaId: persona.id,
          nombreCompleto: persona.nombreCompleto,
          telefono: persona.telefono?.valor ?? "",
          diaDelMes,
          edadQueCumple,
          esHoy: diaDelMes === diaActual,
          rolEnMinisterio: rolNormalizado,
          esEncargado: rolNormalizado === RolEnMinisterio.TITULAR_LIDER
        });
      }
    }

    const ordenarPorNombre = (
      a: IntegranteDetalleMinisterioDto,
      b: IntegranteDetalleMinisterioDto
    ) => a.nombreCompleto.localeCompare(b.nombreCompleto, "es");

    titulares.sort(ordenarPorNombre);
    servidores.sort(ordenarPorNombre);
    asistentes.sort(ordenarPorNombre);
    cumpleanosDelMes.sort((a, b) => a.diaDelMes - b.diaDelMes);

    const siervos = [...titulares, ...servidores];

    return {
      id: ministerio.id,
      nombre: ministerio.nombre,
      descripcion: ministerio.descripcion,
      activo: ministerio.activo,
      esSensible: ministerio.esSensible,
      soloSiervos: ministerio.soloSiervos,
      admiteSubgrupos: ministerio.admiteSubgrupos,
      configuracionPestanas: ministerio.configuracionPestanas,
      requiereSeguimiento: ministerio.requiereSeguimiento,
      colorAcento: ministerio.colorAcento,
      logoUrl: ministerio.logoUrl,
      kpis: {
        totalTitulares: titulares.length,
        totalServidores: servidores.length,
        totalSiervos: siervos.length,
        totalEncargados: titulares.length,
        totalAsistentes: asistentes.length,
        totalIntegrantes: siervos.length + asistentes.length,
        totalCumpleanosDelMes: cumpleanosDelMes.length
      },
      titulares,
      servidores,
      siervos,
      asistentes,
      cumpleanosDelMes
    };
  }
}
