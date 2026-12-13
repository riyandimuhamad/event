import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { VendorService } from '@/server/services/vendor.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function PATCH(req: NextRequest, { params }: { params: { id: string; orderId: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    const actor = await getCurrentActor(searchParams.get('orgSlug') || '', eventId);
    const body = await req.json().catch(() => ({}));
    if (typeof body.status !== 'string') return jsonError('VALIDATION_ERROR', 'Status wajib diisi', 422);
    return jsonSuccess(await VendorService.updateVendorOrderStatus(actor, eventId, params.orderId, body.status));
  } catch (err) {
    return apiError(err, 'Gagal mengubah status pesanan');
  }
}
