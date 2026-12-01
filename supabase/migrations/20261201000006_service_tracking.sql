-- Tassionero — acompanhamento do serviço pelo cliente (link privado) e fotos do serviço.
--
-- Link: /acompanhar/<tracking_token>. O token é aleatório (128 bits) e separado do
-- código do pedido, para o link poder ser repassado sem expor nada além deste pedido.
-- Fotos: bucket público "service-photos" com nomes aleatórios e SEM permissão de listar;
-- só quem tem o link (que traz os caminhos) consegue ver as imagens.

alter table public.appointments
  add column tracking_token text not null default encode(extensions.gen_random_bytes(16), 'hex');
create unique index appointments_tracking_token_idx on public.appointments (tracking_token);

create type public.photo_stage as enum ('before', 'during', 'after');

create table public.appointment_photos (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  storage_path text not null check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  stage public.photo_stage not null default 'after',
  caption text not null default '' check (length(caption) <= 140),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index appointment_photos_appt_idx on public.appointment_photos (appointment_id, created_at);

alter table public.appointment_photos enable row level security;
create policy photos_owner on public.appointment_photos
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.appointment_photos from anon;

-- Storage: leitura por URL pública (caminho aleatório); sem política de SELECT para anon,
-- então visitantes não conseguem listar o bucket. Escrita só do proprietário.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-photos', 'service-photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy service_photos_owner_read on storage.objects
  for select to authenticated using (bucket_id = 'service-photos' and public.is_owner());
create policy service_photos_owner_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'service-photos' and public.is_owner());
create policy service_photos_owner_update on storage.objects
  for update to authenticated using (bucket_id = 'service-photos' and public.is_owner());
create policy service_photos_owner_delete on storage.objects
  for delete to authenticated using (bucket_id = 'service-photos' and public.is_owner());

-- Dados do acompanhamento para o cliente (só o necessário; sem telefone nem nome completo).
create or replace function public.get_service_tracking(p_token text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'public_code', a.public_code,
    'status', a.status,
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'customer_first_name', split_part(a.customer_name_snapshot, ' ', 1),
    'vehicle', a.vehicle_snapshot,
    'services', (
      select coalesce(jsonb_agg(i.service_name_snapshot order by i.position), '[]'::jsonb)
      from public.appointment_items i where i.appointment_id = a.id
    ),
    'amount', coalesce(a.final_total, a.reference_total),
    'is_final_amount', a.final_total is not null,
    'amount_paid', a.amount_paid,
    'payment_status', a.payment_status,
    'payment_method', a.payment_method,
    'timeline', (
      select coalesce(jsonb_agg(jsonb_build_object('status', h.new_value, 'at', h.created_at) order by h.created_at), '[]'::jsonb)
      from public.appointment_history h
      where h.appointment_id = a.id and h.kind in ('created', 'status')
    ),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object('path', p.storage_path, 'stage', p.stage, 'caption', p.caption, 'at', p.created_at) order by p.created_at), '[]'::jsonb)
      from public.appointment_photos p where p.appointment_id = a.id
    ),
    'updated_at', greatest(a.updated_at, (select max(p.created_at) from public.appointment_photos p where p.appointment_id = a.id)),
    'whatsapp_phone', s.whatsapp_phone,
    'business_name', s.business_name
  )
  from public.appointments a
  cross join public.business_settings s
  where s.id
    and p_token ~ '^[0-9a-f]{32}$'
    and a.tracking_token = p_token
$$;

revoke execute on function public.get_service_tracking(text) from public;
grant execute on function public.get_service_tracking(text) to anon, authenticated;

-- A tela de confirmação do pedido passa a oferecer o link de acompanhamento.
create or replace function public.get_public_appointment(p_code text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'public_code', a.public_code,
    'tracking_token', a.tracking_token,
    'status', a.status,
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'duration_minutes', (extract(epoch from (a.ends_at - a.starts_at)) / 60)::integer,
    'customer_first_name', split_part(a.customer_name_snapshot, ' ', 1),
    'vehicle', a.vehicle_snapshot,
    'payment_method', a.payment_method,
    'reference_total', a.reference_total,
    'final_total', a.final_total,
    'is_estimate', exists (
      select 1 from public.appointment_items i
       where i.appointment_id = a.id and (i.pricing_mode_snapshot in ('mixed', 'quote') or i.reference_price_snapshot is null)
    ),
    'items', (
      select jsonb_agg(jsonb_build_object(
        'name', i.service_name_snapshot,
        'duration_minutes', i.duration_minutes_snapshot,
        'reference_price', i.reference_price_snapshot
      ) order by i.position)
      from public.appointment_items i where i.appointment_id = a.id
    ),
    'whatsapp_phone', s.whatsapp_phone,
    'payment_instructions', s.payment_instructions,
    'pix', case when a.payment_method = 'pix' and s.pix_key <> '' then jsonb_build_object(
      'key', s.pix_key, 'key_type', s.pix_key_type, 'holder_name', s.pix_holder_name
    ) end
  )
  from public.appointments a
  cross join public.business_settings s
  where a.public_code = upper(trim(p_code)) and s.id
$$;

revoke execute on function public.get_public_appointment(text) from public;
grant execute on function public.get_public_appointment(text) to anon, authenticated;
