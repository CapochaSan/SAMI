/**
 * Micro-ilustraciones editoriales funcionales en SVG/CSS puro para SAAC.
 * Usan variables de tema CSS y `currentColor` para adaptarse automáticamente
 * a las 6 paletas visuales de Iglesia Río de Vida (Río II).
 */

export function VehicleCardIllustration({
  tipo,
  used,
  capacity
}: {
  tipo: string;
  used: number;
  capacity: number;
}) {
  const safeCap = Math.max(0, Math.round(capacity));
  const safeUsed = Math.max(0, Math.round(used));
  const overbooked = safeCap > 0 && safeUsed > safeCap;
  const ratio = safeCap > 0 ? Math.min(1, safeUsed / safeCap) : 0;

  const normTipo = (tipo || "").toUpperCase();
  const isBus = normTipo === "COLECTIVO";
  const isVan = normTipo === "TRAFIC" || normTipo === "COMBI";

  const windowCount = isBus ? 8 : isVan ? 5 : 4;
  const filledWindows =
    safeCap > 0 ? Math.round(ratio * windowCount) : safeUsed > 0 ? 1 : 0;
  const activeFill = overbooked ? "#D97706" : "var(--primary)";

  if (isBus || isVan) {
    const startX = isBus ? 10 : 12;
    const winW = isBus ? 10.5 : 14;
    const winGap = isBus ? 2.5 : 3;
    const bodyW = isBus ? 118 : 104;
    const xOffset = isBus ? 4 : 11;

    return (
      <svg
        width="126"
        height="40"
        viewBox="0 0 126 40"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-[var(--text)]"
      >
        {/* Carrocería superior redondeada */}
        <rect
          x={xOffset}
          y="6"
          width={bodyW}
          height="24"
          rx="5.5"
          fill="var(--bg)"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.25"
        />
        {/* Fila proporcional de ventanillas */}
        {Array.from({ length: windowCount }).map((_, i) => {
          const filled = i < filledWindows;
          const x = xOffset + startX + i * (winW + winGap);
          return (
            <rect
              key={i}
              x={x}
              y="11"
              width={winW}
              height="9"
              rx="1.8"
              fill={filled ? activeFill : "transparent"}
              fillOpacity={filled ? 0.9 : 1}
              stroke={filled ? activeFill : "currentColor"}
              strokeOpacity={filled ? 1 : 0.25}
              strokeWidth="1"
            />
          );
        })}
        {/* Línea inferior de chasis */}
        <line
          x1={xOffset + 4}
          y1="24"
          x2={xOffset + bodyW - 4}
          y2="24"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth="1"
        />
        {/* 2 ruedas discretas */}
        <circle
          cx={xOffset + 22}
          cy="31"
          r="5"
          fill="var(--surface)"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <circle cx={xOffset + 22} cy="31" r="1.8" fill="currentColor" fillOpacity="0.35" />
        <circle
          cx={xOffset + bodyW - 22}
          cy="31"
          r="5"
          fill="var(--surface)"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <circle
          cx={xOffset + bodyW - 22}
          cy="31"
          r="1.8"
          fill="currentColor"
          fillOpacity="0.35"
        />
      </svg>
    );
  }

  // Auto / Camioneta compacta (4 ventanillas)
  return (
    <svg
      width="96"
      height="40"
      viewBox="0 0 96 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-[var(--text)]"
    >
      {/* Silueta de cabina y capó */}
      <path
        d="M8 23C8 20.5 9.8 18.8 12.2 18.5L21 17.4L29 9.2C30.3 7.8 32.1 7 34 7H62.5C64.6 7 66.5 7.9 67.8 9.5L74.5 17.5L83 18.6C85.3 18.9 87 20.8 87 23.1V26.5C87 28.4 85.4 30 83.5 30H11.5C9.6 30 8 28.4 8 26.5V23Z"
        fill="var(--bg)"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.25"
      />
      {/* 4 plazas / ventanillas */}
      {Array.from({ length: 4 }).map((_, i) => {
        const filled = i < filledWindows;
        return (
          <rect
            key={i}
            x={26 + i * 11.2}
            y="11"
            width="9"
            height="7.5"
            rx="1.6"
            fill={filled ? activeFill : "transparent"}
            fillOpacity={filled ? 0.9 : 1}
            stroke={filled ? activeFill : "currentColor"}
            strokeOpacity={filled ? 1 : 0.25}
            strokeWidth="1"
          />
        );
      })}
      {/* 2 ruedas discretas */}
      <circle
        cx="25"
        cy="30.5"
        r="5.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <circle cx="25" cy="30.5" r="1.9" fill="currentColor" fillOpacity="0.35" />
      <circle
        cx="70"
        cy="30.5"
        r="5.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <circle cx="70" cy="30.5" r="1.9" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

/**
 * Pequeño ícono tipo etiqueta de llavero al lado del nombre de la habitación.
 */
export function RoomKeyTag({ color }: { color?: string | null }) {
  const fill = color?.trim() || "var(--primary)";
  return (
    <svg
      width="20"
      height="16"
      viewBox="0 0 20 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="3.5"
        cy="8"
        r="2.2"
        stroke={fill}
        strokeWidth="1.35"
        opacity="0.7"
      />
      <path
        d="M5.7 8H8.2L10.5 3.5H17.5C18.3 3.5 19 4.2 19 5V11C19 11.8 18.3 12.5 17.5 12.5H10.5L8.2 8Z"
        fill={fill}
        fillOpacity="0.14"
        stroke={fill}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <circle cx="11.5" cy="8" r="1" fill={fill} />
    </svg>
  );
}

/**
 * Mini cuadrícula de camitas/plazas para Habitaciones (Grupos y Reportes).
 * Rellenas = ocupadas, punteadas = disponibles, ámbar = sobrecupo.
 */
export function RoomBedsIllustration({
  occupied,
  capacity,
  compact = false
}: {
  occupied: number;
  capacity: number | null;
  compact?: boolean;
}) {
  const safeOcc = Math.max(0, occupied);
  const safeCap = capacity && capacity > 0 ? capacity : null;
  const over = safeCap !== null && safeOcc > safeCap;
  const totalSlots = safeCap ? Math.max(safeCap, safeOcc) : safeOcc;

  if (totalSlots === 0) return null;

  const MAX_VISIBLE = compact ? 10 : 12;
  const visibleSlots = Math.min(totalSlots, MAX_VISIBLE);
  const overflowCount = Math.max(0, totalSlots - MAX_VISIBLE);

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: visibleSlots }).map((_, idx) => {
        const isOverSlot = safeCap !== null && idx >= safeCap && idx < safeOcc;
        const isOccupied = idx < safeOcc;
        const color = isOverSlot ? "#D97706" : "var(--primary)";
        return (
          <svg
            key={idx}
            width={compact ? "18" : "21"}
            height={compact ? "12" : "14"}
            viewBox="0 0 21 14"
            fill="none"
          >
            {/* Base / colchón */}
            <rect
              x="1"
              y="3"
              width="19"
              height="8.5"
              rx="2.2"
              fill={isOccupied ? color : "transparent"}
              fillOpacity={isOccupied ? 0.88 : 1}
              stroke={isOccupied ? color : "currentColor"}
              strokeOpacity={isOccupied ? 1 : 0.3}
              strokeWidth="1.2"
              strokeDasharray={isOccupied ? undefined : "2 2"}
            />
            {/* Almohada */}
            <rect
              x="3.2"
              y="5"
              width="4.2"
              height="4.5"
              rx="1"
              fill={isOccupied ? "#FFFFFF" : "transparent"}
              fillOpacity={isOccupied ? 0.82 : 1}
              stroke={isOccupied ? "none" : "currentColor"}
              strokeOpacity={isOccupied ? 0 : 0.28}
              strokeWidth="1"
            />
          </svg>
        );
      })}
      {overflowCount > 0 && (
        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
          +{overflowCount}
        </span>
      )}
      {over && (
        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          +{safeOcc - (safeCap ?? 0)} sobrecupo
        </span>
      )}
    </div>
  );
}

