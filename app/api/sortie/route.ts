import { NextRequest } from 'next/server';
import { COOKIE, DUREE_S, creerSession, lireSession } from '@/lib/session';
import { json } from '@/lib/serveur';

export async function POST(req: NextRequest) {
  let role = '';
  try { role = (await req.json()).role; } catch { /* rien */ }
  const restants = (await lireSession(req.cookies.get(COOKIE)?.value)).filter(r => r !== role);
  const res = json({ ok: true });
  if (restants.length) res.cookies.set(COOKIE, await creerSession(restants), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.LEVEE_MEMOIRE, path: '/', maxAge: DUREE_S });
  else res.cookies.delete(COOKIE);
  return res;
}
