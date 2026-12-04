create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default 'DAY UP 친구' check (char_length(nickname) between 1 and 24),
  bio text check (bio is null or char_length(bio) <= 80),
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  record_date date not null,
  category text not null check (category in ('sleep', 'wake', 'reading', 'study', 'exercise', 'meal', 'screen_time')),
  data jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, record_date, category)
);
alter table public.daily_records add column if not exists is_public boolean not null default true;

create table if not exists public.friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique default encode(gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz
);

create table if not exists public.record_reactions (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.daily_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '🔥', '👏', '💪', '🥰')),
  created_at timestamptz not null default now(),
  unique (record_id, user_id, emoji)
);

create table if not exists public.record_comments (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.daily_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists daily_records_owner_date_idx on public.daily_records (user_id, record_date desc);
create index if not exists record_reactions_record_idx on public.record_reactions (record_id);
create index if not exists record_comments_record_idx on public.record_comments (record_id, created_at);
create index if not exists invites_owner_idx on public.invites (inviter_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists daily_records_set_updated_at on public.daily_records;
create trigger daily_records_set_updated_at before update on public.daily_records
for each row execute function public.set_updated_at();

drop trigger if exists record_comments_set_updated_at on public.record_comments;
create trigger record_comments_set_updated_at before update on public.record_comments
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''), nullif(split_part(new.email, '@', 1), ''), 'DAY UP 친구'), 24)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_day_up on auth.users;
create trigger on_auth_user_created_day_up after insert on auth.users
for each row execute function public.create_profile_for_new_user();

insert into public.profiles (id, nickname)
select u.id, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'nickname'), ''), nullif(split_part(u.email, '@', 1), ''), 'DAY UP 친구'), 24)
from auth.users u
on conflict (id) do nothing;

create or replace function public.accept_invite(invite_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  invitation public.invites%rowtype;
  first_user uuid;
  second_user uuid;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요.';
  end if;

  select * into invitation
  from public.invites
  where code = invite_code
    and expires_at > now()
    and accepted_by is null
  for update;

  if not found then
    raise exception '초대 링크가 만료되었거나 이미 사용되었어요.';
  end if;
  if invitation.inviter_id = auth.uid() then
    raise exception '내 초대 링크로는 친구를 연결할 수 없어요.';
  end if;

  first_user := least(invitation.inviter_id, auth.uid());
  second_user := greatest(invitation.inviter_id, auth.uid());
  insert into public.friendships (user_a, user_b, status)
  values (first_user, second_user, 'accepted')
  on conflict (user_a, user_b) do update set status = 'accepted';

  update public.invites
  set accepted_by = auth.uid(), accepted_at = now()
  where id = invitation.id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.daily_records enable row level security;
alter table public.friendships enable row level security;
alter table public.invites enable row level security;
alter table public.record_reactions enable row level security;
alter table public.record_comments enable row level security;

drop policy if exists "profiles visible to self and friends" on public.profiles;
create policy "profiles visible to self and friends" on public.profiles for select to authenticated
using (
  id = (select auth.uid()) or exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_a = (select auth.uid()) and f.user_b = profiles.id)
        or (f.user_b = (select auth.uid()) and f.user_a = profiles.id))
  ) or exists (
    select 1
    from public.record_comments c
    join public.daily_records r on r.id = c.record_id
    where c.user_id = profiles.id
      and (
        r.user_id = (select auth.uid()) or exists (
          select 1 from public.friendships f
          where f.status = 'accepted'
            and ((f.user_a = (select auth.uid()) and f.user_b = r.user_id)
              or (f.user_b = (select auth.uid()) and f.user_a = r.user_id))
        )
      )
  )
);
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "records visible to owner and accepted friends" on public.daily_records;
create policy "records visible to owner and accepted friends" on public.daily_records for select to authenticated
using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_a = (select auth.uid()) and f.user_b = daily_records.user_id)
        or (f.user_b = (select auth.uid()) and f.user_a = daily_records.user_id))
  ) and daily_records.is_public
);
drop policy if exists "users insert own records" on public.daily_records;
create policy "users insert own records" on public.daily_records for insert to authenticated
with check (user_id = (select auth.uid()));
drop policy if exists "users update own records" on public.daily_records;
create policy "users update own records" on public.daily_records for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "users delete own records" on public.daily_records;
create policy "users delete own records" on public.daily_records for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "users view their friendships" on public.friendships;
create policy "users view their friendships" on public.friendships for select to authenticated
using (user_a = (select auth.uid()) or user_b = (select auth.uid()));
drop policy if exists "users remove their friendships" on public.friendships;
create policy "users remove their friendships" on public.friendships for delete to authenticated
using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

