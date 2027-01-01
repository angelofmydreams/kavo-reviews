create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null, email text not null,
  role text not null default 'admin' check (role='admin'),
  created_at timestamptz not null default now());
create unique index one_admin on public.profiles(role);

create function public.is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.profiles where id=auth.uid()) $$;

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  title text not null, slug text not null unique, artist text not null,
  category text not null check (category in ('Album','EP','Single','Feature')),
  genre text not null default '', rating numeric(3,1) check (rating between 0 and 10),
  artwork_url text, review_content text not null default '', release_date date,
  listening_link text check (listening_link ~ '^https://'),
  status text not null default 'draft' check (status in ('draft','published')),
  is_featured boolean not null default false, seo_title text, seo_description text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz);
create index reviews_list on public.reviews(status, published_at desc);
create index reviews_filter on public.reviews(category, genre);

create table public.music_requests (
  id uuid primary key default gen_random_uuid(),
  song_title text not null check (length(song_title) between 1 and 200),
  artist text not null check (length(artist) between 1 and 200),
  listening_link text not null check (length(listening_link)<500 and listening_link ~ '^https://(open\.spotify\.com|(www\.|music\.)?youtube\.com|youtu\.be)/'),
  message text check (length(message)<=1000),
  status text not null default 'Pending' check (status in ('Pending','On Queue','Listening','Reviewed','Declined')),
  created_at timestamptz not null default now());

create function private.limit_requests() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (select count(*) from public.music_requests where created_at > now()-interval '10 minutes') >= 20
  then raise exception 'Too many requests'; end if;
  new.created_at := now(); return new;
end $$;
create trigger limit_requests before insert on public.music_requests for each row execute function private.limit_requests();

alter table public.profiles enable row level security;
alter table public.reviews enable row level security;
alter table public.music_requests enable row level security;
grant select on public.reviews to anon, authenticated;
grant insert on public.music_requests to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;
grant select, update, delete on public.music_requests to authenticated;
grant select on public.profiles to authenticated;

create policy own_profile on public.profiles for select using (id=auth.uid());
create policy read_published on public.reviews for select using (status='published' or public.is_admin());
create policy admin_reviews on public.reviews for all using (public.is_admin()) with check (public.is_admin());
create policy send_request on public.music_requests for insert with check (status='Pending');
create policy admin_requests on public.music_requests for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('artwork','artwork',true,4194304,array['image/jpeg','image/png','image/webp']);
create policy admin_artwork on storage.objects for all
using (bucket_id='artwork' and public.is_admin()) with check (bucket_id='artwork' and public.is_admin());

-- Admin: first add the user in Authentication > Users, then run (with your email):
-- insert into public.profiles(id,full_name,email) select id,'Editor',email from auth.users where email='you@example.com';

-- Wireframe update: songs, picks and features, simpler requests
alter table public.reviews drop constraint reviews_category_check;
alter table public.reviews add constraint reviews_category_check check (category in ('Album','EP','Single','Song','Feature'));
alter table public.music_requests alter column listening_link drop not null;
alter table public.music_requests add column classification text check (classification in ('Album','Single','Song','EP'));
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pick','feature')),
  title text not null check (length(title) between 1 and 120),
  review_ids uuid[] not null default '{}', on_home boolean not null default false,
  created_at timestamptz not null default now());
alter table public.collections enable row level security;
grant select on public.collections to anon, authenticated;
grant insert, update, delete on public.collections to authenticated;
create policy read_collections on public.collections for select using (true);
create policy admin_collections on public.collections for all using (public.is_admin()) with check (public.is_admin());

-- Verdict (discs) is stored separately from the decimal score
alter table public.reviews add column verdict smallint check (verdict between 1 and 5);

-- Artists menu and editable About page
alter table public.collections drop constraint collections_kind_check;
alter table public.collections add constraint collections_kind_check check (kind in ('pick','feature','artist'));
create table public.site_text (key text primary key, content text not null);
alter table public.site_text enable row level security;
grant select on public.site_text to anon, authenticated;
grant insert, update on public.site_text to authenticated;
create policy read_text on public.site_text for select using (true);
create policy admin_text on public.site_text for all using (public.is_admin()) with check (public.is_admin());

-- Admin wireframe: artist profiles, 2-decimal scores, collection details
alter table public.reviews alter column rating type numeric(4,2);
update storage.buckets set file_size_limit=5242880 where id='artwork';
alter table public.collections add column description text, add column artwork_url text;
create table public.artists (
  id uuid primary key default gen_random_uuid(), name text not null,
  bio text not null default '', image_url text, created_at timestamptz not null default now());
create unique index artists_name on public.artists (lower(name));
insert into public.artists(name) select distinct on (lower(artist)) artist from public.reviews;
alter table public.artists enable row level security;
grant select on public.artists to anon, authenticated;
grant insert, update, delete on public.artists to authenticated;
create policy read_artists on public.artists for select using (public.is_admin() or exists
  (select 1 from public.reviews r where r.status='published' and lower(r.artist)=lower(artists.name)));
create policy admin_artists on public.artists for all using (public.is_admin()) with check (public.is_admin());
