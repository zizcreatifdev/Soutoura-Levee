'use client';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Fiche, FormEngagement, type DonneesFiche } from '@/components/Engagement';
import { Compteur, Ic, Pastille, QR, Tiroir, action, api, copier, toast, urlPublique, useClasseCorps, useEtat } from '@/components/outils';
import { dateMax, libMontant, MODES, MODES_PAIEMENT, nomDonateur } from '@/lib/domaine';
import { dateHeure, dateLongue, fcfa, heure, telAffiche, telValide, waLien } from '@/lib/format';
import type { LigneVue, VueStaff } from '@/lib/types';

type F = 'tous' | 'comptee' | 'signee' | 'cheque' | 'acompleter' | 'partielle' | 'reglee' | 'nature' | 'annulee';
const FS: [F, string][] = [['tous', 'Toutes'], ['comptee', 'À faire signer'], ['signee', 'Signées, non réglées'], ['cheque', 'Chèques à déposer'], ['acompleter', 'Chèques à compléter'], ['partielle', 'Partiellement réglées'], ['reglee', 'Réglées'], ['nature', 'En nature'], ['annulee', 'Annulées']];
function filtre(l: LigneVue, f: F) {
  if (f === 'tous') return !l.annulee; if (f === 'nature') return !l.annulee && l.type === 'nature';
  if (f === 'acompleter') return !l.annulee && !!l.cheque && l.cheque.etat === 'a_encaisser' && !l.cheque.numero;
  if (f === 'signee') return l.statut === 'signee' && l.type === 'argent'; if (f === 'reglee') return l.statut === 'reglee' || l.statut === 'recu';
  return l.statut === f;
}

