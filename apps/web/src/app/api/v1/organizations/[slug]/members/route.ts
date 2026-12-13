import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { MembershipService } from '@/server/services/membership.service';
import { jsonError, jsonSuccess, apiError } from '@/lib/api-response';

const AddMemberSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
});

export async function GET(_req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    return jsonSuccess(await MembershipService.listMembers(actor));
  } catch (err) {
    return apiError(err, 'Gagal memuat anggota');
  }
}

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    const parsed = AddMemberSchema.safeParse(await req.json());
    if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);
    return jsonSuccess(await MembershipService.addMember(actor, parsed.data), 201);
  } catch (err) {
    return apiError(err, 'Gagal menambahkan anggota');
  }
}
