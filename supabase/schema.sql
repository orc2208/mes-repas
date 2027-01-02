-- Données de l'appli (une ligne par document), visibles seulement par leur propriétaire
create table if not exists public.docs(
  coll text not null, id text not null, data jsonb not null default '{}'::jsonb,
  owner uuid not null default auth.uid(), updated_at timestamptz not null default now(),
  primary key(owner, coll, id));
alter table public.docs enable row level security;
drop policy if exists docs_owner on public.docs;
create policy docs_owner on public.docs for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Secrets (jetons Strava, clé Santé) : aucune politique => illisible depuis l'appli, seulement par la fonction serveur
create table if not exists public.secrets(
  owner uuid primary key, strava jsonb, oauth_state text, sante_key_hash text, updated_at timestamptz default now());
alter table public.secrets enable row level security;

-- Empreinte de la clé du Mac (IA locale). La clé elle-même reste sur le Mac.
alter table public.secrets add column if not exists ia_key_hash text;

-- Cap : clés du serveur de notifications (aucune politique => illisible depuis l'appli) et passage toutes les 5 minutes
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.app_secrets(id text primary key, v jsonb not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
grant all on public.app_secrets to service_role;
insert into public.app_secrets(id, v) values ('cron', jsonb_build_object('s', encode(extensions.gen_random_bytes(32),'hex'))) on conflict do nothing;
select cron.schedule('cap-rappels', '*/5 * * * *', $$select net.http_post(
  url := 'https://gjhyohiaowwufwufyswt.supabase.co/functions/v1/rappels/tour',
  headers := jsonb_build_object('content-type','application/json','x-cron',(select v->>'s' from public.app_secrets where id='cron')),
  body := '{}'::jsonb, timeout_milliseconds := 20000)$$);
