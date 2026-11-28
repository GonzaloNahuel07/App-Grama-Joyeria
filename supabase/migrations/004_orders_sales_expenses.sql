-- Bloque 4: Operaciones transaccionales de pedidos, ventas directas, gastos y notas entre socios

-- 1. Notas / comunicados internos entre socios
create table if not exists public.partner_notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  message text not null check (length(trim(message)) between 2 and 400),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_partner_notes_pinned_created
on public.partner_notes(is_pinned desc, created_at desc);

alter table public.partner_notes enable row level security;

create policy "Partners manage partner notes"
on public.partner_notes for all to authenticated
using (public.is_active_partner())
with check (public.is_active_partner());

-- 2. Confirmar pedido pendiente y descontar stock atómicamente
create or replace function public.confirm_order_and_deduct_stock(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.profiles%rowtype;
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_product public.products%rowtype;
begin
  if not public.is_active_partner() then
    raise exception 'Acceso no autorizado.';
  end if;

  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_order from public.orders where id = p_order_id for update;

  if v_order.id is null then
    raise exception 'No se encontró el pedido.';
  end if;

  if v_order.status <> 'pending' then
    raise exception 'Solo se pueden confirmar pedidos pendientes.';
  end if;

  for v_item in
    select * from public.order_items where order_id = p_order_id order by id asc
  loop
    if v_item.product_id is not null then
      select * into v_product from public.products where id = v_item.product_id for update;
      if v_product.id is null then
        raise exception 'El accesorio "%" ya no existe en el inventario.', v_item.product_name_snapshot;
      end if;
      if v_product.stock_qty < v_item.qty then
        raise exception 'Stock insuficiente para "%": hay % u. y el pedido requiere %.', v_product.name, v_product.stock_qty, v_item.qty;
      end if;

      update public.products
      set stock_qty = stock_qty - v_item.qty,
          updated_by = auth.uid()
      where id = v_product.id;
    end if;
  end loop;

  update public.orders
  set status = 'confirmed',
      confirmed_by = auth.uid(),
      confirmed_at = now()
  where id = p_order_id
  returning * into v_order;

  insert into public.activity_logs (actor_id, actor_name, action_type, summary, entity_type, entity_id)
  values (
    auth.uid(),
    coalesce(v_actor.full_name, 'Socio'),
    'order_confirmed',
    format('Confirmó pedido %s de %s y descontó stock', v_order.order_code, v_order.customer_name),
    'order',
    v_order.id::text
  );

  return v_order;
end;
$$;

-- 3. Cancelar pedido (y restaurar stock si ya estaba confirmado o entregado)
create or replace function public.cancel_order_and_restore_stock(p_order_id uuid, p_reason text default '')
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.profiles%rowtype;
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_restored boolean := false;
  v_clean_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_active_partner() then
    raise exception 'Acceso no autorizado.';
  end if;

  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_order from public.orders where id = p_order_id for update;

  if v_order.id is null then
    raise exception 'No se encontró el pedido.';
  end if;

  if v_order.status = 'cancelled' then
    return v_order;
  end if;

  if v_order.status in ('confirmed', 'delivered') then
    v_restored := true;
    for v_item in
      select * from public.order_items where order_id = p_order_id
    loop
      if v_item.product_id is not null then
        update public.products
        set stock_qty = stock_qty + v_item.qty,
            updated_by = auth.uid()
        where id = v_item.product_id;
      end if;
    end loop;
  end if;

  update public.orders
  set status = 'cancelled',
      notes = case
        when v_clean_reason = '' then notes
        when trim(notes) = '' then 'Cancelado: ' || v_clean_reason
        else notes || E'\nCancelado: ' || v_clean_reason
      end
  where id = p_order_id
  returning * into v_order;

  insert into public.activity_logs (actor_id, actor_name, action_type, summary, entity_type, entity_id)
  values (
    auth.uid(),
    coalesce(v_actor.full_name, 'Socio'),
    'order_cancelled',
    case
      when v_restored then format('Anuló %s y devolvió unidades al stock', v_order.order_code)
      else format('Canceló el pedido pendiente %s', v_order.order_code)
    end,
    'order',
    v_order.id::text
  );

  return v_order;
end;
$$;

-- 4. Registrar venta directa / manual desde el panel admin descontando stock
create or replace function public.create_manual_sale(
  p_seller_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_method text,
  p_payment_method text,
  p_notes text,
  p_items jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.profiles%rowtype;
  v_seller public.profiles%rowtype;
  v_order public.orders%rowtype;
  v_order_code text;
  v_total_cents integer := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_price_cents integer;
begin
  if not public.is_active_partner() then
    raise exception 'Acceso no autorizado.';
  end if;

  if length(trim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Ingresá el nombre del cliente o canal (ej. Venta Instagram).';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agregá al menos un accesorio a la venta.';
  end if;

  select * into v_actor from public.profiles where id = auth.uid();
  select * into v_seller
  from public.profiles
  where seller_slug = lower(trim(coalesce(p_seller_slug, '')))
    and is_active = true
  limit 1;

  if v_seller.id is null then
    v_seller := v_actor;
  end if;

  v_order_code := 'VTA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.orders (
    order_code,
    source,
    seller_slug,
    assigned_profile_id,
    customer_name,
    customer_phone,
    delivery_method,
    delivery_address,
    payment_method,
    notes,
    status,
    total_cents,
    created_by,
    confirmed_by,
    confirmed_at
  ) values (
    v_order_code,
    'manual',
    coalesce(v_seller.seller_slug, v_actor.seller_slug),
    v_seller.id,
    trim(p_customer_name),
    trim(coalesce(p_customer_phone, '')),
    trim(coalesce(p_delivery_method, '')),
    '',
    trim(coalesce(p_payment_method, '')),
    trim(coalesce(p_notes, '')),
    'confirmed',
    0,
    auth.uid(),
    auth.uid(),
    now()
  )
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Cada cantidad debe ser mayor a cero.';
    end if;

    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
    for update;

    if v_product.id is null then
      raise exception 'Uno de los accesorios seleccionados no existe.';
    end if;

    if v_product.stock_qty < v_qty then
      raise exception 'Stock insuficiente para "%": disponible %, requerido %.', v_product.name, v_product.stock_qty, v_qty;
    end if;

    v_price_cents := coalesce((v_item->>'unit_price_cents')::integer, v_product.retail_price_cents);
    if v_price_cents < 0 then
      raise exception 'El precio unitario no puede ser negativo.';
    end if;

    update public.products
    set stock_qty = stock_qty - v_qty,
        updated_by = auth.uid()
    where id = v_product.id;

    insert into public.order_items (
      order_id,
      product_id,
      product_name_snapshot,
      qty,
      unit_price_cents,
      unit_cost_cents
    ) values (
      v_order.id,
      v_product.id,
      v_product.name,
      v_qty,
      v_price_cents,
      v_product.cost_cents
    );

    v_total_cents := v_total_cents + (v_price_cents * v_qty);
  end loop;

  update public.orders
  set total_cents = v_total_cents
  where id = v_order.id
  returning * into v_order;

  insert into public.activity_logs (actor_id, actor_name, action_type, summary, entity_type, entity_id)
  values (
    auth.uid(),
    coalesce(v_actor.full_name, 'Socio'),
    'manual_sale_created',
    format('Registró venta directa %s para %s', v_order_code, trim(p_customer_name)),
    'order',
    v_order.id::text
  );

  return v_order;
end;
$$;

grant execute on function public.confirm_order_and_deduct_stock(uuid) to authenticated;
grant execute on function public.cancel_order_and_restore_stock(uuid, text) to authenticated;
grant execute on function public.create_manual_sale(text, text, text, text, text, text, jsonb) to authenticated;
