import { EstadoVinculacion, RolSistema } from "@sami/domain";

export interface TokenPayload {
  sub: string;
  email: string;
  rol: RolSistema;
  personaId: string | null;
  iglesiaId?: string | null;
  estadoVinculacion?: EstadoVinculacion;
  esSuperAdmin?: boolean;
}

export interface ParTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface ITokenService {
  generarTokens(payload: TokenPayload): Promise<ParTokens>;
  verificarAccessToken(token: string): Promise<TokenPayload>;
}
