import { Injectable } from "@nestjs/common";
import { IPasswordHasher } from "@sami/application";
import * as bcrypt from "bcryptjs";

const SALT_ROUNDS = 10;

@Injectable()
export class BcryptPasswordHasher implements IPasswordHasher {
  public async hash(passwordPlano: string): Promise<string> {
    return bcrypt.hash(passwordPlano, SALT_ROUNDS);
  }

  public async comparar(
    passwordPlano: string,
    passwordHash: string
  ): Promise<boolean> {
    return bcrypt.compare(passwordPlano, passwordHash);
  }
}
