'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import { createClient } from '@supabase/supabase-js';
import { LIB } from '@/lib/domaine';
import type { Statut } from '@/lib/types';

/* ---------- icônes ---------- */
const I: Record<string, string> = {
  plus: '<path d="M12 5v14M5 12h14"/>', liste: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>', gauche: '<path d="m15 18-6-6 6-6"/>', droite: '<path d="m9 18 6-6-6-6"/>',
  ecran: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>', regie: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10M9 8h2M9 12h6"/>',
  tel: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>', suivi: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  stylo: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', annuler: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  cadeau: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  montant: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>', reglages: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  ouvre: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>', sortir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', drapeau: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1zM17 8a5 5 0 0 1 0 8"/>',
  trophee: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>', chiffre: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  wa: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-1 .9c-1-.4-1.8-1.2-2.2-2.2l.9-1-1-2z"/>', dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ok: '<path d="M20 6 9 17l-5-5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', cherche: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', cheque: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 14h6M6 10h3M15 14h3"/>',
  copie: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>', merci: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
  poubelle: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>', fermer: '<path d="M6 6l12 12M18 6 6 18"/>', qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'
};
export function Ic({ n }: { n: string }) { return <svg className="i" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: I[n] }} />; }

/* ---------- message bref ---------- */
let poser: ((t: string) => void) | null = null;
export function toast(t: string) { poser?.(t); }
export function Toast() {
  const [t, setT] = useState(''); const [vu, setVu] = useState(false); const minu = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { poser = (x: string) => { setT(x); setVu(true); clearTimeout(minu.current); minu.current = setTimeout(() => setVu(false), 2800); }; return () => { poser = null; }; }, []);
  return <div className={'toast' + (vu ? ' vu' : '')} role="status" aria-live="polite">{t}</div>;
}

/* ---------- tiroir ---------- */
export function Tiroir({ ouvert, titre, onFermer, children, pied }: { ouvert: boolean; titre: string; onFermer: () => void; children: ReactNode; pied?: ReactNode }) {
  useEffect(() => {
    if (!ouvert) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [ouvert, onFermer]);
  return (<>
    <div className={'voile' + (ouvert ? ' ouvert' : '')} onClick={onFermer} />
    <aside className={'tiroir' + (ouvert ? ' ouvert' : '')} role="dialog" aria-modal="true" aria-label={titre} aria-hidden={!ouvert}>
      <div className="tiroir-t"><h2>{titre}</h2><button className="icone-btn" type="button" onClick={onFermer} aria-label="Fermer"><Ic n="fermer" /></button></div>
      <div className="tiroir-c">{ouvert ? children : null}</div>
      {pied ? <div className="tiroir-p">{ouvert ? pied : null}</div> : null}
    </aside>
  </>);
}

export function Pastille({ s }: { s: Statut }) {
  const l = LIB[s], avant = useRef(s), [change, setChange] = useState(0);
  useEffect(() => { if (avant.current !== s) { avant.current = s; setChange(c => c + 1); } }, [s]);
  return <span key={change} className={'statut s-' + l[1] + (change ? ' change' : '')}>{l[0]}</span>;
}

/* ---------- chiffre qui défile jusqu'à sa nouvelle valeur ---------- */
const nbFr = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export function Compteur({ v, f = nbFr }: { v: number; f?: (n: number) => string }) {
  const [aff, setAff] = useState(v), cour = useRef(v), raf = useRef(0);
  useEffect(() => {
    const depart = cour.current; if (depart === v) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { cour.current = v; setAff(v); return; }
    const t0 = performance.now(), duree = 750, pasArrondi = Math.abs(v - depart) >= 100000 ? 1000 : 1;
    const pas = (t: number) => {
      const k = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - k, 3);
      const x = k < 1 ? Math.round((depart + (v - depart) * e) / pasArrondi) * pasArrondi : v;
      cour.current = x; setAff(x); if (k < 1) raf.current = requestAnimationFrame(pas);
    };
    raf.current = requestAnimationFrame(pas); return () => cancelAnimationFrame(raf.current);
  }, [v]);
  return <>{f(aff)}</>;
}

