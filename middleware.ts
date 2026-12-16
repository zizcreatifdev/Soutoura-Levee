import { NextRequest, NextResponse } from 'next/server';
import { COOKIE, lireSession } from './lib/session';

const PAGES: Record<string, string> = { '/regie': 'regie', '/ecran': 'regie', '/hotesse': 'hotesse', '/suivi': 'suivi' };

export async function middleware(req: NextRequest) {
  const besoin = PAGES[req.nextUrl.pathname];
  if (!besoin) return NextResponse.next();
  const roles = await lireSession(req.cookies.get(COOKIE)?.value);
  if (roles.includes(besoin as any)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/acces/' + besoin; url.search = '?suite=' + encodeURIComponent(req.nextUrl.pathname);
  return NextResponse.redirect(url);
}
export const config = { matcher: ['/regie', '/ecran', '/hotesse', '/suivi'] };
