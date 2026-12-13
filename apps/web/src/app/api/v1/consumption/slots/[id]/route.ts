import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { ConsumptionService } from '@/server/services/consumption.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await ConsumptionService.getSlotRecipients(actor, eventId, params.id));
  } catch (err) {
    return apiError(err, 'Gagal memuat daftar penerima');
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (body.status !== 'OPEN' && body.status !== 'CLOSED') {
      return jsonError('VALIDATION_ERROR', 'Status slot tidak valid', 422);
    }
    return jsonSuccess(await ConsumptionService.setSlotStatus(actor, eventId, params.id, body.status));
  } catch (err) {
    return apiError(err, 'Gagal mengubah status slot');
  }
}
