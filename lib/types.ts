export type Role = 'regie' | 'hotesse' | 'suivi';
export type ModeEcran = 'ouverture' | 'palier' | 'appel' | 'wave' | 'final' | 'pause';
export type ModeReglement = 'cheque' | 'wave' | 'om' | 'virement' | 'date' | 'livraison';
export type Statut = 'comptee' | 'signee' | 'cheque' | 'partielle' | 'reglee' | 'recu' | 'annulee';

export interface Evenement {
  id: string;
  nom: string;
  date: string;
  lieu: string;
  prefixe: string;
  objectif: number;
  jauge: boolean;
  paliers: number[];
  palier: number;
  ecran: ModeEcran;
  merci_nom: string | null;
  merci_jusqua: string | null;
  hotesses: string[];
  wave: string;
  om: string;
  seq: number;
  rev: number;
}

export interface Donateur { type: 'particulier' | 'entreprise'; nom: string; entreprise: string; tel: string; email: string }
export interface Reglement { mode: ModeReglement; date?: string; fois?: number }
export interface Cheque { numero: string; banque: string; montant: number; recu_par: string; recu_a: string; etat: 'a_encaisser' | 'encaisse' | 'rejete' }
export interface Note { t: string; m: string }
export interface Relance { t: string; type: string }
export interface Paiement { id: string; promesse_id: string; montant: number; mode: string; ref: string; date: string; saisi_par: string }

export interface Promesse {
  id: string;
  evenement_id: string;
  numero: string;
  jeton: string;
  type: 'argent' | 'nature';
  montant: number;
  palier: number | null;
  objet: string;
  quantite: number;
  valeur: number;
  table_num: string;
  source: 'regie' | 'hotesse';
  cree_a: string;
  annulee: boolean;
  donateur: Donateur | null;
  reglement: Reglement | null;
  signature?: string | null;
  signe_a: string | null;
  rempli_par: 'donateur' | 'hotesse' | 'suivi' | null;
  hotesse: string | null;
  annoncer_nom: boolean;
  cheque: Cheque | null;
  recu: boolean;
  notes: Note[];
  relances: Relance[];
  paiements: Paiement[];
}

export interface Etat { evenement: Evenement; promesses: Promesse[] }

/* Mises à jour atomiques, appliquées par le dépôt (Supabase ou mémoire) */
export type Patch =
  | { k: 'insertPromesse'; row: Omit<Promesse, 'numero' | 'paiements'> }
  | { k: 'updatePromesse'; id: string; set: Partial<Promesse>; siNonSignee?: boolean; siNonAnnulee?: boolean; siChequeAEncaisser?: boolean }
  | { k: 'updateEvenement'; set: Partial<Evenement> }
  | { k: 'insertPaiement'; row: Omit<Paiement, 'id'> };

/* Vues envoyées aux navigateurs, filtrées selon le rôle */
export interface LigneVue {
  id: string; numero: string; jeton?: string; type: 'argent' | 'nature'; montant: number; palier: number | null; objet: string; quantite: number; valeur?: number;
  table_num: string; source: string; cree_a: string; annulee: boolean; statut: Statut; regle: number; reste: number; signe: boolean; signe_a?: string | null;
  nom?: string; annoncer_nom?: boolean; donateur?: Donateur | null; reglement?: Reglement | null; cheque?: Cheque | null; rempli_par?: string | null; hotesse?: string | null;
  recu?: boolean; notes?: Note[]; relances?: Relance[]; paiements?: Paiement[];
}
export interface Totaux { promis: number; n: number; signees: number; aSigner: number; cheques: number; chequesMt: number; encaisse: number; enAttenteCheques: number; aRecouvrer: number; natureTexte: string; natureListe: { objet: string; q: number }[]; natureN: number; parPalier: Record<string, number> }
export interface VueEcran { rev: number; evenement: Pick<Evenement, 'nom' | 'paliers' | 'palier' | 'ecran' | 'objectif' | 'jauge' | 'wave' | 'om'> & { merci: string | null; merci_reste: number }; totaux: Totaux; nature_recent: { id: string; objet: string; quantite: number } | null }
export interface VueStaff { rev: number; evenement: Omit<Evenement, 'seq'>; totaux: Totaux; lignes: LigneVue[] }
export interface VueDon {
  numero: string; jeton: string; type: 'argent' | 'nature'; montant: number; objet: string; quantite: number; table_num: string; statut: Statut; regle: number; reste: number; annulee: boolean;
  signe: boolean; signe_a: string | null; donateur: (Donateur & { tel_masque: string }) | null; reglement: Reglement | null; cheque: { banque: string; numero_masque: string } | null; signature: string | null;
  evenement: { nom: string; lieu: string; date: string; wave: string; om: string }; maxDate: string; rev: number;
}
