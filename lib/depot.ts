import 'server-only';
import { promises as fs } from 'fs';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Etat, Evenement, Patch, Promesse } from './types';

export interface Depot {
  charger(): Promise<Etat>;
  rev(): Promise<number>;
  appliquer(patches: Patch[], journal: string, role: string): Promise<{ conflit: boolean }>;
  parJeton(jeton: string): Promise<Promesse | null>;
  signature(id: string): Promise<string | null>;
}

export function modeMemoire(): boolean { return !!process.env.LEVEE_MEMOIRE && !process.env.SUPABASE_URL; }
let instance: Depot | null = null;
export function depot(): Depot {
  if (instance) return instance;
  if (modeMemoire()) instance = new DepotMemoire();
  else {
    const url = process.env.SUPABASE_URL, cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !cle) throw new Error('Configuration Supabase manquante (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).');
    instance = new DepotSupabase(createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } }));
  }
  return instance;
}

/* =====================================================================
   Supabase (production)
   ===================================================================== */
const COLONNES = 'id,evenement_id,numero,jeton,type,montant,palier,objet,quantite,valeur,table_num,source,cree_a,annulee,donateur,reglement,signe_a,rempli_par,hotesse,annoncer_nom,cheque,recu,notes,relances,paiements(id,promesse_id,montant,mode,ref,date,saisi_par)';
class DepotSupabase implements Depot {
  private evId: string | null = null;
  constructor(private db: SupabaseClient) {}
  private async evenement(): Promise<Evenement> {
    const q = this.db.from('evenements').select('*').eq('actif', true).order('created_at', { ascending: false }).limit(1);
    const { data, error } = await q;
    if (error) throw new Error('Lecture de l\'événement : ' + error.message);
    if (!data || !data.length) throw new Error('Aucun événement actif. Exécutez la migration SQL.');
    const e = data[0] as Evenement; this.evId = e.id;
    e.paliers = (e.paliers || []).map(Number); e.objectif = Number(e.objectif); e.rev = Number(e.rev);
    return e;
  }
  async charger(): Promise<Etat> {
    const evenement = await this.evenement();
    const { data, error } = await this.db.from('promesses').select(COLONNES).eq('evenement_id', evenement.id).order('cree_a', { ascending: true }).limit(5000);
    if (error) throw new Error('Lecture des promesses : ' + error.message);
    const promesses = (data || []).map((p: any) => ({ ...p, montant: Number(p.montant), palier: p.palier == null ? null : Number(p.palier), valeur: Number(p.valeur), notes: p.notes || [], relances: p.relances || [], paiements: (p.paiements || []).map((x: any) => ({ ...x, montant: Number(x.montant) })) })) as Promesse[];
    return { evenement, promesses };
  }
  async rev(): Promise<number> {
    if (!this.evId) await this.evenement();
    const { data, error } = await this.db.from('evenements').select('rev').eq('id', this.evId).single();
    if (error) throw new Error(error.message);
    return Number(data.rev);
  }
  async appliquer(patches: Patch[], journal: string, role: string): Promise<{ conflit: boolean }> {
    for (const p of patches) {
      if (p.k === 'insertPromesse') {
        const { error } = await this.db.from('promesses').insert(p.row);
        if (error && error.code !== '23505') throw new Error('Création : ' + error.message);
      } else if (p.k === 'updatePromesse') {
        const set: any = { ...p.set }; delete set.paiements; delete set.id;
        let q = this.db.from('promesses').update(set).eq('id', p.id);
        if (p.siNonSignee) q = q.is('signe_a', null);
        if (p.siNonAnnulee) q = q.eq('annulee', false);
        if (p.siChequeAEncaisser) q = q.eq('cheque->>etat', 'a_encaisser');
        const { data, error } = await q.select('id');
        if (error) throw new Error('Mise à jour : ' + error.message);
        if ((p.siNonSignee || p.siNonAnnulee || p.siChequeAEncaisser) && (!data || !data.length)) return { conflit: true };
      } else if (p.k === 'updateEvenement') {
        if (!this.evId) await this.evenement();
        const set: any = { ...p.set }; delete set.id; delete set.rev; delete set.seq;
        const { error } = await this.db.from('evenements').update(set).eq('id', this.evId);
        if (error) throw new Error('Événement : ' + error.message);
      } else if (p.k === 'insertPaiement') {
        const { error } = await this.db.from('paiements').insert(p.row);
        if (error) throw new Error('Paiement : ' + error.message);
      }
    }
    if (journal) { if (!this.evId) await this.evenement(); await this.db.from('journal').insert({ evenement_id: this.evId, role, message: journal }); }
    return { conflit: false };
  }
  async parJeton(jeton: string): Promise<Promesse | null> {
    const { data, error } = await this.db.from('promesses').select(COLONNES + ',signature').eq('jeton', jeton).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const p: any = data;
    return { ...p, montant: Number(p.montant), valeur: Number(p.valeur), notes: p.notes || [], relances: p.relances || [], paiements: (p.paiements || []).map((x: any) => ({ ...x, montant: Number(x.montant) })) };
  }
  async signature(id: string): Promise<string | null> {
    const { data } = await this.db.from('promesses').select('signature').eq('id', id).maybeSingle();
    return (data as any)?.signature || null;
  }
}

