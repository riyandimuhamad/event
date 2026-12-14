import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { RegistrationService } from '@/server/services/registration.service';
import { apiError, jsonSuccess, parseBody } from '@/lib/api-response';

const Toggle = z.object({ open: z.boolean(), note: z.string().max(500).optional().nullable() });

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const actor = await getCurrentActor(searchParams.get('orgSlug') || '', params.id);
    const body = await parseBody(req, Toggle);
    return jsonSuccess(await RegistrationService.setOpen(actor, params.id, body.open, body.note));
  } catch (err) {
    return apiError(err, 'Gagal mengubah pendaftaran');
  }
}
