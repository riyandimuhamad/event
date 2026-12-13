import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@eventops/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { getSessionUserId } from '@/lib/auth/session';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { slugify } from '@/lib/format';

const CreateOrgSchema = z.object({
  name: z.string().trim().min(3, 'Nama organisasi minimal 3 karakter').max(120),
  description: z.string().trim().max(500).optional(),
});

/** Onboarding: the signed-in user creates an event organizer and becomes its Owner. */
export async function POST(req: NextRequest) {
  const userId = getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError('BAD_REQUEST', 'Format permintaan tidak valid', 400);
  }
  const parsed = CreateOrgSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError('VALIDATION_ERROR', parsed.error.issues[0].message, 422);
  }

  const base = slugify(parsed.data.name) || 'eo';
  let slug = base;
  for (let i = 2; await prisma.organization.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;

  const org = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name: parsed.data.name, slug, description: parsed.data.description || null },
    });
    await tx.organizationMember.create({ data: { organizationId: org.id, userId, role: 'OWNER' } });
    return org;
  });

  await AuditLogger.log({
    organizationId: org.id,
    actorId: userId,
    action: 'organization.created',
    entityType: 'Organization',
    entityId: org.id,
    after: { name: org.name, slug: org.slug },
  });

  return jsonSuccess({ slug: org.slug, redirectTo: `/${org.slug}/events` }, 201);
}
