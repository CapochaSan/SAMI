export function calcularDiasDesdeVisita(
  fechaVisitaIso: string,
  ahora: Date = new Date()
): number {
  const fechaVisita = new Date(fechaVisitaIso);
  if (Number.isNaN(fechaVisita.getTime())) {
    return 0;
  }
  const diffMs = ahora.getTime() - fechaVisita.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function etiquetaDiasTranscurridos(dias: number): string {
  if (dias === 0) return "Visitó hoy";
  if (dias === 1) return "Hace 1 día";
  return `Hace ${dias} días`;
}

export function construirEnlaceTelefono(telefono: string): string {
  const limpio = telefono.replace(/[^\d+]/g, "");
  return `tel:${limpio}`;
}

export function construirEnlaceWhatsApp(telefono: string): string {
  const soloDigitos = telefono.replace(/\D/g, "");
  return `https://wa.me/${soloDigitos}`;
}
