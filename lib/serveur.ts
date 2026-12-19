import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { depot } from './depot';
import { regle, reste, statut, totaux, nomDonateur, dateMax } from './domaine';
import { telMasque } from './format';
import { COOKIE, lireSession } from './session';
import type { Etat, LigneVue, Promesse, Role, VueDon, VueEcran, VueStaff } from './types';

export async function rolesCourants(): Promise<Role[]> {
  const c = await cookies();
  return lireSession(c.get(COOKIE)?.value);
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function erreurJson(message: string, status = 400, erreurs?: Record<string, string>) { return json({ erreur: message, erreurs }, status); }

/* Signal « quelque chose a changé » diffusé aux écrans ouverts. Aucune donnée n'y circule. */
export async function signaler(rev?: number) {
  const url = process.env.SUPABASE_URL, cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) return;
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 1500);
    await fetch(url + '/realtime/v1/api/broadcast', {
      method: 'POST', signal: ctrl.signal,
      headers: cle.startsWith('sb_') ? { apikey: cle, 'Content-Type': 'application/json' } : { apikey: cle, Authorization: 'Bearer ' + cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ topic: 'levee-soutoura', event: 'maj', payload: { rev: rev || 0 } }] })
    });
    clearTimeout(t);
  } catch { /* le sondage régulier prend le relais */ }
}

function ligne(p: Promesse, role: Role): LigneVue {
  const base: LigneVue = {
    id: p.id, numero: p.numero, type: p.type, montant: p.montant, palier: p.palier, objet: p.objet, quantite: p.quantite, table_num: p.table_num, source: p.source, cree_a: p.cree_a,
    annulee: p.annulee, statut: statut(p), regle: regle(p), reste: reste(p), signe: !!p.signe_a, signe_a: p.signe_a, nom: nomDonateur(p.donateur), annoncer_nom: p.annoncer_nom
  };
  if (role === 'regie') return base;
  const d = p.donateur ? { type: p.donateur.type, nom: p.donateur.nom, entreprise: p.donateur.entreprise, tel: '', email: '' } : null;
  const h: LigneVue = { ...base, jeton: p.jeton, reglement: p.reglement, cheque: p.cheque, rempli_par: p.rempli_par, hotesse: p.hotesse, donateur: d };
  if (role === 'hotesse') return h;
  return { ...h, donateur: p.donateur, valeur: p.valeur, recu: p.recu, notes: p.notes, relances: p.relances, paiements: p.paiements };
}
export function vueStaff(e: Etat, role: Role): VueStaff {
  const { seq, ...ev } = e.evenement; void seq;
  const L = role === 'suivi' ? e.promesses : e.promesses.filter(p => !p.annulee);
  return { rev: e.evenement.rev, evenement: ev, totaux: totaux(e), lignes: L.map(p => ligne(p, role)) };
}
export function vueEcran(e: Etat): VueEcran {
  const ev = e.evenement, reste = ev.merci_jusqua ? new Date(ev.merci_jusqua).getTime() - Date.now() : 0;
  return { rev: ev.rev, evenement: { nom: ev.nom, paliers: ev.paliers, palier: ev.palier, ecran: ev.ecran, objectif: ev.objectif, jauge: ev.jauge, wave: ev.wave, om: ev.om, merci: reste > 0 ? ev.merci_nom : null, merci_reste: Math.max(0, reste) }, totaux: totaux(e), nature_recent: natureRecent(e) };
}
/* Le dernier don en nature des 12 dernières secondes : l'écran le célèbre une fois (objet et quantité seulement, jamais de nom) */
function natureRecent(e: Etat): VueEcran['nature_recent'] {
  const n = e.promesses.filter(p => p.type === 'nature' && !p.annulee).sort((a, b) => b.cree_a.localeCompare(a.cree_a))[0];
  return n && Date.now() - new Date(n.cree_a).getTime() < 12000 ? { id: n.id, objet: n.objet.trim().toLowerCase(), quantite: n.quantite } : null;
}
export async function vueDon(p: Promesse): Promise<VueDon> {
  const e = await depot().charger();
  const ev = e.evenement;
  return {
    numero: p.numero, jeton: p.jeton, type: p.type, montant: p.montant, objet: p.objet, quantite: p.quantite, table_num: p.table_num, statut: statut(p), regle: regle(p), reste: reste(p), annulee: p.annulee,
    signe: !!p.signe_a, signe_a: p.signe_a,
    donateur: p.donateur ? { ...p.donateur, tel: '', email: '', tel_masque: telMasque(p.donateur.tel) } : null,
    reglement: p.reglement, cheque: p.cheque && p.cheque.etat !== 'rejete' ? { banque: p.cheque.banque, numero_masque: p.cheque.numero ? '•••' + p.cheque.numero.slice(-3) : '' } : null,
    signature: p.signature || null, evenement: { nom: ev.nom, lieu: ev.lieu, date: ev.date, wave: ev.wave, om: ev.om }, maxDate: dateMax(ev), rev: ev.rev
  };
}
