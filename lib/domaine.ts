/* Règles métier partagées entre le navigateur et le serveur. Aucune dépendance serveur ici. */
import type { Donateur, Evenement, Etat, ModeReglement, Patch, Promesse, Reglement, Role, Statut, Totaux } from './types';
import { ajoutJours, fcfa, jourDakar, nb, telPropre, telValide } from './format';

export const MODES: Record<ModeReglement, string> = {
  cheque: 'Chèque remis ce soir', wave: 'Wave, maintenant', om: 'Orange Money, maintenant', virement: 'Virement bancaire', date: 'À une date', livraison: 'Livraison'
};
export const LIB: Record<Statut, [string, 'ok' | 'att' | 'info' | 'neu']> = {
  comptee: ['À faire signer', 'att'], signee: ['Signée', 'info'], cheque: ['Chèque reçu', 'info'], partielle: ['Partiellement réglée', 'att'], reglee: ['Réglée', 'ok'], recu: ['Reçu', 'ok'], annulee: ['Annulée', 'neu']
};
export const SEUIL_ECHEANCES = 500000;
export const MODES_PAIEMENT = ['Wave', 'Orange Money', 'Virement', 'Chèque'];

export function regle(p: Pick<Promesse, 'paiements'>): number { return p.paiements.reduce((a, x) => a + Number(x.montant), 0); }
export function reste(p: Promesse): number { return Math.max(0, p.montant - regle(p)); }
export function statut(p: Promesse): Statut {
  if (p.annulee) return 'annulee';
  if (!p.signe_a) return 'comptee';
  if (p.type === 'nature') return p.recu ? 'recu' : 'signee';
  const r = regle(p);
  if (r >= p.montant) return 'reglee';
  if (r > 0) return 'partielle';
  if (p.cheque && p.cheque.etat === 'a_encaisser') return 'cheque';
  return 'signee';
}
export function nomDonateur(d: Donateur | null | undefined): string {
  if (!d) return '';
  return d.type === 'entreprise' && d.entreprise ? d.entreprise : d.nom;
}
export function libMontant(p: { type: string; montant: number; quantite: number; objet: string }): string {
  return p.type === 'nature' ? nb(p.quantite) + ' ' + p.objet.toLowerCase() : fcfa(p.montant);
}
/* Regroupe les dons en nature identiques : « Scanner », « scanners » et « SCANNERS » ne font qu'une ligne */
const cleObjet = (o: string) => o.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).map(m => m.length > 3 ? m.replace(/[sx]$/, '') : m).join(' ');
export function natureListe(L: { objet: string; quantite: number }[]): { objet: string; q: number }[] {
  const g = new Map<string, { objet: string; q: number }>();
  L.forEach(p => {
    const k = cleObjet(p.objet), o = p.objet.trim().toLowerCase(), x = g.get(k);
    if (x) { x.q += p.quantite; if (o.length > x.objet.length) x.objet = o; } else g.set(k, { objet: o, q: p.quantite });
  });
  return [...g.values()];
}
export function natureTexte(L: { objet: string; quantite: number }[]): string {
  return natureListe(L).map(x => '+ ' + nb(x.q) + ' ' + x.objet).join('   ·   ');
}
export function echeances(montant: number, r: Reglement | null | undefined): { date: string; montant: number }[] | null {
  if (!r || !r.date || !r.fois || r.fois < 2) return null;
  const part = Math.ceil(montant / r.fois / 1000) * 1000, L = [];
  for (let i = 0; i < r.fois; i++) L.push({ date: ajoutJours(r.date, 30 * i), montant: i < r.fois - 1 ? part : montant - part * (r.fois - 1) });
  return L;
}
export function totaux(e: Etat): Totaux {
  const A = e.promesses.filter(p => !p.annulee), arg = A.filter(p => p.type === 'argent'), nat = A.filter(p => p.type === 'nature');
  const t: Totaux = { promis: 0, n: arg.length, signees: 0, aSigner: 0, cheques: 0, chequesMt: 0, encaisse: 0, enAttenteCheques: 0, aRecouvrer: 0, natureTexte: natureTexte(nat), natureListe: natureListe(nat), natureN: nat.length, parPalier: {} };
  arg.forEach(p => {
    t.promis += p.montant; t.encaisse += regle(p);
    const st = statut(p);
    if (st === 'comptee') t.aSigner++; else t.signees++;
    if (st === 'cheque' && p.cheque) { t.cheques++; t.chequesMt += p.cheque.montant; t.enAttenteCheques += Math.min(p.cheque.montant, reste(p)); }
    if (p.palier) t.parPalier[String(p.palier)] = (t.parPalier[String(p.palier)] || 0) + 1;
  });
  nat.forEach(p => { if (!p.signe_a) t.aSigner++; });
  t.aRecouvrer = Math.max(0, t.promis - t.encaisse - t.enAttenteCheques);
  return t;
}
export function dateMax(e: Pick<Evenement, 'date'>): string { return ajoutJours(e.date, 100); }

