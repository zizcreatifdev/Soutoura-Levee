'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Scene from '@/components/Scene';
import { Compteur, Ic, Pastille, Tiroir, action, api, nouvelId, toast, useClasseCorps, useEtat } from '@/components/outils';
import { libMontant } from '@/lib/domaine';
import { fcfa, heure, nb } from '@/lib/format';
import type { LigneVue, ModeEcran, VueEcran, VueStaff } from '@/lib/types';

/* File d'attente locale : les comptages faits sans connexion partent dès qu'elle revient */
interface EnAttente { action: 'ajouter' | 'libre' | 'nature'; args: Record<string, any>; cree_a: string }
const CLE_FILE = 'levee-regie-file';
function lireFile(): EnAttente[] { try { return JSON.parse(localStorage.getItem(CLE_FILE) || '[]'); } catch { return []; } }
function ecrireFile(f: EnAttente[]) { try { localStorage.setItem(CLE_FILE, JSON.stringify(f)); } catch { /* plein */ } }

const ECRANS: [ModeEcran, string, string][] = [['ouverture', 'drapeau', 'Ouverture'], ['palier', 'chiffre', 'Paliers'], ['appel', 'megaphone', 'Dernier appel'], ['wave', 'tel', 'Comptes Wave'], ['final', 'trophee', 'Résultat'], ['pause', 'pause', 'Pause']];
const NOMS_ECRAN: Record<ModeEcran, string> = { ouverture: 'Ouverture', palier: 'Paliers', appel: 'Dernier appel', wave: 'Comptes Wave', final: 'Résultat', pause: 'Pause' };

