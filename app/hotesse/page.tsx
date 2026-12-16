'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Fiche, FormEngagement, type DonneesFiche } from '@/components/Engagement';
import { Ic, Pastille, QR, Tiroir, action, api, nouvelId, toast, urlPublique, useClasseCorps, useEtat } from '@/components/outils';
import { dateMax, libMontant } from '@/lib/domaine';
import { ilYa } from '@/lib/format';
import type { LigneVue, VueStaff } from '@/lib/types';

type Filtre = 'asigner' | 'cheques' | 'signees' | 'toutes';
const FILTRES: [Filtre, string][] = [['asigner', 'À faire signer'], ['cheques', 'Chèques à récupérer'], ['signees', 'Signées'], ['toutes', 'Toutes']];
function filtre(l: LigneVue, f: Filtre) {
  if (f === 'asigner') return l.statut === 'comptee';
  if (f === 'cheques') return l.signe && l.reglement?.mode === 'cheque' && (!l.cheque || l.cheque.etat === 'rejete');
  if (f === 'signees') return l.statut !== 'comptee';
  return true;
}

export default function Hotesse() {
  useClasseCorps('v-hotesse');
  const { data: v, horsLigne, erreur, recharger } = useEtat<VueStaff>('/api/etat?vue=hotesse', 3500);
  const [nom, setNom] = useState(''), [f, setF] = useState<Filtre>('asigner'), [q, setQ] = useState('');
  const [ouverte, setOuverte] = useState<string | null>(null), [mode, setMode] = useState<'vue' | 'remplir'>('vue');
  const [tiroir, setTiroir] = useState<null | 'nouvelle' | 'corriger'>(null);
  useEffect(() => { try { setNom(localStorage.getItem('levee-hotesse') || ''); } catch { /* rien */ } }, []);
  const hotesses = v?.evenement.hotesses || [];
  const moi = hotesses.includes(nom) ? nom : hotesses[0] || 'Hôtesse';
  if (!v) return <div className="mob"><div className="chargement">{erreur || 'Chargement…'}</div></div>;
  const L = v.lignes.filter(l => filtre(l, f) && (!q || l.table_num === q)).sort((a, b) => b.cree_a.localeCompare(a.cree_a));
  const p = ouverte ? v.lignes.find(l => l.id === ouverte) : null;

  return (<>
    {horsLigne ? <div className="hors-ligne">Pas de connexion</div> : null}
    <div className="mob">
      <header className="m-tete"><img src="/logo_or.webp" alt="9e Gala Soutoura" /><span className="esp" />
        <label className="sr" htmlFor="h-nom">Hôtesse</label>
        <select id="h-nom" value={moi} onChange={e => { setNom(e.target.value); try { localStorage.setItem('levee-hotesse', e.target.value); } catch { /* rien */ } }}>{hotesses.map(h => <option key={h}>{h}</option>)}</select>
        <button className="icone-btn" type="button" aria-label="Quitter" style={{ borderColor: 'rgba(215,187,148,.4)' }} onClick={async () => { await api('/api/sortie', { role: 'hotesse' }); window.location.href = '/'; }}><Ic n="sortir" /></button>
      </header>
      <div className="m-corps">
        <div className="m-filtres" role="group">{FILTRES.map(([k, t]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{t}<small>{v.lignes.filter(l => filtre(l, k)).length}</small></button>)}</div>
        <label className="m-cherche"><Ic n="cherche" /><span className="sr">Chercher une table</span><input inputMode="numeric" placeholder="Numéro de table" value={q} onChange={e => setQ(e.target.value.trim())} /></label>
        {L.length ? L.map((l, i) => (
          <button key={l.id} className="carte-p" style={{ ['--i' as any]: Math.min(i, 8) }} type="button" onClick={() => { setOuverte(l.id); setMode('vue'); }}>
            <span className="tb"><span>Table</span><b>{l.table_num || '?'}</b></span>
            <span className="inf"><b className="num">{libMontant(l)}</b><span>{l.signe ? l.nom : l.numero + ' · ' + ilYa(l.cree_a)}</span><span style={{ marginTop: 5 }}><Pastille s={l.statut} /></span></span>
            <span className="chev"><Ic n="droite" /></span>
          </button>)) : <div className="vide-m">{f === 'asigner' ? 'Toutes les promesses sont signées.' : 'Aucune promesse dans cette liste.'}</div>}
      </div>
      <button className="btn or grand m-fab" type="button" onClick={() => setTiroir('nouvelle')}><Ic n="plus" />Nouvelle promesse</button>
    </div>
    <div className={'feuille' + (p ? ' ouvert' : '')}>{p ? <Feuille p={p} v={v} moi={moi} mode={mode} setMode={setMode} fermer={() => setOuverte(null)} corriger={() => setTiroir('corriger')} recharger={recharger} /> : null}</div>
    <TiroirHotesse etat={tiroir} p={p || null} moi={moi} fermer={() => setTiroir(null)} ouvrir={id => { setOuverte(id); setMode('vue'); }} recharger={recharger} />
  </>);
}

function versFiche(p: LigneVue, v: VueStaff): DonneesFiche {
  return {
    numero: p.numero, jeton: p.jeton!, type: p.type, montant: p.montant, objet: p.objet, quantite: p.quantite, statut: p.statut, regle: p.regle, reste: p.reste,
    donateur: p.donateur ? { type: p.donateur.type, nom: p.donateur.nom, entreprise: p.donateur.entreprise, tel_affiche: '' } : null, reglement: p.reglement || null,
    cheque: p.cheque && p.cheque.etat !== 'rejete' ? { banque: p.cheque.banque, numero: p.cheque.numero } : null, signe_a: p.signe_a || null, signature: p.signe ? '/api/signature/' + p.id : null,
    evenement: { nom: v.evenement.nom, lieu: v.evenement.lieu }
  };
}

function Feuille({ p, v, moi, mode, setMode, fermer, corriger, recharger }: { p: LigneVue; v: VueStaff; moi: string; mode: 'vue' | 'remplir'; setMode: (m: 'vue' | 'remplir') => void; fermer: () => void; corriger: () => void; recharger: () => void }) {
  const [chq, setChq] = useState({ numero: '', banque: '', montant: String(p.montant) }), [err, setErr] = useState<Record<string, string>>({}), [envoi, setEnvoi] = useState(false);
  const attendCheque = p.signe && p.reglement?.mode === 'cheque' && (!p.cheque || p.cheque.etat === 'rejete');
  const entete = (titre: string, retour: () => void) => <header className="m-tete"><button className="icone-btn" type="button" aria-label="Retour" style={{ borderColor: 'rgba(215,187,148,.4)' }} onClick={retour}><Ic n="gauche" /></button><b style={{ fontSize: 16 }}>{titre}</b><span className="esp" /></header>;
  if (mode === 'remplir' && !p.signe) return (
    <div className="mob">{entete('Remplir pour le donateur', () => setMode('vue'))}<div className="m-corps" style={{ paddingBottom: 40 }}>
      <div className="f-montant" style={{ marginBottom: 14 }}><span>{p.numero} · Table {p.table_num || '?'}</span><b className="num">{libMontant(p)}</b></div>
      <FormEngagement type={p.type} montant={p.montant} evDate={v.evenement.date} maxDate={dateMax(v.evenement)} parHotesse onSigner={async s => {
        const r = await action('hotesseSigner', { id: p.id, hotesse: moi, saisie: s });
        if (r.ok) { toast('Engagement signé'); setMode('vue'); recharger(); return; }
        toast(r.erreur || 'Erreur'); if (r.status === 409) { setMode('vue'); recharger(); }
        return { erreurs: r.erreurs };
      }} />
    </div></div>);
  async function chequeOk(e: FormEvent) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!chq.numero.trim()) x.numero = 'Indiquez le numéro du chèque.'; if (!chq.banque.trim()) x.banque = 'Indiquez la banque.'; if (!(Number(chq.montant) > 0)) x.montant = 'Indiquez le montant.';
    if (Object.keys(x).length) { setErr(x); return; }
    setEnvoi(true); const r = await action('cheque', { id: p.id, hotesse: moi, ...chq, montant: Number(chq.montant) }); setEnvoi(false);
    if (r.ok) { toast('Chèque enregistré'); recharger(); } else if (r.erreurs) setErr(r.erreurs); else toast(r.erreur || 'Erreur');
  }
  const C = (k: string) => 'champ' + (err[k] ? ' err' : '');
  return (
    <div className="mob">{entete('Table ' + (p.table_num || '?') + ' · ' + p.numero, fermer)}<div className="m-corps" style={{ paddingBottom: 40 }}>
      <div className="f-montant"><span>{p.type === 'nature' ? 'Don en nature' : 'Promesse'}</span><b className="num">{libMontant(p)}</b><small>Comptée {ilYa(p.cree_a)}</small></div>
      {!p.signe ? (<>
        <QR className="qr-grand" texte={urlPublique() + '/p/' + p.jeton} />
        <p style={{ textAlign: 'center', fontSize: 15, fontWeight: 600, margin: '0 0 18px' }}>Le donateur flashe ce code avec son téléphone</p>
        <div style={{ display: 'grid', gap: 10 }}>
          <button className="btn pri grand plein" type="button" onClick={() => setMode('remplir')}><Ic n="stylo" />Je remplis pour le donateur</button>
          <button className="btn plein" type="button" onClick={corriger}>Corriger la table ou le montant</button>
        </div>
      </>) : (<>
        {attendCheque ? (<>
          <div className="att-bloc"><Ic n="cheque" /><span>{p.cheque?.etat === 'rejete' ? 'Le chèque précédent a été rejeté. Récupérez un nouveau chèque.' : 'Le donateur règle par chèque. Récupérez-le maintenant.'}</span></div>
          <form noValidate onSubmit={chequeOk}>
            <div className={C('numero')}><label htmlFor="q-num">Numéro du chèque</label><input id="q-num" type="text" inputMode="numeric" value={chq.numero} onChange={e => { setChq({ ...chq, numero: e.target.value }); setErr({}); }} /><span className="msg-err">{err.numero}</span></div>
            <div className={C('banque')}><label htmlFor="q-bq">Banque</label><input id="q-bq" type="text" value={chq.banque} onChange={e => { setChq({ ...chq, banque: e.target.value }); setErr({}); }} /><span className="msg-err">{err.banque}</span></div>
            <div className={C('montant')}><label htmlFor="q-mt">Montant du chèque (FCFA)</label><input id="q-mt" type="number" inputMode="numeric" value={chq.montant} onChange={e => { setChq({ ...chq, montant: e.target.value }); setErr({}); }} /><span className="msg-err">{err.montant}</span></div>
            <button className="btn pri grand plein" type="submit" disabled={envoi}><Ic n="ok" />Chèque récupéré</button>
          </form>
        </>) : <div className="ok-bloc"><Ic n="ok" /><span>Engagement signé par {p.nom}{p.rempli_par === 'hotesse' ? ', rempli par ' + (p.hotesse || 'l\'hôtesse') : ''}.</span></div>}
        <div style={{ marginTop: 16 }}><Fiche f={versFiche(p, v)} donateur={false} lien={urlPublique() + '/f/' + p.jeton} /></div>
      </>)}
    </div></div>);
}

