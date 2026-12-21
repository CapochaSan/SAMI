export interface GoogleUsuarioVerificado {
  email: string;
  nombre: string;
  sub: string;
  picture?: string | null;
}

/**
 * Puerto de verificación de ID Tokens de Google OAuth 2.0.
 * Permite testear AutenticarConGoogleUseCase con mocks puros sin llamadas de red.
 */
export interface IGoogleTokenVerifier {
  verificarIdToken(idToken: string): Promise<GoogleUsuarioVerificado>;
}