/* ---------- validation de l'engagement (navigateur et serveur) ---------- */
export interface SaisieEngagement {
  dtype: 'particulier' | 'entreprise'; entreprise: string; nom: string; tel: string; email: string;
  mode?: string; date?: string; fois?: number; livraison?: string; annoncer: boolean; signature: string;
}
export function validerEngagement(s: SaisieEngagement, p: { type: string; montant: number }, ev: Pick<Evenement, 'date'>, aujourdhui = jourDakar()):
  { erreurs: Record<string, string>; donateur?: Donateur; reglement?: Reglement } {
  const err: Record<string, string> = {};
  const nom = String(s.nom || '').trim(), ent = String(s.entreprise || '').trim(), mail = String(s.email || '').trim();
  if (s.dtype !== 'particulier' && s.dtype !== 'entreprise') err.dtype = 'Choisissez une option.';
  if (s.dtype === 'entreprise' && ent.length < 2) err.entreprise = 'Indiquez le nom de l\'entreprise.';
  if (nom.length < 3 || nom.length > 120) err.nom = 'Indiquez le prénom et le nom.';
  if (!telValide(s.tel)) err.tel = 'Ce numéro ne semble pas valide.';
  if (mail && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) || mail.length > 160)) err.email = 'Cet e-mail ne semble pas valide.';
  const max = dateMax(ev);
  const dateOk = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= aujourdhui && d <= max;
  let reglement: Reglement | undefined;
  if (p.type === 'nature') {
    if (!dateOk(s.livraison)) err.livraison = 'Choisissez une date entre aujourd\'hui et le ' + max.split('-').reverse().join('/') + '.';
    reglement = { mode: 'livraison', date: s.livraison };
  } else {
    const m = s.mode as ModeReglement;
    if (!['cheque', 'wave', 'om', 'virement', 'date'].includes(m)) err.mode = 'Choisissez comment le don sera réglé.';
    else {
      reglement = { mode: m };
      if (m === 'virement' || m === 'date') {
        if (!dateOk(s.date)) err.date = 'Choisissez une date entre aujourd\'hui et le ' + max.split('-').reverse().join('/') + '.';
        const fois = Number(s.fois) || 1;
        if (![1, 2, 3].includes(fois) || (fois > 1 && p.montant <= SEUIL_ECHEANCES)) err.fois = 'Nombre de fois non valide.';
        reglement.date = s.date; reglement.fois = fois;
      }
    }
  }
  if (typeof s.signature !== 'string' || !s.signature.startsWith('data:image/png;base64,') || s.signature.length < 200 || s.signature.length > 400000) err.signature = 'La signature est nécessaire.';
  if (Object.keys(err).length) return { erreurs: err };
  return { erreurs: {}, donateur: { type: s.dtype, nom, entreprise: s.dtype === 'entreprise' ? ent : '', tel: telPropre(s.tel), email: mail }, reglement };
}

/* =====================================================================
   Opérations : à partir de l'état courant, renvoient des mises à jour
   ===================================================================== */
