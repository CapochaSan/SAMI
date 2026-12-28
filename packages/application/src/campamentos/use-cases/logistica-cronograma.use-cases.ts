import {
  ActividadCronogramaCampamentoDto,
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarConfigCronogramaInputDto,
  ActualizarGrupoCampamentoInputDto,
  ActualizarVehiculoCampamentoInputDto,
  AsignarGrupoCampamentoInputDto,
  AsignarPasajeroVehiculoInputDto,
  AsignarPasajerosLoteVehiculoInputDto,
  CampamentoDto,
  CategoriaActividadCampamentoDto,
  CrearActividadCronogramaCampamentoInputDto,
  CrearCategoriaActividadCampamentoInputDto,
  CrearGrupoCampamentoInputDto,
  CrearVehiculoCampamentoInputDto,
  GrupoCampamentoDto,
  PaseListaVehiculoInputDto,
  TramoVehiculoCampamentoDto,
  VehiculoCampamentoDto,
  VehiculoConAvisosDto
} from "@sami/contracts";
import {
  ActividadCronogramaCampamento,
  detectarConflictosTramoPasajeros,
  DomainError,
  obtenerTramosOperativosVehiculo,
  RangoHorario,
  validarCupoVehiculoPorTramo
} from "@sami/domain";
import { ICampamentosBackendUnitOfWork } from "../ports/campamentos-store.port";

export class LogisticaCronogramaUseCases {
  constructor(private readonly uow: ICampamentosBackendUnitOfWork) {}

