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

-- Sécurité renforcée (07/12/2026)
revoke truncate, references, trigger on public.docs from authenticated;
-- Un seul compte : toute inscription après la première est refusée
create or replace function public.un_seul_compte() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Inscriptions fermées';
  end if;
  return new;
end $$;
revoke execute on function public.un_seul_compte() from public, anon, authenticated;
create trigger un_seul_compte_avant_inscription before insert on auth.users for each row execute function public.un_seul_compte();
