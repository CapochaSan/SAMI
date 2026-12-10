import { Injectable } from "@nestjs/common";
import { ICipherService } from "@sami/application";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const KEY_LENGTH_BYTES = 32;
const FORMAT_VERSION = "v1";

function parseMasterKey(rawKey: string | undefined): Buffer {
  if (!rawKey || rawKey.trim().length === 0) {
    throw new Error(
      "La variable de entorno ENCRYPTION_MASTER_KEY es obligatoria para iniciar SAMI API (se requieren 32 bytes en hexadecimal o base64)."
    );
  }

  const trimmed = rawKey.trim();

  // 64 caracteres hexadecimales = 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  // Fallback a base64 que decodifique exactamente a 32 bytes
  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.length === KEY_LENGTH_BYTES) {
    return decoded;
  }

  throw new Error(
    "ENCRYPTION_MASTER_KEY tiene un formato inválido. Debe representar exactamente 32 bytes (64 caracteres hexadecimales o clave base64 de 32 bytes)."
  );
}

@Injectable()
export class Aes256GcmCipherService implements ICipherService {
  private readonly masterKey: Buffer;

  constructor() {
    this.masterKey = parseMasterKey(process.env["ENCRYPTION_MASTER_KEY"]);
  }

  public async encrypt(plainText: string): Promise<string> {
    const iv = randomBytes(IV_LENGTH_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.masterKey, iv);

    const encrypted = Buffer.concat([
      cipher.update(plainText, "utf8"),
      cipher.final()
    ]);
    const authTag = cipher.getAuthTag();

    return [
      FORMAT_VERSION,
      iv.toString("base64"),
      authTag.toString("base64"),
      encrypted.toString("base64")
    ].join(":");
  }

  public async decrypt(cipherText: string): Promise<string> {
    const parts = cipherText.split(":");
    if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
      throw new Error(
        "El formato del contenido cifrado no es válido o no es compatible."
      );
    }

    const iv = Buffer.from(parts[1]!, "base64");
    const authTag = Buffer.from(parts[2]!, "base64");
    const encrypted = Buffer.from(parts[3]!, "base64");

    const decipher = createDecipheriv(ALGORITHM, this.masterKey, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);

    return decrypted.toString("utf8");
  }
}
