-- Agrega columna JSONB para almacenar los textos, imágenes y galerías editables de Sobre Nosotros
ALTER TABLE public.site_settings
ADD COLUMN IF NOT EXISTS sobre_nosotros_config JSONB DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
