-- Cancelación de pedido pendiente por parte del cliente:
-- - Si el pago es en efectivo contra entrega: cancela de inmediato, restaura stock y notifica al admin.
-- - Si el pago es por depósito/transferencia bancaria: mantiene el estado pendiente con marca [CANCEL_REFUND_PENDING] y notifica al admin para realizar la devolución.

CREATE OR REPLACE FUNCTION public.customer_cancel_pending_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_order RECORD;
  v_is_cash boolean;
  v_next_notes text;
  v_num_label text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para cancelar un pedido';
  END IF;

  SELECT id, user_id, status, payment_method, total, order_number, order_notes
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
    AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  IF v_order.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Solo se pueden cancelar pedidos pendientes';
  END IF;

  v_num_label := COALESCE(v_order.order_number::text, '—');
  v_is_cash := v_order.payment_method IN ('cash_on_delivery', 'cash', 'Pago en mano', 'Contra Entrega');

  IF v_is_cash THEN
    UPDATE public.products p
    SET stock = p.stock + oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND oi.product_id = p.id;

    UPDATE public.orders
    SET status = 'cancelled'
    WHERE id = p_order_id;

    INSERT INTO public.notifications (user_id, title, message, type, is_read, metadata)
    SELECT
      u.id,
      '❌ Pedido cancelado por el cliente',
      'El cliente canceló el Pedido #' || v_num_label || ' (pago en efectivo).',
      'order_cancelled',
      false,
      jsonb_build_object(
        'order_id', p_order_id,
        'order_number', v_num_label,
        'refund_required', false
      )
    FROM public.users u
    WHERE u.rol = 'admin'
      AND COALESCE(u.status, 'activo') <> 'inactivo';

    RETURN jsonb_build_object(
      'mode', 'cancelled',
      'status', 'cancelled',
      'order_id', p_order_id
    );
  END IF;

  -- Depósito / transferencia bancaria: queda pendiente hasta que admin devuelva el dinero
  IF COALESCE(v_order.order_notes, '') NOT LIKE '%[CANCEL_REFUND_PENDING]%' THEN
    v_next_notes := CASE
      WHEN COALESCE(btrim(v_order.order_notes), '') = '' THEN '[CANCEL_REFUND_PENDING]'
      ELSE btrim(v_order.order_notes) || E'\n[CANCEL_REFUND_PENDING]'
    END;

    UPDATE public.orders
    SET order_notes = v_next_notes
    WHERE id = p_order_id;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, is_read, metadata)
  SELECT
    u.id,
    '⚠️ Devolución pendiente — Pedido #' || v_num_label,
    'El cliente solicitó cancelar el Pedido #' || v_num_label ||
      ' pagado por depósito bancario (L ' || to_char(COALESCE(v_order.total, 0), 'FM999999990.00') ||
      '). Devuelve el dinero para completar la cancelación.',
    'refund_requested',
    false,
    jsonb_build_object(
      'order_id', p_order_id,
      'order_number', v_num_label,
      'total', COALESCE(v_order.total, 0),
      'refund_required', true
    )
  FROM public.users u
  WHERE u.rol = 'admin'
    AND COALESCE(u.status, 'activo') <> 'inactivo';

  RETURN jsonb_build_object(
    'mode', 'refund_pending',
    'status', v_order.status,
    'order_id', p_order_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.customer_cancel_pending_order(uuid) TO authenticated;
