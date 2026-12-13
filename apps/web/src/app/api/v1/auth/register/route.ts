import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma, hashPassword } from '@eventops/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { MembershipService } from '@/server/services/membership.service';
import { clientIp, rateLimit } from '@/lib/security/rate-limit';

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200),
});

/** Creates an account only. Organizations are created afterwards in onboarding, or joined by invitation. */
export async function POST(req: NextRequest) {
  const limit = rateLimit(`register:${clientIp(req.headers)}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) return jsonError('TOO_MANY_ATTEMPTS', 'Terlalu banyak pendaftaran. Coba lagi nanti.', 429);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError('BAD_REQUEST', 'Format permintaan tidak valid', 400);
  }

  const parsed = RegisterSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return jsonError('VALIDATION_ERROR', first.message, 422, { field: String(first.path[0] ?? '') });
  }
  const { fullName, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return jsonError('EMAIL_TAKEN', 'Email sudah terdaftar. Silakan masuk.', 409, { field: 'email' });
  }

  const user = await prisma.user.create({
    data: { email, fullName, passwordHash: hashPassword(password), lastLoginAt: new Date() },
  });
  await MembershipService.claimPendingLinks(user.id, user.email);

  const { token, maxAge } = createSessionToken(user.id);
  const res = jsonSuccess({ redirectTo: await landingPathFor(user.id) }, 201);
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return res;
}
