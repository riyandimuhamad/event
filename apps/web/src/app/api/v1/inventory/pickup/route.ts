import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { InventoryService } from '@/server/services/inventory.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    const code = searchParams.get('code');
    if (!eventId || !code) return jsonError('BAD_REQUEST', 'Kode volunteer wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await InventoryService.lookupPickup(actor, eventId, code));
  } catch (err) {
    return apiError(err, 'Gagal mencari volunteer', 404);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (!body.volunteerId || !Array.isArray(body.itemIds)) {
      return jsonError('VALIDATION_ERROR', 'Data pengambilan tidak lengkap', 422);
    }
    const result = await InventoryService.recordPickup(actor, eventId, body.volunteerId, body.itemIds);
    return jsonSuccess({ count: result.length }, 201);
  } catch (err) {
    return apiError(err, 'Gagal mencatat pengambilan', 409);
  }
}
