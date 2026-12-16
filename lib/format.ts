export function nb(n: number | null | undefined): string {
  return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
export function fcfa(n: number | null | undefined): string { return nb(n) + ' FCFA'; }

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/* Toutes les heures sont affichées à l'heure de Dakar (UTC+0) */
export function dateLongue(iso: string | null | undefined): string {
  if (!iso) return '';
  const p = iso.slice(0, 10).split('-');
  return +p[2] + ' ' + MOIS[+p[1] - 1] + ' ' + p[0];
}
export function heure(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return String(d.getUTCHours()).padStart(2, '0') + ' h ' + String(d.getUTCMinutes()).padStart(2, '0');
}
export function dateHeure(iso: string | null | undefined): string { return iso ? dateLongue(new Date(iso).toISOString()) + ' à ' + heure(iso) : ''; }
export function ilYa(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : 'à ' + heure(iso);
}
export function jourDakar(d = new Date()): string { return d.toISOString().slice(0, 10); }
export function ajoutJours(iso: string, j: number): string {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10);
}

export function telPropre(t: string | null | undefined): string {
  let n = String(t || '').replace(/[^\d+]/g, '');
  if (/^[37]\d{8}$/.test(n)) n = '+221' + n;
  else if (/^221\d{9}$/.test(n)) n = '+' + n;
  else if (/^00\d+/.test(n)) n = '+' + n.slice(2);
  return n;
}
export function telValide(t: string | null | undefined): boolean { return /^\+\d{9,15}$/.test(telPropre(t)); }
export function telAffiche(t: string | null | undefined): string {
  const n = telPropre(t), m = n.match(/^\+221(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? '+221 ' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] : n;
}
export function telMasque(t: string | null | undefined): string {
  const a = telAffiche(t); return a.length > 6 ? a.slice(0, -5).replace(/\d/g, (c, i) => (i < 7 ? c : '•')) + a.slice(-5) : a;
}
export function waLien(tel: string, txt: string): string { return 'https://wa.me/' + telPropre(tel).replace('+', '') + '?text=' + encodeURIComponent(txt); }
