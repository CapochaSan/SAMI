export interface CategoriaCronogramaInicial {
  nombre: string;
  color: string;
  icono: string;
  orden: number;
}

export const CATEGORIAS_CRONOGRAMA_INICIALES: ReadonlyArray<CategoriaCronogramaInicial> =
  [
    {
      nombre: "Reunión General",
      color: "#1F5E4B",
      icono: "Users",
      orden: 1
    },
    {
      nombre: "Devocional",
      color: "#0F4C5C",
      icono: "BookOpen",
      orden: 2
    },
    {
      nombre: "Juego",
      color: "#B45309",
      icono: "Gamepad2",
      orden: 3
    },
    {
      nombre: "Actividad Deportiva",
      color: "#15803D",
      icono: "Trophy",
      orden: 4
    },
    {
      nombre: "Comida",
      color: "#9A3412",
      icono: "Utensils",
      orden: 5
    },
    {
      nombre: "Tiempo Libre",
      color: "#475569",
      icono: "Sun",
      orden: 6
    }
  ];
