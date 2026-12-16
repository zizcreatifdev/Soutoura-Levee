'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { api, useClasseCorps } from '@/components/outils';

const NOMS: Record<string, string> = { regie: 'Régie', hotesse: 'Hôtesse', suivi: 'Suivi' };

function Formulaire() {
  useClasseCorps('v-accueil');
  const { role } = useParams<{ role: string }>(), router = useRouter(), q = useSearchParams();
  const [code, setCode] = useState(''), [err, setErr] = useState(''), [envoi, setEnvoi] = useState(false), [essais, setEssais] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => { if (essais) ref.current?.focus(); }, [essais]);
  async function envoyer(c: string, e?: FormEvent) {
    e?.preventDefault(); if (envoi) return;
    if (!/^\d{6}$/.test(c)) { setErr('Le code compte 6 chiffres.'); return; }
    setEnvoi(true);
    const r = await api('/api/acces', { role, code: c });
    setEnvoi(false);
    if (r.ok) { const suite = q.get('suite') || '/' + role; router.replace(suite.startsWith('/') ? suite : '/' + role); router.refresh(); }
    else { setErr(r.erreur || 'Code incorrect.'); setEssais(n => n + 1); setCode(''); ref.current?.focus(); }
  }
  if (!NOMS[role]) return <div className="acc"><p style={{ textAlign: 'center' }}>Accès inconnu. <a href="/">Retour</a></p></div>;
  return (
    <div className="acc">
      <img className="lockup" src="/logo_or.webp" alt="9e Gala Soutoura" style={{ width: 260 }} />
      <form key={essais} className={'pin-box' + (essais ? ' secoue' : '')} noValidate onSubmit={e => envoyer(code, e)}>
        <h2>{q.get('suite') === '/ecran' ? 'Écran projeté' : NOMS[role]}</h2>{q.get('suite') === '/ecran' ? <p style={{ margin: '-8px 0 16px', fontSize: 14, color: 'var(--texte-2)' }}>Entrez le code de la régie.</p> : null}
        <div className={'champ' + (err ? ' err' : '')}>
          <label htmlFor="pin">Code d&apos;accès</label>
          <input ref={ref} type="password" id="pin" className="pin-in" inputMode="numeric" maxLength={6} autoComplete="off" value={code}
            onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); setErr(''); if (v.length === 6) envoyer(v); }} />
          <span className="msg-err">{err}</span>
        </div>
        <button className="btn pri grand plein" type="submit" disabled={envoi}>{envoi ? 'Vérification…' : 'Entrer'}</button>
        <p style={{ textAlign: 'center', margin: '14px 0 0' }}><a href="/" style={{ fontSize: 13.5, color: 'var(--texte-2)' }}>Retour</a></p>
      </form>
    </div>
  );
}
export default function Page() { return <Suspense><Formulaire /></Suspense>; }