export default function Regie() {
  useClasseCorps('v-regie');
  const { data: v, horsLigne, erreur, recharger } = useEtat<VueStaff>('/api/etat?vue=regie', 2500);
  const [file, setFile] = useState<EnAttente[]>([]);
  const [table, setTable] = useState('');
  const [tiroir, setTiroir] = useState<null | 'libre' | 'nature' | 'reglages' | { suppr: LigneVue }>(null);
  const [palierLocal, setPalierLocal] = useState<number | null>(null);
  const [onglet, setOnglet] = useState<'compter' | 'promesses' | 'ecran'>('compter');
  const tabRef = useRef<HTMLInputElement>(null), envoiEnCours = useRef(false), clavierOuvert = useRef(false);
  const bandeau = useRef<HTMLDivElement>(null), sens = useRef<'g' | 'd' | ''>('');
  const [bulles, setBulles] = useState<number[]>([]);

  /* Sur ordinateur, le curseur reste dans le champ table. Sur téléphone, on ne rouvre le clavier que s'il était déjà ouvert. */
  const refocus = useCallback((force = false) => {
    const fin = typeof window !== 'undefined' && window.matchMedia('(pointer:fine)').matches;
    if (fin || force) tabRef.current?.focus();
  }, []);
  useEffect(() => { refocus(); }, [refocus]);

  /* Le clavier du téléphone ne doit jamais cacher la barre de saisie */
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const maj = () => document.documentElement.style.setProperty('--clavier', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
    vv.addEventListener('resize', maj); vv.addEventListener('scroll', maj); maj();
    return () => { vv.removeEventListener('resize', maj); vv.removeEventListener('scroll', maj); };
  }, []);

  /* ---------- envoi de la file ---------- */
  const vider = useCallback(async () => {
    if (envoiEnCours.current) return; envoiEnCours.current = true;
    let f = lireFile();
    while (f.length) {
      const x = f[0], r = await action(x.action, x.args);
      if (r.reseau || r.status >= 500) break;
      if (!r.ok) toast('Non enregistrée : ' + (r.erreur || 'erreur'));
      f = lireFile().slice(1); ecrireFile(f); setFile(f);
    }
    envoiEnCours.current = false; setFile(lireFile()); recharger();
  }, [recharger]);
  useEffect(() => { setFile(lireFile()); vider(); const t = setInterval(vider, 4000); return () => clearInterval(t); }, [vider]);
  function enfiler(a: EnAttente['action'], args: Record<string, any>) {
    const f = [...lireFile(), { action: a, args, cree_a: new Date().toISOString() }]; ecrireFile(f); setFile(f); vider();
  }

  const e = v?.evenement;
  const palierIdx = palierLocal ?? e?.palier ?? 0;
  useEffect(() => { setPalierLocal(null); }, [e?.palier]);
  const montant = e ? e.paliers[palierIdx] : 0;

  /* Le palier courant reste toujours visible au centre du bandeau */
  useEffect(() => {
    const b = bandeau.current, c = b?.querySelector<HTMLElement>('.cour'); if (!b || !c) return;
    b.scrollTo({ left: c.offsetLeft - (b.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
  }, [palierIdx, onglet, !!e]);

  function ajouter() {
    if (!e) return;
    const id = nouvelId(), t = table.trim();
    enfiler('ajouter', { id, montant, table: t });
    toast('Promesse : ' + fcfa(montant) + (t ? ', table ' + t : ''));
    const b = Date.now(); setBulles(x => [...x.slice(-4), b]); setTimeout(() => setBulles(x => x.filter(y => y !== b)), 900);
    try { navigator.vibrate?.(14); } catch { /* sans vibreur */ }
    setTable(''); refocus(clavierOuvert.current);
  }
  async function allerPalier(i: number) {
    if (!e || i < 0 || i >= e.paliers.length) return;
    sens.current = i > palierIdx ? 'd' : 'g';
    setPalierLocal(i);
    const r = await action('palier', { index: i });
    if (!r.ok) { setPalierLocal(null); toast(r.reseau ? 'Pas de connexion : palier non changé' : r.erreur || 'Erreur'); }
    recharger();
  }
  async function ecran(mode: ModeEcran) {
    const r = await action('ecran', { mode }); if (!r.ok) toast(r.reseau ? 'Pas de connexion' : r.erreur || 'Erreur'); recharger();
  }
  async function annulerDerniere() {
    const f = lireFile();
    if (f.length) { f.pop(); ecrireFile(f); setFile(f); toast('Promesse en attente retirée'); return; }
    const r = await action('annulerDerniere');
    toast(r.ok ? 'Promesse ' + r.data?.resultat + ' annulée' : r.reseau ? 'Pas de connexion' : r.erreur || 'Erreur'); recharger();
  }
  async function merci(l: LigneVue) { const r = await action('merci', { id: l.id }); if (!r.ok) toast(r.erreur || 'Erreur'); else toast('Merci affiché à l\'écran'); recharger(); }

  /* ---------- clavier ---------- */
  const refs = useRef({ allerPalier, ecran, annulerDerniere, palierIdx, e, tiroir });
  refs.current = { allerPalier, ecran, annulerDerniere, palierIdx, e, tiroir };
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const R = refs.current; if (!R.e || R.tiroir) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.id !== 'r-tab') return;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { ev.preventDefault(); R.allerPalier(R.palierIdx + 1); }
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { ev.preventDefault(); R.allerPalier(R.palierIdx - 1); }
      else if ((ev.key === 'z' || ev.key === 'Z') && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); R.annulerDerniere(); }
      else if ((ev.key === 'p' || ev.key === 'P') && a?.id !== 'r-tab') R.ecran(R.e.ecran === 'pause' ? 'palier' : 'pause');
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const vueEcran: VueEcran | null = useMemo(() => {
    if (!v) return null;
    const ev = v.evenement, reste = ev.merci_jusqua ? new Date(ev.merci_jusqua).getTime() - Date.now() : 0;
    return { rev: v.rev, evenement: { nom: ev.nom, paliers: ev.paliers, palier: palierIdx, ecran: ev.ecran, objectif: ev.objectif, jauge: ev.jauge, wave: ev.wave, om: ev.om, merci: reste > 0 ? ev.merci_nom : null, merci_reste: reste }, totaux: v.totaux,
      nature_recent: (() => { const n = v.lignes.filter(l => l.type === 'nature' && !l.annulee).sort((x, y) => y.cree_a.localeCompare(x.cree_a))[0]; return n && Date.now() - new Date(n.cree_a).getTime() < 12000 ? { id: n.id, objet: n.objet.trim().toLowerCase(), quantite: n.quantite } : null; })() };
  }, [v, palierIdx]);

  if (!v || !e || !vueEcran) return <div className="chargement">{erreur || 'Chargement de la régie…'}</div>;
  const t = v.totaux, lignes = [...v.lignes].reverse();
  const nAuPalier = t.parPalier[String(montant)] || 0;
  const listePaliers = e.paliers.map((m, i) => { const n = t.parPalier[String(m)] || 0; return <button key={m} type="button" className={'num' + (i === palierIdx ? ' cour' : n ? ' fait' : '')} aria-current={i === palierIdx ? 'true' : undefined} onClick={() => allerPalier(i)}><span>{nb(m)}</span>{n ? <small key={n} className="pop">{n}</small> : null}</button>; });
  const ouvrirEcran = () => { const w = window.open('/ecran', 'soutoura-ecran', 'width=1280,height=720'); if (!w) toast('Autorisez les fenêtres pop-up pour ce site'); };
  const recents = new Set(v.lignes.filter(l => Date.now() - new Date(l.cree_a).getTime() < 2500).map(l => l.id));

  return (<>
    {horsLigne ? <div className="hors-ligne">Pas de connexion : les promesses sont gardées et partiront au retour du réseau</div> : null}
    <header className="r-barre">
      <img src="/logo_or.webp" alt="9e Gala Soutoura" />
      <div className="r-titre"><h1>Régie<span className="h1-suite"> · Levée de fonds</span></h1><span className="r-etat-m">À l&apos;écran : <b>{NOMS_ECRAN[e.ecran]}</b></span></div>
      <span className="esp" />
      <span className="r-etat">À l&apos;écran : <b>{NOMS_ECRAN[e.ecran]}</b></span>
      <button className="btn petit r-ouvrir" type="button" aria-label="Ouvrir l'écran projeté" onClick={ouvrirEcran}><Ic n="ouvre" /><span className="lbl-btn">Ouvrir l&apos;écran projeté</span></button>
      <button className="btn petit" type="button" aria-label="Réglages" onClick={() => setTiroir('reglages')}><Ic n="reglages" /><span className="lbl-btn">Réglages</span></button>
      <button className="btn petit" type="button" aria-label="Quitter" onClick={async () => { await api('/api/sortie', { role: 'regie' }); window.location.href = '/'; }}><Ic n="sortir" /></button>
      <nav className="r-onglets" aria-label="Sections de la régie" data-o={onglet}>
        <button type="button" aria-pressed={onglet === 'compter'} onClick={() => setOnglet('compter')}><Ic n="plus" />Compter</button>
        <button type="button" aria-pressed={onglet === 'promesses'} onClick={() => setOnglet('promesses')}><Ic n="liste" />Promesses<small key={t.n + file.length} className="pop">{t.n + file.length}</small></button>
        <button type="button" aria-pressed={onglet === 'ecran'} onClick={() => setOnglet('ecran')}><Ic n="ecran" />Écran</button>
      </nav>
    </header>
    <div className="r-grille" data-onglet={onglet}>
      <div className="r-col"><div className="r-carte r-z-paliers" style={{ padding: 12 }}><h2 style={{ padding: '4px 6px 0' }}>Paliers</h2>
        <div className="paliers">{listePaliers}</div>
      </div></div>
      <div className="r-col">
        <div className="r-carte r-z-compter">
          <div className="r-meta"><span>Palier {palierIdx + 1} sur {e.paliers.length}</span><span>{nAuPalier ? nAuPalier + (nAuPalier > 1 ? ' promesses' : ' promesse') + ' ici' : 'Aucune promesse ici'}</span></div>
          <div className="r-palier"><button className="icone-btn" type="button" disabled={palierIdx <= 0} onClick={() => allerPalier(palierIdx - 1)} aria-label="Palier précédent"><Ic n="gauche" /><span className="voisin num">{palierIdx > 0 ? nb(e.paliers[palierIdx - 1]) : 'Début'}</span></button>
            <div className="mt"><b key={palierIdx} className={'num glisse' + (sens.current ? '-' + sens.current : '') + (nb(montant).length > 10 ? ' long' : '')}>{nb(montant)}</b><span>FCFA</span></div>
            <button className="icone-btn" type="button" disabled={palierIdx >= e.paliers.length - 1} onClick={() => allerPalier(palierIdx + 1)} aria-label="Palier suivant"><span className="voisin num">{palierIdx < e.paliers.length - 1 ? nb(e.paliers[palierIdx + 1]) : 'Fin'}</span><Ic n="droite" /></button></div>
          <div className="paliers-m" ref={bandeau}>{listePaliers}</div>
          <div className="r-saisie">
            <div className="r-table"><label htmlFor="r-tab">Table</label><input id="r-tab" ref={tabRef} inputMode="numeric" autoComplete="off" maxLength={4} placeholder="?" value={table}
              onFocus={() => { clavierOuvert.current = true; }} onBlur={() => { setTimeout(() => { clavierOuvert.current = document.activeElement === tabRef.current; }, 0); }}
              onChange={ev => setTable(ev.target.value.replace(/[^\dA-Za-z]/g, ''))} onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ajouter(); } }} /></div>
            <button className="r-plus" type="button" onPointerDown={() => { clavierOuvert.current = document.activeElement === tabRef.current; }} onClick={ajouter}><Ic n="plus" />1 promesse <kbd>Entrée</kbd>{bulles.map(b => <span key={b} className="bulle" aria-hidden="true">+1</span>)}</button>
          </div>
          <div className="r-actions">
            <button className="btn" type="button" onClick={() => setTiroir('libre')}><Ic n="montant" />Montant libre</button>
            <button className="btn" type="button" onClick={() => setTiroir('nature')}><Ic n="cadeau" />Don en nature</button>
            <button className="btn" type="button" onClick={annulerDerniere}><Ic n="annuler" />Annuler la dernière</button>
            {file.length ? <span className="file-att" style={{ alignSelf: 'center' }}>{file.length} en attente d&apos;envoi</span> : null}
          </div>
          <button type="button" className="r-resume" onClick={() => setOnglet('promesses')}>
            <span><b className="num"><Compteur v={t.promis} /></b>FCFA annoncés</span>
            <span><b className="num"><Compteur v={t.n} /></b>{t.n > 1 ? 'promesses' : 'promesse'}</span>
            <span className={t.aSigner ? 'alerte' : ''}><b className="num"><Compteur v={t.aSigner} /></b>à signer</span>
          </button>
        </div>
        <div className="r-carte r-z-promesses"><h2>Promesses de la soirée</h2><div style={{ overflow: 'auto' }}><table className="r-journal">
          <thead><tr><th>N°</th><th>Heure</th><th>Table</th><th style={{ textAlign: 'right' }}>Promesse</th><th>Statut</th><th /></tr></thead>
          <tbody>
            {file.slice().reverse().map(f => <tr key={f.args.id}><td>…</td><td className="num">{heure(f.cree_a)}</td><td className="num c-tab">{f.args.table || '?'}</td><td className="mt num">{f.action === 'nature' ? nb(f.args.quantite) + ' ' + String(f.args.objet).toLowerCase() : fcfa(f.args.montant)}</td><td><span className="statut s-neu">En attente d&apos;envoi</span></td><td /></tr>)}
            {lignes.length || file.length ? lignes.map(l => (
              <tr key={l.id} className={recents.has(l.id) ? 'neuf' : ''}>
                <td className="num">{l.numero}</td><td className="num">{heure(l.cree_a)}</td><td className="num c-tab">{l.table_num || '?'}</td>
                <td className="mt num">{libMontant(l)}{l.signe && l.nom ? <span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--texte-2)' }}>{l.nom}</span> : null}</td>
                <td><Pastille s={l.statut} /></td>
                <td className="act">{l.annoncer_nom && l.signe ? <button className="btn petit" type="button" onClick={() => merci(l)} title={'Afficher « Merci à ' + l.nom + ' »'}><Ic n="merci" />Merci</button> : null} {!l.signe ? <button className="btn petit dang" type="button" aria-label={'Supprimer ' + l.numero} onClick={() => setTiroir({ suppr: l })}><Ic n="poubelle" /></button> : null}</td>
              </tr>)) : <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--texte-2)', padding: 22 }}>Aucune promesse pour l&apos;instant.</td></tr>}
          </tbody></table></div></div>
      </div>
      <div className="r-col">
        <div className="r-carte r-z-ecran"><h2>Écran projeté</h2><div className="apercu"><Scene v={vueEcran} apercu /></div>
          <div className="r-cmd">{ECRANS.map(([m, ic, l]) => <button key={m} type="button" className={e.ecran === m ? 'actif' : ''} onClick={() => ecran(m)}><Ic n={ic} />{l}</button>)}</div>
          <button className="btn plein r-ouvrir-m" type="button" onClick={ouvrirEcran}><Ic n="ouvre" />Ouvrir l&apos;écran projeté sur cet appareil</button></div>
        <div className="r-carte r-z-ecran"><h2>En direct</h2><div className="r-totaux">
          <div className="large"><b className="num"><Compteur v={t.promis} f={fcfa} /></b><span>annoncés en argent</span></div>
          <div><b className="num"><Compteur v={t.n} /></b><span>promesses</span></div><div><b className="num"><Compteur v={t.signees} /> / {t.n}</b><span>signées</span></div>
          <div className={t.aSigner ? 'alerte' : ''}><b className="num"><Compteur v={t.aSigner} /></b><span>à faire signer</span></div><div><b className="num"><Compteur v={t.cheques} /></b><span>chèques remis</span></div>
        </div><ul className="r-nature">{v.lignes.filter(l => l.type === 'nature').map(l => <li key={l.id}><span>{l.objet}{l.table_num ? ', table ' + l.table_num : ''}</span><b className="num">{nb(l.quantite)}</b></li>)}</ul></div>
      </div>
    </div>
    <TiroirRegie etat={tiroir} v={v} fermer={() => { setTiroir(null); setTimeout(() => refocus(), 50); }} enfiler={enfiler} recharger={recharger} />
  </>);
}

