"use client";

import {
  AudioLines,
  Baby,
  Bell,
  BookOpen,
  Camera,
  Car,
  CheckSquare,
  ClipboardList,
  Coffee,
  Coins,
  DoorOpen,
  Drum,
  Flame,
  Gift,
  Globe,
  Guitar,
  HandHeart,
  Headphones,
  Heart,
  Home,
  Laptop,
  Lightbulb,
  Megaphone,
  Mic,
  Monitor,
  Music,
  Palette,
  Presentation,
  Radio,
  Search,
  Shield,
  ShoppingBag,
  Sliders,
  Sparkles,
  Speaker,
  Star,
  Tv,
  Users,
  Utensils,
  Video,
  Wifi,
  Wrench
} from "lucide-react";
import { ComponentType, useMemo, useState } from "react";

export interface TareaIconoDef {
  id: string;
  label: string;
  categoria: string;
  keywords: string;
  Icon: ComponentType<{ className?: string }>;
}

export const CATALOGO_ICONOS_TAREA: TareaIconoDef[] = [
  // Enseñanza y Palabra
  {
    id: "book-open",
    label: "Enseñanza / Biblia",
    categoria: "Enseñanza",
    keywords: "libro biblia ensenanza predica estudio palabra devocional clase",
    Icon: BookOpen
  },
  {
    id: "presentation",
    label: "Exposición / Charla",
    categoria: "Enseñanza",
    keywords: "charla presentacion pizarra taller proyeccion curso",
    Icon: Presentation
  },
  {
    id: "lightbulb",
    label: "Dinámica / Ideas",
    categoria: "Enseñanza",
    keywords: "idea dinamica creatividad juegos reflexion",
    Icon: Lightbulb
  },
  {
    id: "flame",
    label: "Devocional / Oración",
    categoria: "Enseñanza",
    keywords: "fuego avivamiento oracion intercesion espiritu",
    Icon: Flame
  },

  // Música y Alabanza
  {
    id: "guitar",
    label: "Guitarra",
    categoria: "Música",
    keywords: "guitarra cuerda instrumento alabanza musica banda",
    Icon: Guitar
  },
  {
    id: "music",
    label: "Dirección Alabanza",
    categoria: "Música",
    keywords: "musica alabanza adoracion cantar canciones coro",
    Icon: Music
  },
  {
    id: "mic",
    label: "Voz / Micrófono",
    categoria: "Música",
    keywords: "microfono voz canto locucion conduccion animacion",
    Icon: Mic
  },
  {
    id: "drum",
    label: "Batería / Percusión",
    categoria: "Música",
    keywords: "bateria percusion ritmo banda instrumento",
    Icon: Drum
  },
  {
    id: "audio-lines",
    label: "Ensayo / Audio",
    categoria: "Música",
    keywords: "audio sonido ensayo pista mezcla",
    Icon: AudioLines
  },

  // Multimedia y Técnica
  {
    id: "monitor",
    label: "Proyección / Pantalla",
    categoria: "Multimedia",
    keywords: "proyector pantalla proyeccion letras diapositivas monitor tv",
    Icon: Monitor
  },
  {
    id: "sliders",
    label: "Consola de Sonido",
    categoria: "Multimedia",
    keywords: "consola sonido mezcla ecualizador operador tecnico",
    Icon: Sliders
  },
  {
    id: "video",
    label: "Transmisión / Video",
    categoria: "Multimedia",
    keywords: "transmision streaming video youtube vivo grabacion filmacion",
    Icon: Video
  },
  {
    id: "laptop",
    label: "Computadora / OBS",
    categoria: "Multimedia",
    keywords: "computadora pc notebook obs pro presenter operador",
    Icon: Laptop
  },
  {
    id: "camera",
    label: "Fotografía",
    categoria: "Multimedia",
    keywords: "camara foto fotografia redes cobertura",
    Icon: Camera
  },
  {
    id: "speaker",
    label: "Parlantes / Sonido",
    categoria: "Multimedia",
    keywords: "parlante sonido amplificacion bafle audio",
    Icon: Speaker
  },
  {
    id: "headphones",
    label: "Monitoreo",
    categoria: "Multimedia",
    keywords: "auriculares monitoreo sonido operador retorno",
    Icon: Headphones
  },
  {
    id: "radio",
    label: "Señal / En Vivo",
    categoria: "Multimedia",
    keywords: "radio senal vivo directo broadcast",
    Icon: Radio
  },
  {
    id: "tv",
    label: "TV / Visuales",
    categoria: "Multimedia",
    keywords: "tv pantalla proyector televisor visuales",
    Icon: Tv
  },
  {
    id: "wifi",
    label: "Red / Conectividad",
    categoria: "Multimedia",
    keywords: "wifi internet red streaming conexion",
    Icon: Wifi
  },

  // Servicio, Hospitalidad y Comida
  {
    id: "utensils",
    label: "Cocina / Comida",
    categoria: "Servicio",
    keywords: "cocina comida cena almuerzo cubiertos servir buffet",
    Icon: Utensils
  },
  {
    id: "coffee",
    label: "Cafetería / Merienda",
    categoria: "Servicio",
    keywords: "cafe mate merienda desayuno refrigerio te",
    Icon: Coffee
  },
  {
    id: "coins",
    label: "Cobro / Finanzas",
    categoria: "Servicio",
    keywords: "cobro dinero caja plata pago ofrenda inscripcion presupuesto",
    Icon: Coins
  },
  {
    id: "shopping-bag",
    label: "Compras / Insumos",
    categoria: "Servicio",
    keywords: "compras supermercado insumos proveeduria mercaderia",
    Icon: ShoppingBag
  },
  {
    id: "door-open",
    label: "Recepción / Ujieres",
    categoria: "Servicio",
    keywords: "puerta recepcion bienvenida ujieres recibir entrada saludar",
    Icon: DoorOpen
  },
  {
    id: "hand-heart",
    label: "Manos / Servicio",
    categoria: "Servicio",
    keywords: "manos ayuda servicio cuidado solidaridad diaconia amor",
    Icon: HandHeart
  },
  {
    id: "sparkles",
    label: "Orden y Limpieza",
    categoria: "Servicio",
    keywords: "limpieza orden acomodar salon brillo decoracion",
    Icon: Sparkles
  },
  {
    id: "wrench",
    label: "Armado / Logística",
    categoria: "Servicio",
    keywords: "armado sillas mesas mantenimiento tecnica logistica herramienta",
    Icon: Wrench
  },
  {
    id: "car",
    label: "Traslado / Transporte",
    categoria: "Servicio",
    keywords: "auto traslado transporte buscar llevar chofer",
    Icon: Car
  },

  // Personas, Comunidad y Coordinación
  {
    id: "users",
    label: "Grupos / Equipos",
    categoria: "Comunidad",
    keywords: "personas equipo grupos coordinacion liderazgo",
    Icon: Users
  },
  {
    id: "heart",
    label: "Cuidado Pastoral",
    categoria: "Comunidad",
    keywords: "corazon pastoral acompanamiento contencion consejeria",
    Icon: Heart
  },
  {
    id: "baby",
    label: "Niños / Cuidado",
    categoria: "Comunidad",
    keywords: "ninos bebe guarderia escuelita maestros infantil",
    Icon: Baby
  },
  {
    id: "home",
    label: "Anfitrión / Casa",
    categoria: "Comunidad",
    keywords: "casa anfitrion hogar celula recibir salon",
    Icon: Home
  },
  {
    id: "megaphone",
    label: "Anuncios / Comunicación",
    categoria: "Comunidad",
    keywords: "anuncios comunicacion difusion redes whatsapp avisos",
    Icon: Megaphone
  },
  {
    id: "palette",
    label: "Diseño / Decoración",
    categoria: "Comunidad",
    keywords: "diseno arte decoracion ambientacion flayer",
    Icon: Palette
  },
  {
    id: "gift",
    label: "Eventos / Regalos",
    categoria: "Comunidad",
    keywords: "regalo sorpresa fiesta cumpleanos evento especial",
    Icon: Gift
  },
  {
    id: "clipboard-list",
    label: "Asistencia / Registro",
    categoria: "Coordinación",
    keywords: "lista registro planilla asistencia control anotar",
    Icon: ClipboardList
  },
  {
    id: "check-square",
    label: "Tarea General",
    categoria: "Coordinación",
    keywords: "tarea check general pendiente actividad",
    Icon: CheckSquare
  },
  {
    id: "bell",
    label: "Recordatorios",
    categoria: "Coordinación",
    keywords: "campana recordatorio alerta aviso",
    Icon: Bell
  },
  {
    id: "star",
    label: "Coordinación General",
    categoria: "Coordinación",
    keywords: "estrella lider encargado principal coordinador",
    Icon: Star
  },
  {
    id: "shield",
    label: "Seguridad / Cuidado",
    categoria: "Coordinación",
    keywords: "escudo seguridad estacionamiento cuidado puerta",
    Icon: Shield
  },
  {
    id: "globe",
    label: "Misiones / Evangelismo",
    categoria: "Coordinación",
    keywords: "mundo misiones evangelismo calle salida",
    Icon: Globe
  }
];

