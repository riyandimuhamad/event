import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@eventops/db';
import { getSessionUserId } from '@/lib/auth/session';
import { jsonError, jsonSuccess } from '@/lib/api-response';

const ProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  phone: z.string().trim().max(30).optional().nullable(),
});

export async function PATCH(req: NextRequest) {
  const userId = getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);
  const parsed = ProfileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { fullName: parsed.data.fullName, phone: parsed.data.phone || null },
  });
  return jsonSuccess({ fullName: user.fullName, phone: user.phone });
}