export default function Suivi() {
  useClasseCorps('v-suivi');
  const { data: v, horsLigne, erreur, recharger } = useEtat<VueStaff>('/api/etat?vue=suivi', 5000);
  const [f, setF] = useState<F>('tous'), [q, setQ] = useState(''), [ouverte, setOuverte] = useState<string | null>(null);
  const L = useMemo(() => {
    if (!v) return [];
    const s = q.toLowerCase();
    return v.lignes.filter(l => filtre(l, f) && (!s || [l.numero, l.table_num, l.donateur?.nom, l.donateur?.entreprise, l.donateur?.tel, telAffiche(l.donateur?.tel)].join(' ').toLowerCase().includes(s))).sort((a, b) => b.cree_a.localeCompare(a.cree_a));
  }, [v, f, q]);
  if (!v) return <div className="chargement">{erreur || 'Chargement du suivi…'}</div>;
  const t = v.totaux, P = t.promis || 1, enc = (t.encaisse / P) * 100, chq = (t.enAttenteCheques / P) * 100;
  const p = ouverte ? v.lignes.find(l => l.id === ouverte) || null : null;

  return (<>
    {horsLigne ? <div className="hors-ligne">Pas de connexion</div> : null}
    <header className="s-barre"><div className="s-barre-in">
      <img src="/logo_vert.webp" alt="9e Gala Soutoura" /><h1>Suivi de la levée</h1><span className="esp" />
      <a className="btn petit" href="/api/export"><Ic n="dl" />Exporter pour Excel</a>
      <button className="btn petit" type="button" aria-label="Quitter" onClick={async () => { await api('/api/sortie', { role: 'suivi' }); window.location.href = '/'; }}><Ic n="sortir" /></button>
    </div></header>
    <main className="s-main">
      <div className="s-kpi">
        <div><b className="num"><Compteur v={t.promis} f={fcfa} /></b><span>annoncé en argent (dons et promesses)</span></div>
        <div><b className="num"><Compteur v={t.encaisse} f={fcfa} /></b><span>encaissé sur le compte</span></div>
        <div><b className="num"><Compteur v={t.enAttenteCheques} f={fcfa} /></b><span>{t.cheques} {t.cheques > 1 ? 'chèques reçus' : 'chèque reçu'}, à déposer</span></div>
        <div><b className="num"><Compteur v={t.aRecouvrer} f={fcfa} /></b><span>promesses à recouvrer</span></div>
        <div className={t.aSigner ? 'alerte' : ''}><b className="num"><Compteur v={t.aSigner} /></b><span>promesses à faire signer</span></div>
      </div>
      <div className="s-prog"><div className="barre"><i style={{ width: enc.toFixed(2) + '%', background: 'var(--vert)' }} /><i style={{ width: chq.toFixed(2) + '%', background: 'var(--or)' }} /></div>
        <div className="leg"><span style={{ ['--c' as any]: 'var(--vert)' }}>Encaissé {Math.round(enc)} %</span><span style={{ ['--c' as any]: 'var(--or)' }}>Chèques reçus {Math.round(chq)} %</span><span style={{ ['--c' as any]: 'var(--sable)' }}>À recouvrer {Math.max(0, Math.round(100 - enc - chq))} %</span></div></div>
      <div className="s-outils">
        <div className="s-filtres" role="group">{FS.map(([k, n]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{n}<small>{v.lignes.filter(l => filtre(l, k)).length}</small></button>)}</div>
        <label className="s-cherche"><Ic n="cherche" /><span className="sr">Rechercher</span><input type="search" placeholder="Nom, téléphone, N° ou table" value={q} onChange={e => setQ(e.target.value)} /></label>
      </div>
      <div className="s-table-w"><table className="s-table empile">
        <thead><tr><th>N°</th><th>Donateur</th><th>Table</th><th className="r">Promesse</th><th className="r">Réglé</th><th>Règlement prévu</th><th>Statut</th><th>Dernière relance</th></tr></thead>
        <tbody key={f}>{L.length ? L.map(l => {
          const r = l.reglement, d = l.donateur, rel = l.relances?.[l.relances.length - 1];
          return <tr key={l.id} onClick={() => setOuverte(l.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setOuverte(l.id); }}>
            <td className="num c-num" data-l="N°"><b>{l.numero}</b></td>
            <td className="c-don" data-l="Donateur">{d ? <><b>{nomDonateur(d)}</b><span className="sec">{d.type === 'entreprise' ? d.nom + ' · ' : ''}{telAffiche(d.tel)}</span></> : <span style={{ color: 'var(--att)', fontWeight: 600 }}>Non signée</span>}</td>
            <td className="num" data-l="Table">{l.table_num || '?'}</td><td className="r num" data-l="Promesse"><b>{libMontant(l)}</b></td><td className="r num" data-l="Réglé">{l.type === 'argent' ? fcfa(l.regle) : ''}</td>
            <td data-l="Règlement prévu">{r ? <>{MODES[r.mode]}{r.date ? <span className="sec">{r.fois && r.fois > 1 ? r.fois + ' fois, dès le ' : 'le '}{dateLongue(r.date)}</span> : null}</> : null}</td>
            <td data-l="Statut"><Pastille s={l.statut} />{l.cheque && l.cheque.etat === 'a_encaisser' && !l.cheque.numero ? <span className="sec a-completer">N° à compléter</span> : null}</td><td data-l="Dernière relance">{rel ? <span className="sec" style={{ color: 'var(--texte-2)' }}>{rel.type}, {dateLongue(rel.t)}</span> : null}</td>
          </tr>;
        }) : <tr><td colSpan={8} className="s-vide">Aucune promesse dans cette liste.</td></tr>}</tbody>
      </table></div>
    </main>
    <Detail p={p} v={v} fermer={() => setOuverte(null)} recharger={recharger} />
  </>);
}

function messages(p: LigneVue, v: VueStaff): [string, string][] {
  const n = (p.donateur?.nom || '').split(' ')[0], e = v.evenement, mt = libMontant(p), lien = urlPublique() + '/f/' + p.jeton;
  const payer = p.type === 'argent' && p.reglement?.mode !== 'cheque' && !p.cheque ? ' Pour régler : Wave ' + e.wave + ' ou Orange Money ' + e.om + ', en indiquant ' + p.numero + '.' : '';
  return [
    ['Remerciement', 'Bonjour ' + n + ', au nom de la Fondation Soutoura, merci pour votre engagement de ' + mt + ' lors du ' + e.nom + '. Votre fiche : ' + lien + '.' + payer],
    ['Rappel', 'Bonjour ' + n + ', petit rappel de la Fondation Soutoura concernant votre engagement N° ' + p.numero + ' (' + mt + ')' + (p.reglement?.date ? ', prévu le ' + dateLongue(p.reglement.date) : '') + '. Reste à régler : ' + fcfa(p.reste) + '.' + payer + ' Merci pour votre soutien.'],
    ['Merci pour le règlement', 'Bonjour ' + n + ', nous avons bien reçu votre don de ' + mt + '. Grâce à vous, des patients seront soignés. Merci du fond du cœur. La Fondation Soutoura.']
  ].map(x => [x[0], x[1].replace(/ /g, ' ')] as [string, string]);
}

function Detail({ p, v, fermer, recharger }: { p: LigneVue | null; v: VueStaff; fermer: () => void; recharger: () => void }) {
  const [ecran, setEcran] = useState<'fiche' | 'paiement' | 'annuler' | 'rejet' | 'remplir' | 'cheque'>('fiche');
  const [telWa, setTelWa] = useState('');
  const [f, setF] = useState<Record<string, string>>({}), [err, setErr] = useState<Record<string, string>>({}), [envoi, setEnvoi] = useState(false);
  useEffect(() => { setEcran('fiche'); setErr({}); setTelWa(''); setF(p?.cheque ? { numero: p.cheque.numero, banque: p.cheque.banque, montant: String(p.cheque.montant) } : {}); }, [p?.id, p?.cheque?.recu_a]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return <Tiroir ouvert={false} titre="" onFermer={fermer}>{null}</Tiroir>;
  async function faire(nom: string, args: Record<string, unknown>, ok: string) {
    setEnvoi(true); const r = await action(nom, { id: p!.id, ...args }); setEnvoi(false);
    if (r.ok) { toast(ok); setEcran('fiche'); recharger(); } else if (r.erreurs) setErr(r.erreurs); else toast(r.erreur || 'Erreur');
  }
  const champ = (k: string, label: string, type = 'text', ph?: string) => (
    <div className={'champ' + (err[k] ? ' err' : '')}><label htmlFor={'s-' + k}>{label}</label><input id={'s-' + k} type={type} placeholder={ph} value={f[k] ?? ''} onChange={e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }); }} /><span className="msg-err">{err[k]}</span></div>);
  const titre = p.numero + (p.donateur ? ' · ' + nomDonateur(p.donateur) : '');
  const lienSig = urlPublique() + '/p/' + p.jeton, msgSig = 'Bonjour, merci pour votre engagement au ' + v.evenement.nom + '. Voici le lien pour le confirmer et le signer en une minute : ' + lienSig;

  if (ecran === 'paiement') return (
    <Tiroir ouvert titre={'Paiement pour ' + p.numero} onFermer={fermer} pied={<><button className="btn" type="button" onClick={() => setEcran('fiche')}>Retour</button><button className="btn pri" type="submit" form="f-pay" disabled={envoi}>Enregistrer</button></>}>
      <form id="f-pay" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); faire('paiement', { montant: Number(f.montant), mode: f.mode, ref: f.ref }, 'Paiement enregistré'); }}>
        {champ('montant', 'Montant reçu (FCFA)', 'number')}
        <div className="champ"><label htmlFor="s-mode">Moyen</label><select id="s-mode" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{MODES_PAIEMENT.map(m => <option key={m}>{m}</option>)}</select></div>
        {champ('ref', 'Référence de la transaction', 'text', 'Visible dans l\'espace marchand ou sur le relevé')}
      </form>
    </Tiroir>);
  if (ecran === 'remplir') return (
    <Tiroir ouvert titre={'Faire signer ' + p.numero} onFermer={fermer} pied={<button className="btn" type="button" onClick={() => setEcran('fiche')}>Retour</button>}>
      <div className="f-montant" style={{ marginBottom: 14, textAlign: 'left' }}><span>Table {p.table_num || '?'}</span><b className="num">{libMontant(p)}</b></div>
      <FormEngagement type={p.type} montant={p.montant} evDate={v.evenement.date} maxDate={dateMax(v.evenement)} parHotesse onSigner={async s => {
        const r = await action('suiviSigner', { id: p.id, saisie: s });
        if (r.ok) { toast('Engagement signé'); setEcran('fiche'); recharger(); return; }
        toast(r.erreur || 'Erreur'); if (r.status === 409) { setEcran('fiche'); recharger(); }
        return { erreurs: r.erreurs };
      }} />
    </Tiroir>);
  if (ecran === 'annuler') return (
    <Tiroir ouvert titre={'Annuler ' + p.numero + ' ?'} onFermer={fermer} pied={<><button className="btn" type="button" onClick={() => setEcran('fiche')}>Retour</button><button className="btn dang" type="submit" form="f-an" disabled={envoi}>Annuler la promesse</button></>}>
      <form id="f-an" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); faire('annuler', { motif: f.motif }, 'Promesse annulée'); }}>{champ('motif', 'Motif', 'text', 'Doublon, erreur de saisie, désistement…')}</form>
    </Tiroir>);
  if (ecran === 'rejet') return (
    <Tiroir ouvert titre="Chèque rejeté ?" onFermer={fermer} pied={<><button className="btn" type="button" onClick={() => setEcran('fiche')}>Retour</button><button className="btn dang" type="button" disabled={envoi} onClick={() => faire('chequeRejete', {}, 'Chèque marqué comme rejeté')}>Confirmer le rejet</button></>}>
      <p style={{ margin: 0 }}>La promesse {p.numero} repassera en « Signée ». Une hôtesse ou l&apos;équipe devra récupérer un nouveau règlement.</p>
    </Tiroir>);

  const fiche: DonneesFiche = {
    numero: p.numero, jeton: p.jeton!, type: p.type, montant: p.montant, objet: p.objet, quantite: p.quantite, statut: p.statut, regle: p.regle, reste: p.reste,
    donateur: p.donateur ? { type: p.donateur.type, nom: p.donateur.nom, entreprise: p.donateur.entreprise, tel_affiche: telAffiche(p.donateur.tel) } : null,
    reglement: p.reglement || null, cheque: p.cheque && p.cheque.etat !== 'rejete' ? { banque: p.cheque.banque, numero: p.cheque.numero } : null, signe_a: p.signe_a || null,
    signature: p.signe ? '/api/signature/' + p.id : null, evenement: { nom: v.evenement.nom, lieu: v.evenement.lieu }
  };
  return (
    <Tiroir ouvert titre={titre} onFermer={fermer} pied={<>{p.signe ? <a className="btn" href={'/f/' + p.jeton} target="_blank" rel="noopener noreferrer"><Ic n="ouvre" />Fiche du donateur</a> : null}{!p.annulee ? <button className="btn dang" type="button" onClick={() => { setF({}); setEcran('annuler'); }}>Annuler la promesse</button> : null}</>}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--texte-3)', marginBottom: 8 }}>Table {p.table_num || '?'} · comptée à {heure(p.cree_a)}{p.signe ? ' · ' + (p.rempli_par === 'hotesse' ? 'rempli par ' + (p.hotesse || 'l\'hôtesse') : p.rempli_par === 'suivi' ? 'rempli par le suivi' : 'rempli par le donateur') : ''}{p.signe ? ' · nom cité : ' + (p.annoncer_nom ? 'oui' : 'non') : ''}</div>
      {!p.signe && !p.annulee ? <>
        <div className="f-montant" style={{ textAlign: 'left', marginBottom: 12 }}><span>Pas encore signée</span><b className="num">{libMontant(p)}</b></div>
        <div className="signer-3">
          <div className="signer-qr"><QR texte={lienSig} /><div><b>Le donateur est devant vous</b><span>Il flashe ce code avec son téléphone, remplit et signe lui-même.</span></div></div>
          <button className="btn pri grand plein" type="button" onClick={() => setEcran('remplir')}><Ic n="stylo" />Remplir avec lui sur cet écran</button>
          <div className="signer-envoi"><b>Il n&apos;est pas là : envoyez-lui le lien</b>
            <div className="champ" style={{ margin: '8px 0' }}><label htmlFor="s-wa">Son numéro WhatsApp</label><input id="s-wa" type="tel" inputMode="tel" placeholder="77 123 45 67" value={telWa} onChange={e => setTelWa(e.target.value)} /></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a className="btn or" href={telValide(telWa) ? waLien(telWa, msgSig) : 'https://wa.me/?text=' + encodeURIComponent(msgSig)} target="_blank" rel="noopener noreferrer"><Ic n="wa" />Envoyer par WhatsApp</a>
              <button className="btn" type="button" onClick={() => copier(lienSig, 'Lien copié')}><Ic n="copie" />Copier le lien</button></div></div>
        </div></> : null}
      {p.signe ? <div className="fiche-suivi"><Fiche f={fiche} donateur={false} lien={urlPublique() + '/f/' + p.jeton} /></div> : null}
      {p.signe && !p.annulee && p.type === 'argent' && p.reglement?.mode === 'cheque' && (!p.cheque || p.cheque.etat === 'rejete') ? <><p className="section-t">Chèque à récupérer</p>
        <button className="btn pri plein" type="button" disabled={envoi} onClick={() => faire('chequeSuivi', {}, 'Chèque reçu')}><Ic n="cheque" />Chèque reçu</button>
        <p className="aide-chq">Le numéro et la banque se complètent ensuite, sans urgence.</p></> : null}
      {p.cheque ? <><p className="section-t">Chèque</p>
        {p.cheque.etat === 'a_encaisser' && (!p.cheque.numero || ecran === 'cheque') ? <form className="chq-completer" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); faire('chequeCompleter', { numero: f.numero, banque: f.banque, montant: Number(f.montant) }, 'Chèque complété'); }}>
          {!p.cheque.numero ? <div className="att-bloc" style={{ marginBottom: 12 }}><Ic n="info" /><span>Chèque reçu par {p.cheque.recu_par} {dateHeure(p.cheque.recu_a)}. Complétez ses informations quand vous l&apos;avez en main.</span></div> : null}
          {champ('numero', 'Numéro du chèque')}{champ('banque', 'Banque')}{champ('montant', 'Montant du chèque (FCFA)', 'number')}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn pri" type="submit" disabled={envoi}><Ic n="ok" />Enregistrer</button>{ecran === 'cheque' ? <button className="btn" type="button" onClick={() => setEcran('fiche')}>Annuler</button> : null}</div>
        </form> : <table className="lignes"><tbody>
          <tr><td>Numéro</td><td>{p.cheque.numero || 'À compléter'}</td></tr><tr><td>Banque</td><td>{p.cheque.banque || 'À compléter'}</td></tr><tr><td>Montant</td><td>{fcfa(p.cheque.montant)}</td></tr>
          <tr><td>Reçu par</td><td>{p.cheque.recu_par}, {dateHeure(p.cheque.recu_a)}</td></tr><tr><td>État</td><td>{{ a_encaisser: 'Reçu, à déposer', encaisse: 'Encaissé', rejete: 'Rejeté' }[p.cheque.etat]}</td></tr></tbody></table>}
        {p.cheque.etat === 'a_encaisser' && ecran !== 'cheque' ? <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}><button className="btn pri" type="button" disabled={envoi} onClick={() => faire('chequeEncaisse', {}, 'Chèque encaissé')}><Ic n="ok" />Chèque encaissé</button>{p.cheque.numero ? <button className="btn" type="button" onClick={() => { setF({ numero: p.cheque!.numero, banque: p.cheque!.banque, montant: String(p.cheque!.montant) }); setErr({}); setEcran('cheque'); }}><Ic n="stylo" />Modifier</button> : null}<button className="btn dang" type="button" onClick={() => setEcran('rejet')}>Chèque rejeté</button></div> : null}</> : null}
      {p.type === 'argent' && p.signe ? <><p className="section-t">Paiements</p>
        {p.paiements?.length ? <ul className="paiements">{p.paiements.map(x => <li key={x.id}><span>{dateLongue(x.date)} · {x.mode}{x.ref ? ' · ' + x.ref : ''}</span><b className="num">{fcfa(x.montant)}</b></li>)}</ul> : <p style={{ margin: 0, color: 'var(--texte-2)', fontSize: 14 }}>Aucun paiement enregistré.</p>}
        {p.reste > 0 && !p.annulee ? <button className="btn" type="button" style={{ marginTop: 10 }} onClick={() => { setF({ montant: String(p.reste), mode: p.reglement?.mode === 'om' ? 'Orange Money' : p.reglement?.mode === 'virement' ? 'Virement' : 'Wave', ref: '' }); setErr({}); setEcran('paiement'); }}><Ic n="plus" />Enregistrer un paiement</button> : null}</> : null}
      {p.type === 'nature' && p.signe && !p.annulee ? <><p className="section-t">Livraison</p>{p.recu ? <p style={{ margin: 0, fontWeight: 600, color: 'var(--ok)' }}>Don reçu par la Fondation.</p> : <button className="btn pri" type="button" disabled={envoi} onClick={() => faire('recu', {}, 'Don marqué comme reçu')}><Ic n="ok" />Marquer comme reçu</button>}</> : null}
      {p.signe && !p.annulee && p.donateur ? <><p className="section-t">Relances WhatsApp</p><div className="relances">
        {messages(p, v).map(([t, m]) => <a key={t} className="btn" href={waLien(p.donateur!.tel, m)} target="_blank" rel="noopener noreferrer" onClick={() => { action('relance', { id: p.id, type: t }).then(recharger); }}><Ic n="wa" />{t}</a>)}</div>
        {p.relances?.length ? <ul className="paiements" style={{ marginTop: 10 }}>{[...p.relances].reverse().map((r, i) => <li key={i}><span>{r.type}</span><span>{dateHeure(r.t)}</span></li>)}</ul> : null}</> : null}
      {p.notes?.length ? <><p className="section-t">Historique</p><ul className="paiements">{p.notes.map((n, i) => <li key={i}><span>{n.m}</span><span>{dateHeure(n.t)}</span></li>)}</ul></> : null}
    </Tiroir>
  );
}
