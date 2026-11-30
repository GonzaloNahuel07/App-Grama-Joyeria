-- Bloque 6: Sección mayorista segura, pedidos mayoristas y personalización visual de marca

-- 1. Campos de identidad visual en store_settings (visibles al público)
alter table public.store_settings
  add column if not exists brand_theme text not null default 'neutral'
    check (brand_theme in ('neutral', 'warm-stone', 'deep-emerald', 'rose-quartz', 'midnight-slate')),
  add column if not exists brand_tagline text not null default '',
  add column if not exists brand_logo_url text not null default '';

-- 2. Tabla privada para el código de acceso mayorista (solo socios autenticados)
create table if not exists public.wholesale_config (
  id integer primary key default 1 check (id = 1),
  access_code text not null default '',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create trigger trg_wholesale_config_updated_at
before update on public.wholesale_config
for each row execute function public.set_updated_at();

insert into public.wholesale_config (id, access_code)
values (1, 'GRAMA-MAYOR')
on conflict (id) do nothing;

alter table public.wholesale_config enable row level security;

create policy "Partners manage wholesale config"
on public.wholesale_config for all to authenticated
using (public.is_active_partner())
with check (public.is_active_partner());

-- 3. Permitir source = 'wholesale' en orders
alter table public.orders
  drop constraint if exists orders_source_check;

alter table public.orders
  add constraint orders_source_check
  check (source in ('catalog', 'manual', 'wholesale'));

-- 4. RPC pública para validar acceso mayorista y devolver precios especiales sin exponer costos
create or replace function public.get_wholesale_catalog(p_access_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.store_settings%rowtype;
  v_config public.wholesale_config%rowtype;
  v_products jsonb;
begin
  select * into v_settings from public.store_settings where id = 1;
  select * into v_config from public.wholesale_config where id = 1;

  if not coalesce(v_settings.wholesale_enabled, false) then
    raise exception 'La sección mayorista no está habilitada en este momento.';
  end if;

  if length(trim(coalesce(v_config.access_code, ''))) > 0
     and upper(trim(coalesce(p_access_code, ''))) <> upper(trim(v_config.access_code)) then
    raise exception 'Código mayorista incorrecto.';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'slug', p.slug,
      'description', p.description,
      'material_details', p.material_details,
      'category_id', p.category_id,
      'retail_price_cents', p.retail_price_cents,
      'wholesale_price_cents', p.wholesale_price_cents,
      'wholesale_min_qty', p.wholesale_min_qty,
      'stock_qty', p.stock_qty,
      'min_stock_qty', p.min_stock_qty,
      'images', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', pi.id,
            'product_id', pi.product_id,
            'storage_path', pi.storage_path,
            'public_url', pi.public_url,
            'sort_order', pi.sort_order
          ) order by pi.sort_order asc
        )
        from public.product_images pi
        where pi.product_id = p.id
      ), '[]'::jsonb)
    ) order by p.created_at desc
  ), '[]'::jsonb)
  into v_products
  from public.products p
  where p.is_active = true;

  return jsonb_build_object('products', v_products);
end;
$$;

