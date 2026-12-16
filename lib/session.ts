/* Session signée (HMAC SHA-256) dans un cookie httpOnly. Fonctionne côté middleware (edge) et côté serveur (Node). */
import type { Role } from './types';

export const COOKIE = 'levee_session';
export const DUREE_S = 60 * 60 * 18; // 18 heures : couvre la soirée et le lendemain matin

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; b.forEach(x => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function deB64url(s: string): string {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  return atob(s);
}
function secret(): string {
  const s = process.env.SESSION_SECRET || (process.env.LEVEE_MEMOIRE ? 'developpement-local-uniquement-0000000000' : '');
  if (s.length < 32) throw new Error('SESSION_SECRET manquant ou trop court (32 caractères minimum).');
  return s;
}
async function cle(): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function creerSession(roles: Role[]): Promise<string> {
  const corps = b64url(new TextEncoder().encode(JSON.stringify({ r: Array.from(new Set(roles)), exp: Math.floor(Date.now() / 1000) + DUREE_S })));
  const sig = await crypto.subtle.sign('HMAC', await cle(), new TextEncoder().encode(corps));
  return corps + '.' + b64url(sig);
}
export async function lireSession(valeur: string | undefined | null): Promise<Role[]> {
  if (!valeur || valeur.indexOf('.') < 0) return [];
  try {
    const [corps, sig] = valeur.split('.');
    const brut = deB64url(sig), octets = new Uint8Array(brut.length);
    for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
    const ok = await crypto.subtle.verify('HMAC', await cle(), octets, new TextEncoder().encode(corps));
    if (!ok) return [];
    const d = JSON.parse(deB64url(corps));
    if (!d.exp || d.exp < Date.now() / 1000) return [];
    return (d.r || []).filter((r: string) => r === 'regie' || r === 'hotesse' || r === 'suivi');
  } catch { return []; }
}
export function codeAttendu(role: Role): string {
  const v = { regie: process.env.CODE_REGIE, hotesse: process.env.CODE_HOTESSE, suivi: process.env.CODE_SUIVI }[role];
  if (v && /^\d{6}$/.test(v)) return v;
  if (process.env.LEVEE_MEMOIRE) return { regie: '111111', hotesse: '222222', suivi: '333333' }[role];
  return ''; // aucun code configuré : l'accès reste fermé
}
/* Comparaison à durée constante */
export function egal(a: string, b: string): boolean {
  if (a.length !== b.length || !a.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