function TiroirRegie({ etat, v, fermer, enfiler, recharger }: { etat: null | 'libre' | 'nature' | 'reglages' | { suppr: LigneVue }; v: VueStaff; fermer: () => void; enfiler: (a: EnAttente['action'], args: Record<string, any>) => void; recharger: () => void }) {
  const [f, setF] = useState<Record<string, any>>({}), [err, setErr] = useState<Record<string, string>>({}), [envoi, setEnvoi] = useState(false);
  const e = v.evenement;
  useEffect(() => {
    setErr({});
    if (etat === 'reglages') setF({ objectif: e.objectif || '', jauge: e.jauge, paliers: e.paliers.map(nb).join('\n'), hotesses: e.hotesses.join(', '), wave: e.wave, om: e.om });
    else setF({});
  }, [etat]); // eslint-disable-line react-hooks/exhaustive-deps
  const champ = (k: string, label: string, extra: Record<string, any> = {}, aide?: string) => (
    <div className={'champ' + (err[k] ? ' err' : '')}><label htmlFor={'g-' + k}>{label}</label>
      {extra.as === 'textarea' ? <textarea id={'g-' + k} rows={8} value={f[k] ?? ''} onChange={x => { setF({ ...f, [k]: x.target.value }); setErr({ ...err, [k]: '' }); }} />
        : <input id={'g-' + k} type={extra.type || 'text'} inputMode={extra.inputMode} value={f[k] ?? ''} onChange={x => { setF({ ...f, [k]: x.target.value }); setErr({ ...err, [k]: '' }); }} />}
      {aide ? <span className="aide">{aide}</span> : null}<span className="msg-err">{err[k]}</span></div>);

  async function envoyer(ev: FormEvent) {
    ev.preventDefault();
    if (etat === 'libre') {
      const m = Math.round(Number(f.montant)); if (!(m >= 500)) { setErr({ montant: 'Indiquez un montant d\'au moins 500 FCFA.' }); return; }
      enfiler('libre', { id: nouvelId(), montant: m, table: String(f.table || '').trim() }); toast('Promesse libre : ' + fcfa(m)); fermer();
    } else if (etat === 'nature') {
      const o = String(f.objet || '').trim(), q = Math.round(Number(f.quantite)), x: Record<string, string> = {};
      if (!o) x.objet = 'Indiquez ce qui est donné.'; if (!(q >= 1)) x.quantite = 'Indiquez une quantité.';
      if (Object.keys(x).length) { setErr(x); return; }
      enfiler('nature', { id: nouvelId(), objet: o, quantite: q, valeur: Math.round(Number(f.valeur)) || 0, table: String(f.table || '').trim() }); toast('Don en nature : ' + nb(q) + ' ' + o.toLowerCase()); fermer();
    } else if (etat === 'reglages') {
      setEnvoi(true);
      const r = await action('reglages', { objectif: Math.round(Number(f.objectif)) || 0, jauge: !!f.jauge, paliers: String(f.paliers).split('\n').map(l => l.replace(/\D/g, '')).filter(Boolean).map(Number), hotesses: String(f.hotesses).split(','), wave: f.wave, om: f.om });
      setEnvoi(false);
      if (r.ok) { toast('Réglages enregistrés'); recharger(); fermer(); } else if (r.erreurs) setErr(r.erreurs); else toast(r.erreur || 'Erreur');
    }
  }
  async function supprimer(l: LigneVue) {
    setEnvoi(true); const r = await action('supprimer', { id: l.id }); setEnvoi(false);
    toast(r.ok ? 'Promesse supprimée' : r.erreur || 'Erreur'); recharger(); fermer();
  }
  const ouvert = !!etat;
  const titre = etat === 'libre' ? 'Montant libre' : etat === 'nature' ? 'Don en nature' : etat === 'reglages' ? 'Réglages de la soirée' : etat && typeof etat === 'object' ? 'Supprimer la promesse ' + etat.suppr.numero + ' ?' : '';
  const pied = etat && typeof etat === 'object'
    ? <><button className="btn" type="button" onClick={fermer}>Annuler</button><button className="btn dang" type="button" disabled={envoi} onClick={() => supprimer(etat.suppr)}>Supprimer</button></>
    : <><button className="btn" type="button" onClick={fermer}>Annuler</button><button className="btn pri" type="submit" form="f-regie" disabled={envoi}>{etat === 'reglages' ? 'Enregistrer' : etat === 'nature' ? 'Ajouter le don' : 'Ajouter la promesse'}</button></>;
  return (
    <Tiroir ouvert={ouvert} titre={titre} onFermer={fermer} pied={pied}>
      {etat && typeof etat === 'object' ? <p style={{ margin: 0, fontSize: 15 }}>Promesse de {libMontant(etat.suppr)}{etat.suppr.table_num ? ', table ' + etat.suppr.table_num : ''}. Elle sera retirée du total affiché.</p> : (
        <form id="f-regie" noValidate onSubmit={envoyer}>
          {etat === 'libre' ? <>{champ('montant', 'Montant (FCFA)', { type: 'number', inputMode: 'numeric' })}{champ('table', 'Table', { inputMode: 'numeric' })}</> : null}
          {etat === 'nature' ? <>{champ('objet', 'Ce qui est donné')}<div className="deux-col">{champ('quantite', 'Quantité', { type: 'number', inputMode: 'numeric' })}{champ('table', 'Table', { inputMode: 'numeric' })}</div>{champ('valeur', 'Valeur estimée en FCFA (facultatif)', { type: 'number', inputMode: 'numeric' }, 'N\'est jamais ajoutée au total en argent affiché.')}</> : null}
          {etat === 'reglages' ? <>
            {champ('objectif', 'Objectif de la soirée (FCFA)', { type: 'number', inputMode: 'numeric' })}
            <div className="champ"><label className="coche"><input type="checkbox" checked={!!f.jauge} onChange={x => setF({ ...f, jauge: x.target.checked })} /> Afficher la jauge vers l&apos;objectif sur l&apos;écran projeté</label></div>
            {champ('paliers', 'Paliers, un par ligne, du plus grand au plus petit', { as: 'textarea' })}
            {champ('hotesses', 'Hôtesses, séparées par des virgules')}
            {champ('wave', 'Lien de paiement Wave')}
            {champ('om', 'Code Orange Money')}
          </> : null}
        </form>)}
    </Tiroir>
  );
}
