'use client';
import { useEffect } from 'react';
import Scene from '@/components/Scene';
import { useClasseCorps, useEtat } from '@/components/outils';
import type { VueEcran } from '@/lib/types';

export default function Ecran() {
  useClasseCorps('v-ecran');
  const { data, recharger } = useEtat<VueEcran>('/api/etat?vue=ecran', 2000, false);
  useEffect(() => {
    if (!data?.evenement.merci) return;
    const t = setTimeout(recharger, data.evenement.merci_reste + 150); return () => clearTimeout(t);
  }, [data, recharger]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'f' || e.key === 'F') plein(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  function plein() {
    const d = document.documentElement;
    if (!document.fullscreenElement) d.requestFullscreen?.().catch(() => undefined); else document.exitFullscreen?.();
  }
  if (!data) return <div className="scene-cadre" style={{ position: 'fixed', inset: 0, background: '#053C3F' }} />;
  return (<>
    <Scene v={data} />
    <div className="ecran-aide"><button type="button" onClick={plein}>Plein écran (F)</button></div>
  </>);
}
