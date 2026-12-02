-- Eliminación en cascada de un pedido y sus registros relacionados (items, comprobantes, reseñas, notificaciones, finanzas y stock)
CREATE OR REPLACE FUNCTION public.delete_order_cascade(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order_status text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo administradores pueden eliminar pedidos';
  END IF;

  SELECT status INTO v_order_status
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  IF v_order_status IS NOT NULL AND v_order_status <> 'cancelled' THEN
    UPDATE public.products p
    SET stock = p.stock + oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND oi.product_id = p.id;
  END IF;

  DELETE FROM public.order_items WHERE order_id = p_order_id;
  DELETE FROM public.payment_receipts WHERE order_id = p_order_id;
  DELETE FROM public.reviews WHERE order_id = p_order_id;
  DELETE FROM public.notifications WHERE metadata->>'order_id' = p_order_id::text;
  DELETE FROM public.finanzas_movimientos WHERE order_id = p_order_id;
  DELETE FROM public.orders WHERE id = p_order_id;

  RETURN jsonb_build_object('deleted_order_id', p_order_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_order_cascade(uuid) TO authenticated;
