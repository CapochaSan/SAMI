import {
  Inject,
  Injectable,
  Optional,
  UnauthorizedException
} from "@nestjs/common";
import { randomBytes } from "node:crypto";

export const SSO_TICKET_TTL_MS = Symbol("SSO_TICKET_TTL_MS");

interface SsoTicketEntry {
  usuarioId: string;
  expiraEn: number;
}

export interface EmitirSsoTicketResult {
  ticket: string;
  expiresInSeconds: number;
}

/**
 * Emite y consume tickets efímeros de un solo uso (TTL 60s) para el salto SSO interno
 * entre `apps/web` (SAMI) y `apps/saac` (Campamentos), sin requerir `X-Ecosistema-Key`.
 */
@Injectable()
export class SsoTicketService {
  private readonly tickets = new Map<string, SsoTicketEntry>();
  private readonly ttlMs: number;

  constructor(@Optional() @Inject(SSO_TICKET_TTL_MS) ttlMs?: number) {
    this.ttlMs = ttlMs ?? 60_000;
  }

  public emitir(usuarioId: string, ahora = Date.now()): EmitirSsoTicketResult {
    this.limpiarExpirados(ahora);
    const ticket = randomBytes(32).toString("hex");
    this.tickets.set(ticket, {
      usuarioId,
      expiraEn: ahora + this.ttlMs
    });
    return {
      ticket,
      expiresInSeconds: Math.round(this.ttlMs / 1000)
    };
  }

  public consumir(
    ticketRaw: string,
    ahora = Date.now()
  ): { usuarioId: string } {
    const ticket = (ticketRaw ?? "").trim();
    if (!ticket) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: "El enlace de acceso expiró o ya fue utilizado."
      });
    }

    const entry = this.tickets.get(ticket);
    // Consumo atómico de un solo uso antes de validar vigencia
    this.tickets.delete(ticket);

    if (!entry || entry.expiraEn <= ahora) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: "El enlace de acceso expiró o ya fue utilizado."
      });
    }

    return { usuarioId: entry.usuarioId };
  }

  private limpiarExpirados(ahora: number): void {
    for (const [key, entry] of this.tickets.entries()) {
      if (entry.expiraEn <= ahora) {
        this.tickets.delete(key);
      }
    }
  }
}
