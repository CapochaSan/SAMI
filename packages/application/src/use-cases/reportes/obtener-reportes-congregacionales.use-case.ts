import {
  EstadoPersonaDto,
  ReportesCongregacionalesQuerySchema,
  ReportesCongregacionalesResponseDto
} from "@sami/contracts";
import {
  CategoriaEtaria,
  DomainError,
  EstadoPersona,
  NOMBRES_ESTADO_PERSONA,
  RolEnMinisterio,
  esEstadoActivo
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { resolverAlcanceReporte } from "./alcance-reporte.helper";

export interface ObtenerReportesCongregacionalesInput {
  actorUsuarioId: string;
  desde?: Date;
  hasta?: Date;
  ministerioId?: string;
  ministeriosAutorizadosIds?: string[];
  verTodosMinisterios?: boolean;
  fechaReferencia?: Date;
}

const MESES_CORTOS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic"
];

const ETIQUETA_CATEGORIA_ETARIA: Record<string, string> = {
  [CategoriaEtaria.NINO]: "Niños (0–11)",
  [CategoriaEtaria.ADOLESCENTE]: "Adolescentes (12–17)",
  [CategoriaEtaria.JOVEN]: "Jóvenes (18–29)",
  [CategoriaEtaria.ADULTO_JOVEN]: "Adultos Jóvenes (30–44)",
  [CategoriaEtaria.ADULTO]: "Adultos (45–64)",
  [CategoriaEtaria.ADULTO_MAYOR]: "Adultos Mayores (65+)",
  SIN_FECHA: "Sin fecha registrada"
};

const ORDEN_EMBUDO: EstadoPersona[] = [
  EstadoPersona.VISITANTE_NUEVO,
  EstadoPersona.ASISTENTE_RECURRENTE,
  EstadoPersona.EN_DISCIPULADO,
  EstadoPersona.MIEMBRO_BAUTIZADO,
  EstadoPersona.INACTIVO,
  EstadoPersona.TRASLADADO
];

function redondear(valor: number): number {
  return Math.round(valor * 10) / 10;
}

