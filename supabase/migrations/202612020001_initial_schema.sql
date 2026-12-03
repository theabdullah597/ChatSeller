create extension if not exists pgcrypto;

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  preferred_language text not null default 'en',
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute function public.handle_new_auth_user();

insert into public.users (id, email, full_name)
select
  id,
  email,
  coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name')
from auth.users
on conflict (id) do nothing;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  business_type text not null check (business_type in ('clothing', 'food', 'beauty', 'electronics', 'home', 'other')),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id)
);

create table public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create index business_memberships_user_idx on public.business_memberships(user_id, business_id);

create table public.business_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  languages text[] not null default array['English', 'Urdu', 'Roman Urdu'],
  delivery_charge numeric(12, 2) not null default 0 check (delivery_charge >= 0),
  delivery_time text not null default '',
  return_policy text not null default '',
  refund_policy text not null default '',
  payment_methods jsonb not null default '[]'::jsonb check (jsonb_typeof(payment_methods) = 'array'),
  payment_details text not null default '',
  working_hours jsonb not null default '{}'::jsonb,
  bot_name text not null default 'Shop Assistant',
  greeting_message text not null default '',
  bot_personality text not null default 'friendly' check (bot_personality in ('friendly', 'formal')),
  preferred_bot_language text not null default 'auto',
  default_currency char(3) not null default 'PKR',
  updated_at timestamptz not null default now()
);

create table public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  phone_number_id text not null,
  display_phone_number text,
  waba_id text,
  encrypted_access_token bytea not null,
  encryption_key_version smallint not null default 1,
  verified_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'connected', 'disconnected', 'error')),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text not null default '',
  price numeric(12, 2) not null check (price >= 0),
  currency char(3) not null default 'PKR',
  category text not null default '',
  image_urls text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create index products_business_active_idx on public.products(business_id, is_active);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  sku text,
  size text not null default '',
  color text not null default '',
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (id, product_id, business_id),
  foreign key (product_id, business_id) references public.products(id, business_id) on delete cascade
);

create index product_variants_product_idx on public.product_variants(business_id, product_id);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 1000),
  answer text not null check (char_length(btrim(answer)) between 1 and 4000),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index faqs_business_active_idx on public.faqs(business_id, is_active, sort_order);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  phone text not null,
  name text,
  opted_out_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, phone)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  needs_human boolean not null default false,
  bot_paused boolean not null default false,
  has_order boolean not null default false,
  last_customer_message_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade
);

create index conversations_business_recent_idx on public.conversations(business_id, last_message_at desc);
create index conversations_human_idx on public.conversations(business_id, needs_human) where needs_human = true;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  conversation_id uuid not null,
  provider_message_id text,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_type text not null check (sender_type in ('customer', 'bot', 'owner', 'system')),
  message_type text not null default 'text' check (message_type in ('text', 'image', 'audio', 'document', 'video', 'sticker', 'unknown')),
  body text not null default '',
  media_storage_path text,
  media_mime_type text,
  delivery_status text not null default 'received' check (delivery_status in ('received', 'queued', 'sent', 'delivered', 'read', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (conversation_id, business_id) references public.conversations(id, business_id) on delete cascade
);

create unique index messages_provider_message_id_idx on public.messages(provider_message_id) where provider_message_id is not null;
create index messages_conversation_created_idx on public.messages(business_id, conversation_id, created_at);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  conversation_id uuid,
  status text not null default 'new' check (status in ('new', 'payment_pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  customer_name text not null,
  customer_phone text not null,
  delivery_address text not null,
  delivery_city text not null,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  delivery_charge numeric(12, 2) not null default 0 check (delivery_charge >= 0),
  total numeric(12, 2) not null check (total >= 0),
  currency char(3) not null default 'PKR',
  payment_method text not null,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending_verification', 'paid', 'failed', 'refunded')),
  customer_notes text not null default '',
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total = subtotal + delivery_charge),
  unique (id, business_id),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete restrict,
  foreign key (conversation_id, business_id) references public.conversations(id, business_id) on delete set null (conversation_id)
);

create index orders_business_created_idx on public.orders(business_id, created_at desc);
create index orders_business_status_idx on public.orders(business_id, status, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  product_id uuid not null,
  variant_id uuid,
  product_name text not null,
  variant_label text not null default '',
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  check (line_total = quantity * unit_price),
  foreign key (order_id, business_id) references public.orders(id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict,
  foreign key (variant_id, product_id, business_id) references public.product_variants(id, product_id, business_id) on delete restrict
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_monthly numeric(12, 2) not null check (price_monthly >= 0),
  currency char(3) not null default 'USD',
  monthly_reply_limit integer not null check (monthly_reply_limit > 0),
  trial_days integer not null default 0 check (trial_days >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.plans (name, price_monthly, currency, monthly_reply_limit, trial_days)
values ('Free trial', 0, 'USD', 100, 7), ('Starter', 10, 'USD', 1000, 0), ('Growth', 20, 'USD', 5000, 0), ('Pro', 40, 'USD', 20000, 0)
on conflict (name) do nothing;

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'expired', 'cancelled', 'suspended')),
  billing_provider text not null default 'manual' check (billing_provider in ('manual', 'stripe', 'paddle', 'lemonsqueezy')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  activated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_period_end > current_period_start),
  unique (id, business_id)
);

create unique index subscriptions_one_current_per_business_idx on public.subscriptions(business_id) where status in ('trialing', 'active', 'past_due');
create index subscriptions_period_idx on public.subscriptions(status, current_period_end);

create table public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  message_id uuid,
  usage_type text not null check (usage_type in ('ai_reply', 'inbound_message', 'broadcast', 'follow_up')),
  provider text,
  model text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  estimated_cost_usd numeric(12, 6) not null default 0 check (estimated_cost_usd >= 0),
  created_at timestamptz not null default now(),
  foreign key (message_id, business_id) references public.messages(id, business_id) on delete set null (message_id)
);

