import { jsonSuccess } from '@/lib/api-response';
import { SESSION_COOKIE } from '@/lib/auth/session';

export async function POST() {
  const res = jsonSuccess({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
