import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { MembershipService } from '@/server/services/membership.service';
import { jsonSuccess, apiError } from '@/lib/api-response';

export async function POST(_req: NextRequest, { params }: { params: { slug: string; memberId: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    return jsonSuccess(await MembershipService.resetPassword(actor, params.memberId));
  } catch (err) {
    return apiError(err, 'Gagal mengatur ulang kata sandi');
  }
}
