import { Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  public override handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser | false | null
  ): TUser {
    if (err instanceof UnauthorizedException) {
      throw err;
    }

    if (err || !user) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: "Necesitás iniciar sesión para acceder a este recurso.",
        detail: "Si tu sesión venció, por favor volvé a ingresar con tu correo y contraseña."
      });
    }

    return user;
  }
}
