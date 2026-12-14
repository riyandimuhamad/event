import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { TalentService } from '@/server/services/talent.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const LogComm = z.object({
  channel: z.enum(['EMAIL', 'PHONE', 'WHATSAPP', 'IN_PERSON']),
  summary: z.string().trim().min(3, 'Ringkasan minimal 3 karakter').max(1000),
  occurredAt: z.string().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await TalentService.logCommunication(actor, eventId, params.id, await parseBody(req, LogComm)), 201);
  } catch (err) {
    return apiError(err, 'Gagal mencatat komunikasi');
  }
}
