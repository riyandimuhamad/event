import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { InventoryService, INVENTORY_CATEGORIES, InventoryCategory } from '@/server/services/inventory.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (!body.name || !INVENTORY_CATEGORIES.includes(body.category)) {
      return jsonError('VALIDATION_ERROR', 'Nama dan kategori barang wajib diisi', 422);
    }

    const item = await InventoryService.createItem(actor, eventId, {
      category: body.category as InventoryCategory,
      name: String(body.name).trim(),
      variant: body.variant ? String(body.variant).trim().toUpperCase() : undefined,
      totalStock: Number(body.totalStock),
    });
    return jsonSuccess(item, 201);
  } catch (err) {
    return apiError(err, 'Gagal menambah barang');
  }
}
