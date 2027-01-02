export interface ContactoPortalInput {
  nombre?: string | null;
  telefono?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  sincronizarConPersona: boolean;
  personaId?: string | null;
}

export interface PersonaVinculadaContactoInput {
  id: string;
  nombre: string;
  apellido: string;
  telefonoNormalizado?: string | null;
  email?: string | null;
  eliminado: boolean;
  enDisciplina: boolean;
}

export interface ResultadoContactoPortalEfectivo {
  nombre: string | null;
  telefono: string | null;
  whatsapp: string | null;
  email: string | null;
  sincronizadoEfectivo: boolean;
  requiereRevision: boolean;
}

function limpiarTexto(valor?: string | null): string | null {
  if (typeof valor !== "string") return null;
  const trimmed = valor.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Resuelve los datos efectivos de un contacto útil del Portal de Miembros.
 * - Si `sincronizarConPersona` es true y existe `personaId`:
 *   - Si la persona no existe, fue eliminada o está en disciplina, nunca expone
 *     sus datos personales ni revela el motivo (RN-06). Marca `requiereRevision: true`
 *     y devuelve únicamente los valores manuales del contacto si existieran.
 *   - Si la persona es elegible, proyecta teléfono/WhatsApp/email desde la ficha
 *     de Persona, respetando `contacto.nombre` como etiqueta visible opcional.
 * - Si `sincronizarConPersona` es false, aplica los valores manuales (override).
 */
export function resolverContactoPortalEfectivo(
  contacto: ContactoPortalInput,
  personaVinculada?: PersonaVinculadaContactoInput | null
): ResultadoContactoPortalEfectivo {
  const nombreManual = limpiarTexto(contacto.nombre);
  const telManual = limpiarTexto(contacto.telefono);
  const waManual = limpiarTexto(contacto.whatsapp);
  const emailManual = limpiarTexto(contacto.email);

  if (contacto.sincronizarConPersona && limpiarTexto(contacto.personaId)) {
    if (
      !personaVinculada ||
      personaVinculada.eliminado ||
      personaVinculada.enDisciplina
    ) {
      return {
        nombre: nombreManual,
        telefono: telManual,
        whatsapp: waManual,
        email: emailManual,
        sincronizadoEfectivo: false,
        requiereRevision: true
      };
    }

    const nombrePersona = `${personaVinculada.nombre} ${personaVinculada.apellido}`.trim();
    const telefonoPersona = limpiarTexto(personaVinculada.telefonoNormalizado);
    const emailPersona = limpiarTexto(personaVinculada.email);

    return {
      nombre: nombreManual ?? (nombrePersona.length > 0 ? nombrePersona : null),
      telefono: telefonoPersona,
      whatsapp: telefonoPersona,
      email: emailPersona,
      sincronizadoEfectivo: true,
      requiereRevision: false
    };
  }

  return {
    nombre: nombreManual,
    telefono: telManual,
    whatsapp: waManual,
    email: emailManual,
    sincronizadoEfectivo: false,
    requiereRevision: false
  };
}
