'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { echeances, LIB, MODES, SEUIL_ECHEANCES, validerEngagement, type SaisieEngagement } from '@/lib/domaine';
import { dateHeure, dateLongue, fcfa, jourDakar, nb } from '@/lib/format';
import type { Reglement, Statut } from '@/lib/types';
import { Ic, Pastille, copier } from './outils';

/* =====================================================================
   Signature au doigt
   ===================================================================== */
function useSignature() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [vide, setVide] = useState(true);
  useEffect(() => {
    const b = box.current!, c = cv.current!;
    let ctx: CanvasRenderingContext2D, dessine = false, der: [number, number] | null = null;
    const taille = () => { const r = b.getBoundingClientRect(), k = window.devicePixelRatio || 1; c.width = r.width * k; c.height = r.height * k; ctx = c.getContext('2d')!; ctx.scale(k, k); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#053C3F'; ctx.fillStyle = '#053C3F'; setVide(true); };
    taille();
    const pos = (e: PointerEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const bas = (e: PointerEvent) => { e.preventDefault(); c.setPointerCapture(e.pointerId); dessine = true; der = pos(e); ctx.beginPath(); ctx.arc(der[0], der[1], 1.2, 0, 7); ctx.fill(); };
    const bouge = (e: PointerEvent) => { if (!dessine || !der) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(der[0], der[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); der = p; setVide(false); };
    const haut = () => { dessine = false; };
    c.addEventListener('pointerdown', bas); c.addEventListener('pointermove', bouge);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => c.addEventListener(t, haut));
    return () => { c.removeEventListener('pointerdown', bas); c.removeEventListener('pointermove', bouge); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => c.removeEventListener(t, haut)); };
  }, []);
  return {
    box, cv, vide,
    effacer: () => { const c = cv.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setVide(true); },
    image: () => { const c = cv.current!, o = document.createElement('canvas'); o.width = 600; o.height = Math.round(600 * c.height / c.width); o.getContext('2d')!.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/png'); }
  };
}

/* =====================================================================
   Formulaire d'engagement (donateur ou hôtesse)
   ===================================================================== */
export function FormEngagement({ type, montant, evDate, maxDate, parHotesse, onSigner, onSaisie }: {
  type: 'argent' | 'nature'; montant: number; evDate: string; maxDate: string; parHotesse: boolean;
  onSigner: (s: SaisieEngagement) => Promise<{ erreurs?: Record<string, string>; erreur?: string } | void>; onSaisie?: () => void;
}) {
  const [s, setS] = useState<SaisieEngagement>({ dtype: 'particulier', entreprise: '', nom: '', tel: '', email: '', mode: '', date: '', fois: 1, livraison: '', annoncer: false, signature: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState(false);
  const sig = useSignature(), form = useRef<HTMLFormElement>(null);
  const min = jourDakar(), gros = type === 'argent' && montant > SEUIL_ECHEANCES;
  const maj = (k: keyof SaisieEngagement, v: unknown) => { setS(x => ({ ...x, [k]: v })); setErr(e => { const n = { ...e }; delete n[k]; return n; }); onSaisie?.(); };
  const ech = type === 'argent' ? echeances(montant, s.mode === 'date' || s.mode === 'virement' ? { mode: 'date', date: s.date, fois: s.fois } as Reglement : null) : null;
  useEffect(() => { if (!sig.vide) setErr(e => { const n = { ...e }; delete n.signature; return n; }); }, [sig.vide]);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const saisie = { ...s, signature: sig.vide ? '' : sig.image() };
    const v = validerEngagement(saisie, { type, montant }, { date: evDate });
    if (Object.keys(v.erreurs).length) { setErr(v.erreurs); defiler(); return; }
    setEnvoi(true);
    const r = await onSigner(saisie);
    setEnvoi(false);
    if (r && r.erreurs) { setErr(r.erreurs); defiler(); }
  }
  function defiler() { setTimeout(() => form.current?.querySelector('.champ.err')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30); }
  const C = (k: string) => 'champ' + (err[k] ? ' err' : '');
  const Msg = ({ k }: { k: string }) => <span className="msg-err">{err[k]}</span>;

  return (
    <form ref={form} noValidate onSubmit={envoyer} onPointerDown={() => onSaisie?.()}>
      <div className={C('dtype')}><span className="lbl">{parHotesse ? 'Le donateur donne' : 'Je donne'}</span>
        <div className="choix deux">
          <label><input type="radio" name="dtype" checked={s.dtype === 'particulier'} onChange={() => maj('dtype', 'particulier')} /> À titre personnel</label>
          <label><input type="radio" name="dtype" checked={s.dtype === 'entreprise'} onChange={() => maj('dtype', 'entreprise')} /> Pour une entreprise</label>
        </div></div>
      {s.dtype === 'entreprise' ? <div className={C('entreprise')}><label htmlFor="d-ent">Nom de l&apos;entreprise ou de la structure</label><input type="text" id="d-ent" autoComplete="organization" value={s.entreprise} onChange={e => maj('entreprise', e.target.value)} /><Msg k="entreprise" /></div> : null}
      <div className={C('nom')}><label htmlFor="d-nom">{parHotesse ? 'Prénom et nom du donateur' : 'Votre prénom et nom'}</label><input type="text" id="d-nom" autoComplete="name" value={s.nom} onChange={e => maj('nom', e.target.value)} /><Msg k="nom" /></div>
      <div className={C('tel')}><label htmlFor="d-tel">Numéro WhatsApp</label><input type="tel" id="d-tel" inputMode="tel" autoComplete="tel" placeholder="77 123 45 67" value={s.tel} onChange={e => maj('tel', e.target.value)} /><span className="aide">Sert uniquement au suivi de ce don par la Fondation.</span><Msg k="tel" /></div>
      <div className={C('email')}><label htmlFor="d-mail">E-mail <span style={{ fontWeight: 400, color: 'var(--texte-3)' }}>(facultatif)</span></label><input type="email" id="d-mail" autoComplete="email" value={s.email} onChange={e => maj('email', e.target.value)} /><Msg k="email" /></div>
      {type === 'nature' ? (
        <div className={C('livraison')}><label htmlFor="d-liv">Date de livraison prévue</label><input type="date" id="d-liv" min={min} max={maxDate} value={s.livraison} onChange={e => maj('livraison', e.target.value)} /><Msg k="livraison" /></div>
      ) : (<>
        <div className={C('mode')}><span className="lbl">Règlement</span><div className="choix">
          {(['cheque', 'wave', 'om', 'virement', 'date'] as const).map(k => <label key={k}><input type="radio" name="dmode" checked={s.mode === k} onChange={() => maj('mode', k)} /> {MODES[k]}</label>)}
        </div><Msg k="mode" /></div>
        {s.mode === 'date' || s.mode === 'virement' ? (<>
          <div className={C('date')}><label htmlFor="d-date">{parHotesse ? 'Date de règlement' : 'Je règle au plus tard le'}</label><input type="date" id="d-date" min={min} max={maxDate} value={s.date} onChange={e => maj('date', e.target.value)} /><Msg k="date" /></div>
          {gros ? <div className={C('fois')}><span className="lbl">En combien de fois</span><div className="choix" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
            {[1, 2, 3].map(f => <label key={f}><input type="radio" name="dfois" checked={s.fois === f} onChange={() => maj('fois', f)} /> {f} fois</label>)}
          </div>{ech ? <span className="aide">{ech.map(x => fcfa(x.montant) + ' le ' + dateLongue(x.date)).join(' · ')}</span> : null}<Msg k="fois" /></div> : null}
        </>) : null}
      </>)}
      <div className="champ"><label className="coche"><input type="checkbox" checked={s.annoncer} onChange={e => maj('annoncer', e.target.checked)} /> {parHotesse ? 'Le donateur accepte que son nom soit cité pour le remercier pendant la soirée' : 'J\'accepte que mon nom soit cité pour me remercier pendant la soirée'}</label></div>
      <div className={C('signature')}><span className="lbl">Signature{parHotesse ? ' du donateur' : ''}</span>
        <div className="sig" ref={sig.box}><canvas ref={sig.cv} aria-label="Zone de signature" /><div className="ligne-sig" /><span className="ph" hidden={!sig.vide}>Signez ici avec le doigt</span></div>
        <div className="sig-out"><button className="btn petit" type="button" onClick={sig.effacer}>Effacer</button></div><Msg k="signature" /></div>
      <button className="btn pri grand plein" type="submit" disabled={envoi}><Ic n="stylo" />{envoi ? 'Envoi…' : parHotesse ? 'Valider l\'engagement signé' : 'Signer mon engagement'}</button>
      <p className="d-legal">En signant, {parHotesse ? 'le donateur s\'engage' : 'je m\'engage'} moralement à verser ce don à la Fondation Soutoura. Le nom et le numéro servent uniquement au suivi de ce don par la Fondation et ne sont jamais partagés.</p>
    </form>
  );
}

/* =====================================================================
   Fiche d'engagement
   ===================================================================== */
export interface DonneesFiche {
  numero: string; jeton: string; type: 'argent' | 'nature'; montant: number; objet: string; quantite: number; statut: Statut; regle: number; reste: number;
  donateur: { type: string; nom: string; entreprise: string; tel_affiche: string } | null; reglement: Reglement | null; cheque: { banque: string; numero: string } | null;
  signe_a: string | null; signature: string | null; evenement: { nom: string; lieu: string; wave?: string; om?: string };
}
export function libMontantF(f: { type: string; montant: number; quantite: number; objet: string }) { return f.type === 'nature' ? nb(f.quantite) + ' ' + f.objet.toLowerCase() : fcfa(f.montant); }
export function lignesFiche(f: DonneesFiche): [string, string][] {
  const r = f.reglement, L: [string, string][] = [];
  if (f.donateur) {
    if (f.donateur.type === 'entreprise') { L.push(['Entreprise', f.donateur.entreprise]); L.push(['Représentée par', f.donateur.nom]); } else L.push(['Donateur', f.donateur.nom]);
    if (f.donateur.tel_affiche) L.push(['Téléphone', f.donateur.tel_affiche]);
  }
  if (f.type === 'nature') { L.push(['Don en nature', nb(f.quantite) + ' ' + f.objet.toLowerCase()]); if (r?.date) L.push(['Livraison prévue', dateLongue(r.date)]); }
  else {
    if (r) L.push(['Règlement', MODES[r.mode]]);
    if (r?.date) L.push([r.fois && r.fois > 1 ? 'Première échéance' : 'À régler au plus tard le', dateLongue(r.date)]);
    if (f.cheque) L.push(['Chèque', f.cheque.numero ? 'N° ' + f.cheque.numero + (f.cheque.banque ? ', ' + f.cheque.banque : '') : 'Reçu par la Fondation']);
    L.push(['Déjà réglé', fcfa(f.regle)]); L.push(['Reste à régler', fcfa(f.reste)]);
  }
  if (f.signe_a) L.push(['Signé le', dateHeure(f.signe_a)]);
  L.push(['Événement', f.evenement.nom + ', ' + f.evenement.lieu]);
  return L;
}
export function Fiche({ f, donateur, lien }: { f: DonneesFiche; donateur: boolean; lien: string }) {
  const ech = f.type === 'argent' ? echeances(f.montant, f.reglement) : null;
  const [dl, setDl] = useState(false);
  const payer = donateur && f.type === 'argent' && f.reste > 0 && f.statut !== 'cheque' && f.reglement?.mode !== 'cheque' && f.statut !== 'annulee';
  const aPayer = ech ? Math.min(ech[0].montant, f.reste) : f.reste;
  async function telecharger() {
    setDl(true);
    try {
      const { fichePng } = await import('@/lib/fichePng');
      const blob = await fichePng(f, lien);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Engagement-' + f.numero + '.png'; document.body.appendChild(a); a.click(); a.remove();
    } finally { setDl(false); }
  }
  return (<>
    <div className="d-carte">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: 13, fontWeight: 700, color: 'var(--texte-3)', letterSpacing: '.06em' }}>N° {f.numero}</span><Pastille s={f.statut} /></div>
      <div className="f-montant" style={{ marginTop: 10 }}><span>{f.type === 'nature' ? 'Don en nature' : 'Montant de l\'engagement'}</span><b className="num">{libMontantF(f)}</b></div>
      {f.statut === 'cheque' ? <div className="att-bloc" style={{ marginTop: 12 }}><Ic n="cheque" /><span>Chèque reçu par la Fondation, merci pour votre don. Il passera en « Réglé » dès son encaissement par la banque.</span></div> : null}
      <table className="lignes" style={{ marginTop: 12 }}><tbody>{lignesFiche(f).map((l, i) => <tr key={i}><td>{l[0]}</td><td>{l[1]}</td></tr>)}</tbody></table>
      {ech ? <><p className="section-t">Échéancier</p><ul className="echeancier">{ech.map(x => <li key={x.date}><span>{dateLongue(x.date)}</span><b>{fcfa(x.montant)}</b></li>)}</ul></> : null}
      {f.signature ? <><p className="section-t">Signature</p><div className="fiche-sig"><img src={f.signature} alt="Signature du donateur" /></div></> : null}
    </div>
    {payer ? (
      <div className="d-carte"><h2 style={{ margin: '0 0 4px', fontSize: 17 }}>Régler maintenant</h2><div className="payer">
        {f.evenement.wave ? <a className="btn pri grand plein" href={f.evenement.wave} target="_blank" rel="noopener noreferrer">Payer {fcfa(aPayer)}{ech ? ' (1re échéance)' : ''} avec Wave</a> : null}
        {f.evenement.om ? <div><p style={{ margin: '6px 0', fontSize: 13.5, fontWeight: 600 }}>Orange Money : composez</p><div className="om-code">{f.evenement.om}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><a className="btn plein" href={'tel:' + encodeURIComponent(f.evenement.om)}>Composer le code</a><button className="btn plein" type="button" onClick={() => copier(f.evenement.om!, 'Code copié')}><Ic n="copie" />Copier</button></div></div> : null}
        <p className="d-legal" style={{ marginTop: 4 }}>Indiquez le numéro {f.numero} en référence. Le statut passe à « Réglée » dès que la Fondation confirme la réception.</p>
      </div></div>
    ) : null}
    {donateur ? (
      <div className="d-carte"><div style={{ display: 'grid', gap: 10 }}>
        <a className="btn or grand plein" href={'https://wa.me/?text=' + encodeURIComponent('Mon engagement de don au ' + f.evenement.nom + ' : N° ' + f.numero + ', ' + libMontantF(f) + '. Ma fiche : ' + lien)} target="_blank" rel="noopener noreferrer"><Ic n="wa" />Envoyer ma fiche sur WhatsApp</a>
        <button className="btn grand plein" type="button" onClick={telecharger} disabled={dl}><Ic n="dl" />{dl ? 'Préparation…' : 'Télécharger ma fiche'}</button>
      </div><p className="d-legal" style={{ textAlign: 'center' }}>Merci. Chaque don devient un soin.</p></div>
    ) : null}
  </>);
}
export function statutLibelle(s: Statut) { return LIB[s][0]; }