function claveMes(fecha: Date): string {
  const y = fecha.getUTCFullYear();
  const m = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export class ObtenerReportesCongregacionalesUseCase
  implements
    UseCase<
      ObtenerReportesCongregacionalesInput,
      ReportesCongregacionalesResponseDto
    >
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    input: ObtenerReportesCongregacionalesInput
  ): Promise<ReportesCongregacionalesResponseDto> {
    const validacion = ReportesCongregacionalesQuerySchema.safeParse({
      desde: input.desde,
      hasta: input.hasta,
      ministerioId: input.ministerioId
    });

    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "El rango de fechas indicado no es válido."
      );
    }

    const { desde, hasta, ministerioId } = validacion.data;
    const ahora = input.fechaReferencia ?? new Date();

    return this.unitOfWork.runInTransaction(async (repos) => {
      const { alcance, personas, ministerios } = await resolverAlcanceReporte(
        repos,
        input.actorUsuarioId,
        {
          ministerioId,
          ministeriosAutorizadosIds: input.ministeriosAutorizadosIds,
          verTodosMinisterios: input.verTodosMinisterios
        }
      );

      const enPeriodo = (fecha: Date): boolean => {
        if (desde && fecha < desde) return false;
        if (hasta && fecha > hasta) return false;
        return true;
      };

      // Excluir FALLECIDO de conteos operativos y embudo activo
      const personasOperativas = personas.filter(
        (p) => p.estado !== EstadoPersona.FALLECIDO
      );

      // 1. Conteos por estado del embudo
      const conteoEstado = new Map<EstadoPersona, number>();
      for (const estado of ORDEN_EMBUDO) {
        conteoEstado.set(estado, 0);
      }
      for (const persona of personasOperativas) {
        conteoEstado.set(
          persona.estado,
          (conteoEstado.get(persona.estado) ?? 0) + 1
        );
      }

      const personasActivas = personasOperativas.filter((p) =>
        esEstadoActivo(p.estado)
      );
      const totalActivos = personasActivas.length;
      const totalPersonas = personasOperativas.length;

      const membresiaActivaTotal =
        conteoEstado.get(EstadoPersona.MIEMBRO_BAUTIZADO) ?? 0;

      const porcentajeMembresiaSobreActivos =
        totalActivos > 0
          ? redondear((membresiaActivaTotal / totalActivos) * 100)
          : 0;

      // Visitantes nuevos registrados dentro del período (o últimos 30 días si no se filtró rango)
      const inicioVentana =
        desde ?? new Date(ahora.getTime() - 30 * 24 * 60 * 60 * 1000);
      const finVentana = hasta ?? ahora;
      const duracionMs = Math.max(
        24 * 60 * 60 * 1000,
        finVentana.getTime() - inicioVentana.getTime()
      );
      const inicioVentanaAnterior = new Date(
        inicioVentana.getTime() - duracionMs
      );

      const visitantesNuevosPeriodo = personas.filter(
        (p) =>
          p.fechaVisita !== null &&
          p.fechaVisita >= inicioVentana &&
          p.fechaVisita <= finVentana
      ).length;

      const visitantesPeriodoAnterior = personas.filter(
        (p) =>
          p.fechaVisita !== null &&
          p.fechaVisita >= inicioVentanaAnterior &&
          p.fechaVisita < inicioVentana
      ).length;

      const variacionVisitantesPct =
        visitantesPeriodoAnterior > 0
          ? redondear(
              ((visitantesNuevosPeriodo - visitantesPeriodoAnterior) /
                visitantesPeriodoAnterior) *
                100
            )
          : visitantesNuevosPeriodo > 0
            ? 100
            : 0;

      // Tasa de retención/conversión a ASISTENTE_RECURRENTE o superior
      const progresaronDeVisitante = personasOperativas.filter(
        (p) =>
          p.estado === EstadoPersona.ASISTENTE_RECURRENTE ||
          p.estado === EstadoPersona.EN_DISCIPULADO ||
          p.estado === EstadoPersona.MIEMBRO_BAUTIZADO
      ).length;

      const tasaRetencionRecurrentePct =
        totalActivos > 0
          ? redondear((progresaronDeVisitante / totalActivos) * 100)
          : 0;

      // Personas únicas sirviendo activamente en ministerios
      const idsSirviendo = new Set<string>();
      for (const min of ministerios) {
        for (const integrante of min.integrantes) {
          if (integrante.activa) {
            idsSirviendo.add(integrante.personaId);
          }
        }
      }
      const personasUnicasEnMinisterios = idsSirviendo.size;
      const porcentajeSirviendoPct =
        totalActivos > 0
          ? redondear((personasUnicasEnMinisterios / totalActivos) * 100)
          : 0;

      // 2. Serie Embudo Horizontal
      const embudo = ORDEN_EMBUDO.map((estado) => {
        const cantidad = conteoEstado.get(estado) ?? 0;
        return {
          estado: estado as EstadoPersonaDto,
          etiqueta: NOMBRES_ESTADO_PERSONA[estado],
          cantidad,
          porcentaje:
            totalPersonas > 0 ? redondear((cantidad / totalPersonas) * 100) : 0
        };
      });

      // 3. Serie Evolución Mensual (últimos 6 meses)
      const fechaAncla = hasta ?? ahora;
      const bucketsMensuales: Array<{
        mesKey: string;
        mesEtiqueta: string;
        visitantesNuevos: number;
        bautismosIncorporaciones: number;
        pasesInactivo: number;
      }> = [];

      for (let offset = 5; offset >= 0; offset -= 1) {
        const d = new Date(
          Date.UTC(
            fechaAncla.getUTCFullYear(),
            fechaAncla.getUTCMonth() - offset,
            1
          )
        );
        bucketsMensuales.push({
          mesKey: claveMes(d),
          mesEtiqueta: `${MESES_CORTOS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(-2)}`,
          visitantesNuevos: 0,
          bautismosIncorporaciones: 0,
          pasesInactivo: 0
        });
      }

      const mapaMeses = new Map(bucketsMensuales.map((b) => [b.mesKey, b]));

      for (const persona of personas) {
        if (persona.fechaVisita && enPeriodo(persona.fechaVisita)) {
          const bVisita = mapaMeses.get(claveMes(persona.fechaVisita));
          if (bVisita) bVisita.visitantesNuevos += 1;
        }
        if (persona.fechaBautismo && enPeriodo(persona.fechaBautismo)) {
          const bBautismo = mapaMeses.get(claveMes(persona.fechaBautismo));
          if (bBautismo) bBautismo.bautismosIncorporaciones += 1;
        }
      }

      // Contar pases a INACTIVO desde seguimientos operativos RN-04 (nunca RN-06)
      // Una sola consulta por lote evita N+1 y timeouts de transacción en DB remota.
      const todosSeguimientos =
        await repos.seguimientoRepository.listarPorPersonas(
          personas.map((p) => p.id)
        );
      for (const seg of todosSeguimientos) {
        if (
          seg.estadoNuevo === EstadoPersona.INACTIVO &&
          enPeriodo(seg.fecha)
        ) {
          const bInactivo = mapaMeses.get(claveMes(seg.fecha));
          if (bInactivo) bInactivo.pasesInactivo += 1;
        }
      }

      // 4. Serie Distribución Etaria (personas activas)
      const conteoEtario = new Map<string, number>([
        [CategoriaEtaria.NINO, 0],
        [CategoriaEtaria.ADOLESCENTE, 0],
        [CategoriaEtaria.JOVEN, 0],
        [CategoriaEtaria.ADULTO_JOVEN, 0],
        [CategoriaEtaria.ADULTO, 0],
        [CategoriaEtaria.ADULTO_MAYOR, 0],
        ["SIN_FECHA", 0]
      ]);

      for (const persona of personasActivas) {
        const rango = persona.rangoEtario;
        const cat = rango ? rango.categoria : "SIN_FECHA";
        conteoEtario.set(cat, (conteoEtario.get(cat) ?? 0) + 1);
      }

      const distribucionEtaria = [...conteoEtario.entries()].map(
        ([categoria, cantidad]) => ({
          categoria,
          etiqueta: ETIQUETA_CATEGORIA_ETARIA[categoria] ?? categoria,
          cantidad,
          porcentaje:
            totalActivos > 0 ? redondear((cantidad / totalActivos) * 100) : 0
        })
      );

      // 5. Serie Capacidad por Ministerio (Equipo Líderes+Colaboradores vs Asistentes)
      const capacidadMinisterios = ministerios.map((min) => {
        const activos = min.integrantes.filter((i) => i.activa);
        const titulares = activos.filter(
          (i) => i.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
        ).length;
        const servidores = activos.filter(
          (i) => i.rolEnMinisterio === RolEnMinisterio.SERVIDOR_COLABORADOR
        ).length;
        const asistentes = activos.filter(
          (i) => i.rolEnMinisterio === RolEnMinisterio.ASISTENTE_MINISTERIO
        ).length;
        const equipoServidor = titulares + servidores;
        const ratioAsistentesPorLider =
          equipoServidor > 0 ? redondear(asistentes / equipoServidor) : null;
        return {
          ministerioId: min.id,
          nombre: min.nombre,
          esSensible: min.esSensible,
          titulares,
          servidores,
          asistentes,
          equipoServidor,
          ratioAsistentesPorLider,
          total: titulares + servidores + asistentes
        };
      });

      return {
        alcance,
        generadoEn: ahora.toISOString(),
        periodo: {
          desde: desde ? desde.toISOString() : null,
          hasta: hasta ? hasta.toISOString() : null
        },
        kpis: {
          membresiaActivaTotal,
          porcentajeMembresiaSobreActivos,
          visitantesNuevosPeriodo,
          variacionVisitantesPct,
          tasaRetencionRecurrentePct,
          personasUnicasEnMinisterios,
          porcentajeSirviendoPct,
          totalActivos
        },
        embudo,
        evolucionMensual: bucketsMensuales,
        distribucionEtaria,
        capacidadMinisterios
      };
    });
  }
}
