'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nb, fcfa } from '@/lib/format';
import type { VueEcran } from '@/lib/types';
import { QR } from './outils';

/* Scène 1920 x 1080 mise à l'échelle de son cadre. Ne reçoit que des totaux, jamais de données personnelles. */
export default function Scene({ v, apercu = false }: { v: VueEcran; apercu?: boolean }) {
  const cadre = useRef<HTMLDivElement>(null), scene = useRef<HTMLDivElement>(null);
  const memo = useRef<{ cle: string; total: number | null; n: Record<string, number> }>({ cle: '', total: null, n: {} });
  const e = v.evenement, t = v.totaux, m = e.paliers[e.palier] || 0, mode = e.ecran;
  const cle = mode + ':' + (mode === 'palier' ? e.palier : '');
  const entree = apercu || memo.current.cle !== cle ? ' e-entree' : '';
  const n = t.parPalier[String(m)] || 0, avant = memo.current.n[m] == null ? n : memo.current.n[m];

  /* Un don en nature vient d'être annoncé : on le célèbre 7 secondes, une seule fois */
  const [celebre, setCelebre] = useState<VueEcran['nature_recent']>(null), dejaVus = useRef(new Set<string>());
  const recent = v.nature_recent;
  useEffect(() => {
    if (!recent || dejaVus.current.has(recent.id) || mode === 'pause') return;
    dejaVus.current.add(recent.id); setCelebre(recent);
    const t = setTimeout(() => setCelebre(c => (c?.id === recent.id ? null : c)), 7000);
    return () => clearTimeout(t);
  }, [recent?.id, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const ajuster = () => {
      const c = cadre.current, s = scene.current; if (!c || !s) return;
      const W = c.clientWidth, H = c.clientHeight, k = Math.min(W / 1920, H / 1080);
      s.style.transform = `translate(${(W - 1920 * k) / 2}px,${(H - 1080 * k) / 2}px) scale(${k})`;
    };
    ajuster();
    const ro = new ResizeObserver(ajuster); if (cadre.current) ro.observe(cadre.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (apercu) return;
    const el = scene.current?.querySelector<HTMLElement>('[data-total]');
    const cible = t.promis;
    if (el) {
      const de = el.hasAttribute('data-depuis') && !memo.current.cle.startsWith('final') ? 0 : memo.current.total ?? cible;
      if (de !== cible) {
        const t0 = performance.now(), d = 1100;
        const pas = (x: number) => { const r = Math.min(1, (x - t0) / d), val = de + (cible - de) * (1 - Math.pow(1 - r, 3)); el.textContent = nb(val); if (r < 1) requestAnimationFrame(pas); };
        requestAnimationFrame(pas);
        if (mode === 'palier') { const p = el.parentElement!; p.classList.remove('pulse'); void p.offsetWidth; p.classList.add('pulse'); }
      }
    }
    memo.current.total = cible; memo.current.cle = cle; memo.current.n[m] = n;
  });

  const cadeau = <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></svg>;
  const dons = (max: number) => {
    const L = t.natureListe || []; if (!L.length) return null;
    const vus = L.length > max ? L.slice(0, max - 1) : L, autres = L.length - vus.length;
    return <div className="e-dons">{vus.map(d => <span key={d.objet} className="e-don">{cadeau}<b className="num">{nb(d.q)}</b>{d.objet}</span>)}{autres ? <span className="e-don plus">+ {autres} autres dons</span> : null}</div>;
  };
  const motif = <div className="motif" />;
  const coin = <img className="coin" src="/logo_or.webp" alt="" />;
  const jauge = e.jauge && e.objectif > 0 ? (<><div className="e-jauge"><i style={{ width: Math.min(100, (t.promis / e.objectif) * 100).toFixed(1) + '%' }} /></div><div className="e-jauge-l">Objectif de la soirée : {fcfa(e.objectif)}</div></>) : null;
  const total = (
    <div className="e-total"><div>
      <div className="t-lbl">Total des dons et promesses</div>
      <div className="t-val num"><span data-total>{nb(t.promis)}</span><small>FCFA</small></div>
      {dons(4)}
      {jauge}
    </div></div>
  );
  let corps;
  if (mode === 'ouverture') corps = <>{motif}<div className={'e-plan e-ouv' + entree}><div className="etiq">Levée de fonds</div><h1>Chaque don<br />devient un soin</h1><p>Merci pour votre générosité</p></div>{coin}</>;
  else if (mode === 'palier') {
    const pts = Array.from({ length: Math.min(n, 24) }, (_, i) => <span key={i} className={'pt' + (!apercu && i >= avant ? ' neuf' : '')} />);
    corps = <>{motif}<img className="coin" src="/logo_or.webp" alt="" style={{ width: 200, bottom: 66 }} />
      <div className={'e-plan e-pal' + entree}><div className="etiq">Levée de fonds</div>
        <div className={'montant num' + (m >= 10000000 ? ' long' : '')}>{nb(m)}</div><div className="fcfa">FCFA</div>
        <div className={'e-mains' + (n ? '' : ' vide')}>{n ? <><div className="pts">{pts}</div><b>{n}{n > 1 ? ' promesses' : ' promesse'}</b></> : <b>Qui commence ?</b>}</div>
      </div>{total}</>;
  }
  else if (mode === 'appel') corps = <>{motif}<div className={'e-plan e-appel' + entree}>
    <div className="ap-txt"><div className="etiq">Le Lekete de Soutoura</div><h1>Videz vos<br />poches</h1><p>Chaque franc compte</p></div>
    <div className="lekete" aria-hidden="true"><div className="halo" />
      {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className={'piece p' + i} />)}
      <img src="/lekete-plein.webp" alt="" /><div className="ombre" /></div>
  </div>{coin}</>;
  else if (mode === 'wave') corps = <>{motif}<div className={'e-plan e-wave' + entree}>
    <div className="wv-txt"><div className="etiq">Le Lekete de Soutoura</div><h1>Videz vos<br />comptes <span className="wv-nom">Wave</span></h1>
      <ol className="wv-etapes"><li><b>1</b>Ouvrez Wave</li><li><b>2</b>Scannez le code</li><li className="wv-chute"><b>3</b><span>Videz-le, sans regret</span></li></ol>
      {e.om ? <div className="wv-om">Orange Money : <span className="num">{e.om}</span></div> : null}</div>
    <div className="wv-carte">{e.wave ? <div className="wv-qr-zone"><QR texte={e.wave} className="wv-qr" niveau="Q" /><img className="wv-logo" src="/wave-icone.webp" alt="" /></div> : <div className="wv-vide">Lien Wave à renseigner dans les réglages</div>}
      <i className="wv-coins" /><i className="wv-scan" /><div className="wv-legende">Fondation Soutoura</div></div>
  </div>{coin}</>;
  else if (mode === 'final') corps = <>{motif}<div className={'e-plan e-fin' + entree}><div className="etiq">Ensemble, ce soir</div>
    <div className="grand num"><span data-total data-depuis="0">{nb(t.promis)}</span></div><div className="fcfa">FCFA</div>
    <div className="det"><div><b className="num">{t.n}</b>{t.n > 1 ? 'promesses' : 'promesse'}</div>{t.natureN ? <div><b className="num">{t.natureN}</b>{t.natureN > 1 ? 'dons en nature' : 'don en nature'}</div> : null}</div>
    {t.natureListe?.length ? <div className="e-dons-fin">{dons(9)}</div> : null}
    <div className="merci">Merci pour votre générosité</div></div></>;
  else corps = <div className={'e-plan e-pause' + entree}><img src="/logo_or.webp" alt="9e Gala Soutoura" /></div>;

  return (
    <div className="scene-cadre" ref={cadre}>
      <div className="scene" ref={scene}>
        {corps}
        {e.merci && mode !== 'pause' ? <div className="e-merci">Merci à {e.merci}</div> : null}
        {celebre ? <div key={celebre.id} className="e-nature-moment"><div className="carte">
          <div className="ico">{cadeau}</div><div className="lbl">Don en nature</div>
          <div className="qte num">{nb(celebre.quantite)}</div><div className="obj">{celebre.objet}</div>
          <div className="mer">Merci pour ce don</div></div></div> : null}
      </div>
    </div>
  );
}
