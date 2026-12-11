export function normalizarSinAcentos(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function extraerDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

function trigramas(texto: string): Set<string> {
  const limpio = normalizarSinAcentos(texto);
  if (limpio.length === 0) return new Set();
  const padded = `  ${limpio} `;
  const set = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i += 1) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

export function similitudTrigramas(a: string, b: string): number {
  const setA = trigramas(a);
  const setB = trigramas(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let interseccion = 0;
  for (const t of setA) {
    if (setB.has(t)) interseccion += 1;
  }

  const union = setA.size + setB.size - interseccion;
  return union === 0 ? 0 : interseccion / union;
}

export function evaluarCoincidenciaTexto(
  candidato: string,
  consulta: string
): number {
  const normCand = normalizarSinAcentos(candidato);
  const normQ = normalizarSinAcentos(consulta);
  if (!normCand || !normQ) return 0;

  if (normCand === normQ) return 1;
  if (normCand.startsWith(normQ)) return 0.95;
  if (normCand.includes(normQ)) return 0.85;

  const palabras = normCand.split(/\s+/);
  let mejor = similitudTrigramas(normCand, normQ);
  for (const palabra of palabras) {
    if (palabra.startsWith(normQ)) {
      mejor = Math.max(mejor, 0.9);
    } else {
      mejor = Math.max(mejor, similitudTrigramas(palabra, normQ));
    }
  }

  return mejor >= 0.25 ? mejor : 0;
}
