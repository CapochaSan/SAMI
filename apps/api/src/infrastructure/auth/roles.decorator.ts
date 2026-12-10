import { SetMetadata } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";

export const ROLES_KEY = "sami_roles";

export const Roles = (...roles: RolSistema[]) => SetMetadata(ROLES_KEY, roles);
