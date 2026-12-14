import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { VendorService } from '@/server/services/vendor.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const Attendance = z.object({ direction: z.enum(['IN', 'OUT']) });

export async function POST(req: NextRequest, { params }: { params: { crewId: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    const { direction } = await parseBody(req, Attendance);
    return jsonSuccess(await VendorService.recordCrewAttendance(actor, eventId, params.crewId, direction));
  } catch (err) {
    return apiError(err, 'Gagal mencatat kehadiran kru');
  }
}
