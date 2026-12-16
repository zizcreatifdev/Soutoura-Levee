-- =====================================================================
-- Remise à zéro AVANT le gala (à lancer une seule fois, vendredi 18 ou
-- samedi 19 décembre au matin, après la répétition).
--
-- Efface toutes les promesses de test, leurs paiements et le journal.
-- La numérotation repart à SG26-001, l'écran revient sur « Ouverture »
-- et le premier palier redevient le palier en cours.
-- Les réglages (paliers, objectif, hôtesses, Wave, Orange Money) sont gardés.
--
-- NE JAMAIS LANCER PENDANT OU APRÈS LE GALA : les vraies promesses seraient perdues.
-- =====================================================================

begin;

delete from journal   where evenement_id in (select id from evenements where actif);
delete from promesses where evenement_id in (select id from evenements where actif);  -- les paiements suivent (on delete cascade)

update evenements
   set seq = 0, palier = 0, ecran = 'ouverture', merci_nom = null, merci_jusqua = null
 where actif;

commit;

-- Vérification : doit afficher 0 promesse et une séquence à 0
select e.nom, e.seq, e.ecran, (select count(*) from promesses p where p.evenement_id = e.id) as promesses
  from evenements e where e.actif;
