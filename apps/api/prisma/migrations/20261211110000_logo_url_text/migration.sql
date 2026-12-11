-- Ampliar logo_url a TEXT para soportar carga directa de imágenes comprimidas (data:image/webp;base64,...)
ALTER TABLE "ministerios"
  ALTER COLUMN "logo_url" TYPE TEXT;