/* =====================================================================
   Mémoire (développement et tests, sans Supabase)
   ===================================================================== */
interface Fichier { evenement: Evenement; promesses: Promesse[]; journal: { t: string; role: string; m: string }[] }
class DepotMemoire implements Depot {
  private chemin = process.env.LEVEE_FICHIER || '/tmp/soutoura-levee-dev.json';
  private verrou: Promise<unknown> = Promise.resolve();
  private async lire(): Promise<Fichier> {
    for (let essai = 0; ; essai++) {
      try { return JSON.parse(await fs.readFile(this.chemin, 'utf8')); }
      catch (err: any) {
        if (err?.code === 'ENOENT') { const f = initial(); await this.ecrire(f); return f; }
        if (essai >= 5) throw err; await new Promise(r => setTimeout(r, 20)); /* lecture pendant une écriture : on réessaie, on n'efface jamais */
      }
    }
  }
  /* Écriture atomique : un fichier temporaire puis renommage, pour qu'une lecture ne tombe jamais sur un fichier à moitié écrit */
  private async ecrire(f: Fichier) { const tmp = this.chemin + '.' + process.pid + '.tmp'; await fs.writeFile(tmp, JSON.stringify(f)); await fs.rename(tmp, this.chemin); }
  async charger(): Promise<Etat> {
    const f = await this.lire();
    return { evenement: f.evenement, promesses: f.promesses.map(p => ({ ...p, signature: undefined })) };
  }
  async rev(): Promise<number> { return (await this.lire()).evenement.rev; }
  appliquer(patches: Patch[], journal: string, role: string): Promise<{ conflit: boolean }> {
    const t = this.verrou.then(async () => {
      const f = await this.lire();
      for (const p of patches) {
        if (p.k === 'insertPromesse') {
          if (f.promesses.some(x => x.id === p.row.id)) continue;
          f.evenement.seq++;
          f.promesses.push({ ...p.row, numero: f.evenement.prefixe + String(f.evenement.seq).padStart(3, '0'), paiements: [] } as Promesse);
        } else if (p.k === 'updatePromesse') {
          const x = f.promesses.find(y => y.id === p.id);
          if (!x || (p.siNonSignee && x.signe_a) || (p.siNonAnnulee && x.annulee) || (p.siChequeAEncaisser && x.cheque?.etat !== 'a_encaisser')) return { conflit: true };
          Object.assign(x, p.set);
        } else if (p.k === 'updateEvenement') Object.assign(f.evenement, p.set);
        else if (p.k === 'insertPaiement') {
          const x = f.promesses.find(y => y.id === p.row.promesse_id);
          if (x) x.paiements.push({ ...p.row, id: crypto.randomUUID() });
        }
      }
      if (patches.length) f.evenement.rev++;
      if (journal) f.journal.push({ t: new Date().toISOString(), role, m: journal });
      await this.ecrire(f);
      return { conflit: false };
    });
    this.verrou = t.catch(() => undefined);
    return t;
  }
  async parJeton(jeton: string): Promise<Promesse | null> { return (await this.lire()).promesses.find(p => p.jeton === jeton) || null; }
  async signature(id: string): Promise<string | null> { return (await this.lire()).promesses.find(p => p.id === id)?.signature || null; }
}
const PALIERS = [20000000, 10000000, 8000000, 5000000, 4000000, 3000000, 2000000, 1500000, 1200000, 1000000, 800000, 500000, 400000, 300000, 200000, 150000, 120000, 100000, 50000, 40000, 30000, 20000, 10000, 5000, 2000, 1000];
function initial(): Fichier {
  return {
    evenement: { id: '00000000-0000-4000-8000-000000000001', nom: '9e Gala Soutoura', date: '2026-12-19', lieu: 'Noom Hotel, Dakar', prefixe: 'SG26-', objectif: 0, jauge: false, paliers: PALIERS, palier: 0, ecran: 'ouverture', merci_nom: null, merci_jusqua: null, hotesses: ['Hôtesse 1', 'Hôtesse 2', 'Hôtesse 3'], wave: 'https://pay.wave.com/m/M_sn_bREcsfwXdHcI?', om: '#144#6210192425#', seq: 0, rev: 1 },
    promesses: [], journal: []
  };
}
