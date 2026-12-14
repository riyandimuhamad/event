import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'eventops_session';
const PUBLIC_PATHS = ['/', '/login', '/register'];

/**
 * Cheap gate: bounce visitors without a session cookie to the login page.
 * The signature itself is verified server-side in getCurrentActor (Node runtime).
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC_PATHS.includes(pathname) || pathname.startsWith('/daftar/')) return NextResponse.next();

  if (!req.cookies.get(SESSION_COOKIE)?.value) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next|favicon|.*\\..*).*)'],
};
