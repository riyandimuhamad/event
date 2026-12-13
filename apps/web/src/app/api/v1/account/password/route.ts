import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma, hashPassword, verifyPassword } from '@eventops/db';
import { getSessionUserId } from '@/lib/auth/session';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { rateLimit } from '@/lib/security/rate-limit';

const PasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi'),
  newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter').max(200),
});

export async function POST(req: NextRequest) {
  const userId = getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);
  if (!rateLimit(`password:${userId}`, 10, 15 * 60 * 1000).allowed) {
    return jsonError('TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan. Coba lagi nanti.', 429);
  }

  const parsed = PasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    return jsonError('INVALID_CREDENTIALS', 'Kata sandi saat ini salah', 422, { field: 'currentPassword' });
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return jsonError('VALIDATION_ERROR', 'Kata sandi baru harus berbeda dari kata sandi saat ini', 422);
  }

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: hashPassword(parsed.data.newPassword) } });
  return jsonSuccess({ changed: true });
}
