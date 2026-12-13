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
