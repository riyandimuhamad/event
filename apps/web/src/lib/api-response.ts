import { NextResponse } from 'next/server';

/** Rupiah amounts and file sizes are BigInt in Prisma; JSON has no BigInt, so send them as numbers. */
function bigintReplacer(_key: string, value: unknown) {
  return typeof value === 'bigint' ? Number(value) : value;
}

export function jsonSuccess<T>(data: T, status = 200) {
  const body = JSON.stringify(
    {
      data,
      error: null,
      meta: {
        requestId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
      },
    },
    bigintReplacer
  );
  return new NextResponse(body, { status, headers: { 'content-type': 'application/json' } });
}

export function jsonError(
  code: string,
  message: string,
  status = 400,
  details?: Record<string, unknown>
) {
  return NextResponse.json(
    {
      data: null,
      error: {
        code,
        message,
        details: details || {},
      },
      meta: {
        requestId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
      },
    },
    { status }
  );
}

const KNOWN_ERRORS: Record<string, { status: number; message: string }> = {
  UNAUTHORIZED: { status: 401, message: 'Sesi Anda berakhir. Silakan masuk kembali.' },
  FORBIDDEN: { status: 403, message: 'Anda tidak memiliki akses untuk aksi ini.' },
  NOT_FOUND: { status: 404, message: 'Data tidak ditemukan.' },
};

/** Maps service error codes to HTTP responses; anything else is treated as a business-rule failure. */
export function apiError(err: unknown, fallback: string, status = 400) {
  const message = (err as Error)?.message || '';
  const known = KNOWN_ERRORS[message];
  if (known) return jsonError(message, known.message, known.status);
  return jsonError('BUSINESS_RULE', message || fallback, status);
}

/** Reads orgSlug + eventId from the query string. Throws a 400-mapped error when eventId is missing. */
export function eventParams(req: Request) {
  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get('eventId');
  if (!eventId) throw new Error('Parameter eventId wajib diisi');
  return { orgSlug: searchParams.get('orgSlug') || '', eventId, searchParams };
}

/** Parses a JSON body with a zod-like schema; throws the first issue message (mapped to 400). */
export async function parseBody<T>(req: Request, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } } }) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message || 'Data tidak valid');
  return parsed.data;
}
