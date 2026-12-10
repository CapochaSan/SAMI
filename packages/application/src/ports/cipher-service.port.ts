/**
 * Puerto criptográfico para cifrado/descifrado en reposo de notas confidenciales (RN-06).
 * Las implementaciones concretas (ej. AES-256-GCM / KMS) viven en la capa de infraestructura.
 */
export interface ICipherService {
  encrypt(plainText: string): Promise<string>;
  decrypt(cipherText: string): Promise<string>;
}
