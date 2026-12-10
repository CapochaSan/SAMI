/**
 * Generador de identificadores único sin dependencias externas ni acoplamiento a Node.js.
 * Utiliza crypto.randomUUID() cuando está disponible en el entorno y cuenta con
 * un respaldo puro compatible con cualquier runtime JS/TS.
 */
export function generarIdDominio(): string {
  const cryptoGlobal = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;

  if (typeof cryptoGlobal?.randomUUID === "function") {
    return cryptoGlobal.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const valor = char === "x" ? rand : (rand & 0x3) | 0x8;
    return valor.toString(16);
  });
}
