import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { VendorService } from '@/server/services/vendor.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

const CreateOrderSchema = z.object({
  description: z.string().trim().min(3, 'Deskripsi pesanan minimal 3 karakter').max(200),
  amount: z.number().positive('Nilai pesanan harus lebih dari 0'),
  divisionId: z.string().uuid('Pilih divisi pemesan'),
  dueAt: z.string().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    const actor = await getCurrentActor(searchParams.get('orgSlug') || '', eventId);
    const parsed = CreateOrderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);
    return jsonSuccess(await VendorService.createVendorOrder(actor, eventId, params.id, parsed.data), 201);
  } catch (err) {
    return apiError(err, 'Gagal membuat pesanan');
  }
}
