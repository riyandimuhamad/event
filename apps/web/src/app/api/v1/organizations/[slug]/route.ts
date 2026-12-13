import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@eventops/db';
import { getCurrentActor } from '@/lib/auth/session';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { jsonError, jsonSuccess, apiError } from '@/lib/api-response';

const UpdateOrgSchema = z.object({
  name: z.string().trim().min(3, 'Nama organisasi minimal 3 karakter').max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const actor = await getCurrentActor(params.slug);
    if (actor.orgRole !== 'OWNER' && actor.orgRole !== 'ADMIN') throw new Error('FORBIDDEN');

    const parsed = UpdateOrgSchema.safeParse(await req.json());
    if (!parsed.success) return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);

    const before = await prisma.organization.findUniqueOrThrow({ where: { id: actor.organizationId } });
    const org = await prisma.organization.update({
      where: { id: actor.organizationId },
      data: { name: parsed.data.name, description: parsed.data.description || null },
    });
    await AuditLogger.log({
      organizationId: org.id,
      actorId: actor.userId,
      action: 'organization.updated',
      entityType: 'Organization',
      entityId: org.id,
      before: { name: before.name, description: before.description },
      after: { name: org.name, description: org.description },
    });
    return jsonSuccess({ id: org.id, name: org.name, description: org.description });
  } catch (err) {
    return apiError(err, 'Gagal menyimpan organisasi');
  }
}
