import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { VolunteerService } from '@/server/services/volunteer.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const CheckOut = z.object({ code: z.string().trim().min(3, 'Kode volunteer wajib diisi') });

export async function POST(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    const { code } = await parseBody(req, CheckOut);
    return jsonSuccess(await VolunteerService.checkOutVolunteer(actor, eventId, code));
  } catch (err) {
    return apiError(err, 'Check-out gagal');
  }
}
