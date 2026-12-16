-- Levée de fonds Soutoura : schéma
-- À exécuter une fois dans Supabase > SQL Editor.
-- Toutes les tables ont la sécurité par ligne (RLS) activée SANS aucune règle :
-- seules les routes serveur de l'application (clé service_role) peuvent lire ou écrire.

create extension if not exists pgcrypto;

create table if not exists evenements (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  date date not null,
  lieu text not null,
  prefixe text not null default 'SG26-',
  objectif bigint not null default 0,
  jauge boolean not null default false,
  paliers bigint[] not null,
  palier int not null default 0,
  ecran text not null default 'ouverture' check (ecran in ('ouverture','palier','appel','final','pause')),
  merci_nom text,
  merci_jusqua timestamptz,
  hotesses text[] not null default array['Hôtesse 1','Hôtesse 2','Hôtesse 3'],
  wave text not null default '',
  om text not null default '',
  seq int not null default 0,
  rev bigint not null default 0,
  actif boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists promesses (
  id uuid primary key,
  evenement_id uuid not null references evenements(id) on delete cascade,
  numero text not null default '',
  jeton text not null unique,
  type text not null check (type in ('argent','nature')),
  montant bigint not null default 0 check (montant >= 0),
  palier bigint,
  objet text not null default '',
  quantite int not null default 0,
  valeur bigint not null default 0,
  table_num text not null default '',
  source text not null default 'regie' check (source in ('regie','hotesse')),
  cree_a timestamptz not null default now(),
  annulee boolean not null default false,
  donateur jsonb,
  reglement jsonb,
  signature text,
  signe_a timestamptz,
  rempli_par text,
  hotesse text,
  annoncer_nom boolean not null default false,
  cheque jsonb,
  recu boolean not null default false,
  notes jsonb not null default '[]'::jsonb,
  relances jsonb not null default '[]'::jsonb
);
create index if not exists promesses_evenement_idx on promesses(evenement_id, cree_a);

create table if not exists paiements (
  id uuid primary key default gen_random_uuid(),
  promesse_id uuid not null references promesses(id) on delete cascade,
  montant bigint not null check (montant > 0),
  mode text not null,
  ref text not null default '',
  date timestamptz not null default now(),
  saisi_par text not null default ''
);
create index if not exists paiements_promesse_idx on paiements(promesse_id);

create table if not exists journal (
  id bigint generated always as identity primary key,
  evenement_id uuid not null references evenements(id) on delete cascade,
  t timestamptz not null default now(),
  role text not null,
  message text not null
);

alter table evenements enable row level security;
alter table promesses enable row level security;
alter table paiements enable row level security;
alter table journal enable row level security;

-- Numéro lisible attribué de façon atomique (SG26-001, SG26-002, ...)
create or replace function attribuer_numero() returns trigger language plpgsql as $$
declare n int; p text;
begin
  update evenements set seq = seq + 1 where id = new.evenement_id returning seq, prefixe into n, p;
  new.numero := p || lpad(n::text, 3, '0');
  return new;
end $$;
drop trigger if exists promesses_numero on promesses;
create trigger promesses_numero before insert on promesses for each row execute function attribuer_numero();

-- Compteur de révision : chaque changement le fait avancer, les écrans ne rechargent que s'il a bougé
create or replace function evenement_rev() returns trigger language plpgsql as $$
begin
  if new.rev = old.rev then new.rev := old.rev + 1; end if;
  return new;
end $$;
drop trigger if exists evenements_rev on evenements;
create trigger evenements_rev before update on evenements for each row execute function evenement_rev();

create or replace function toucher_depuis_promesse() returns trigger language plpgsql as $$
begin
  update evenements set rev = rev + 1 where id = coalesce(new.evenement_id, old.evenement_id);
  return null;
end $$;
drop trigger if exists promesses_toucher on promesses;
create trigger promesses_toucher after insert or update or delete on promesses for each row execute function toucher_depuis_promesse();

create or replace function toucher_depuis_paiement() returns trigger language plpgsql as $$
begin
  update evenements set rev = rev + 1 where id = (select evenement_id from promesses where id = coalesce(new.promesse_id, old.promesse_id));
  return null;
end $$;
drop trigger if exists paiements_toucher on paiements;
create trigger paiements_toucher after insert or update or delete on paiements for each row execute function toucher_depuis_paiement();

-- L'événement de samedi
insert into evenements (nom, date, lieu, prefixe, paliers, wave, om)
select '9e Gala Soutoura', '2026-12-19', 'Noom Hotel, Dakar', 'SG26-',
  array[20000000,10000000,8000000,5000000,4000000,3000000,2000000,1500000,1200000,1000000,800000,500000,400000,300000,200000,150000,120000,100000,50000,40000,30000,20000,10000,5000,2000,1000]::bigint[],
  'https://pay.wave.com/m/M_sn_bREcsfwXdHcI?', '#144#6210192425#'
where not exists (select 1 from evenements where nom = '9e Gala Soutoura');
