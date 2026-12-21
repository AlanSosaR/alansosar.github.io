-- Agrega columna JSONB con el desglose detallado de la inversión inicial del proyecto
ALTER TABLE public.site_settings
ADD COLUMN IF NOT EXISTS inversion_detalle JSONB DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
