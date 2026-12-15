-- Agrega columna de nivel de tueste a productos de café
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS tueste TEXT;
