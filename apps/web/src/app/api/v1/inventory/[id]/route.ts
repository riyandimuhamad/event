import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { InventoryService } from '@/server/services/inventory.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    const updated = await InventoryService.updateStock(actor, eventId, params.id, Number(body.totalStock));
    return jsonSuccess(updated);
  } catch (err) {
    return apiError(err, 'Gagal mengubah stok');
  }
}