export function QR({ texte, className, niveau = 'M' }: { texte: string; className?: string; niveau?: 'M' | 'Q' | 'H' }) {
  const q = qrcode(0, niveau); q.addData(texte); q.make();
  const n = q.getModuleCount(), m = 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
  return <div className={'qr ' + (className || '')}><svg viewBox={`0 0 ${n + 2 * m} ${n + 2 * m}`} shapeRendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff" /><path d={d} fill="#053C3F" /></svg></div>;
}

export function useClasseCorps(c: string) { useEffect(() => { document.body.className = c; }, [c]); }

/* ---------- appels serveur ---------- */
export interface Reponse<T = any> { ok: boolean; status: number; data: T | null; erreur?: string; erreurs?: Record<string, string>; reseau?: boolean }
export async function api<T = any>(url: string, corps?: unknown): Promise<Reponse<T>> {
  try {
    const r = await fetch(url, corps === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), cache: 'no-store' });
    if (r.status === 204) return { ok: true, status: 204, data: null };
    const j = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, status: r.status, data: null, erreur: j?.erreur || 'Erreur ' + r.status, erreurs: j?.erreurs };
    return { ok: true, status: r.status, data: j };
  } catch { return { ok: false, status: 0, data: null, erreur: 'Pas de connexion', reseau: true }; }
}
export async function action(nom: string, args: Record<string, unknown> = {}) {
  const r = await api('/api/action', { action: nom, ...args });
  if (r.status === 401) { window.location.reload(); }
  return r;
}

/* ---------- signal de mise à jour en direct (sans donnée) ---------- */
let canal: any = null; const abonnes = new Set<() => void>();
function brancherDirect() {
  if (canal || typeof window === 'undefined') return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) return;
  try {
    const sb = createClient(url, cle, { auth: { persistSession: false } });
    canal = sb.channel('levee-soutoura').on('broadcast', { event: 'maj' }, () => abonnes.forEach(f => f())).subscribe();
  } catch { canal = null; }
}

/* ---------- état synchronisé : sondage régulier + signal en direct ---------- */
export function useEtat<T extends { rev: number }>(url: string, intervalle: number, avecRev = true) {
  const [data, setData] = useState<T | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const [erreur, setErreur] = useState('');
  const rev = useRef(0), enCours = useRef(false), encore = useRef(false);
  const charger = useCallback(async () => {
    if (enCours.current) { encore.current = true; return; }
    enCours.current = true;
    const r = await api<T>(url + (avecRev && rev.current ? (url.includes('?') ? '&' : '?') + 'rev=' + rev.current : ''));
    enCours.current = false;
    if (r.reseau) setHorsLigne(true);
    else {
      setHorsLigne(false);
      if (r.status === 401) { window.location.reload(); return; }
      if (!r.ok) setErreur(r.erreur || 'Erreur');
      else { setErreur(''); if (r.data) { rev.current = r.data.rev; setData(r.data); } }
    }
    if (encore.current) { encore.current = false; charger(); }
  }, [url, avecRev]);
  useEffect(() => {
    charger(); brancherDirect();
    const t = setInterval(charger, intervalle);
    abonnes.add(charger);
    const vis = () => { if (document.visibilityState === 'visible') charger(); };
    document.addEventListener('visibilitychange', vis); window.addEventListener('online', charger);
    return () => { clearInterval(t); abonnes.delete(charger); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', charger); };
  }, [charger, intervalle]);
  return { data, horsLigne, erreur, recharger: charger, setData };
}

export function nouvelId(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === 'function' && window.isSecureContext) return c.randomUUID();
  const b = new Uint8Array(16); c.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
export function copier(t: string, msg = 'Copié') {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(() => toast(msg), () => window.prompt('Copiez :', t));
  else window.prompt('Copiez :', t);
}

export function urlPublique() { return (process.env.NEXT_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, ''); }
