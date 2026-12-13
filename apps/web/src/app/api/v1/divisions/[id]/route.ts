import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { DivisionService } from '@/server/services/division.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');

    const actor = await getCurrentActor(orgSlug, eventId || undefined);
    const deleted = await DivisionService.softDeleteDivision(actor, params.id);

    return jsonSuccess({ message: 'Divisi berhasil dihapus', division: deleted });
  } catch (err: unknown) {
    if ((err as Error)?.message === 'UNAUTHORIZED') return apiError(err, '');
    const error = err as Error & { code?: string };
    if (error.code === 'DIVISION_HAS_ACTIVE_DEPENDENCIES') {
      return jsonError('DIVISION_HAS_ACTIVE_DEPENDENCIES', error.message, 409);
    }
    if (error.message === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', 'Hanya Manajer Acara atau Pemilik yang dapat menghapus divisi', 403);
    }
    return apiError(err, 'Gagal menghapus divisi', 400);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');

    const actor = await getCurrentActor(orgSlug, eventId || undefined);
    const body = await req.json();

    if (body.name !== undefined && !String(body.name).trim()) {
      return jsonError('VALIDATION_ERROR', 'Nama divisi wajib diisi', 422);
    }

    const updated = await DivisionService.updateDivision(actor, params.id, {
      name: body.name,
      description: body.description,
      headUserId: body.headUserId === '' ? null : body.headUserId,
    });

    return jsonSuccess(updated);
  } catch (err: unknown) {
    if ((err as Error)?.message === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', 'Hanya Manajer Acara atau Pemilik yang dapat mengubah divisi', 403);
    }
    return apiError(err, 'Gagal mengubah divisi', 400);
  }
}
