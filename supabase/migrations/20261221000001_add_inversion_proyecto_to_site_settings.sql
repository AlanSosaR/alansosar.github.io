-- Agrega columna para guardar la inversión / base inicial del proyecto en Finanzas
ALTER TABLE public.site_settings
ADD COLUMN IF NOT EXISTS inversion_proyecto NUMERIC(12,2) NOT NULL DEFAULT 0;

NOTIFY pgrst, 'reload schema';
