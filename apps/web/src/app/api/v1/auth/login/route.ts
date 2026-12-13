import { NextRequest } from 'next/server';
import { prisma, verifyPassword } from '@eventops/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { MembershipService } from '@/server/services/membership.service';
import { clientIp, rateLimit, resetRateLimit } from '@/lib/security/rate-limit';

const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;

function safeNext(next: unknown) {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string; next?: string };
  try {
    body = await req.json();
  } catch {
    return jsonError('BAD_REQUEST', 'Format permintaan tidak valid', 400);
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  if (!email || !password) {
    return jsonError('VALIDATION_ERROR', 'Email dan kata sandi wajib diisi', 422);
  }

  const key = `login:${clientIp(req.headers)}:${email}`;
  const limit = rateLimit(key, MAX_ATTEMPTS, WINDOW_MS);
  if (!limit.allowed) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60);
    return jsonError('TOO_MANY_ATTEMPTS', `Terlalu banyak percobaan masuk. Coba lagi dalam ${minutes} menit.`, 429);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError('INVALID_CREDENTIALS', 'Email atau kata sandi salah', 401);
  }
  resetRateLimit(key);

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await MembershipService.claimPendingLinks(user.id, user.email);

  const redirectTo = safeNext(body.next) || (await landingPathFor(user.id));
  const { token, maxAge } = createSessionToken(user.id);
  const res = jsonSuccess({ redirectTo });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return res;
}
