import { NextRequest } from 'next/server';
import { getSessionUserId } from '@/lib/auth/session';
import { NotificationService } from '@/server/services/notification.service';
import { jsonError, jsonSuccess } from '@/lib/api-response';

export async function GET() {
  const userId = getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);
  return jsonSuccess(await NotificationService.list(userId));
}

/** Marks one notification ({ id }) or all of them ({}) as read. */
export async function POST(req: NextRequest) {
  const userId = getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);
  const body = await req.json().catch(() => ({}));
  await NotificationService.markRead(userId, typeof body.id === 'string' ? body.id : undefined);
  return jsonSuccess({ ok: true });
}
