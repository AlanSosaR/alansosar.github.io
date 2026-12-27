INSERT INTO public.products (
  id,
  name,
  description,
  category,
  price,
  currency,
  stock,
  image_url,
  status,
  grind_type,
  presentation,
  featured
) VALUES (
  '00000000-0000-4000-8000-000000000005',
  'Servicio Completo',
  'Todo en uno: Trillado + Tostado + Molido en un solo servicio.',
  'Servicios',
  13.00,
  'HNL',
  999999,
  '/imagenes/servicio-completo.svg',
  'activo',
  'Molido',
  '1 lb',
  false
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  category = EXCLUDED.category,
  image_url = EXCLUDED.image_url,
  status = EXCLUDED.status;