drop policy if exists "users view their sent invites" on public.invites;
create policy "users view their sent invites" on public.invites for select to authenticated
using (inviter_id = (select auth.uid()));
drop policy if exists "users create their own invites" on public.invites;
create policy "users create their own invites" on public.invites for insert to authenticated
with check (inviter_id = (select auth.uid()));
drop policy if exists "users cancel their own invites" on public.invites;
create policy "users cancel their own invites" on public.invites for delete to authenticated
using (inviter_id = (select auth.uid()));

drop policy if exists "reactions visible to record friends" on public.record_reactions;
create policy "reactions visible to record friends" on public.record_reactions for select to authenticated
using (exists (select 1 from public.daily_records r where r.id = record_id));
drop policy if exists "friends add reactions" on public.record_reactions;
create policy "friends add reactions" on public.record_reactions for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.daily_records r where r.id = record_id and r.user_id <> (select auth.uid())));
drop policy if exists "users remove own reactions" on public.record_reactions;
create policy "users remove own reactions" on public.record_reactions for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "comments visible to record friends" on public.record_comments;
create policy "comments visible to record friends" on public.record_comments for select to authenticated
using (exists (select 1 from public.daily_records r where r.id = record_id));
drop policy if exists "friends add comments" on public.record_comments;
create policy "friends add comments" on public.record_comments for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.daily_records r where r.id = record_id and r.user_id <> (select auth.uid())));
drop policy if exists "users edit own comments" on public.record_comments;
create policy "users edit own comments" on public.record_comments for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "users delete own comments" on public.record_comments;
create policy "users delete own comments" on public.record_comments for delete to authenticated
using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proof-photos', 'proof-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "profile photos are publicly readable" on storage.objects;
create policy "profile photos are publicly readable" on storage.objects for select to public
using (bucket_id = 'profile-photos');
drop policy if exists "users upload own profile photos" on storage.objects;
create policy "users upload own profile photos" on storage.objects for insert to authenticated
with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "users delete own profile photos" on storage.objects;
create policy "users delete own profile photos" on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "users upload own proof photos" on storage.objects;
create policy "users upload own proof photos" on storage.objects for insert to authenticated
with check (bucket_id = 'proof-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "users view own and friends proof photos" on storage.objects;
create policy "users view own and friends proof photos" on storage.objects for select to authenticated
using (
  bucket_id = 'proof-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or exists (
      select 1 from public.daily_records r
      where r.user_id::text = (storage.foldername(name))[1]
        and r.record_date::text = (storage.foldername(name))[2]
        and (
          jsonb_path_exists(r.data, '$.photos[*] ? (@.path == $path)', jsonb_build_object('path', storage.objects.name), true)
          or jsonb_path_exists(r.data, '$.meals[*].photos[*] ? (@.path == $path)', jsonb_build_object('path', storage.objects.name), true)
        )
    )
  )
);
drop policy if exists "users delete own proof photos" on storage.objects;
create policy "users delete own proof photos" on storage.objects for delete to authenticated
using (bucket_id = 'proof-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['daily_records', 'record_reactions', 'record_comments'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.daily_records to authenticated;
grant select, delete on public.friendships to authenticated;
grant select, insert, delete on public.invites to authenticated;
grant select, insert, delete on public.record_reactions to authenticated;
grant select, insert, update, delete on public.record_comments to authenticated;
revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;
