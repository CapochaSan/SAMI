import { useEffect, useState } from "react";

/**
 * Retrasa la propagación de un valor (ej. texto de búsqueda) para evitar
 * saturar la API mientras el usuario escribe. Default: 300ms.
 */
export function useDebounce<T>(valor: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState<T>(valor);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(valor);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [valor, delayMs]);

  return debounced;
}
