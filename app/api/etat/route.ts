import { NextRequest, NextResponse } from 'next/server';
import { depot } from '@/lib/depot';
import { erreurJson, json, rolesCourants, vueEcran, vueStaff } from '@/lib/serveur';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const vue = req.nextUrl.searchParams.get('vue') || '';
  const roles = await rolesCourants();
  const besoin = vue === 'ecran' ? 'regie' : vue;
  if (!['regie', 'hotesse', 'suivi'].includes(besoin)) return erreurJson('Vue inconnue');
  if (!roles.includes(besoin as any)) return erreurJson('Accès refusé', 401);
  try {
    const d = depot(), connu = Number(req.nextUrl.searchParams.get('rev'));
    if (connu && vue !== 'ecran') { const r = await d.rev(); if (r === connu) return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } }); }
    const e = await d.charger();
    return json(vue === 'ecran' ? vueEcran(e) : vueStaff(e, besoin as any));
  } catch (err: any) {
    console.error(err);
    return erreurJson('Le serveur ne répond pas correctement : ' + (err?.message || 'erreur'), 500);
  }
}