export class ErreurOp extends Error {
  constructor(message: string, public statusCode = 400, public erreurs?: Record<string, string>) { super(message); }
}
export interface ResultatOp { patches: Patch[]; journal: string; resultat?: unknown }
type Args = Record<string, any>;

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
export function jeton(): string {
  const b = new Uint8Array(10); crypto.getRandomValues(b);
  return Array.from(b, x => ALPHA[x % ALPHA.length]).join('');
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function trouver(e: Etat, id: unknown): Promesse {
  const p = e.promesses.find(x => x.id === id);
  if (!p) throw new ErreurOp('Promesse introuvable', 404);
  return p;
}
function texte(v: unknown, max = 120): string { return String(v ?? '').trim().slice(0, max); }
function entier(v: unknown): number { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : NaN; }
function table(v: unknown): string { return texte(v, 6).replace(/[^\dA-Za-z]/g, ''); }
function maintenant(): string { return new Date().toISOString(); }
function nouvelle(e: Etat, o: Partial<Promesse> & { id: string; type: 'argent' | 'nature' }): Omit<Promesse, 'numero' | 'paiements'> {
  if (!UUID.test(o.id)) throw new ErreurOp('Identifiant non valide');
  return {
    id: o.id, evenement_id: e.evenement.id, jeton: jeton(), type: o.type, montant: o.montant || 0, palier: o.palier ?? null, objet: o.objet || '', quantite: o.quantite || 0, valeur: o.valeur || 0,
    table_num: o.table_num || '', source: o.source || 'regie', cree_a: maintenant(), annulee: false, donateur: null, reglement: null, signature: null, signe_a: null, rempli_par: null,
    hotesse: o.hotesse || null, annoncer_nom: false, cheque: null, recu: false, notes: [], relances: []
  };
}
function note(p: Promesse, m: string) { return [...(p.notes || []), { t: maintenant(), m }]; }
export function signerPatch(e: Etat, p: Promesse, s: SaisieEngagement, par: 'donateur' | 'hotesse' | 'suivi', hotesse: string | null): ResultatOp {
  if (p.annulee) throw new ErreurOp('Cette promesse a été retirée.', 409);
  if (p.signe_a) throw new ErreurOp('Cet engagement est déjà signé.', 409);
  const v = validerEngagement(s, p, e.evenement);
  if (!v.donateur) throw new ErreurOp('Certains champs sont à corriger.', 422, v.erreurs);
  return {
    patches: [{ k: 'updatePromesse', id: p.id, siNonSignee: true, siNonAnnulee: true, set: { donateur: v.donateur, reglement: v.reglement, signature: s.signature, signe_a: maintenant(), rempli_par: par, hotesse: hotesse || p.hotesse, annoncer_nom: !!s.annoncer } }],
    journal: (par === 'hotesse' ? (hotesse || 'Hôtesse') + ' a fait signer ' : par === 'suivi' ? 'Le suivi a fait signer ' : 'Signature du donateur pour ') + p.numero
  };
}

function chequeRecu(e: Etat, a: Args, h: string): ResultatOp {
    const p = trouver(e, a.id);
    if (!p.signe_a || p.annulee || !p.reglement || p.reglement.mode !== 'cheque') throw new ErreurOp('Cette promesse n\'attend pas de chèque.', 409);
    if (p.cheque && p.cheque.etat !== 'rejete') throw new ErreurOp('Le chèque est déjà enregistré.', 409);
    /* Pendant la soirée, un seul geste : « Chèque reçu ». Numéro et banque peuvent être complétés plus tard par le suivi. */
    const n = texte(a.numero, 30), b = texte(a.banque, 60), saisi = a.montant !== undefined && a.montant !== null && a.montant !== '';
    const m = saisi ? entier(a.montant) : (reste(p) || p.montant);
    if (!(m > 0 && m <= p.montant * 2)) throw new ErreurOp('Certains champs sont à corriger.', 422, { montant: 'Indiquez le montant du chèque.' });
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { cheque: { numero: n, banque: b, montant: m, recu_par: h, recu_a: maintenant(), etat: 'a_encaisser' } } }], journal: 'Chèque reçu pour ' + p.numero + ' par ' + h };
}

