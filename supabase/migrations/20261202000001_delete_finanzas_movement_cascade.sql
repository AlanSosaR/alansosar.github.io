-- Eliminación en cascada de un movimiento de finanzas y su pedido asociado
CREATE OR REPLACE FUNCTION public.delete_finanzas_movement_cascade(p_movement_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order_id uuid;
  v_order_status text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo administradores pueden eliminar registros';
  END IF;

  SELECT order_id INTO v_order_id
  FROM public.finanzas_movimientos
  WHERE id = p_movement_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Movimiento no encontrado';
  END IF;

  IF v_order_id IS NOT NULL THEN
    SELECT status INTO v_order_status
    FROM public.orders
    WHERE id = v_order_id;

    -- Restaurar stock si el pedido no estaba cancelado
    IF v_order_status IS NOT NULL AND v_order_status <> 'cancelled' THEN
      UPDATE public.products p
      SET stock = p.stock + oi.quantity
      FROM public.order_items oi
      WHERE oi.order_id = v_order_id
        AND oi.product_id = p.id;
    END IF;

    DELETE FROM public.order_items WHERE order_id = v_order_id;
    DELETE FROM public.payment_receipts WHERE order_id = v_order_id;
    DELETE FROM public.reviews WHERE order_id = v_order_id;
    DELETE FROM public.notifications WHERE metadata->>'order_id' = v_order_id::text;
    DELETE FROM public.finanzas_movimientos WHERE order_id = v_order_id OR id = p_movement_id;
    DELETE FROM public.orders WHERE id = v_order_id;
  ELSE
    DELETE FROM public.finanzas_movimientos WHERE id = p_movement_id;
  END IF;

  RETURN jsonb_build_object(
    'deleted_movement_id', p_movement_id,
    'deleted_order_id', v_order_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_finanzas_movement_cascade(uuid) TO authenticated;
