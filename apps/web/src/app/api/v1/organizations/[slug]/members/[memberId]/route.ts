import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { MembershipService } from '@/server/services/membership.service';
import { jsonError, jsonSuccess, apiError } from '@/lib/api-response';

export async function PATCH(req: NextRequest, { params }: { params: { slug: string; memberId: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    const body = await req.json();
    if (!['OWNER', 'ADMIN', 'MEMBER'].includes(body.role)) return jsonError('VALIDATION_ERROR', 'Peran tidak valid', 422);
    const updated = await MembershipService.updateRole(actor, params.memberId, body.role);
    return jsonSuccess({ id: updated.id, role: updated.role });
  } catch (err) {
    return apiError(err, 'Gagal mengubah peran');
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { slug: string; memberId: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    await MembershipService.removeMember(actor, params.memberId);
    return jsonSuccess({ removed: true });
  } catch (err) {
    return apiError(err, 'Gagal mengeluarkan anggota');
  }
}