-- 5. RPC pública para crear pedido mayorista validando código, precios especiales y mínimo de compra
create or replace function public.create_wholesale_order(
  p_access_code text,
  p_seller_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_method text,
  p_delivery_address text,
  p_payment_method text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.store_settings%rowtype;
  v_config public.wholesale_config%rowtype;
  v_seller public.profiles%rowtype;
  v_order_id uuid;
  v_order_code text;
  v_total_cents integer := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_unit_price integer;
begin
  select * into v_settings from public.store_settings where id = 1;
  select * into v_config from public.wholesale_config where id = 1;

  if not coalesce(v_settings.wholesale_enabled, false) then
    raise exception 'La sección mayorista no está habilitada.';
  end if;

  if length(trim(coalesce(v_config.access_code, ''))) > 0
     and upper(trim(coalesce(p_access_code, ''))) <> upper(trim(v_config.access_code)) then
    raise exception 'Código mayorista inválido.';
  end if;

  if length(trim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'El nombre del cliente o comercio es obligatorio.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido mayorista debe tener al menos un accesorio.';
  end if;

  select * into v_seller
  from public.profiles
  where seller_slug = lower(trim(coalesce(p_seller_slug, '')))
    and is_active = true
  limit 1;

  if v_seller.id is null then
    select * into v_seller
    from public.profiles
    where seller_slug = coalesce(v_settings.default_seller_slug, 'nahuel')
      and is_active = true
    limit 1;
  end if;

  if v_seller.id is null then
    select * into v_seller from public.profiles where is_active = true order by created_at asc limit 1;
  end if;

  v_order_code := 'MAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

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
    total_cents
  ) values (
    v_order_code,
    'wholesale',
    coalesce(v_seller.seller_slug, 'nahuel'),
    v_seller.id,
    trim(p_customer_name),
    trim(coalesce(p_customer_phone, '')),
    trim(coalesce(p_delivery_method, '')),
    trim(coalesce(p_delivery_address, '')),
    trim(coalesce(p_payment_method, '')),
    trim(coalesce(p_notes, '')),
    'pending',
    0
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Cada cantidad debe ser mayor a cero.';
    end if;

    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and is_active = true;

    if v_product.id is null then
      raise exception 'Uno de los accesorios seleccionados ya no está disponible.';
    end if;

    if v_product.stock_qty < v_qty then
      raise exception 'Stock insuficiente para "%". Disponible: %.', v_product.name, v_product.stock_qty;
    end if;

    if v_product.wholesale_price_cents is not null
       and v_qty >= coalesce(v_product.wholesale_min_qty, 1) then
      v_unit_price := v_product.wholesale_price_cents;
    else
      v_unit_price := v_product.retail_price_cents;
    end if;

    insert into public.order_items (
      order_id,
      product_id,
      product_name_snapshot,
      qty,
      unit_price_cents,
      unit_cost_cents
    ) values (
      v_order_id,
      v_product.id,
      v_product.name,
      v_qty,
      v_unit_price,
      v_product.cost_cents
    );

    v_total_cents := v_total_cents + (v_unit_price * v_qty);
  end loop;

  if v_total_cents < coalesce(v_settings.wholesale_min_order_cents, 0) then
    raise exception 'El pedido no alcanza el monto mínimo mayorista.';
  end if;

  update public.orders
  set total_cents = v_total_cents
  where id = v_order_id;

  insert into public.activity_logs (
    actor_id,
    actor_name,
    action_type,
    summary,
    entity_type,
    entity_id
  ) values (
    v_seller.id,
    coalesce(v_seller.full_name, 'Mayorista'),
    'wholesale_order_created',
    format('Nuevo pedido mayorista %s de %s (%s)', v_order_code, trim(p_customer_name), coalesce(v_seller.full_name, 'Mayorista')),
    'order',
    v_order_id::text
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_code', v_order_code,
    'total_cents', v_total_cents,
    'seller_slug', coalesce(v_seller.seller_slug, 'nahuel'),
    'seller_name', coalesce(v_seller.full_name, 'Grama Joyería'),
    'whatsapp_number', coalesce(v_seller.whatsapp_number, '')
  );
end;
$$;

grant execute on function public.get_wholesale_catalog(text) to anon, authenticated;
grant execute on function public.create_wholesale_order(text, text, text, text, text, text, text, text, jsonb) to anon, authenticated;

-- 6. Actualizar modalidades de entrega por defecto (Lomas de Tafí + Uber Moto, sin Correo ni A coordinar)
update public.store_settings
set shipping_methods = coalesce((
  select jsonb_agg(
    case
      when elem->>'id' = 'pickup' or elem->>'title' ilike '%retiro en punto%' then
        jsonb_build_object(
          'id', coalesce(elem->>'id', 'pickup'),
          'title', 'Retiro en Lomas de Tafí',
          'description', coalesce(elem->>'description', 'Sin costo, coordinando día y horario tras confirmar tu pedido.')
        )
      when elem->>'id' = 'courier' or elem->>'title' ilike '%cadeter%' then
        jsonb_build_object(
          'id', coalesce(elem->>'id', 'courier'),
          'title', 'Uber Moto',
          'description', 'Envío por moto a domicilio (el envío se abona en efectivo al llegar).'
        )
      else elem
    end
  )
  from jsonb_array_elements(shipping_methods) as elem
  where coalesce(elem->>'id', '') <> 'mail'
    and coalesce(elem->>'title', '') not ilike '%correo%'
    and coalesce(elem->>'title', '') not ilike '%coordinar%'
), '[]'::jsonb)
where id = 1;