/**
 * Pequeño banderín textil minimalista teñido con el color del equipo.
 */
export function TeamPennantIllustration({ color }: { color?: string | null }) {
  const fill = color?.trim() || "var(--primary)";
  return (
    <svg
      width="22"
      height="16"
      viewBox="0 0 22 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Mástil sutil */}
      <line
        x1="2"
        y1="1.5"
        x2="2"
        y2="14.5"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Banderín cola de golondrina */}
      <path
        d="M3 2.5H20.2L16.4 7.3L20.2 12H3V2.5Z"
        fill={fill}
        fillOpacity="0.92"
      />
      {/* Costura interior sutil */}
      <path
        d="M5 4.3H16.2"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="0.9"
        strokeDasharray="1.8 1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Silueta sobria de montaña/carpa con ondas de señal para Modo Campamento Offline.
 * Con conexión: ondas activas. En offline / Modo Campamento activo: tilde local.
 */
export function OfflineCampIllustration({
  isOnline,
  campOfflineMode
}: {
  isOnline: boolean;
  campOfflineMode: boolean;
}) {
  const savedOffline = campOfflineMode || !isOnline;

  return (
    <svg
      width="44"
      height="26"
      viewBox="0 0 44 26"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-[var(--text)]"
    >
      {/* Montaña trasera */}
      <path
        d="M2 22L12.5 8L22 22"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Carpa frontal */}
      <path
        d="M11 22L19 11L27 22H11Z"
        fill="var(--primary)"
        fillOpacity={savedOffline ? 0.22 : 0.14}
        stroke="var(--primary)"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M19 11V22"
        stroke="var(--primary)"
        strokeWidth="1.15"
        strokeOpacity="0.65"
      />
      {/* Línea de suelo */}
      <line
        x1="1"
        y1="22.5"
        x2="31"
        y2="22.5"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Estado de señal (ondas) o tilde de respaldo local */}
      {savedOffline ? (
        <g>
          <circle
            cx="35.5"
            cy="10"
            r="6.2"
            fill="var(--primary)"
            fillOpacity="0.16"
            stroke="var(--primary)"
            strokeWidth="1.3"
          />
          <path
            d="M32.8 10.1L34.7 12L38.3 8.1"
            stroke="var(--primary)"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g stroke="var(--primary)" strokeWidth="1.35" strokeLinecap="round">
          <path d="M31 11.8C32.3 10.5 34.1 9.8 36 9.8C37.9 9.8 39.7 10.5 41 11.8" opacity="0.45" />
          <path d="M33 14.3C33.8 13.5 34.9 13.1 36 13.1C37.1 13.1 38.2 13.5 39 14.3" opacity="0.8" />
          <circle cx="36" cy="17.2" r="1.2" fill="var(--primary)" stroke="none" />
        </g>
      )}
    </svg>
  );
}
