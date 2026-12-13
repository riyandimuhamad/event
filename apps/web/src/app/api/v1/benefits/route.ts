import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { BenefitService } from '@/server/services/benefit.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

/** Generate fee + certificate rows for every volunteer who attended. */
export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    const result = await BenefitService.generateForAttendees(actor, eventId, Number(body.feeAmount ?? 0));
    return jsonSuccess(result, 201);
  } catch (err) {
    return apiError(err, 'Gagal membuat daftar benefit');
  }
}
