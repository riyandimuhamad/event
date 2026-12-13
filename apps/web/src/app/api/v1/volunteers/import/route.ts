import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { VolunteerService } from '@/server/services/volunteer.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');

    if (!eventId) {
      return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    }

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();

    if (!body.volunteers || !Array.isArray(body.volunteers) || body.volunteers.length === 0) {
      return jsonError('VALIDATION_ERROR', 'Daftar volunteer wajib diisi (array non-kosong)', 422);
    }

    const createdList = await VolunteerService.bulkImportVolunteers(actor, eventId, body.volunteers);

    return jsonSuccess({
      message: `Berhasil mengimpor ${createdList.length} data volunteer`,
      volunteers: createdList,
    }, 201);
  } catch (err: unknown) {
    if ((err as Error)?.message === 'UNAUTHORIZED') return apiError(err, '');
    const error = err as Error;
    if (error.message === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', 'Hanya Manajer Acara atau Pemilik yang dapat mengimpor data volunteer', 403);
    }
    return apiError(err, 'Gagal mengimpor data volunteer', 400);
  }
}
