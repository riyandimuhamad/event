import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { BenefitService } from '@/server/services/benefit.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

/** Rule B8: move selected fees from UNPAID to PROCESSING. */
export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (!Array.isArray(body.benefitIds) || body.benefitIds.length === 0) {
      return jsonError('VALIDATION_ERROR', 'Pilih minimal satu fee', 422);
    }
    return jsonSuccess(await BenefitService.markProcessing(actor, body.benefitIds));
  } catch (err) {
    if ((err as Error).message === 'FORBIDDEN_DISBURSE') {
      return jsonError('FORBIDDEN', 'Hanya Owner atau Event Manager yang boleh memproses fee', 403);
    }
    return apiError(err, 'Gagal memproses fee');
  }
}
