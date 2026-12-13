import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { TalentService } from '@/server/services/talent.service';
import { jsonSuccess, jsonError, apiError } from '@/lib/api-response';

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');

    if (!eventId) {
      return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    }

    const actor = await getCurrentActor(orgSlug, eventId);
    const deleted = await TalentService.deleteTalent(actor, eventId, params.id);

    return jsonSuccess({ message: 'Talent berhasil dihapus', talent: deleted });
  } catch (err: unknown) {
    if ((err as Error)?.message === 'UNAUTHORIZED') return apiError(err, '');
    const error = err as Error;
    if (error.message === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', 'Hanya Manajer Acara atau Pemilik yang dapat menghapus talent', 403);
    }
    return apiError(err, 'Gagal menghapus talent', 400);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const orgSlug = searchParams.get('orgSlug') || '';
    const eventId = searchParams.get('eventId');
    if (!eventId) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);

    const actor = await getCurrentActor(orgSlug, eventId);
    const body = await req.json();
    if (!['DRAFT', 'SIGNED', 'CANCELLED'].includes(body.contractStatus)) {
      return jsonError('VALIDATION_ERROR', 'Status kontrak tidak valid', 422);
    }

    const updated = await TalentService.updateContractStatus(actor, eventId, params.id, body.contractStatus);
    return jsonSuccess(updated);
  } catch (err: unknown) {
    return apiError(err, 'Gagal mengubah status kontrak');
  }
}