function TiroirHotesse({ etat, p, moi, fermer, ouvrir, recharger }: { etat: null | 'nouvelle' | 'corriger'; p: LigneVue | null; moi: string; fermer: () => void; ouvrir: (id: string) => void; recharger: () => void }) {
  const [f, setF] = useState<Record<string, string>>({}), [err, setErr] = useState<Record<string, string>>({}), [envoi, setEnvoi] = useState(false);
  useEffect(() => { setErr({}); setF(etat === 'corriger' && p ? { table: p.table_num, montant: String(p.montant) } : { type: 'argent' }); }, [etat]); // eslint-disable-line react-hooks/exhaustive-deps
  const champ = (k: string, label: string, type = 'text', aide?: string) => (
    <div className={'champ' + (err[k] ? ' err' : '')}><label htmlFor={'h-' + k}>{label}</label><input id={'h-' + k} type={type} inputMode={type === 'number' || k === 'table' ? 'numeric' : undefined} value={f[k] ?? ''} onChange={e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }); }} />{aide ? <span className="aide">{aide}</span> : null}<span className="msg-err">{err[k]}</span></div>);
  async function envoyer(e: FormEvent) {
    e.preventDefault(); setEnvoi(true);
    let r;
    if (etat === 'corriger' && p) r = await action('corriger', { id: p.id, hotesse: moi, table: f.table, montant: p.type === 'argent' ? Number(f.montant) : undefined });
    else { const id = nouvelId(); r = await action('hotesseNouvelle', { id, hotesse: moi, type: f.type, montant: Number(f.montant), objet: f.objet, quantite: Number(f.quantite), table: f.table }); if (r.ok) { recharger(); fermer(); setTimeout(() => ouvrir(id), 400); setEnvoi(false); return; } }
    setEnvoi(false);
    if (r.ok) { toast('Promesse corrigée'); recharger(); fermer(); } else if (r.erreurs) setErr(r.erreurs); else toast(r.erreur || 'Erreur');
  }
  return (
    <Tiroir ouvert={!!etat} titre={etat === 'corriger' ? 'Corriger ' + (p?.numero || '') : 'Nouvelle promesse'} onFermer={fermer}
      pied={<><button className="btn" type="button" onClick={fermer}>Annuler</button><button className="btn pri" type="submit" form="f-hot" disabled={envoi}>{etat === 'corriger' ? 'Enregistrer' : 'Créer et faire signer'}</button></>}>
      <form id="f-hot" noValidate onSubmit={envoyer}>
        {etat === 'nouvelle' ? <div className="champ"><span className="lbl">Type</span><div className="choix deux">
          <label><input type="radio" name="nvt" checked={f.type !== 'nature'} onChange={() => setF({ ...f, type: 'argent' })} /> En argent</label>
          <label><input type="radio" name="nvt" checked={f.type === 'nature'} onChange={() => setF({ ...f, type: 'nature' })} /> En nature</label></div></div> : null}
        {etat === 'nouvelle' && f.type === 'nature' ? <>{champ('objet', 'Ce qui est donné')}{champ('quantite', 'Quantité', 'number')}</> : null}
        {(etat === 'nouvelle' && f.type !== 'nature') || (etat === 'corriger' && p?.type === 'argent') ? champ('montant', 'Montant (FCFA)', 'number', etat === 'corriger' ? 'À corriger seulement si le donateur confirme un autre montant.' : undefined) : null}
        {champ('table', 'Table')}
      </form>
    </Tiroir>
  );
}