create index usage_logs_business_month_idx on public.usage_logs(business_id, created_at desc);

create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  subscription_id uuid,
  storage_path text not null,
  payment_method text not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency char(3) not null default 'PKR',
  reference_number text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  foreign key (subscription_id, business_id) references public.subscriptions(id, business_id) on delete set null (subscription_id)
);

create index payment_proofs_status_idx on public.payment_proofs(status, created_at);

create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  template_name text not null,
  template_language text not null default 'en',
  audience_filter jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  actor_user_id uuid references public.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

create index audit_logs_business_created_idx on public.audit_logs(business_id, created_at desc);

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships
    where business_id = target_business_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_business_owner(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships
    where business_id = target_business_id and user_id = auth.uid() and role = 'owner'
  );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.users where id = auth.uid() and is_platform_admin);
$$;

create or replace function public.is_business_member_folder(folder_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when folder_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_business_member(folder_name::uuid)
    else false
  end;
$$;

revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.is_business_owner(uuid) from public, anon;
revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.is_business_member_folder(text) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_business_member_folder(text) to authenticated;

create or replace function public.create_business_with_owner(p_business jsonb, p_settings jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_business_id uuid;
  owner_id uuid := auth.uid();
  business_name text := btrim(coalesce(p_business ->> 'name', ''));
  business_type_value text := coalesce(p_business ->> 'business_type', '');
  city_value text := btrim(coalesce(p_business ->> 'city', ''));
  languages_value jsonb := coalesce(p_settings -> 'languages', '["English"]'::jsonb);
  payment_methods_value jsonb := coalesce(p_settings -> 'payment_methods', '[]'::jsonb);
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if char_length(business_name) not between 1 and 120 then
    raise exception 'Business name must be between 1 and 120 characters' using errcode = '22023';
  end if;
  if business_type_value not in ('clothing', 'food', 'beauty', 'electronics', 'home', 'other') then
    raise exception 'Unsupported business type' using errcode = '22023';
  end if;
  if char_length(city_value) not between 1 and 100 then
    raise exception 'City must be between 1 and 100 characters' using errcode = '22023';
  end if;
  if jsonb_typeof(languages_value) <> 'array' or jsonb_array_length(languages_value) > 10 then
    raise exception 'Languages must be an array with no more than 10 entries' using errcode = '22023';
  end if;
  if jsonb_typeof(payment_methods_value) <> 'array' then
    raise exception 'Payment methods must be an array' using errcode = '22023';
  end if;
  if coalesce((p_settings ->> 'delivery_charge')::numeric, 0) < 0 then
    raise exception 'Delivery charge cannot be negative' using errcode = '22023';
  end if;

  insert into public.businesses (name, business_type, city)
  values (business_name, business_type_value, city_value)
  returning id into created_business_id;

  insert into public.business_memberships (business_id, user_id, role)
  values (created_business_id, owner_id, 'owner');

  insert into public.business_settings (
    business_id, languages, delivery_charge, delivery_time, return_policy, refund_policy,
    payment_methods, payment_details, working_hours, default_currency
  )
  values (
    created_business_id,
    array(select jsonb_array_elements_text(languages_value)),
    coalesce((p_settings ->> 'delivery_charge')::numeric, 0),
    left(coalesce(p_settings ->> 'delivery_time', ''), 100),
    left(coalesce(p_settings ->> 'return_policy', ''), 2000),
    left(coalesce(p_settings ->> 'refund_policy', ''), 2000),
    payment_methods_value,
    left(coalesce(p_settings ->> 'payment_details', ''), 2000),
    jsonb_build_object('text', left(coalesce(p_settings ->> 'working_hours', ''), 120)),
    upper(left(coalesce(p_settings ->> 'default_currency', 'PKR'), 3))
  );

  return created_business_id;
end;
$$;

revoke all on function public.create_business_with_owner(jsonb, jsonb) from public, anon;
grant execute on function public.create_business_with_owner(jsonb, jsonb) to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'users', 'businesses', 'business_settings', 'whatsapp_connections', 'products',
    'product_variants', 'faqs', 'customers', 'conversations', 'orders', 'plans',
    'subscriptions', 'broadcasts'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', table_name || '_touch_updated_at', table_name);
  end loop;
end;
$$;

alter table public.users enable row level security;
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.business_settings enable row level security;
alter table public.whatsapp_connections enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.faqs enable row level security;
alter table public.customers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_logs enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.broadcasts enable row level security;
alter table public.audit_logs enable row level security;

create policy "Users can read own profile" on public.users for select to authenticated using (id = auth.uid() or public.is_platform_admin());
create policy "Users can update own profile" on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.users from anon, authenticated;
grant update (full_name, preferred_language) on public.users to authenticated;

create policy "Business members can read their businesses" on public.businesses for select to authenticated using (public.is_business_member(id) or public.is_platform_admin());
create policy "Owners can update their businesses" on public.businesses for update to authenticated using (public.is_business_owner(id)) with check (public.is_business_owner(id));
create policy "Admins can manage businesses" on public.businesses for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy "Users can read own memberships" on public.business_memberships for select to authenticated using (user_id = auth.uid() or public.is_platform_admin());
create policy "Platform admins can manage memberships" on public.business_memberships for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy "Members can read business settings" on public.business_settings for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Owners can update business settings" on public.business_settings for update to authenticated using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
create policy "Admins can manage business settings" on public.business_settings for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy "Members can read products" on public.products for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage products" on public.products for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read variants" on public.product_variants for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage variants" on public.product_variants for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read FAQs" on public.faqs for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage FAQs" on public.faqs for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());

create policy "Members can read customers" on public.customers for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage customers" on public.customers for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read conversations" on public.conversations for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage conversations" on public.conversations for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read messages" on public.messages for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage messages" on public.messages for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read orders" on public.orders for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage orders" on public.orders for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read order items" on public.order_items for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage order items" on public.order_items for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());

create policy "Authenticated users can view active plans" on public.plans for select to authenticated using (is_active or public.is_platform_admin());
create policy "Platform admins can manage plans" on public.plans for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "Members can read subscriptions" on public.subscriptions for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Platform admins can manage subscriptions" on public.subscriptions for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "Members can read usage" on public.usage_logs for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Platform admins can read all usage" on public.usage_logs for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "Members can read payment proofs" on public.payment_proofs for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can submit payment proofs" on public.payment_proofs for insert to authenticated with check (public.is_business_member(business_id));
create policy "Platform admins can review payment proofs" on public.payment_proofs for update to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy "Members can read broadcasts" on public.broadcasts for select to authenticated using (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can manage broadcasts" on public.broadcasts for all to authenticated using (public.is_business_member(business_id) or public.is_platform_admin()) with check (public.is_business_member(business_id) or public.is_platform_admin());
create policy "Members can read business audit logs" on public.audit_logs for select to authenticated using ((business_id is not null and public.is_business_member(business_id)) or public.is_platform_admin());
create policy "Platform admins can manage audit logs" on public.audit_logs for all to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
revoke update on public.users from authenticated;
grant update (full_name, preferred_language) on public.users to authenticated;

-- WhatsApp tokens are ciphertext created by the server using authenticated encryption.
-- No browser role receives table privileges, even if it is a business owner.
revoke all on public.whatsapp_connections from anon, authenticated;
grant all on public.whatsapp_connections to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Business members can read product images"
on storage.objects for select to authenticated
using (
  bucket_id = 'product-images'
  and public.is_business_member_folder((storage.foldername(name))[1])
);

create policy "Business members can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and public.is_business_member_folder((storage.foldername(name))[1])
);

create policy "Business members can update product images"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and public.is_business_member_folder((storage.foldername(name))[1])
)
with check (
  bucket_id = 'product-images'
  and public.is_business_member_folder((storage.foldername(name))[1])
);

create policy "Business members can delete product images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and public.is_business_member_folder((storage.foldername(name))[1])
);
