import type {
  ActualizarMiPerfilDto,
  CambiarMiPasswordDto,
  UsuarioPerfilDto
} from "@sami/contracts";
import { apiRequest } from "@/services/api-client";

export const accountService = {
  actualizarMiPerfil: (payload: ActualizarMiPerfilDto) =>
    apiRequest<UsuarioPerfilDto>("/auth/mi-perfil", {
      method: "PATCH",
      body: payload
    }),

  cambiarPassword: (payload: CambiarMiPasswordDto) =>
    apiRequest<{ ok: boolean; mensaje: string }>("/auth/cambiar-password", {
      method: "PATCH",
      body: payload
    })
};
