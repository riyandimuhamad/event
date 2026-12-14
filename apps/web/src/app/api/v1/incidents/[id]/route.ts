import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { IncidentService } from '@/server/services/incident.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const Resolve = z.object({ resolution: z.string().max(2000).optional().default(''), reopen: z.boolean().optional() });

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await parseBody(req, Resolve);
    return jsonSuccess(await IncidentService.resolve(actor, eventId, params.id, body.resolution, body.reopen));
  } catch (err) {
    return apiError(err, 'Gagal memperbarui insiden');
  }
}
