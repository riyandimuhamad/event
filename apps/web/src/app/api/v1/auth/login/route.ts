import { NextRequest } from 'next/server';
import { prisma, verifyPassword } from '@eventops/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return jsonError('BAD_REQUEST', 'Format permintaan tidak valid', 400);
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (!email || !password) {
    return jsonError('VALIDATION_ERROR', 'Email dan password wajib diisi', 422);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError('INVALID_CREDENTIALS', 'Email atau password salah', 401);
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  const redirectTo = await landingPathFor(user.id);
  const { token, maxAge } = createSessionToken(user.id);
  const res = jsonSuccess({ redirectTo });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return res;
}
