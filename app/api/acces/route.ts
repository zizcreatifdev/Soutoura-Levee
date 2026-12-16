import { NextRequest } from 'next/server';
import { COOKIE, DUREE_S, codeAttendu, creerSession, egal, lireSession } from '@/lib/session';
import { erreurJson, json } from '@/lib/serveur';
import type { Role } from '@/lib/types';

/* Limite simple des essais par adresse (au mieux sur une instance serveur) */
const essais = new Map<string, { n: number; jusqua: number }>();

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  const e = essais.get(ip);
  if (e && e.n >= 8 && e.jusqua > Date.now()) return erreurJson('Trop d\'essais. Réessayez dans quelques minutes.', 429);
  let corps: any = {};
  try { corps = await req.json(); } catch { return erreurJson('Requête non valide'); }
  const role = corps.role as Role, code = String(corps.code || '');
  if (!['regie', 'hotesse', 'suivi'].includes(role)) return erreurJson('Accès inconnu');
  const attendu = codeAttendu(role);
  if (!attendu) return erreurJson('Cet accès n\'est pas configuré sur le serveur.', 503);
  if (!egal(code, attendu)) {
    const x = e && e.jusqua > Date.now() ? e : { n: 0, jusqua: Date.now() + 10 * 60000 };
    x.n++; essais.set(ip, x);
    await new Promise(r => setTimeout(r, 700));
    return erreurJson('Code incorrect.', 401);
  }
  essais.delete(ip);
  const actuels = await lireSession(req.cookies.get(COOKIE)?.value);
  const res = json({ ok: true });
  res.cookies.set(COOKIE, await creerSession([...actuels, role]), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.LEVEE_MEMOIRE, path: '/', maxAge: DUREE_S });
  return res;
}
