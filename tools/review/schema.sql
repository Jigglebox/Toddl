-- Storage for the voice line review page (tools/review/), in Toddl's
-- own Supabase project. Applied by hand; kept here as the record.
--
-- Testers write through save_voice_review() and can read nothing.
-- Only someone holding the results key can read, through
-- voice_review_results(). Both tables have row level security on and
-- no policies, so the Data API cannot touch them directly.

create table public.voice_reviews (
  tester uuid not null,
  lang text not null check (lang ~ '^[a-z]{2}$'),
  slug text not null check (slug ~ '^[a-z0-9-]{1,40}$'),
  mark text not null default '' check (mark in ('', 'ok', 'no')),
  note text not null default '' check (char_length(note) <= 500),
  name text not null default '' check (char_length(name) <= 80),
  pack text not null default '' check (char_length(pack) <= 20),
  updated_at timestamptz not null default now(),
  primary key (tester, lang, slug)
);
alter table public.voice_reviews enable row level security;
revoke all on public.voice_reviews from anon, authenticated;

-- sha256 of each key that may read the results (the key itself is never stored)
create table public.voice_review_keys (key_hash text primary key);
alter table public.voice_review_keys enable row level security;
revoke all on public.voice_review_keys from anon, authenticated;

-- A tester saves some lines: p_marks is [{ "slug", "mark", "note" }, ...].
-- A line with no mark and no note is removed again. Always carries the
-- tester's current name onto all of their rows.
create function public.save_voice_review(p_tester uuid, p_name text, p_lang text, p_pack text, p_marks jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(coalesce(p_name, ''), 80);
begin
  if jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > 200 then
    raise exception 'bad marks';
  end if;
  -- a public page writes here: refuse to grow without bound
  if (select count(*) from public.voice_reviews) > 50000 then
    raise exception 'full';
  end if;

  delete from public.voice_reviews r
   using jsonb_to_recordset(p_marks) as m(slug text, mark text, note text)
   where r.tester = p_tester and r.lang = p_lang and r.slug = m.slug
     and coalesce(m.mark, '') = '' and coalesce(m.note, '') = '';

  insert into public.voice_reviews (tester, lang, slug, mark, note, name, pack)
  select p_tester, p_lang, m.slug, coalesce(m.mark, ''), left(coalesce(m.note, ''), 500),
         v_name, left(coalesce(p_pack, ''), 20)
    from jsonb_to_recordset(p_marks) as m(slug text, mark text, note text)
   where coalesce(m.mark, '') <> '' or coalesce(m.note, '') <> ''
  on conflict (tester, lang, slug) do update
     set mark = excluded.mark, note = excluded.note, name = excluded.name,
         pack = excluded.pack, updated_at = now();

  update public.voice_reviews set name = v_name where tester = p_tester and name <> v_name;
end $$;

-- Everything testers have saved, for the holder of a results key.
create function public.voice_review_results(p_key text)
returns setof public.voice_reviews language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.voice_review_keys
                  where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'wrong key' using errcode = '28000';
  end if;
  return query select * from public.voice_reviews order by lang, tester, updated_at;
end $$;

revoke all on function public.save_voice_review(uuid, text, text, text, jsonb) from public;
revoke all on function public.voice_review_results(text) from public;
grant execute on function public.save_voice_review(uuid, text, text, text, jsonb) to anon;
grant execute on function public.voice_review_results(text) to anon;
