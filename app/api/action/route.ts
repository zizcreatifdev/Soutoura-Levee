import { NextRequest } from 'next/server';
import { depot } from '@/lib/depot';
import { ErreurOp, OPERATIONS } from '@/lib/domaine';
import { erreurJson, json, rolesCourants, signaler } from '@/lib/serveur';

export async function POST(req: NextRequest) {
  let a: any;
  try { a = await req.json(); } catch { return erreurJson('Requête non valide'); }
  const op = OPERATIONS[a?.action];
  if (!op) return erreurJson('Action inconnue');
  const roles = await rolesCourants();
  if (!roles.includes(op.role)) return erreurJson('Accès refusé', 401);
  try {
    const d = depot();
    for (let essai = 0; essai < 2; essai++) {
      const e = await d.charger();
      const r = op.run(e, a);
      if (!r.patches.length) return json({ ok: true, resultat: r.resultat });
      const { conflit } = await d.appliquer(r.patches, r.journal, op.role);
      if (!conflit) { await signaler(); return json({ ok: true, resultat: r.resultat }); }
    }
    return erreurJson('Cette promesse vient d\'être modifiée par quelqu\'un d\'autre. Rechargez.', 409);
  } catch (err: any) {
    if (err instanceof ErreurOp) return erreurJson(err.message, err.statusCode, err.erreurs);
    console.error(err);
    return erreurJson('Erreur du serveur : ' + (err?.message || 'inconnue'), 500);
  }
}
