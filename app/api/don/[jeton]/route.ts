import { NextRequest } from 'next/server';
import { depot } from '@/lib/depot';
import { ErreurOp, signerPatch } from '@/lib/domaine';
import { erreurJson, json, signaler, vueDon } from '@/lib/serveur';

export const dynamic = 'force-dynamic';
const JETON = /^[a-z0-9]{6,16}$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!JETON.test(jeton)) return erreurJson('Lien non valide', 404);
  try {
    const p = await depot().parJeton(jeton);
    if (!p) return erreurJson('Lien non valide', 404);
    return json(await vueDon(p));
  } catch (err: any) { console.error(err); return erreurJson('Erreur du serveur', 500); }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!JETON.test(jeton)) return erreurJson('Lien non valide', 404);
  let corps: any;
  try { corps = await req.json(); } catch { return erreurJson('Requête non valide'); }
  try {
    const d = depot(), p = await d.parJeton(jeton);
    if (!p) return erreurJson('Lien non valide', 404);
    const e = await d.charger();
    const r = signerPatch(e, { ...p, signature: null }, corps?.saisie || {}, 'donateur', null);
    const { conflit } = await d.appliquer(r.patches, r.journal, 'donateur');
    if (conflit) return erreurJson('Cet engagement est déjà signé.', 409);
    await signaler();
    const apres = await d.parJeton(jeton);
    return json(await vueDon(apres!));
  } catch (err: any) {
    if (err instanceof ErreurOp) return erreurJson(err.message, err.statusCode, err.erreurs);
    console.error(err); return erreurJson('Erreur du serveur', 500);
  }
}
