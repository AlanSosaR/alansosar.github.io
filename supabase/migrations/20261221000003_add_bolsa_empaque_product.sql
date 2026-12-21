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
  '00000000-0000-4000-8000-000000000004',
  'Bolsa de empaque',
  'Bolsa para empacar el café de los servicios de maquila (tostado, trillado o molido).',
  'Servicios',
  2.00,
  'HNL',
  999999,
  '/imagenes/coffeeSHOP.png',
  'activo',
  'En grano',
  '1 unidad',
  false
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  price = EXCLUDED.price,
  category = EXCLUDED.category,
  image_url = EXCLUDED.image_url,
  status = EXCLUDED.status;
