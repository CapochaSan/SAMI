import { afterEach, describe, expect, it } from "vitest";
import { Aes256GcmCipherService } from "../src/infrastructure/security/aes-256-gcm-cipher.service";

describe("Aes256GcmCipherService (RN-06)", () => {
  const originalKey = process.env["ENCRYPTION_MASTER_KEY"];

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env["ENCRYPTION_MASTER_KEY"];
    } else {
      process.env["ENCRYPTION_MASTER_KEY"] = originalKey;
    }
  });

  it("cifra y descifra correctamente con IV aleatorio distinto por operación", async () => {
    process.env["ENCRYPTION_MASTER_KEY"] =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    const cipher = new Aes256GcmCipherService();
    const texto = "Nota pastoral altamente confidencial con acentos: áéíóú ñ.";

    const cifrado1 = await cipher.encrypt(texto);
    const cifrado2 = await cipher.encrypt(texto);

    expect(cifrado1).not.toBe(cifrado2);
    expect(cifrado1).not.toContain("confidencial");
    expect(cifrado1.startsWith("v1:")).toBe(true);

    expect(await cipher.decrypt(cifrado1)).toBe(texto);
    expect(await cipher.decrypt(cifrado2)).toBe(texto);
  });

  it("falla al instanciarse si ENCRYPTION_MASTER_KEY falta o es inválida", () => {
    delete process.env["ENCRYPTION_MASTER_KEY"];
    expect(() => new Aes256GcmCipherService()).toThrowError(
      /ENCRYPTION_MASTER_KEY/i
    );

    process.env["ENCRYPTION_MASTER_KEY"] = "clave-demasiado-corta";
    expect(() => new Aes256GcmCipherService()).toThrowError(
      /formato inválido/i
    );
  });

  it("falla al descifrar si el authTag o texto cifrado fue alterado", async () => {
    process.env["ENCRYPTION_MASTER_KEY"] =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    const cipher = new Aes256GcmCipherService();
    const cifrado = await cipher.encrypt("Secreto pastoral");
    const alterado = `${cifrado.slice(0, -4)}AAAA`;

    await expect(cipher.decrypt(alterado)).rejects.toThrow();
  });
});
