"use client";

import { useEffect, useState } from "react";

export interface UserAvatarUsuario {
  email?: string | null;
  nombre?: string | null;
  avatarUrl?: string | null;
}

export interface UserAvatarProps {
  usuario?: UserAvatarUsuario | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-[12px]",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-16 w-16 text-lg"
};

function obtenerIniciales(usuario?: UserAvatarUsuario | null): string {
  const nombre = usuario?.nombre?.trim() ?? "";
  if (nombre) {
    const partes = nombre.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return `${partes[0]![0] ?? ""}${partes[1]![0] ?? ""}`.toUpperCase();
    }
    return nombre.slice(0, 2).toUpperCase();
  }
  const email = usuario?.email?.trim() ?? "";
  const local = email.split("@")[0] ?? "";
  return (local.slice(0, 2) || "U").toUpperCase();
}

export function UserAvatar({
  usuario,
  size = "sm",
  className = ""
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [usuario?.avatarUrl]);

  const sizeClass = SIZE_CLASSES[size];
  const avatarUrl = usuario?.avatarUrl?.trim() || null;

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={
          usuario?.nombre
            ? `Foto de perfil de ${usuario.nombre}`
            : "Foto de perfil"
        }
        onError={() => setImgError(true)}
        className={`shrink-0 rounded-full border border-[#E6E3DC] object-cover dark:border-[#2B2E2C] ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-[#E6F2F4] font-bold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4] ${sizeClass} ${className}`}
    >
      {obtenerIniciales(usuario)}
    </div>
  );
}
