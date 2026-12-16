'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Fiche, FormEngagement, type DonneesFiche } from './Engagement';
import { api, toast, urlPublique, useClasseCorps } from './outils';
import { libMontant } from '@/lib/domaine';
import type { VueDon } from '@/lib/types';

export default function Donateur({ jeton }: { jeton: string }) {
  useClasseCorps('v-donateur');
  const [v, setV] = useState<VueDon | null>(null), [err, setErr] = useState('');
  const saisie = useRef(false), [bravo, setBravo] = useState(false);
  const charger = useCallback(async () => {
    const r = await api<VueDon>('/api/don/' + jeton);
    if (r.ok && r.data) { if (!saisie.current || r.data.signe || r.data.annulee) setV(r.data); setErr(''); }
    else if (r.status === 404) setErr('Ce lien n\'est pas valide. Adressez-vous à une hôtesse.');
    else if (!v) setErr(r.reseau ? 'Pas de connexion. Vérifiez votre réseau puis rechargez la page.' : 'Le service ne répond pas. Réessayez dans un instant.');
  }, [jeton]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { charger(); const t = setInterval(charger, v?.signe ? 20000 : 5000); return () => clearInterval(t); }, [charger, v?.signe]);

  const tete = <div className="d-tete"><img src="/logo_or.webp" alt="9e Gala Soutoura" /><h1>Votre engagement de don</h1></div>;
  if (!v) return <div className="mob">{tete}<div className="m-corps"><div className="d-carte"><p style={{ margin: 0 }}>{err || 'Chargement…'}</p></div></div></div>;
  if (v.annulee) return <div className="mob">{tete}<div className="m-corps"><div className="d-carte"><p style={{ margin: 0 }}>Cette promesse a été retirée. Adressez-vous à une hôtesse si c&apos;est une erreur.</p></div></div></div>;
  if (!v.signe) return (
    <div className="mob">{tete}<div className="m-corps">
      <div className="d-carte"><div className="f-montant"><span>{v.type === 'nature' ? 'Votre don en nature' : 'Votre promesse'}</span><b className="num">{libMontant(v)}</b><small>{v.numero}{v.table_num ? ' · Table ' + v.table_num : ''}</small></div></div>
      <div className="d-carte">
        <FormEngagement type={v.type} montant={v.montant} evDate={v.evenement.date} maxDate={v.maxDate} parHotesse={false} onSaisie={() => { saisie.current = true; }} onSigner={async s => {
          const r = await api<VueDon>('/api/don/' + jeton, { saisie: s });
          if (r.ok && r.data) { saisie.current = false; setBravo(true); setV(r.data); window.scrollTo(0, 0); toast('Merci, votre engagement est signé'); return; }
          if (r.status === 409) { saisie.current = false; toast(r.erreur || 'Déjà signé'); charger(); return; }
          toast(r.reseau ? 'Pas de connexion : réessayez' : r.erreur || 'Erreur');
          return { erreurs: r.erreurs };
        }} />
      </div>
    </div></div>);
  const f: DonneesFiche = {
    numero: v.numero, jeton: v.jeton, type: v.type, montant: v.montant, objet: v.objet, quantite: v.quantite, statut: v.statut, regle: v.regle, reste: v.reste,
    donateur: v.donateur ? { type: v.donateur.type, nom: v.donateur.nom, entreprise: v.donateur.entreprise, tel_affiche: v.donateur.tel_masque } : null,
    reglement: v.reglement, cheque: v.cheque ? { banque: v.cheque.banque, numero: v.cheque.numero_masque } : null, signe_a: v.signe_a, signature: v.signature,
    evenement: { nom: v.evenement.nom, lieu: v.evenement.lieu, wave: v.evenement.wave, om: v.evenement.om }
  };
  return <div className="mob">{tete}<div className="m-corps">{bravo ? <div className="bravo" role="status">
    <svg className="coche-anim" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23" /><path d="M15.5 27.5l7 7 14-15" /></svg>
    <div><b>Merci, votre engagement est signé</b><span>Gardez votre fiche : téléchargez-la ou envoyez-la sur WhatsApp.</span></div></div> : null}<Fiche f={f} donateur lien={urlPublique() + '/f/' + v.jeton} /></div></div>;
}
