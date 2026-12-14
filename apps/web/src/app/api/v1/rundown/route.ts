import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { RundownService } from '@/server/services/rundown.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const CreateItem = z.object({
  title: z.string().trim().min(2, 'Nama agenda minimal 2 karakter').max(160),
  startsAt: z.string().min(1, 'Waktu mulai wajib diisi'),
  endsAt: z.string().min(1, 'Waktu selesai wajib diisi'),
  location: z.string().max(120).optional().nullable(),
  divisionId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await RundownService.list(await getCurrentActor(orgSlug, eventId), eventId));
  } catch (err) {
    return apiError(err, 'Gagal memuat rundown');
  }
}

export async function POST(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await RundownService.create(actor, eventId, await parseBody(req, CreateItem)), 201);
  } catch (err) {
    return apiError(err, 'Gagal menambah agenda');
  }
}
