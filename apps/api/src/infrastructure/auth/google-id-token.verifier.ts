import { Injectable } from "@nestjs/common";
import {
  GoogleUsuarioVerificado,
  IGoogleTokenVerifier
} from "@sami/application";
import { CredencialesInvalidasError } from "@sami/domain";

interface GoogleTokenInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
}

@Injectable()
export class GoogleIdTokenVerifier implements IGoogleTokenVerifier {
  public async verificarIdToken(
    idToken: string
  ): Promise<GoogleUsuarioVerificado> {
    const clientId = process.env["GOOGLE_CLIENT_ID"]?.trim();

    let res: Response;
    try {
      res = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
    } catch {
      throw new CredencialesInvalidasError(
        "No pudimos validar tu cuenta con Google en este momento. Intentá nuevamente."
      );
    }

    if (!res.ok) {
      throw new CredencialesInvalidasError(
        "La credencial de Google no es válida o venció. Intentá iniciar sesión nuevamente."
      );
    }

    const data = (await res.json()) as GoogleTokenInfoResponse;

    if (!data.sub || !data.email) {
      throw new CredencialesInvalidasError(
        "Google no devolvió un correo electrónico válido para tu cuenta."
      );
    }

    if (
      data.email_verified !== true &&
      data.email_verified !== "true"
    ) {
      throw new CredencialesInvalidasError(
        "Tu correo electrónico de Google debe estar verificado para ingresar."
      );
    }

    if (clientId && data.aud && data.aud !== clientId) {
      throw new CredencialesInvalidasError(
        "El token de Google no corresponde a esta aplicación."
      );
    }

    return {
      sub: data.sub,
      email: data.email.trim().toLowerCase(),
      nombre: data.name?.trim() || data.email.split("@")[0] || "Usuario",
      picture: data.picture?.trim() || null
    };
  }
}
