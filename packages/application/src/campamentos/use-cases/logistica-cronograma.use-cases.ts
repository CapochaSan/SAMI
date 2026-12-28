import {
  ActividadCronogramaCampamentoDto,
  ActualizarActividadCronogramaCampamentoInputDto,
  ActualizarCategoriaActividadCampamentoInputDto,
  ActualizarConfigCronogramaInputDto,
  ActualizarGrupoCampamentoInputDto,
  ActualizarVehiculoCampamentoInputDto,
  AsignarGrupoCampamentoInputDto,
  AsignarPasajeroVehiculoInputDto,
  CampamentoDto,
  CategoriaActividadCampamentoDto,
  CrearActividadCronogramaCampamentoInputDto,
  CrearCategoriaActividadCampamentoInputDto,
  CrearGrupoCampamentoInputDto,
  CrearVehiculoCampamentoInputDto,
  GrupoCampamentoDto,
  PaseListaVehiculoInputDto,
  VehiculoCampamentoDto
} from "@sami/contracts";
import {
  ActividadCronogramaCampamento,
  DomainError,
  RangoHorario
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

  public crearVehiculo(
    campamentoId: string,
    datos: CrearVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.crearVehiculo(campamentoId, datos)
    );
  }

  public actualizarVehiculo(
    campamentoId: string,
    vehiculoId: string,
    datos: ActualizarVehiculoCampamentoInputDto
  ): Promise<VehiculoCampamentoDto> {
    return this.uow.ejecutarEnTransaccion(({ store }) =>
      store.actualizarVehiculo(campamentoId, vehiculoId, datos)
    );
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
      const vehiculo = await store.obtenerVehiculo(campamentoId, datos.vehiculoId);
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

      if (
        (viajaIda && vehiculo.ocupadosIda >= vehiculo.capacidadAsientos) ||
        (viajaVuelta && vehiculo.ocupadosVuelta >= vehiculo.capacidadAsientos)
      ) {
        throw new DomainError(
          "CUPO_VEHICULO_EXCEDIDO",
          `El vehículo "${vehiculo.nombre}" no tiene asientos disponibles (capacidad: ${vehiculo.capacidadAsientos}).`
        );
      }

      await store.asignarPasajeroVehiculo(campamentoId, {
        ...datos,
        viajaIda,
        viajaVuelta
      });
    });
    return { ok: true };
  }

  public async quitarPasajero(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string
  ): Promise<{ ok: true }> {
    await this.uow.ejecutarEnTransaccion(({ store }) =>
      store.quitarPasajeroVehiculo(campamentoId, vehiculoId, inscripcionId)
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
