/**
 * Puerto para las asignaciones de servicio en Células (Encargado) afectadas por la disciplina
 * pastoral. Los Asistentes de célula NUNCA se modifican.
 */
export interface IServicioCelulaGateway {
  /** Cantidad de células donde la persona es Encargado activo. */
  contarServicioActivo(personaId: string): Promise<number>;
  /** Cantidad de servicios de célula suspendidos por disciplina. */
  contarServicioSuspendido(personaId: string): Promise<number>;
  /** Suspende temporalmente (reversible) el rol Encargado. Devuelve cantidad afectada. */
  suspenderServicio(personaId: string): Promise<number>;
  /** Baja definitiva del rol Encargado. Devuelve cantidad afectada. */
  finalizarServicio(personaId: string): Promise<number>;
  /** Restaura los servicios suspendidos por disciplina. Devuelve cantidad afectada. */
  restaurarServicio(personaId: string): Promise<number>;
}
