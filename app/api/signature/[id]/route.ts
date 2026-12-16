import { NextRequest, NextResponse } from 'next/server';
import { depot } from '@/lib/depot';
import { erreurJson, rolesCourants } from '@/lib/serveur';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const roles = await rolesCourants();
  if (!roles.includes('suivi') && !roles.includes('hotesse')) return erreurJson('Accès refusé', 401);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return erreurJson('Introuvable', 404);
  const s = await depot().signature(id);
  if (!s || !s.startsWith('data:image/png;base64,')) return erreurJson('Introuvable', 404);
  return new NextResponse(Buffer.from(s.slice(22), 'base64'), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' } });
}
