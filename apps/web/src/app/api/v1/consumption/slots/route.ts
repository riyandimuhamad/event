import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { ConsumptionService, SLOT_KINDS } from '@/server/services/consumption.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

const CreateSlotSchema = z.object({
  kind: z.enum(SLOT_KINDS),
  label: z.string().trim().min(2, 'Nama slot minimal 2 karakter').max(80),
  startsAt: z.string().min(1, 'Waktu mulai wajib diisi'),
  endsAt: z.string().min(1, 'Waktu selesai wajib diisi'),
  targetRecipients: z.number().int().positive().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const parsed = CreateSlotSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);
    return jsonSuccess(await ConsumptionService.createSlot(actor, eventId, parsed.data), 201);
  } catch (err) {
    return apiError(err, 'Gagal membuat slot konsumsi');
  }
}