export const OPERATIONS: Record<string, { role: Role; run: (e: Etat, a: Args) => ResultatOp }> = {
  /* ---------- régie ---------- */
  ajouter: { role: 'regie', run: (e, a) => {
    if (e.promesses.some(p => p.id === a.id)) return { patches: [], journal: '' };
    const m = entier(a.montant);
    if (!e.evenement.paliers.includes(m)) throw new ErreurOp('Palier inconnu');
    return { patches: [{ k: 'insertPromesse', row: nouvelle(e, { id: a.id, type: 'argent', montant: m, palier: m, table_num: table(a.table) }) }], journal: 'Promesse ' + fcfa(m) + (a.table ? ', table ' + table(a.table) : '') };
  } },
  libre: { role: 'regie', run: (e, a) => {
    if (e.promesses.some(p => p.id === a.id)) return { patches: [], journal: '' };
    const m = entier(a.montant);
    if (!(m >= 500 && m <= 1e10)) throw new ErreurOp('Montant non valide', 422, { montant: 'Indiquez un montant d\'au moins 500 FCFA.' });
    return { patches: [{ k: 'insertPromesse', row: nouvelle(e, { id: a.id, type: 'argent', montant: m, table_num: table(a.table) }) }], journal: 'Promesse libre ' + fcfa(m) };
  } },
  nature: { role: 'regie', run: (e, a) => {
    if (e.promesses.some(p => p.id === a.id)) return { patches: [], journal: '' };
    const o = texte(a.objet, 80), q = entier(a.quantite), v = entier(a.valeur || 0);
    const err: Record<string, string> = {};
    if (!o) err.objet = 'Indiquez ce qui est donné.'; if (!(q >= 1 && q <= 1e6)) err.quantite = 'Indiquez une quantité.'; if (!(v >= 0)) err.valeur = 'Valeur non valide.';
    if (Object.keys(err).length) throw new ErreurOp('Certains champs sont à corriger.', 422, err);
    return { patches: [{ k: 'insertPromesse', row: nouvelle(e, { id: a.id, type: 'nature', objet: o, quantite: q, valeur: v, table_num: table(a.table) }) }], journal: 'Don en nature : ' + q + ' ' + o };
  } },
  annulerDerniere: { role: 'regie', run: (e) => {
    const L = e.promesses.filter(p => !p.annulee && p.source === 'regie').sort((x, y) => x.cree_a.localeCompare(y.cree_a));
    const p = L[L.length - 1];
    if (!p) throw new ErreurOp('Aucune promesse à annuler');
    if (p.signe_a) throw new ErreurOp('La dernière promesse est déjà signée : supprimez-la depuis la liste.', 409);
    return { patches: [{ k: 'updatePromesse', id: p.id, siNonSignee: true, set: { annulee: true, notes: note(p, 'Annulée en régie') } }], journal: 'Promesse ' + p.numero + ' annulée', resultat: p.numero };
  } },
  supprimer: { role: 'regie', run: (e, a) => {
    const p = trouver(e, a.id);
    if (p.annulee) return { patches: [], journal: '' };
    if (p.signe_a) throw new ErreurOp('Cette promesse est déjà signée : seule la personne du suivi peut l\'annuler, avec un motif.', 409);
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { annulee: true, notes: note(p, 'Supprimée en régie') } }], journal: 'Promesse ' + p.numero + ' supprimée' };
  } },
  palier: { role: 'regie', run: (e, a) => {
    const i = entier(a.index);
    if (!(i >= 0 && i < e.evenement.paliers.length)) throw new ErreurOp('Palier hors liste');
    return { patches: [{ k: 'updateEvenement', set: { palier: i, ecran: 'palier' } }], journal: '' };
  } },
  ecran: { role: 'regie', run: (e, a) => {
    if (!['ouverture', 'palier', 'appel', 'wave', 'final', 'pause'].includes(a.mode)) throw new ErreurOp('Écran inconnu');
    return { patches: [{ k: 'updateEvenement', set: { ecran: a.mode } }], journal: 'Écran : ' + a.mode };
  } },
  merci: { role: 'regie', run: (e, a) => {
    const p = trouver(e, a.id);
    if (!p.signe_a || !p.annoncer_nom) throw new ErreurOp('Le donateur n\'a pas accepté que son nom soit cité.', 409);
    return { patches: [{ k: 'updateEvenement', set: { merci_nom: nomDonateur(p.donateur), merci_jusqua: new Date(Date.now() + 7000).toISOString() } }], journal: 'Merci affiché pour ' + p.numero };
  } },
  reglages: { role: 'regie', run: (e, a) => {
    const err: Record<string, string> = {};
    const pal = (Array.isArray(a.paliers) ? a.paliers : []).map(entier).filter((x: number) => x > 0).sort((x: number, y: number) => y - x);
    if (!pal.length || pal.length > 60) err.paliers = 'Indiquez au moins un palier.';
    const obj = entier(a.objectif || 0); if (!(obj >= 0)) err.objectif = 'Objectif non valide.';
    const hot = (Array.isArray(a.hotesses) ? a.hotesses : []).map((h: unknown) => texte(h, 40)).filter(Boolean).slice(0, 20);
    if (!hot.length) err.hotesses = 'Indiquez au moins une hôtesse.';
    const wave = texte(a.wave, 200); if (wave && !/^https:\/\/pay\.wave\.com\//.test(wave)) err.wave = 'Le lien doit commencer par https://pay.wave.com/';
    const om = texte(a.om, 40); if (om && !/^[#*\d]+#$/.test(om)) err.om = 'Le code ne contient que des chiffres, # et *, et finit par #.';
    if (Object.keys(err).length) throw new ErreurOp('Certains champs sont à corriger.', 422, err);
    const cour = e.evenement.paliers[e.evenement.palier], i = pal.indexOf(cour);
    return { patches: [{ k: 'updateEvenement', set: { paliers: pal, palier: i >= 0 ? i : 0, objectif: obj, jauge: !!a.jauge, hotesses: hot, wave, om } }], journal: 'Réglages modifiés' };
  } },
  /* ---------- hôtesse ---------- */
  hotesseNouvelle: { role: 'hotesse', run: (e, a) => {
    throw new ErreurOp('Les promesses sont comptées par la régie uniquement.');
    if (e.promesses.some(p => p.id === a.id)) return { patches: [], journal: '' };
    const h = texte(a.hotesse, 40) || 'Hôtesse';
    if (a.type === 'nature') {
      const o = texte(a.objet, 80), q = entier(a.quantite);
      const err: Record<string, string> = {}; if (!o) err.objet = 'Indiquez ce qui est donné.'; if (!(q >= 1)) err.quantite = 'Indiquez une quantité.';
      if (Object.keys(err).length) throw new ErreurOp('Certains champs sont à corriger.', 422, err);
      return { patches: [{ k: 'insertPromesse', row: nouvelle(e, { id: a.id, type: 'nature', objet: o, quantite: q, table_num: table(a.table), source: 'hotesse', hotesse: h }) }], journal: h + ' a ajouté un don en nature' };
    }
    const m = entier(a.montant);
    if (!(m >= 500 && m <= 1e10)) throw new ErreurOp('Montant non valide', 422, { montant: 'Indiquez un montant d\'au moins 500 FCFA.' });
    return { patches: [{ k: 'insertPromesse', row: nouvelle(e, { id: a.id, type: 'argent', montant: m, table_num: table(a.table), source: 'hotesse', hotesse: h }) }], journal: h + ' a ajouté une promesse de ' + fcfa(m) };
  } },
  corriger: { role: 'hotesse', run: (e, a) => {
    const p = trouver(e, a.id), h = texte(a.hotesse, 40) || 'Hôtesse';
    if (p.annulee) throw new ErreurOp('Promesse retirée', 409);
    const set: Partial<Promesse> = { table_num: table(a.table) };
    let notes = p.notes;
    if (p.type === 'argent' && a.montant != null) {
      const m = entier(a.montant);
      if (!(m >= 500 && m <= 1e10)) throw new ErreurOp('Montant non valide', 422, { montant: 'Indiquez un montant d\'au moins 500 FCFA.' });
      if (m !== p.montant) {
        if (p.signe_a) throw new ErreurOp('Le montant d\'un engagement signé ne peut plus être modifié.', 409);
        set.montant = m; set.palier = p.palier === m ? m : null; notes = note(p, 'Montant corrigé de ' + fcfa(p.montant) + ' à ' + fcfa(m) + ' par ' + h);
      }
    }
    set.notes = notes;
    return { patches: [{ k: 'updatePromesse', id: p.id, set }], journal: 'Promesse ' + p.numero + ' corrigée par ' + h };
  } },
  hotesseSigner: { role: 'hotesse', run: (e, a) => signerPatch(e, trouver(e, a.id), a.saisie, 'hotesse', texte(a.hotesse, 40) || 'Hôtesse') },
  cheque: { role: 'hotesse', run: (e, a) => chequeRecu(e, a, texte(a.hotesse, 40) || 'Hôtesse') },
  /* ---------- suivi ---------- */
  suiviSigner: { role: 'suivi', run: (e, a) => signerPatch(e, trouver(e, a.id), a.saisie, 'suivi', null) },
  chequeSuivi: { role: 'suivi', run: (e, a) => chequeRecu(e, a, 'Suivi') },
  chequeCompleter: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id);
    if (!p.cheque || p.cheque.etat !== 'a_encaisser') throw new ErreurOp('Aucun chèque à compléter.', 409);
    const n = texte(a.numero, 30), b = texte(a.banque, 60), m = entier(a.montant), err: Record<string, string> = {};
    if (!n) err.numero = 'Indiquez le numéro du chèque.'; if (!b) err.banque = 'Indiquez la banque.'; if (!(m > 0 && m <= p.montant * 2)) err.montant = 'Indiquez le montant du chèque.';
    if (Object.keys(err).length) throw new ErreurOp('Certains champs sont à corriger.', 422, err);
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { cheque: { ...p.cheque, numero: n, banque: b, montant: m } } }], journal: 'Chèque complété pour ' + p.numero };
  } },
  paiement: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id);
    if (p.annulee || p.type !== 'argent' || !p.signe_a) throw new ErreurOp('Paiement impossible sur cette promesse.', 409);
    const m = entier(a.montant), r = reste(p), ref = texte(a.ref, 80), mode = texte(a.mode, 30);
    const err: Record<string, string> = {};
    if (!(m >= 1 && m <= r)) err.montant = 'Le montant doit être compris entre 1 et ' + nb(r) + ' FCFA.';
    if (!ref) err.ref = 'La référence est nécessaire pour retrouver le paiement.';
    if (!MODES_PAIEMENT.includes(mode)) err.mode = 'Moyen non valide.';
    if (Object.keys(err).length) throw new ErreurOp('Certains champs sont à corriger.', 422, err);
    return { patches: [{ k: 'insertPaiement', row: { promesse_id: p.id, montant: m, mode, ref, date: maintenant(), saisi_par: 'suivi' } }], journal: 'Paiement de ' + fcfa(m) + ' pour ' + p.numero };
  } },
  chequeEncaisse: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id);
    if (!p.cheque || p.cheque.etat !== 'a_encaisser') throw new ErreurOp('Aucun chèque à encaisser.', 409);
    const m = Math.min(p.cheque.montant, reste(p));
    const patches: Patch[] = [{ k: 'updatePromesse', id: p.id, siChequeAEncaisser: true, set: { cheque: { ...p.cheque, etat: 'encaisse' } } }];
    if (m > 0) patches.push({ k: 'insertPaiement', row: { promesse_id: p.id, montant: m, mode: 'Chèque', ref: p.cheque.numero ? 'N° ' + p.cheque.numero : 'Chèque', date: maintenant(), saisi_par: 'suivi' } });
    return { patches, journal: 'Chèque encaissé pour ' + p.numero };
  } },
  chequeRejete: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id);
    if (!p.cheque || p.cheque.etat !== 'a_encaisser') throw new ErreurOp('Aucun chèque à encaisser.', 409);
    return { patches: [{ k: 'updatePromesse', id: p.id, siChequeAEncaisser: true, set: { cheque: { ...p.cheque, etat: 'rejete' }, notes: note(p, 'Chèque' + (p.cheque.numero ? ' N° ' + p.cheque.numero : '') + ' rejeté') } }], journal: 'Chèque rejeté pour ' + p.numero };
  } },
  recu: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id);
    if (p.type !== 'nature' || !p.signe_a || p.annulee) throw new ErreurOp('Action impossible.', 409);
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { recu: true, notes: note(p, 'Don en nature reçu') } }], journal: 'Don en nature reçu : ' + p.numero };
  } },
  annuler: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id), m = texte(a.motif, 160);
    if (!m) throw new ErreurOp('Indiquez le motif.', 422, { motif: 'Indiquez le motif.' });
    if (p.annulee) return { patches: [], journal: '' };
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { annulee: true, notes: note(p, 'Annulée : ' + m) } }], journal: 'Promesse ' + p.numero + ' annulée' };
  } },
  relance: { role: 'suivi', run: (e, a) => {
    const p = trouver(e, a.id), t = texte(a.type, 40);
    if (!t) throw new ErreurOp('Type de relance manquant');
    return { patches: [{ k: 'updatePromesse', id: p.id, set: { relances: [...(p.relances || []), { t: maintenant(), type: t }] } }], journal: 'Relance « ' + t + ' » pour ' + p.numero };
  } }
};
