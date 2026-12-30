import type { TipoElementoMapaSvgDto } from "@/types/campamentos";
import { ELEMENTOS_SVG_MAP } from "./types";

export interface SvgMapElementProps {
  tipo: TipoElementoMapaSvgDto;
  colorOverride?: string | null;
  className?: string;
}

/**
 * Componentes SVG arquitectónicos/ilustrados puros (0 librerías externas).
 * Adaptables a modo claro y oscuro (Bosque Nocturno / Monocromático Oscuro)
 * y escalables sin deformarse mediante `viewBox`.
 */
export function SvgMapElement({
  tipo,
  colorOverride,
  className = "h-full w-full"
}: SvgMapElementProps) {
  const meta = ELEMENTOS_SVG_MAP[tipo];
  const roof = colorOverride || "#C9B99B";
  const roofDark = colorOverride ? colorOverride : "#A99678";
  const wall = "#F1EADF";
  const stroke = "#3D3A33";

  switch (tipo) {
    case "salon_sum":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="10" y="16" width="144" height="76" rx="6" fill="rgba(0,0,0,0.14)" />
          <rect x="6" y="10" width="144" height="76" rx="5" fill={roof} stroke={stroke} strokeWidth="2.5" />
          <line x1="6" y1="48" x2="150" y2="48" stroke={stroke} strokeWidth="2" />
          <polygon points="6,10 26,48 6,86" fill={roofDark} fillOpacity="0.4" />
          <polygon points="150,10 130,48 150,86" fill={roofDark} fillOpacity="0.4" />
          <rect x="64" y="80" width="28" height="8" rx="1" fill="#7D5A3E" stroke={stroke} strokeWidth="1.5" />
          <rect x="24" y="20" width="18" height="6" rx="1" fill="#A8CDD6" stroke={stroke} strokeWidth="1" />
          <rect x="114" y="20" width="18" height="6" rx="1" fill="#A8CDD6" stroke={stroke} strokeWidth="1" />
        </svg>
      );
    case "pieza":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="14" y="16" width="76" height="56" rx="5" fill="rgba(0,0,0,0.13)" />
          <rect x="10" y="10" width="76" height="56" rx="4" fill={wall} stroke={stroke} strokeWidth="2.5" />
          <rect x="18" y="18" width="20" height="28" rx="2" fill="#DCE8DF" stroke={stroke} strokeWidth="1.5" />
          <rect x="18" y="18" width="20" height="9" rx="1" fill="#FFFFFF" stroke={stroke} strokeWidth="1" />
          <rect x="58" y="18" width="20" height="28" rx="2" fill="#DCE8DF" stroke={stroke} strokeWidth="1.5" />
          <rect x="58" y="18" width="20" height="9" rx="1" fill="#FFFFFF" stroke={stroke} strokeWidth="1" />
          <rect x="38" y="61" width="20" height="7" rx="1" fill="#8C6239" stroke={stroke} strokeWidth="1.3" />
        </svg>
      );
    case "cabana":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="14" y="18" width="96" height="64" rx="5" fill="rgba(0,0,0,0.16)" />
          <rect x="10" y="12" width="96" height="64" rx="4" fill={colorOverride || "#B97D56"} stroke={stroke} strokeWidth="2.5" />
          <line x1="10" y1="44" x2="106" y2="44" stroke={stroke} strokeWidth="2.5" />
          <line x1="18" y1="22" x2="98" y2="22" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
          <line x1="18" y1="33" x2="98" y2="33" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <line x1="18" y1="55" x2="98" y2="55" stroke="rgba(0,0,0,0.14)" strokeWidth="2" />
          <line x1="18" y1="66" x2="98" y2="66" stroke="rgba(0,0,0,0.14)" strokeWidth="1.5" />
          <rect x="44" y="72" width="28" height="8" rx="1" fill="#7D5A3E" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case "pabellon":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="12" y="18" width="200" height="54" rx="5" fill="rgba(0,0,0,0.14)" />
          <rect x="8" y="12" width="200" height="54" rx="4" fill={colorOverride || "#9FAEA0"} stroke={stroke} strokeWidth="2.5" />
          <line x1="8" y1="39" x2="208" y2="39" stroke={stroke} strokeWidth="2" />
          {[48, 88, 128, 168].map((x) => (
            <line key={x} x1={x} y1="12" x2={x} y2="66" stroke={stroke} strokeWidth="1.4" strokeDasharray="3 3" />
          ))}
          {[22, 62, 102, 142, 182].map((x) => (
            <rect key={x} x={x} y="62" width="12" height="6" rx="1" fill="#7D5A3E" stroke={stroke} strokeWidth="1" />
          ))}
        </svg>
      );
    case "edificio_planta":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="12" y="14" width="160" height="96" rx="5" fill="rgba(0,0,0,0.14)" />
          <rect x="8" y="8" width="160" height="96" rx="4" fill={wall} stroke={stroke} strokeWidth="3" />
          <rect x="8" y="8" width="52" height="44" fill="#E6EFE8" stroke={stroke} strokeWidth="1.8" />
          <rect x="60" y="8" width="52" height="44" fill="#EFEAE0" stroke={stroke} strokeWidth="1.8" />
          <rect x="112" y="8" width="56" height="44" fill="#E6EFE8" stroke={stroke} strokeWidth="1.8" />
          <rect x="8" y="68" width="76" height="36" fill="#EFEAE0" stroke={stroke} strokeWidth="1.8" />
          <rect x="84" y="68" width="84" height="36" fill="#DCE8DF" stroke={stroke} strokeWidth="1.8" />
          <rect x="68" y="99" width="28" height="8" rx="1" fill="#7D5A3E" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case "banos_pieza":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="8" y="10" width="74" height="60" rx="4" fill="#E5F1F3" stroke={stroke} strokeWidth="2.2" />
          <rect x="16" y="18" width="22" height="22" rx="2" fill="#FFFFFF" stroke="#5E8F98" strokeWidth="1.5" />
          <circle cx="27" cy="29" r="3" fill="#5E8F98" />
          <ellipse cx="62" cy="28" rx="10" ry="12" fill="#FFFFFF" stroke="#5E8F98" strokeWidth="1.5" />
          <rect x="52" y="14" width="20" height="8" rx="2" fill="#CBE3E7" stroke="#5E8F98" strokeWidth="1.2" />
          <rect x="18" y="52" width="18" height="10" rx="3" fill="#FFFFFF" stroke="#5E8F98" strokeWidth="1.4" />
        </svg>
      );
    case "bano_afuera":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="12" y="16" width="90" height="54" rx="5" fill="rgba(0,0,0,0.14)" />
          <rect x="8" y="10" width="90" height="54" rx="4" fill={colorOverride || "#6B9699"} stroke={stroke} strokeWidth="2.5" />
          <line x1="53" y1="10" x2="53" y2="64" stroke={stroke} strokeWidth="2" />
          <circle cx="30" cy="30" r="6" fill="#FFFFFF" />
          <rect x="24" y="38" width="12" height="14" rx="3" fill="#FFFFFF" />
          <circle cx="76" cy="30" r="6" fill="#FFFFFF" />
          <polygon points="76,38 68,52 84,52" fill="#FFFFFF" />
        </svg>
      );
    case "pileta":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="8" y="10" width="144" height="80" rx="12" fill="#E8E1D5" stroke={stroke} strokeWidth="2.2" />
          <rect x="18" y="20" width="124" height="60" rx="8" fill={colorOverride || "#5EB3C9"} stroke="#2B7A8E" strokeWidth="2" />
          <path d="M28 38 Q48 30 68 38 T108 38 T132 38" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M28 58 Q50 50 72 58 T116 58 T134 58" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" />
          <rect x="20" y="28" width="10" height="3" rx="1" fill="#FFFFFF" />
          <rect x="20" y="36" width="10" height="3" rx="1" fill="#FFFFFF" />
        </svg>
      );
    case "cancha_futbol":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="6" y="6" width="188" height="118" rx="4" fill={colorOverride || "#4B8F56"} stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="14" y="14" width="172" height="102" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <line x1="100" y1="14" x2="100" y2="116" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <circle cx="100" cy="65" r="18" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <circle cx="100" cy="65" r="2.5" fill="#FFFFFF" />
          <rect x="14" y="38" width="26" height="54" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <rect x="160" y="38" width="26" height="54" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <rect x="14" y="50" width="10" height="30" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.6" />
          <rect x="176" y="50" width="10" height="30" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.6" />
        </svg>
      );
    case "cancha_voley":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="6" y="6" width="138" height="78" rx="4" fill={colorOverride || "#D9B98B"} stroke={stroke} strokeWidth="2" />
          <rect x="14" y="14" width="122" height="62" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="54" y1="14" x2="54" y2="76" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" />
          <line x1="96" y1="14" x2="96" y2="76" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" />
          <line x1="75" y1="10" x2="75" y2="80" stroke={stroke} strokeWidth="3" strokeDasharray="4 3" />
          <circle cx="75" cy="10" r="3.5" fill={stroke} />
          <circle cx="75" cy="80" r="3.5" fill={stroke} />
        </svg>
      );
    case "fogon":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <circle cx="50" cy="50" r="42" fill="none" stroke="#9C7A54" strokeWidth="8" strokeDasharray="18 8" />
          <circle cx="50" cy="50" r="22" fill="#E8DCC8" stroke="#8C7355" strokeWidth="2" />
          <line x1="36" y1="36" x2="64" y2="64" stroke="#6E4A2E" strokeWidth="5" strokeLinecap="round" />
          <line x1="64" y1="36" x2="36" y2="64" stroke="#6E4A2E" strokeWidth="5" strokeLinecap="round" />
          <path d="M50 32 C58 42 62 48 56 56 C52 60 44 60 42 54 C38 46 45 40 50 32 Z" fill={colorOverride || "#E06D2B"} />
          <path d="M50 40 C54 46 55 51 50 55 C46 51 47 46 50 40 Z" fill="#F6C453" />
        </svg>
      );
    case "gradas":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="6" y="8" width="148" height="12" rx="2" fill="#9E978B" stroke={stroke} strokeWidth="1.8" />
          <rect x="6" y="22" width="148" height="12" rx="2" fill="#B5AEA2" stroke={stroke} strokeWidth="1.8" />
          <rect x="6" y="36" width="148" height="12" rx="2" fill="#CFC8BC" stroke={stroke} strokeWidth="1.8" />
          <rect x="6" y="50" width="148" height="10" rx="2" fill={colorOverride || "#E5DFD5"} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );
    case "pino":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <ellipse cx="32" cy="60" rx="14" ry="6" fill="rgba(0,0,0,0.16)" />
          <rect x="28" y="48" width="8" height="13" rx="1.5" fill="#6E4A2E" />
          <polygon points="32,6 10,36 54,36" fill={colorOverride || "#2D6A4F"} stroke="#1B4332" strokeWidth="1.8" />
          <polygon points="32,18 6,50 58,50" fill={colorOverride || "#3A7D5E"} stroke="#1B4332" strokeWidth="1.8" />
        </svg>
      );
    case "bosque_pinos":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <ellipse cx="80" cy="62" rx="70" ry="38" fill="rgba(45,106,79,0.22)" />
          {[
            [36, 36, 0.85],
            [72, 28, 1],
            [114, 34, 0.9],
            [52, 62, 1.05],
            [96, 66, 0.95],
            [128, 62, 0.78]
          ].map(([cx, cy, s], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy}) scale(${s})`}>
              <circle cx="0" cy="0" r="18" fill={colorOverride || "#2D6A4F"} stroke="#1B4332" strokeWidth="1.8" />
              <circle cx="-4" cy="-4" r="10" fill="rgba(167,214,183,0.32)" />
              <circle cx="0" cy="0" r="3" fill="#1B4332" />
            </g>
          ))}
        </svg>
      );
    case "rio":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <path
            d="M4 52 C52 14, 108 82, 158 46 C198 18, 224 34, 256 44"
            fill="none"
            stroke="#DFD2B5"
            strokeWidth="38"
            strokeLinecap="round"
          />
          <path
            d="M4 52 C52 14, 108 82, 158 46 C198 18, 224 34, 256 44"
            fill="none"
            stroke={colorOverride || "#56A3B8"}
            strokeWidth="26"
            strokeLinecap="round"
          />
          <path
            d="M22 50 C62 24, 108 74, 156 46 C194 24, 222 36, 242 42"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="3"
            strokeDasharray="12 10"
            strokeLinecap="round"
          />
        </svg>
      );
    case "lago":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <path
            d="M24 58 C12 28, 56 10, 96 14 C140 18, 174 34, 166 64 C158 92, 114 102, 74 96 C40 90, 32 82, 24 58 Z"
            fill="#DFD2B5"
          />
          <path
            d="M32 56 C22 32, 60 18, 96 22 C134 26, 162 40, 156 62 C150 84, 112 92, 78 88 C48 84, 38 76, 32 56 Z"
            fill={colorOverride || "#56A3B8"}
            stroke="#2B7A8E"
            strokeWidth="2"
          />
          <path d="M62 44 Q82 36 102 44" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M84 66 Q104 58 124 66" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "escalera":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="14" y="8" width="62" height="64" rx="3" fill={colorOverride || "#D6CFC3"} stroke={stroke} strokeWidth="2" />
          {[18, 29, 40, 51, 62].map((y) => (
            <line key={y} x1="14" y1={y} x2="76" y2={y} stroke={stroke} strokeWidth="2" />
          ))}
          <line x1="14" y1="8" x2="14" y2="72" stroke="#6E4A2E" strokeWidth="4" />
          <line x1="76" y1="8" x2="76" y2="72" stroke="#6E4A2E" strokeWidth="4" />
        </svg>
      );
    case "entrada":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="8" y="16" width="124" height="28" fill="#DFD5C3" stroke="#9C8E76" strokeWidth="1.5" />
          <rect x="14" y="8" width="18" height="44" rx="3" fill={colorOverride || "#5C4033"} stroke={stroke} strokeWidth="2" />
          <rect x="108" y="8" width="18" height="44" rx="3" fill={colorOverride || "#5C4033"} stroke={stroke} strokeWidth="2" />
          <line x1="32" y1="24" x2="66" y2="24" stroke={stroke} strokeWidth="2.5" />
          <line x1="74" y1="24" x2="108" y2="24" stroke={stroke} strokeWidth="2.5" />
          <polygon points="70,14 62,28 78,28" fill="#2D6A4F" />
        </svg>
      );
    case "estacionamiento":
      return (
        <svg viewBox={meta.viewBox} className={className} role="img" aria-label={meta.label}>
          <rect x="8" y="8" width="164" height="84" rx="6" fill={colorOverride || "#64748B"} stroke={stroke} strokeWidth="2.2" />
          {[36, 72, 108, 144].map((x) => (
            <line key={x} x1={x} y1="12" x2={x} y2="44" stroke="rgba(255,255,255,0.85)" strokeWidth="2.2" />
          ))}
          {[36, 72, 108, 144].map((x) => (
            <line key={`b-${x}`} x1={x} y1="56" x2={x} y2="88" stroke="rgba(255,255,255,0.85)" strokeWidth="2.2" />
          ))}
          <text x="90" y="56" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="system-ui">
            P
          </text>
        </svg>
      );
  }
}
