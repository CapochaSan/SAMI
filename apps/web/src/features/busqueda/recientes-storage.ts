import { EstadoPersonaDto } from "../../shared/contracts";

const SESSION_KEY = "sami_personas_recientes_v1";
const MAX_RECIENTES = 5;

export interface PersonaRecienteItem {
  id: string;
  nombreCompleto: string;
  telefono: string;
  estado: EstadoPersonaDto;
}

/**
 * Almacena únicamente metadatos básicos (no confidenciales) de las últimas 5 personas
 * consultadas en la sesión actual (sessionStorage).
 */
export function obtenerPersonasRecientes(): PersonaRecienteItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PersonaRecienteItem =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as PersonaRecienteItem).id === "string" &&
          typeof (item as PersonaRecienteItem).nombreCompleto === "string"
      )
      .slice(0, MAX_RECIENTES);
  } catch {
    return [];
  }
}

export function registrarPersonaReciente(item: PersonaRecienteItem): void {
  if (typeof window === "undefined") return;
  try {
    const actuales = obtenerPersonasRecientes().filter((p) => p.id !== item.id);
    const actualizados = [item, ...actuales].slice(0, MAX_RECIENTES);
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(actualizados));
  } catch {
    // Ignorar errores de cuota de sessionStorage
  }
}
