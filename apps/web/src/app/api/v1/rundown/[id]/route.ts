import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { RundownService, RUNDOWN_STATUSES } from '@/server/services/rundown.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const UpdateItem = z.object({
  title: z.string().trim().min(2, 'Nama agenda minimal 2 karakter').max(160).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  location: z.string().max(120).optional().nullable(),
  divisionId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  status: z.enum(RUNDOWN_STATUSES).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await RundownService.update(actor, eventId, params.id, await parseBody(req, UpdateItem)));
  } catch (err) {
    return apiError(err, 'Gagal memperbarui agenda');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await RundownService.remove(await getCurrentActor(orgSlug, eventId), eventId, params.id));
  } catch (err) {
    return apiError(err, 'Gagal menghapus agenda');
  }
}
