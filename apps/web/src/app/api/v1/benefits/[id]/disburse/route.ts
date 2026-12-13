import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { BenefitService } from '@/server/services/benefit.service';
import { saveUpload } from '@/lib/storage/local-storage';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

/** Rule B8: mark a PROCESSING fee as PAID. Expects multipart form data with `proof` (file) and `paidAt`. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const form = await req.formData();
    const proof = form.get('proof');
    if (!(proof instanceof File)) {
      return jsonError('PROOF_FILE_REQUIRED', 'Unggah bukti transfer terlebih dahulu', 422);
    }
    const paidAtRaw = form.get('paidAt');
    const paidAt = typeof paidAtRaw === 'string' && paidAtRaw ? new Date(paidAtRaw) : undefined;
    if (paidAt && Number.isNaN(paidAt.getTime())) {
      return jsonError('VALIDATION_ERROR', 'Tanggal bayar tidak valid', 422);
    }

    // Check permission before storing anything.
    if (!(actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER')) {
      throw new Error('FORBIDDEN_DISBURSE');
    }
    const file = await saveUpload(proof, actor.organizationId, actor.userId);
    const updated = await BenefitService.disburseFee(actor, params.id, file.id, paidAt);
    return jsonSuccess({ id: updated.id, status: updated.status, paidAt: updated.paidAt, proofFileId: updated.proofFileId });
  } catch (err) {
    if ((err as Error).message === 'FORBIDDEN_DISBURSE') {
      return jsonError('FORBIDDEN', 'Hanya Owner atau Event Manager yang boleh mencairkan fee', 403);
    }
    return apiError(err, 'Gagal mencatat pembayaran fee');
  }
}
