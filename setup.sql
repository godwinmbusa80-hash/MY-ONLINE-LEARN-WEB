-- Run this once in the Supabase SQL Editor.

create table artists (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table artists enable row level security;

create table songs (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 100),
  audio_path text not null,
  cover_path text,
  likes int not null default 0,
  created_at timestamptz not null default now()
);

create table comments (
  id bigint generated always as identity primary key,
  song_id bigint not null references songs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table likes (
  song_id bigint references songs(id) on delete cascade,
  visitor text check (char_length(visitor) <= 60),
  primary key (song_id, visitor)
);

-- Is the logged-in user the artist?
create function is_artist() returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from artists where user_id = auth.uid());
$$;

-- Like or unlike a song, and return the new total
create function toggle_like(p_song bigint, p_visitor text) returns int
language plpgsql security definer set search_path = public as $$
declare total int;
begin
  delete from likes where song_id = p_song and visitor = p_visitor;
  if not found then
    insert into likes values (p_song, p_visitor);
  end if;
  update songs set likes = (select count(*) from likes where song_id = p_song)
    where id = p_song returning likes into total;
  return total;
end;
$$;

-- Security rules
alter table songs enable row level security;
alter table comments enable row level security;
alter table likes enable row level security;

grant select on songs, comments to anon, authenticated;
grant insert, delete on songs to authenticated;
grant insert on comments to anon, authenticated;
grant delete on comments to authenticated;

create policy "read songs" on songs for select using (true);
create policy "artist adds songs" on songs for insert with check (is_artist());
create policy "artist deletes songs" on songs for delete using (is_artist());

create policy "read comments" on comments for select using (true);
create policy "anyone comments" on comments for insert with check (true);
create policy "artist deletes comments" on comments for delete using (is_artist());

-- File storage for songs and cover pictures
insert into storage.buckets (id, name, public) values ('media', 'media', true);

create policy "artist uploads files" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_artist());
create policy "artist reads files" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_artist());
create policy "artist deletes files" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_artist());
