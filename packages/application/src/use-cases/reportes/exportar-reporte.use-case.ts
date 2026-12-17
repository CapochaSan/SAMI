import {
  ExportarReporteQuerySchema,
  FormatoReporteExportableDto,
  TipoReporteExportableDto
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
  NOMBRES_ESTADO_PERSONA,
  RolEnMinisterio,
  esEstadoActivo,
  obtenerFechaHoyArgentina
} from "@sami/domain";
import {
  ArchivoExportadoReporte,
  DocumentoReporteExportable,
  IReporteFormatter,
  SeccionReporteExportable
} from "../../ports/reporte-formatter.port";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";
import { resolverAlcanceReporte } from "./alcance-reporte.helper";

export interface ExportarReporteInput {
  actorUsuarioId: string;
  tipo: TipoReporteExportableDto;
  formato: FormatoReporteExportableDto;
  desde?: Date;
  hasta?: Date;
  fechaReferencia?: Date;
}

const MESES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];

function formatearFechaCorta(fecha: Date | null): string {
  if (!fecha) return "-";
  const d = String(fecha.getUTCDate()).padStart(2, "0");
  const m = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const y = fecha.getUTCFullYear();
  return `${d}/${m}/${y}`;
}

function fechaIsoArchivo(fecha: Date): string {
  const { anio, mes, dia } = obtenerFechaHoyArgentina(fecha);
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export class ExportarReporteUseCase
  implements UseCase<ExportarReporteInput, ArchivoExportadoReporte>
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly formatter: IReporteFormatter
  ) {}

  public async ejecutar(
    input: ExportarReporteInput
  ): Promise<ArchivoExportadoReporte> {
    const validacion = ExportarReporteQuerySchema.safeParse({
      tipo: input.tipo,
      formato: input.formato,
      desde: input.desde,
      hasta: input.hasta
    });

    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Los parámetros de exportación no son válidos."
      );
    }

    const { tipo, formato, desde, hasta } = validacion.data;
    const ahora = input.fechaReferencia ?? new Date();
    const sufijoFecha = fechaIsoArchivo(ahora);

    const documento = await this.unitOfWork.runInTransaction(
      async (repos): Promise<DocumentoReporteExportable> => {
        const { alcance, personas, ministerios } = await resolverAlcanceReporte(
          repos,
          input.actorUsuarioId
        );

        const etiquetaAlcance =
          alcance === "CONGREGACION_COMPLETA"
            ? "Congregación completa"
            : "Ministerios asignados";

        const mapaPersonas = new Map(personas.map((p) => [p.id, p]));

        if (tipo === "directorio") {
          const filtradas = personas.filter((p) => {
            if (p.estado === EstadoPersona.FALLECIDO) return false;
            if (desde && (!p.fechaVisita || p.fechaVisita < desde)) return false;
            if (hasta && (!p.fechaVisita || p.fechaVisita > hasta)) return false;
            return true;
          });

          return {
            titulo: "Directorio General de Personas",
            subtitulo: `Iglesia Río de Vida (Río II) · Alcance: ${etiquetaAlcance}`,
            nombreArchivoBase: `SAMI-Directorio-General-${sufijoFecha}`,
            fechaGeneracion: ahora,
            columnas: [
              "Nombre Completo",
              "Vínculo en la Iglesia",
              "Teléfono",
              "Correo Electrónico",
              "Primera Visita",
              "Fecha Bautismo"
            ],
            filas: filtradas.map((p) => [
              p.nombreCompleto,
              NOMBRES_ESTADO_PERSONA[p.estado],
              p.telefono?.valor ?? "-",
              p.email?.valor ?? "-",
              formatearFechaCorta(p.fechaVisita),
              formatearFechaCorta(p.fechaBautismo)
            ]),
            resumen: [
              `Total de personas incluidas: ${filtradas.length}`,
              "Documento operativo (RN-04). No incluye notas pastorales confidenciales (RN-06)."
            ]
          };
        }

        if (tipo === "ministerios") {
          const ordenRol = (rol: RolEnMinisterio): number => {
            if (rol === RolEnMinisterio.TITULAR_LIDER) return 0;
            if (rol === RolEnMinisterio.SERVIDOR_COLABORADOR) return 1;
            return 2;
          };
          const etiquetaRol = (rol: RolEnMinisterio): string => {
            if (rol === RolEnMinisterio.TITULAR_LIDER) return "Titular / Líder";
            if (rol === RolEnMinisterio.ASISTENTE_MINISTERIO) {
              return "Asistente";
            }
            return "Colaborador / Servidor";
          };

          const filas: string[][] = [];
          const secciones: SeccionReporteExportable[] = [];
          let totalIntegrantes = 0;

          for (const min of ministerios) {
            const activos = min.integrantes
              .filter((i) => i.activa)
              .sort((a, b) => {
                const diffRol =
                  ordenRol(a.rolEnMinisterio) - ordenRol(b.rolEnMinisterio);
                if (diffRol !== 0) return diffRol;
                const nomA = mapaPersonas.get(a.personaId)?.nombreCompleto ?? "";
                const nomB = mapaPersonas.get(b.personaId)?.nombreCompleto ?? "";
                return nomA.localeCompare(nomB, "es");
              });

            const titulares = activos.filter(
              (i) => i.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
            ).length;
            const colaboradores = activos.filter(
              (i) => i.rolEnMinisterio === RolEnMinisterio.SERVIDOR_COLABORADOR
            ).length;
            const asistentes = activos.filter(
              (i) => i.rolEnMinisterio === RolEnMinisterio.ASISTENTE_MINISTERIO
            ).length;

            totalIntegrantes += activos.length;

            const filasSeccion: string[][] = activos.map((integrante) => {
              const persona = mapaPersonas.get(integrante.personaId);
              const nombrePersona =
                persona?.nombreCompleto ?? integrante.personaId;
              const rolTexto = etiquetaRol(integrante.rolEnMinisterio);
              const telefono = persona?.telefono?.valor ?? "-";

              filas.push([min.nombre, nombrePersona, rolTexto, telefono]);
              return [nombrePersona, rolTexto, telefono];
            });

            if (activos.length === 0) {
              filas.push([min.nombre, "(Sin integrantes asignados)", "-", "-"]);
            }

            secciones.push({
              titulo: min.nombre,
              subtitulo: `${titulares} titular(es) · ${colaboradores} colaborador(es) · ${asistentes} asistente(s)`,
              badge: min.esSensible ? "Ministerio Sensible" : "Área de Apoyo",
              colorAcento: min.colorAcento || "#005A70",
              logoUrl: min.logoUrl ?? null,
              columnas: ["Integrante", "Rol en el Equipo", "Teléfono"],
              proporcionesColumnas: [0.44, 0.3, 0.26],
              filas: filasSeccion,
              mensajeVacio: "Sin integrantes asignados actualmente."
            });
          }

          return {
            titulo: "Nómina Oficial de Ministerios",
            subtitulo: `Iglesia Río de Vida (Río II) · Alcance: ${etiquetaAlcance}`,
            nombreArchivoBase: `SAMI-Nomina-Ministerios-${sufijoFecha}`,
            fechaGeneracion: ahora,
            columnas: ["Ministerio", "Integrante", "Rol en el Equipo", "Teléfono"],
            filas,
            secciones,
            resumen: [
              `Ministerios activos incluidos: ${ministerios.length}`,
              `Integrantes activos listados: ${totalIntegrantes}`
            ]
          };
        }

        if (tipo === "seguimiento") {
          const filas: string[][] = [];
          const todosSeguimientos =
            await repos.seguimientoRepository.listarPorPersonas(
              personas.map((p) => p.id)
            );
          const seguimientosPorPersonaId = new Map<
            string,
            typeof todosSeguimientos
          >();
          for (const seg of todosSeguimientos) {
            const lista = seguimientosPorPersonaId.get(seg.personaId) ?? [];
            lista.push(seg);
            seguimientosPorPersonaId.set(seg.personaId, lista);
          }

          for (const persona of personas) {
            const lista = seguimientosPorPersonaId.get(persona.id) ?? [];
            for (const seg of lista) {
              if (desde && seg.fecha < desde) continue;
              if (hasta && seg.fecha > hasta) continue;
              filas.push([
                formatearFechaCorta(seg.fecha),
                persona.nombreCompleto,
                NOMBRES_ESTADO_PERSONA[persona.estado],
                seg.tipo,
                seg.completado ? "Completado" : "Pendiente",
                seg.nota
              ]);
            }
          }

          return {
            titulo: "Seguimiento Operativo y Retención",
            subtitulo: `Iglesia Río de Vida (Río II) · Alcance: ${etiquetaAlcance}`,
            nombreArchivoBase: `SAMI-Seguimiento-Retencion-${sufijoFecha}`,
            fechaGeneracion: ahora,
            columnas: [
              "Fecha",
              "Persona",
              "Estado Actual",
              "Tipo Evento",
              "Estado Tarea",
              "Nota Operativa (RN-04)"
            ],
            filas,
            resumen: [
              `Registros operativos exportados: ${filas.length}`,
              "Excluye estrictamente notas confidenciales de consejería (RN-06)."
            ]
          };
        }

        // tipo === "cumpleanos"
        const hoyAr = obtenerFechaHoyArgentina(ahora);
        const mesActual = hoyAr.mesIndice;
        const mesNombre = MESES_ES[mesActual] ?? "Mes actual";

        const cumpleaneros = personas
          .filter(
            (p) =>
              esEstadoActivo(p.estado) &&
              p.fechaNacimiento !== null &&
              p.fechaNacimiento.getUTCMonth() === mesActual
          )
          .sort(
            (a, b) =>
              a.fechaNacimiento!.getUTCDate() - b.fechaNacimiento!.getUTCDate()
          );

        return {
          titulo: `Cumpleaños de ${mesNombre}`,
          subtitulo: `Iglesia Río de Vida (Río II) · Alcance: ${etiquetaAlcance}`,
          nombreArchivoBase: `SAMI-Cumpleanos-${mesNombre}-${sufijoFecha}`,
          fechaGeneracion: ahora,
          columnas: [
            "Día",
            "Nombre Completo",
            "Edad que Cumple",
            "Teléfono",
            "Vínculo en la Iglesia"
          ],
          proporcionesColumnas: [0.18, 0.28, 0.14, 0.2, 0.2],
          filas: cumpleaneros.map((p) => {
            const nac = p.fechaNacimiento!;
            const edadQueCumple = Math.max(
              0,
              hoyAr.anio - nac.getUTCFullYear()
            );
            return [
              `${String(nac.getUTCDate()).padStart(2, "0")} de ${mesNombre}`,
              p.nombreCompleto,
              `${edadQueCumple} años`,
              p.telefono?.valor ?? "-",
              NOMBRES_ESTADO_PERSONA[p.estado]
            ];
          }),
          resumen: [
            `Total de cumpleaños en ${mesNombre}: ${cumpleaneros.length}`
          ]
        };
      }
    );

    return this.formatter.generar(documento, formato);
  }
}
