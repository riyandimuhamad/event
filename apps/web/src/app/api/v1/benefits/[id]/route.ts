import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { BenefitService } from '@/server/services/benefit.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

/** Certificate status: NOT_PRINTED → PRINTED (number issued once) → DELIVERED. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (body.status !== 'PRINTED' && body.status !== 'DELIVERED') {
      return jsonError('VALIDATION_ERROR', 'Status sertifikat tidak valid', 422);
    }
    const updated = await BenefitService.updateCertificateStatus(actor, params.id, body.status);
    return jsonSuccess({ id: updated.id, status: updated.status, certificateNumber: updated.certificateNumber });
  } catch (err) {
    return apiError(err, 'Gagal memperbarui sertifikat');
  }
}
