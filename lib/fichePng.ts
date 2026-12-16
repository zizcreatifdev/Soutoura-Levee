'use client';
import qrcode from 'qrcode-generator';
import { echeances, LIB } from './domaine';
import { dateLongue, fcfa } from './format';
import { lignesFiche, libMontantF, type DonneesFiche } from '@/components/Engagement';

function img(src: string): Promise<HTMLImageElement | null> {
  return new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}
function arrondi(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
}

/* Image PNG de la fiche d'engagement, dessinée dans le navigateur */
export async function fichePng(f: DonneesFiche, lien: string): Promise<Blob> {
  await Promise.all([document.fonts.load('800 40px Montserrat'), document.fonts.load('700 20px Montserrat'), document.fonts.load('500 20px Montserrat')]);
  const [logo, sig] = await Promise.all([img('/logo_or.webp'), f.signature ? img(f.signature) : Promise.resolve(null)]);
  const L = lignesFiche(f), ech = f.type === 'argent' ? echeances(f.montant, f.reglement) : null;
  const W = 1080, H = 1060 + L.length * 62 + (ech ? ech.length * 46 + 60 : 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#F7F2EA'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#053C3F'; c.fillRect(0, 0, W, 330);
  if (logo) { const lw = 520, lh = lw * logo.height / logo.width; c.drawImage(logo, (W - lw) / 2, 50, lw, lh); }
  c.fillStyle = '#D7BB94'; c.font = '700 22px Montserrat'; c.textAlign = 'center'; c.fillText('ENGAGEMENT DE DON', W / 2, 300);
  c.fillStyle = '#fff'; arrondi(c, 60, 370, W - 120, H - 470, 28);
  c.textAlign = 'left'; c.fillStyle = '#8A9596'; c.font = '700 24px Montserrat'; c.fillText('N° ' + f.numero, 110, 440);
  const l = LIB[f.statut], coul = ({ ok: ['#E3F0E8', '#1E6A44'], att: ['#FBEFD9', '#865700'], info: ['#E2EEF0', '#0F5E63'], neu: ['#EBEFEF', '#435253'] } as Record<string, string[]>)[l[1]];
  c.font = '700 24px Montserrat'; const tw = c.measureText(l[0]).width + 50;
  c.fillStyle = coul[0]; arrondi(c, W - 110 - tw, 408, tw, 46, 23); c.fillStyle = coul[1]; c.textAlign = 'center'; c.fillText(l[0], W - 110 - tw / 2, 440);
  c.fillStyle = '#8A6534'; c.font = '700 22px Montserrat'; c.fillText(f.type === 'nature' ? 'DON EN NATURE' : 'MONTANT DE L\'ENGAGEMENT', W / 2, 530);
  c.fillStyle = '#053C3F'; const mt = libMontantF(f).replace(/ /g, ' '); let fs = 78; c.font = '800 ' + fs + 'px Montserrat';
  while (c.measureText(mt).width > W - 220 && fs > 40) { fs -= 4; c.font = '800 ' + fs + 'px Montserrat'; }
  c.fillText(mt, W / 2, 620);
  let y = 700; c.textAlign = 'left';
  for (const [k, v0] of L) {
    c.strokeStyle = '#E4DCCD'; c.lineWidth = 2; c.beginPath(); c.moveTo(110, y + 22); c.lineTo(W - 110, y + 22); c.stroke();
    c.fillStyle = '#566667'; c.font = '500 24px Montserrat'; c.fillText(k, 110, y);
    c.fillStyle = '#17292A'; c.font = '700 24px Montserrat'; c.textAlign = 'right';
    let v = v0.replace(/ /g, ' '); if (c.measureText(v).width > 560) { while (c.measureText(v + '…').width > 560 && v.length > 4) v = v.slice(0, -1); v += '…'; }
    c.fillText(v, W - 110, y); c.textAlign = 'left'; y += 62;
  }
  if (ech) {
    y += 10; c.fillStyle = '#8A9596'; c.font = '700 20px Montserrat'; c.fillText('ÉCHÉANCIER', 110, y); y += 46;
    for (const e of ech) { c.fillStyle = '#566667'; c.font = '500 24px Montserrat'; c.fillText(dateLongue(e.date), 110, y); c.fillStyle = '#17292A'; c.font = '700 24px Montserrat'; c.textAlign = 'right'; c.fillText(fcfa(e.montant).replace(/ /g, ' '), W - 110, y); c.textAlign = 'left'; y += 46; }
  }
  y += 20; c.fillStyle = '#8A9596'; c.font = '700 20px Montserrat'; c.fillText('SIGNATURE', 110, y);
  if (sig) { const sh = Math.min(160, 460 * sig.height / sig.width); c.drawImage(sig, 110, y + 16, sh * sig.width / sig.height, sh); }
  const q = qrcode(0, 'M'); q.addData(lien); q.make();
  const n = q.getModuleCount(), taille = 190, k = taille / n, qx = W - 110 - taille, qy = y + 6;
  c.fillStyle = '#053C3F'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) c.fillRect(qx + j * k, qy + i * k, Math.ceil(k), Math.ceil(k));
  c.fillStyle = '#566667'; c.font = '500 21px Montserrat'; c.textAlign = 'center';
  c.fillText('Fondation Soutoura · Nord Foire, Dakar · +221 77 900 39 12', W / 2, H - 50);
  return new Promise((ok, ko) => cv.toBlob(b => (b ? ok(b) : ko(new Error('Image impossible'))), 'image/png'));
}
