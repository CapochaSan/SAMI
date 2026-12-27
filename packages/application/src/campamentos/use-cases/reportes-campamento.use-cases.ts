import {
  ReporteCocinaDto,
  ReporteFinancieroDto,
  ReporteHabitacionesDto,
  ReporteMedicoDto,
  ReporteSeguroDto
} from "@sami/contracts";
import { DomainError } from "@sami/domain";
import { ICampamentosBackendUnitOfWork } from "../ports/campamentos-store.port";
import { FinanzasCampamentoUseCases } from "./finanzas-campamento.use-cases";

function calcularEdad(fechaNac: string | null): number | null {
  if (!fechaNac) return null;
  const [y, m, d] = fechaNac.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const hoy = new Date();
  let edad = hoy.getUTCFullYear() - y;
  const mesHoy = hoy.getUTCMonth() + 1;
  const diaHoy = hoy.getUTCDate();
  if (mesHoy < m || (mesHoy === m && diaHoy < d)) {
    edad--;
  }
  return edad >= 0 ? edad : null;
}

export class ReportesCampamentoUseCases {
  constructor(
    private readonly uow: ICampamentosBackendUnitOfWork,
    private readonly finanzasUseCases: FinanzasCampamentoUseCases
  ) {}

  public async seguro(campamentoId: string): Promise<ReporteSeguroDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDto(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const inscs = (await store.listarInscripcionesDetalle(campamentoId)).filter(
        (i) => i.asiste
      );
      return {
        campamentoId: camp.id,
        nombre: camp.nombre,
        totalAsistentes: inscs.length,
        items: inscs.map((i) => ({
          inscripcionId: i.id,
          personaId: i.personaId,
          apellido: i.apellido,
          nombre: i.nombre,
          dni: i.dni,
          fechaNacimiento: i.fechaNacimiento,
          edad: calcularEdad(i.fechaNacimiento),
          sexo: i.sexo,
          rol: i.rol
        }))
      };
    });
  }

  public async medico(campamentoId: string): Promise<ReporteMedicoDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDto(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const inscs = (await store.listarInscripcionesDetalle(campamentoId)).filter(
        (i) => i.asiste
      );
      return {
        campamentoId: camp.id,
        nombre: camp.nombre,
        total: inscs.length,
        items: inscs.map((i) => ({
          inscripcionId: i.id,
          apellido: i.apellido,
          nombre: i.nombre,
          rol: i.rol,
          obraSocial: i.obraSocial,
          grupoSanguineo: i.grupoSanguineo,
          alergias: i.alergias,
          medicacion: i.medicacion,
          observacionesMedicas: i.observacionesMedicas,
          contactoEmergenciaNombre:
            i.contactoEmergenciaNombre || i.tutorNombre,
          contactoEmergenciaTelefono:
            i.contactoEmergenciaTelefono || i.telefonoEmergencia
        }))
      };
    });
  }

  public async cocina(campamentoId: string): Promise<ReporteCocinaDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDto(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const inscs = (await store.listarInscripcionesDetalle(campamentoId)).filter(
        (i) => i.asiste
      );
      const conteoPorMenuEspecial: Record<string, number> = {};
      let totalConRestriccion = 0;

      for (const i of inscs) {
        const tiene = Boolean(
          i.restriccionesAlimentarias?.trim() ||
            i.alergias?.trim() ||
            i.menuEspecial?.trim()
        );
        if (tiene) totalConRestriccion++;
        if (i.menuEspecial?.trim()) {
          const key = i.menuEspecial.trim();
          conteoPorMenuEspecial[key] = (conteoPorMenuEspecial[key] ?? 0) + 1;
        }
      }

      return {
        campamentoId: camp.id,
        nombre: camp.nombre,
        totalComensales: inscs.length,
        totalConRestriccion,
        conteoPorMenuEspecial,
        items: inscs.map((i) => ({
          inscripcionId: i.id,
          apellido: i.apellido,
          nombre: i.nombre,
          rol: i.rol,
          restriccionesAlimentarias: i.restriccionesAlimentarias,
          alergias: i.alergias,
          menuEspecial: i.menuEspecial
        }))
      };
    });
  }

  public async financiero(campamentoId: string): Promise<ReporteFinancieroDto> {
    const [resumen, pagos, movimientos] = await Promise.all([
      this.finanzasUseCases.obtenerResumen(campamentoId),
      this.finanzasUseCases.listarPagos(campamentoId),
      this.finanzasUseCases.listarMovimientos(campamentoId)
    ]);
    return {
      resumen,
      deudores: resumen.estadosCuenta.filter(
        (e) => e.saldoPendiente !== "0.00"
      ),
      pagos,
      movimientos
    };
  }

  public async habitaciones(
    campamentoId: string
  ): Promise<ReporteHabitacionesDto> {
    return this.uow.ejecutarEnTransaccion(async ({ store }) => {
      const camp = await store.obtenerCampamentoDto(campamentoId);
      if (!camp) {
        throw new DomainError(
          "CAMPAMENTO_NO_ENCONTRADO",
          "No se encontró el campamento solicitado."
        );
      }
      const inscs = (await store.listarInscripcionesDetalle(campamentoId)).filter(
        (i) => i.asiste
      );
      const map = new Map<
        string,
        Array<{
          inscripcionId: string;
          apellido: string;
          nombre: string;
          sexo: string | null;
          rol: typeof inscs[number]["rol"];
        }>
      >();
      const sinAsignar: ReporteHabitacionesDto["sinAsignar"] = [];

      for (const i of inscs) {
        const entry = {
          inscripcionId: i.id,
          apellido: i.apellido,
          nombre: i.nombre,
          sexo: i.sexo,
          rol: i.rol
        };
        const hab = i.habitacion?.trim();
        if (!hab) {
          sinAsignar.push(entry);
        } else {
          const list = map.get(hab) ?? [];
          list.push(entry);
          map.set(hab, list);
        }
      }

      const habitaciones = Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b, "es"))
        .map(([habitacion, integrantes]) => ({
          habitacion,
          cantidad: integrantes.length,
          integrantes
        }));

      return {
        campamentoId: camp.id,
        nombre: camp.nombre,
        habitaciones,
        sinAsignar
      };
    });
  }
}
