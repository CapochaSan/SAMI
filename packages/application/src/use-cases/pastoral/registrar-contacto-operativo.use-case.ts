import {
  RegistrarContactoOperativoInput,
  RegistrarContactoOperativoOutput
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
  PermisoDenegadoError,
  RolSistema,
  Seguimiento,
  TipoSeguimiento,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_CONTACTO_OPERATIVO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

const ETIQUETA_CANAL: Record<string, string> = {
  LLAMADA: "Llamada telefónica",
  MENSAJE: "Mensaje",
  VISITA_PRESENCIAL: "Visita presencial",
  OTRO: "Contacto pastoral"
};

/**
 * Fase 2 (RN-04): Registra un contacto operativo (llamada/mensaje/visita),
 * cierra la tarea pendiente, programa el próximo paso si corresponde y, si el
 * líder confirma o suma asistencias recurrentes, dispara la transición de
 * VISITANTE_NUEVO -> ASISTENTE_RECURRENTE en la entidad Persona.
 */
export class RegistrarContactoOperativoUseCase
  implements
    UseCase<RegistrarContactoOperativoInput, RegistrarContactoOperativoOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: RegistrarContactoOperativoInput
  ): Promise<RegistrarContactoOperativoOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );

      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta registrar el contacto."
        );
      }

      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }

      if (!ROLES_CONTACTO_OPERATIVO.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para registrar seguimientos pastorales."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );

      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona para registrar el contacto."
        );
      }

      const fechaContacto = entrada.fechaContacto ?? new Date();
      const estadoAnterior = persona.estado;

      // 1. Cerrar tarea pendiente específica o la más antigua pendiente de la persona
      const seguimientosPersona =
        await repos.seguimientoRepository.listarPorPersona(persona.id);

      let tareaACerrar: Seguimiento | undefined;
      if (entrada.seguimientoPendienteId) {
        tareaACerrar = seguimientosPersona.find(
          (s) => s.id === entrada.seguimientoPendienteId && !s.completado
        );
      } else {
        const pendientesOrdenados = seguimientosPersona
          .filter((s) => !s.completado)
          .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
        tareaACerrar = pendientesOrdenados[0];
      }

      let tareaCerradaId: string | null = null;
      if (tareaACerrar) {
        tareaACerrar.marcarCompletado(fechaContacto);
        await repos.seguimientoRepository.guardar(tareaACerrar);
        tareaCerradaId = tareaACerrar.id;
      }

      // 2. Registrar el contacto pastoral operativo (RN-04)
      const etiquetaCanal =
        ETIQUETA_CANAL[entrada.canalContacto ?? "LLAMADA"] ??
        "Contacto pastoral";
      const notaContacto = `[${etiquetaCanal}] ${entrada.nota.trim()}`;

      const registroContacto = new Seguimiento({
        personaId: persona.id,
        tipo: TipoSeguimiento.CONTACTO_PASTORAL,
        fecha: fechaContacto,
        autorId: actor.id,
        nota: notaContacto,
        estadoAnterior: persona.estado,
        estadoNuevo: persona.estado,
        completado: true,
        fechaCompletado: fechaContacto
      });

      persona.adjuntarSeguimiento(registroContacto);
      await repos.seguimientoRepository.guardar(registroContacto);

      // 3. Evaluar transición automática/confirmada de VISITANTE_NUEVO -> ASISTENTE_RECURRENTE
      const visitasReingresoPrevias = seguimientosPersona.filter(
        (s) => s.tipo === TipoSeguimiento.REINGRESO_VISITA
      ).length;

      const debeTransicionar =
        persona.estado === EstadoPersona.VISITANTE_NUEVO &&
        (Boolean(entrada.confirmarAsistenteRecurrente) ||
          visitasReingresoPrevias >= 2);

      let transicionoAAsistenteRecurrente = false;

      if (debeTransicionar) {
        const seguimientoCambio = persona.transicionarEstado({
          destino: EstadoPersona.ASISTENTE_RECURRENTE,
          autorId: actor.id,
          nota: `Confirmado como Asistente Recurrente tras contacto pastoral: ${entrada.nota.trim()}`,
          fecha: fechaContacto
        });

        await repos.seguimientoRepository.guardar(seguimientoCambio);
        transicionoAAsistenteRecurrente = true;
      }

      // 4. Crear próximo seguimiento pendiente si corresponde
      let proximoSeguimientoId: string | null = null;
      if (entrada.crearProximoSeguimiento) {
        const proximo = new Seguimiento({
          personaId: persona.id,
          tipo: TipoSeguimiento.CONTACTO_PASTORAL,
          fecha: fechaContacto,
          autorId: actor.id,
          nota:
            entrada.notaProximoSeguimiento?.trim() ||
            "Próximo contacto de acompañamiento pastoral pendiente.",
          estadoAnterior: persona.estado,
          estadoNuevo: persona.estado,
          completado: false
        });
        persona.adjuntarSeguimiento(proximo);
        await repos.seguimientoRepository.guardar(proximo);
        proximoSeguimientoId = proximo.id;
      }

      await repos.personaRepository.guardar(persona);

      return {
        personaId: persona.id,
        personaNombreCompleto: persona.nombreCompleto,
        estadoAnterior,
        estadoActual: persona.estado,
        transicionoAAsistenteRecurrente,
        contactoSeguimientoId: registroContacto.id,
        tareaCerradaId,
        proximoSeguimientoId,
        mensaje: transicionoAAsistenteRecurrente
          ? `Contacto registrado. ${persona.nombreCompleto} pasó a estado Asistente Recurrente.`
          : `Contacto pastoral registrado correctamente para ${persona.nombreCompleto}.`
      };
    });
  }
}
