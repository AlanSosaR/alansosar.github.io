-- Permite el tipo 'prestamo' en finanzas_movimientos para registrar préstamos a la finca
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'finanzas_movimientos'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%tipo%'
  LOOP
    EXECUTE format('ALTER TABLE public.finanzas_movimientos DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.finanzas_movimientos
  ADD CONSTRAINT finanzas_movimientos_tipo_check
  CHECK (tipo IN ('ingreso', 'egreso', 'ahorro', 'prestamo'));

NOTIFY pgrst, 'reload schema';
