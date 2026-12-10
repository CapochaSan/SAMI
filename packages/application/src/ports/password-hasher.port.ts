export interface IPasswordHasher {
  hash(passwordPlano: string): Promise<string>;
  comparar(passwordPlano: string, passwordHash: string): Promise<boolean>;
}
