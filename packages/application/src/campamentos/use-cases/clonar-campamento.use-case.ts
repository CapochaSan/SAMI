import {
  ClonarCampamentoResultadoDto,
  ClonarEstructuraCampamentoInputDto,
  OpcionesClonadoCampamentoDto
} from "@sami/contracts";
import {
  CampamentoFactory,
  CATEGORIAS_CRONOGRAMA_INICIALES,
  construirPlanClonadoPines,
  desplazarFechaActividadClonada,
  DomainError
} from "@sami/domain";
import {
  ICampamentoMapaStoragePort,
  ICampamentosAuditoriaPort,
  ICampamentosBackendUnitOfWork
} from "../ports/campamentos-store.port";

/**
 * Caso de uso Prototype / Builder para duplicar de forma selectiva y atómica
 * la estructura reutilizable de una edición previa de campamento.
 *
 * Invariante inviolable: jamás clona `camp_inscripciones`, `camp_pagos`,
 * `camp_movimientos_caja`, `camp_pasajeros_vehiculos`, `camp_invitaciones_externas`
 * ni `legacySaacId`.
 */
export class ClonarEstructuraCampamentoUseCase {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly storage?: ICampamentoMapaStoragePort,
    private readonly auditoria?: ICampamentosAuditoriaPort
  ) {}

  public async ejecutar(params: {
    campamentoOrigenId: string;
    actorUsuarioId: string;
    datos: ClonarEstructuraCampamentoInputDto;
  }): Promise<ClonarCampamentoResultadoDto> {
    const opciones: OpcionesClonadoCampamentoDto = {
      clonarGrupos: params.datos.opcionesClonado?.clonarGrupos ?? true,
      clonarMapaYPines:
        params.datos.opcionesClonado?.clonarMapaYPines ?? true,
      clonarTarifasDiferenciadas:
        params.datos.opcionesClonado?.clonarTarifasDiferenciadas ?? true,
      clonarCronogramaCategorias:
        params.datos.opcionesClonado?.clonarCronogramaCategorias ?? true,
      clonarCronogramaActividades:
        params.datos.opcionesClonado?.clonarCronogramaActividades ?? false,
      clonarStaff: params.datos.opcionesClonado?.clonarStaff ?? false
    };

    const avisos: string[] = [];
    let imagenCopiadaPathParaRollback: string | null = null;

    try {
      const resultado = await this.uow.ejecutarEnTransaccion(
        async ({ store, agendaSync }) => {
          const origen = await store.obtenerCampamentoDominio(
            params.campamentoOrigenId
          );
          if (!origen) {
            throw new DomainError(
              "CAMPAMENTO_NO_ENCONTRADO",
              "No se encontró el campamento de origen para clonar."
            );
          }

          const nuevo = CampamentoFactory.crear({
            iglesiaId: origen.iglesiaId,
            ministerioId:
              params.datos.ministerioId !== undefined
                ? params.datos.ministerioId
                : origen.ministerioId,
            nombre: params.datos.nombre,
            descripcion: params.datos.descripcion ?? "",
            lugar: params.datos.lugar?.trim()
              ? params.datos.lugar.trim()
              : origen.lugar,
            ubicacionUrl:
              params.datos.ubicacionUrl !== undefined
                ? params.datos.ubicacionUrl
                : origen.ubicacionUrl,
            coordenadas:
              params.datos.coordenadas !== undefined
                ? params.datos.coordenadas
                : origen.coordenadas,
            esGeneralIglesia:
              params.datos.esGeneralIglesia ?? origen.esGeneralIglesia,
            sincronizarAgendaSami: params.datos.sincronizarAgendaSami ?? false,
            emergenciaInfo: origen.emergenciaInfo,
            fechaInicio: params.datos.fechaInicio,
            fechaFin: params.datos.fechaFin,
            horaInicio: params.datos.horaInicio ?? origen.horaInicio,
            horaFin: params.datos.horaFin ?? origen.horaFin,
            costoBase: params.datos.costoBase,
            costoProfe: params.datos.costoProfe,
            permitirSolapamientoCronograma:
              params.datos.permitirSolapamientoCronograma ??
              origen.permitirSolapamientoCronograma
          });

          if (nuevo.sincronizarAgendaSami) {
            const reunionId = await agendaSync.sincronizarActividadEspecial({
              iglesiaId: nuevo.iglesiaId,
              campamento: nuevo,
              actorUsuarioId: params.actorUsuarioId
            });
            nuevo.vincularReunionAgenda(reunionId);
          }

          const [
            gruposOrigen,
            mapaOrigen,
            tarifasOrigen,
            categoriasOrigen,
            actividadesOrigen,
            staffOrigen
          ] = await Promise.all([
            opciones.clonarGrupos
              ? store.listarGrupos(origen.id)
              : Promise.resolve([]),
            opciones.clonarMapaYPines
              ? store.obtenerMapaPredio(origen.id)
              : Promise.resolve(null),
            opciones.clonarTarifasDiferenciadas
              ? store.listarTarifasDiferenciadas(origen.id)
              : Promise.resolve([]),
            opciones.clonarCronogramaCategorias ||
            opciones.clonarCronogramaActividades
              ? store.listarCategoriasCronograma(origen.id)
              : Promise.resolve([]),
            opciones.clonarCronogramaActividades
              ? store.listarActividadesCronograma(origen.id)
              : Promise.resolve([]),
            opciones.clonarStaff
              ? store.listarEquipo(origen.id)
              : Promise.resolve([])
          ]);

          const usarCategoriasClonadas =
            opciones.clonarCronogramaCategorias && categoriasOrigen.length > 0;

          await store.crearCampamento(
            nuevo,
            usarCategoriasClonadas ? [] : CATEGORIAS_CRONOGRAMA_INICIALES
          );
          await store.marcarClonadoDesde(nuevo.id, origen.id);

          // 1. Categorías de cronograma
          const categoriaIdMap = new Map<string, string>();
          let categoriasClonadas = 0;
          if (usarCategoriasClonadas) {
            for (const cat of categoriasOrigen) {
              const creada = await store.crearCategoriaCronograma(nuevo.id, {
                nombre: cat.nombre,
                color: cat.color,
                icono: cat.icono ?? undefined,
                orden: cat.orden
              });
              categoriaIdMap.set(cat.id, creada.id);
              categoriasClonadas += 1;
            }
          }

          // 2. Actividades de cronograma (desplazando fechas)
          let actividadesClonadas = 0;
          if (opciones.clonarCronogramaActividades) {
            for (const act of actividadesOrigen) {
              const nuevaFecha = desplazarFechaActividadClonada({
                fechaActividad: act.fecha,
                fechaInicioOrigen: origen.fechaInicio,
                fechaInicioNuevo: nuevo.fechaInicio,
                fechaFinNuevo: nuevo.fechaFin
              });
              const nuevaCategoriaId = act.categoriaId
                ? (categoriaIdMap.get(act.categoriaId) ?? null)
                : null;
              await store.crearActividadCronograma(nuevo.id, {
                categoriaId: nuevaCategoriaId,
                titulo: act.titulo,
                descripcion: act.descripcion,
                lugar: act.lugar,
                fecha: nuevaFecha,
                horaInicio: act.horaInicio,
                horaFin: act.horaFin,
                responsable: act.responsable
              });
              actividadesClonadas += 1;
            }
          }

          // 3. Grupos y habitaciones vacíos (0 inscriptos, 0 encargados)
          const grupoIdMap = new Map<string, string>();
          let gruposClonados = 0;
          if (opciones.clonarGrupos) {
            for (const grp of gruposOrigen) {
              const creado = await store.crearGrupo(nuevo.id, {
                nombre: grp.nombre,
                tipo: grp.tipo,
                capacidad: grp.capacidad,
                restriccionSexo:
                  grp.restriccionSexo === "M" ||
                  grp.restriccionSexo === "F" ||
                  grp.restriccionSexo === "MIXTO"
                    ? grp.restriccionSexo
                    : null,
                color: grp.color,
                descripcion: grp.descripcion
              });
              grupoIdMap.set(grp.id, creado.id);
              gruposClonados += 1;
            }
          }

          // 4. Mapa del predio (copia física independiente, lienzo SVG y pines remapeados)
          let mapaImagenCopiada = false;
          let pinesClonados = 0;
          if (opciones.clonarMapaYPines && mapaOrigen) {
            if (
              mapaOrigen.mapaModo !== "IMAGEN" ||
              mapaOrigen.mapaElementos.length > 0 ||
              mapaOrigen.mapaConfig
            ) {
              await store.actualizarMapaLienzo(nuevo.id, {
                mapaModo: mapaOrigen.mapaModo,
                mapaElementos: mapaOrigen.mapaElementos,
                mapaConfig: mapaOrigen.mapaConfig
              });
            }

            if (mapaOrigen.mapaPredioPath && this.storage) {
              try {
                const copia = await this.storage.copiarImagenMapa({
                  origenPath: mapaOrigen.mapaPredioPath,
                  destinoCampamentoId: nuevo.id
                });
                if (copia) {
                  imagenCopiadaPathParaRollback = copia.path;
                  await store.actualizarMapaImagen(nuevo.id, {
                    mapaPredioUrl: copia.url,
                    mapaPredioPath: copia.path,
                    mapaPredioActualizadoEn: new Date()
                  });
                  mapaImagenCopiada = true;
                }
              } catch {
                avisos.push(
                  "No se pudo copiar la imagen del mapa desde el almacenamiento; los pines se clonaron igual para que puedas volver a subirla."
                );
              }
            }

            const planPines = construirPlanClonadoPines({
              pinesOrigen: mapaOrigen.pines.map((p) => ({
                tipo: p.tipo,
                grupoId: p.grupoId,
                titulo: p.titulo,
                nota: p.nota,
                iconoPersonalizado: p.iconoPersonalizado ?? null,
                colorHex: p.colorHex ?? null,
                xPct: p.xPct,
                yPct: p.yPct
              })),
              grupoIdMap,
              clonarGrupos: opciones.clonarGrupos
            });

            for (const pin of planPines) {
              await store.crearPinMapa(nuevo.id, pin);
              pinesClonados += 1;
            }
          }

          // 5. Catálogo de tarifas diferenciadas activas
          let tarifasClonadas = 0;
          if (opciones.clonarTarifasDiferenciadas) {
            for (const tarifa of tarifasOrigen) {
              if (!tarifa.activa) continue;
              await store.crearTarifaDiferenciada(nuevo.id, {
                nombre: tarifa.nombre,
                descripcion: tarifa.descripcion,
                monto: Number(tarifa.monto),
                activa: true
              });
              tarifasClonadas += 1;
            }
          }

          // 6. Staff base opcional (garantiza siempre al creador como ADMIN_CAMPAMENTO)
          let staffClonado = 0;
          if (opciones.clonarStaff) {
            const incluidos = new Set<string>();
            for (const miembro of staffOrigen) {
              if (!miembro.activo) continue;
              await store.asignarMiembroEquipo({
                campamentoId: nuevo.id,
                usuarioId: miembro.usuarioId,
                rolCampamento:
                  miembro.usuarioId === params.actorUsuarioId
                    ? "ADMIN_CAMPAMENTO"
                    : miembro.rolCampamento,
                activo: true
              });
              incluidos.add(miembro.usuarioId);
              staffClonado += 1;
            }
            if (!incluidos.has(params.actorUsuarioId)) {
              await store.asignarMiembroEquipo({
                campamentoId: nuevo.id,
                usuarioId: params.actorUsuarioId,
                rolCampamento: "ADMIN_CAMPAMENTO",
                activo: true
              });
              staffClonado += 1;
            }
          }

          const dtoFinal = await store.obtenerCampamentoDto(nuevo.id);
          return {
            campamento: dtoFinal!,
            resumen: {
              gruposClonados,
              pinesClonados,
              mapaImagenCopiada,
              tarifasClonadas,
              categoriasClonadas,
              actividadesClonadas,
              staffClonado
            },
            avisos
          };
        }
      );

      await this.auditoria?.registrar({
        usuarioId: params.actorUsuarioId,
        modulo: "CAMPAMENTOS",
        accion: "CAMPAMENTO_CLONADO",
        entidad: "Campamento",
        entidadId: resultado.campamento.id,
        resumen: `Campamento "${resultado.campamento.nombre}" clonado desde ${params.campamentoOrigenId} (${resultado.resumen.gruposClonados} grupos, ${resultado.resumen.pinesClonados} pines, ${resultado.resumen.tarifasClonadas} tarifas).`
      });

      return resultado;
    } catch (error) {
      if (imagenCopiadaPathParaRollback && this.storage) {
        await this.storage.eliminarImagenMapa(imagenCopiadaPathParaRollback);
      }
      throw error;
    }
  }
}