  // --- Grupos N:M ---
  public listarGrupos(campamentoId: string) {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarGrupos(campamentoId)
    );
  }

  public crearGrupo(
    campamentoId: string,
    datos: CrearGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.crearGrupo(campamentoId, datos)
    );
  }

  public actualizarGrupo(
    campamentoId: string,
    grupoId: string,
    datos: ActualizarGrupoCampamentoInputDto
  ): Promise<GrupoCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.actualizarGrupo(campamentoId, grupoId, datos)
    );
  }

  public async eliminarGrupo(
    campamentoId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.eliminarGrupo(campamentoId, grupoId)
    );
    return { ok: true };
  }

  public async asignarGrupo(
    campamentoId: string,
    datos: AsignarGrupoCampamentoInputDto
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.asignarInscripcionAGrupo(campamentoId, datos)
    );
    return { ok: true };
  }

  public async quitarDeGrupo(
    campamentoId: string,
    grupoId: string,
    inscripcionId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.quitarInscripcionDeGrupo(campamentoId, grupoId, inscripcionId)
    );
    return { ok: true };
  }

  // --- Vehículos y transporte ---
  public listarVehiculos(campamentoId: string) {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarVehiculos(campamentoId)
    );
  }

  private async autoAsignarResponsableEnTransaccion(params: {
    store: import("../ports/campamentos-store.port").ICampamentosStorePort;
    campamentoId: string;
    vehiculo: VehiculoCampamentoDto;
  }): Promise<string[]> {
    const respId = params.vehiculo.responsableInscripcionId;
    if (!respId) return [];

    const avisos: string[] = [];
    const [vehiculos, inscripciones] = await Promise.all([
      params.store.listarVehiculos(params.campamentoId),
      params.store.listarInscripcionesDetalle(params.campamentoId)
    ]);
    const destino = vehiculos.find((v) => v.id === params.vehiculo.id);
    if (!destino) return avisos;

    const insc = inscripciones.find((i) => i.id === respId);
    const nombreResp = insc
      ? `${insc.apellido} ${insc.nombre}`.trim()
      : params.vehiculo.responsableNombre || "El responsable";

    const tramos = obtenerTramosOperativosVehiculo(destino.tramo);
    const yaEnDestino = destino.pasajeros.find(
      (p) => p.inscripcionId === respId
    );
    const ocupadosIda = destino.pasajeros.filter((p) => p.viajaIda).length;
    const ocupadosVuelta = destino.pasajeros.filter(
      (p) => p.viajaVuelta
    ).length;

    let asignarIda = false;
    let asignarVuelta = false;

    if (tramos.includes("IDA")) {
      if (yaEnDestino?.viajaIda) {
        // ya está en este vehículo en IDA
      } else if (ocupadosIda >= destino.capacidadAsientos) {
        avisos.push(
          `No se pudo auto-asignar a ${nombreResp} en IDA porque "${destino.nombre}" alcanzó su cupo (${ocupadosIda}/${destino.capacidadAsientos}). Liberá un lugar o ampliá la capacidad.`
        );
      } else {
        asignarIda = true;
      }
    }

    if (tramos.includes("VUELTA")) {
      if (yaEnDestino?.viajaVuelta) {
        // ya está en este vehículo en VUELTA
      } else if (ocupadosVuelta >= destino.capacidadAsientos) {
        avisos.push(
          `No se pudo auto-asignar a ${nombreResp} en VUELTA porque "${destino.nombre}" alcanzó su cupo (${ocupadosVuelta}/${destino.capacidadAsientos}). Liberá un lugar o ampliá la capacidad.`
        );
      } else {
        asignarVuelta = true;
      }
    }

    if (!asignarIda && !asignarVuelta) {
      return avisos;
    }

    const tramosAAsignar: Array<"IDA" | "VUELTA"> = [
      ...(asignarIda ? (["IDA"] as const) : []),
      ...(asignarVuelta ? (["VUELTA"] as const) : [])
    ];

    const conflictos = detectarConflictosTramoPasajeros({
      vehiculos,
      vehiculoDestinoId: destino.id,
      inscripcionIds: [respId],
      tramos: tramosAAsignar,
      nombresPorInscripcion: new Map([[respId, nombreResp]])
    });

    for (const c of conflictos) {
      await params.store.quitarPasajeroVehiculo(
        params.campamentoId,
        c.vehiculoActualId,
        respId,
        c.tramo
      );
      avisos.push(
        `${nombreResp} fue asignado automáticamente a "${destino.nombre}" y quitado de "${c.vehiculoActualNombre}" en ${c.tramo}.`
      );
    }

    await params.store.asignarPasajeroVehiculo(params.campamentoId, {
      vehiculoId: destino.id,
      inscripcionId: respId,
      viajaIda: asignarIda,
      viajaVuelta: asignarVuelta,
      presenteIda: yaEnDestino?.presenteIda ?? false,
      presenteVuelta: yaEnDestino?.presenteVuelta ?? false,
      reemplazarExistente: true
    });

    if (conflictos.length === 0) {
      avisos.push(
        `${nombreResp} fue asignado automáticamente como pasajero en "${destino.nombre}" (${tramosAAsignar.join(" y ")}).`
      );
    }

    return avisos;
  }

  public crearVehiculo(
    campamentoId: string,
    datos: CrearVehiculoCampamentoInputDto
  ): Promise<VehiculoConAvisosDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const created = await store.crearVehiculo(campamentoId, datos);
      const avisosAutoAsignacion = await this.autoAsignarResponsableEnTransaccion({
        store,
        campamentoId,
        vehiculo: created
      });
      return { ...created, avisosAutoAsignacion };
    });
  }

  public actualizarVehiculo(
    campamentoId: string,
    vehiculoId: string,
    datos: ActualizarVehiculoCampamentoInputDto
  ): Promise<VehiculoConAvisosDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const updated = await store.actualizarVehiculo(
        campamentoId,
        vehiculoId,
        datos
      );
      const avisosAutoAsignacion = await this.autoAsignarResponsableEnTransaccion({
        store,
        campamentoId,
        vehiculo: updated
      });
      return { ...updated, avisosAutoAsignacion };
    });
  }

  public async eliminarVehiculo(
    campamentoId: string,
    vehiculoId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.eliminarVehiculo(campamentoId, vehiculoId)
    );
    return { ok: true };
  }

  public async asignarPasajero(
    campamentoId: string,
    datos: AsignarPasajeroVehiculoInputDto
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const [vehiculos, inscripciones] = await Promise.all([
        store.listarVehiculos(campamentoId),
        store.listarInscripcionesDetalle(campamentoId)
      ]);
      const vehiculo = vehiculos.find((v) => v.id === datos.vehiculoId);
      if (!vehiculo) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el vehículo indicado."
        );
      }

      const viajaIda =
        datos.viajaIda !== undefined
          ? datos.viajaIda
          : vehiculo.tramo === "IDA" || vehiculo.tramo === "AMBOS";
      const viajaVuelta =
        datos.viajaVuelta !== undefined
          ? datos.viajaVuelta
          : vehiculo.tramo === "VUELTA" || vehiculo.tramo === "AMBOS";

      const tramos: Array<"IDA" | "VUELTA"> = [
        ...(viajaIda ? (["IDA"] as const) : []),
        ...(viajaVuelta ? (["VUELTA"] as const) : [])
      ];

      if (tramos.length === 0) return;

      const nombresMap = new Map(
        inscripciones.map((i) => [i.id, `${i.apellido} ${i.nombre}`.trim()])
      );

      const conflictos = detectarConflictosTramoPasajeros({
        vehiculos,
        vehiculoDestinoId: vehiculo.id,
        inscripcionIds: [datos.inscripcionId],
        tramos,
        nombresPorInscripcion: nombresMap
      });

      if (conflictos.length > 0 && !datos.reemplazarExistente) {
        const primero = conflictos[0]!;
        throw new DomainError(
          "CONFLICTO_TRAMO_VEHICULO",
          `${primero.nombreCompleto} ya está asignado a "${primero.vehiculoActualNombre}" en ${primero.tramo}.`,
          { conflictos }
        );
      }

      validarCupoVehiculoPorTramo({
        vehiculoDestino: vehiculo,
        inscripcionIds: [datos.inscripcionId],
        tramos
      });

      if (conflictos.length > 0 && datos.reemplazarExistente) {
        for (const c of conflictos) {
          await store.quitarPasajeroVehiculo(
            campamentoId,
            c.vehiculoActualId,
            c.inscripcionId,
            c.tramo
          );
        }
      }

      await store.asignarPasajeroVehiculo(campamentoId, {
        ...datos,
        viajaIda,
        viajaVuelta
      });
    });
    return { ok: true };
  }

  public async asignarPasajerosLote(
    campamentoId: string,
    vehiculoId: string,
    datos: AsignarPasajerosLoteVehiculoInputDto
  ): Promise<{ ok: true; asignados: number; movidos: number }> {
    const ids = Array.from(new Set(datos.inscripcionIds));
    const tramos = obtenerTramosOperativosVehiculo(datos.tramo);
    const viajaIda = tramos.includes("IDA");
    const viajaVuelta = tramos.includes("VUELTA");

    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const [vehiculos, inscripciones] = await Promise.all([
        store.listarVehiculos(campamentoId),
        store.listarInscripcionesDetalle(campamentoId)
      ]);
      const vehiculo = vehiculos.find((v) => v.id === vehiculoId);
      if (!vehiculo) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el vehículo indicado."
        );
      }

      const nombresMap = new Map(
        inscripciones.map((i) => [i.id, `${i.apellido} ${i.nombre}`.trim()])
      );

      const conflictos = detectarConflictosTramoPasajeros({
        vehiculos,
        vehiculoDestinoId: vehiculoId,
        inscripcionIds: ids,
        tramos,
        nombresPorInscripcion: nombresMap
      });

      if (conflictos.length > 0 && !datos.reemplazarExistente) {
        throw new DomainError(
          "CONFLICTO_TRAMO_VEHICULO",
          `${conflictos.length} asignación(es) tienen conflicto con otro vehículo en el tramo seleccionado.`,
          { conflictos }
        );
      }

      validarCupoVehiculoPorTramo({
        vehiculoDestino: vehiculo,
        inscripcionIds: ids,
        tramos
      });

      for (const c of conflictos) {
        await store.quitarPasajeroVehiculo(
          campamentoId,
          c.vehiculoActualId,
          c.inscripcionId,
          c.tramo
        );
      }

      for (const inscripcionId of ids) {
        await store.asignarPasajeroVehiculo(campamentoId, {
          vehiculoId,
          inscripcionId,
          viajaIda,
          viajaVuelta,
          presenteIda: false,
          presenteVuelta: false,
          reemplazarExistente: true
        });
      }

      return {
        ok: true as const,
        asignados: ids.length,
        movidos: new Set(conflictos.map((c) => c.inscripcionId)).size
      };
    });
  }

  public async quitarPasajero(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string,
    tramo?: TramoVehiculoCampamentoDto
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.quitarPasajeroVehiculo(campamentoId, vehiculoId, inscripcionId, tramo)
    );
    return { ok: true };
  }

  public async actualizarPaseLista(
    campamentoId: string,
    vehiculoId: string,
    datos: PaseListaVehiculoInputDto
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.actualizarPaseLista(campamentoId, vehiculoId, datos)
    );
    return { ok: true };
  }

  // --- Cronograma ---
  public listarCategorias(
    campamentoId: string
  ): Promise<CategoriaActividadCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarCategoriasCronograma(campamentoId)
    );
  }

  public crearCategoria(
    campamentoId: string,
    datos: CrearCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.crearCategoriaCronograma(campamentoId, datos)
    );
  }

  public actualizarCategoria(
    campamentoId: string,
    categoriaId: string,
    datos: ActualizarCategoriaActividadCampamentoInputDto
  ): Promise<CategoriaActividadCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.actualizarCategoriaCronograma(campamentoId, categoriaId, datos)
    );
  }

  public async eliminarCategoria(
    campamentoId: string,
    categoriaId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.eliminarCategoriaCronograma(campamentoId, categoriaId)
    );
    return { ok: true };
  }

  public listarActividades(
    campamentoId: string,
    fecha?: string
  ): Promise<ActividadCronogramaCampamentoDto[]> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.listarActividadesCronograma(campamentoId, fecha)
    );
  }

  public async crearActividad(
    campamentoId: string,
    datos: CrearActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const existentesRaw = await store.listarActividadesCronograma(
        campamentoId,
        datos.fecha
      );
      const existentes = existentesRaw.map(
        (a) =>
          new ActividadCronogramaCampamento({
            id: a.id,
            campamentoId: a.campamentoId,
            categoriaId: a.categoriaId,
            titulo: a.titulo,
            fecha: a.fecha,
            rangoHorario: RangoHorario.crear(a.horaInicio, a.horaFin)
          })
      );

      const nueva = new ActividadCronogramaCampamento({
        campamentoId,
        categoriaId: datos.categoriaId ?? null,
        titulo: datos.titulo,
        descripcion: datos.descripcion,
        lugar: datos.lugar,
        fecha: datos.fecha,
        rangoHorario: RangoHorario.crear(datos.horaInicio, datos.horaFin),
        responsable: datos.responsable ?? null
      });
      nueva.validarParaCampamento(camp, existentes);

      return store.crearActividadCronograma(campamentoId, datos);
    });
  }

  public async actualizarActividad(
    campamentoId: string,
    actividadId: string,
    datos: ActualizarActividadCronogramaCampamentoInputDto
  ): Promise<ActividadCronogramaCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const todas = await store.listarActividadesCronograma(campamentoId);
      const actual = todas.find((a) => a.id === actividadId);
      if (!actual) {
        throw new DomainError(
          "RECURSO_CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró la actividad indicada."
        );
      }

      const nextFecha = datos.fecha ?? actual.fecha;
      const nextInicio = datos.horaInicio ?? actual.horaInicio;
      const nextFin = datos.horaFin ?? actual.horaFin;
      const nextTitulo = datos.titulo ?? actual.titulo;

      const existentes = todas
        .filter((a) => a.id !== actividadId && a.fecha === nextFecha)
        .map(
          (a) =>
            new ActividadCronogramaCampamento({
              id: a.id,
              campamentoId: a.campamentoId,
              titulo: a.titulo,
              fecha: a.fecha,
              rangoHorario: RangoHorario.crear(a.horaInicio, a.horaFin)
            })
        );

      const validada = new ActividadCronogramaCampamento({
        id: actividadId,
        campamentoId,
        titulo: nextTitulo,
        fecha: nextFecha,
        rangoHorario: RangoHorario.crear(nextInicio, nextFin)
      });
      validada.validarParaCampamento(camp, existentes);

      return store.actualizarActividadCronograma(campamentoId, actividadId, datos);
    });
  }

  public async eliminarActividad(
    campamentoId: string,
    actividadId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.eliminarActividadCronograma(campamentoId, actividadId)
    );
    return { ok: true };
  }

  public actualizarConfigCronograma(
    campamentoId: string,
    datos: ActualizarConfigCronogramaInputDto
  ): Promise<CampamentoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDominio(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      camp.asegurarModificable();
      return store.actualizarConfigCronograma(campamentoId, datos);
    });
  }
}
