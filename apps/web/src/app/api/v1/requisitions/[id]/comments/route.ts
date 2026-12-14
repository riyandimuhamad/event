import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { RequisitionService } from '@/server/services/requisition.service';
import { jsonError, jsonSuccess, apiError } from '@/lib/api-response';

function actorFor(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get('eventId');
  if (!eventId) return null;
  return getCurrentActor(searchParams.get('orgSlug') || '', eventId);
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const actor = await actorFor(req);
    if (!actor) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    return jsonSuccess(await RequisitionService.listComments(actor, params.id));
  } catch (err) {
    return apiError(err, 'Gagal memuat komentar');
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const actor = await actorFor(req);
    if (!actor) return jsonError('BAD_REQUEST', 'Parameter eventId wajib diisi', 400);
    const body = await req.json().catch(() => ({}));
    return jsonSuccess(await RequisitionService.addComment(actor, params.id, String(body.body || '')), 201);
  } catch (err) {
    return apiError(err, 'Gagal mengirim komentar');
  }
}