const MAPA_ICONOS = new Map(CATALOGO_ICONOS_TAREA.map((i) => [i.id, i]));

export function TareaIcono({
  iconoId,
  className = "h-4 w-4"
}: {
  iconoId: string;
  className?: string;
}) {
  const def = MAPA_ICONOS.get(iconoId) ?? MAPA_ICONOS.get("check-square")!;
  const Comp = def.Icon;
  return <Comp className={className} aria-hidden="true" />;
}

export const PALETA_TAREA = [
  "#005A70",
  "#0F766E",
  "#1F624E",
  "#B45309",
  "#C2410C",
  "#BE185D",
  "#6D28D9",
  "#1D4ED8",
  "#334155"
];

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function IconoTareaPicker({
  value,
  color,
  onChange
}: {
  value: string;
  color: string;
  onChange: (iconoId: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");

  const filtrados = useMemo(() => {
    const q = norm(busqueda.trim());
    if (!q) return CATALOGO_ICONOS_TAREA;
    return CATALOGO_ICONOS_TAREA.filter(
      (i) =>
        norm(i.label).includes(q) ||
        norm(i.categoria).includes(q) ||
        norm(i.keywords).includes(q)
    );
  }, [busqueda]);

  const seleccionado = MAPA_ICONOS.get(value);

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 dark:border-[#2B2E2C] dark:bg-[#242725]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Ícono: {seleccionado?.label ?? "Seleccionar"}
        </span>
        <span className="text-[11px] text-[#78746C]">
          {filtrados.length} disponibles
        </span>
      </div>

      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
        />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar ícono (ej. guitarra, proyector, cocina, manos, biblia...)"
          className="h-9 w-full rounded-lg border border-[#E6E3DC] bg-white pl-8 pr-3 text-xs text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        />
      </div>

      {filtrados.length === 0 ? (
        <p className="py-3 text-center text-xs text-[#78746C]">
          Sin íconos para &ldquo;{busqueda}&rdquo;. Probá con guitarra, comida,
          libro o cámara.
        </p>
      ) : (
        <div className="grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-8">
          {filtrados.map((item) => {
            const activo = item.id === value;
            const IconComp = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.label} (${item.categoria})`}
                onClick={() => onChange(item.id)}
                style={activo ? { backgroundColor: color } : undefined}
                className={`flex h-10 flex-col items-center justify-center rounded-xl border transition ${
                  activo
                    ? "border-transparent text-white shadow-sm"
                    : "border-[#E6E3DC] bg-white text-[#57534E] hover:border-[#005A70]/50 hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                }`}
              >
                <IconComp className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
