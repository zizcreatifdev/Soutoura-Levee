'use client';
import Link from 'next/link';
import { Ic, useClasseCorps } from '@/components/outils';

export default function Accueil() {
  useClasseCorps('v-accueil');
  const A: [string, string, string, string][] = [
    ['regie', 'regie', 'Régie', 'Comptage pendant la levée et pilotage de l\'écran'],
    ['ecran', 'ecran', 'Écran projeté', 'À ouvrir sur le projecteur, en plein écran'],
    ['hotesse', 'tel', 'Hôtesse', 'Faire signer les promesses aux tables'],
    ['suivi', 'suivi', 'Suivi', 'Chèques, règlements, relances et exports']
  ];
  return (
    <div className="acc">
      <img className="lockup" src="/logo_or.webp" alt="9e Gala Soutoura" />
      <h1>Levée de fonds</h1>
      <p className="date">Samedi 19 décembre 2026 · Noom Hotel, Dakar</p>
      <div className="acces">
        {A.map(([href, ic, t, d]) => <Link key={href} href={'/' + href} className="tuile"><Ic n={ic} /><b>{t}</b><span>{d}</span></Link>)}
      </div>
    </div>
  );
}
