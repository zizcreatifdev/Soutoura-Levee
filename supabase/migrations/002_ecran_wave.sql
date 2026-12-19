-- Ajoute l'écran « Videz vos comptes Wave » (mode 'wave') à la liste des écrans autorisés.
-- À exécuter une fois dans Supabase > SQL Editor.
alter table evenements drop constraint if exists evenements_ecran_check;
alter table evenements add constraint evenements_ecran_check
  check (ecran in ('ouverture','palier','appel','wave','final','pause'));
