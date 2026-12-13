import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma, hashPassword } from '@eventops/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/auth/session';
import { AuditLogger } from '@/lib/audit/audit-logger';

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter'),
  organizationName: z.string().trim().min(3, 'Nama organisasi minimal 3 karakter'),
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  password: z.string().min(8, 'Password minimal 8 karakter'),
});

function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'eo'
  );
}

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError('BAD_REQUEST', 'Format permintaan tidak valid', 400);
  }

  const parsed = RegisterSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return jsonError('VALIDATION_ERROR', first.message, 422, { field: String(first.path[0] ?? '') });
  }
  const { fullName, organizationName, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return jsonError('EMAIL_TAKEN', 'Email sudah terdaftar. Silakan masuk.', 409, { field: 'email' });
  }

  const base = slugify(organizationName);
  let slug = base;
  for (let i = 2; await prisma.organization.findUnique({ where: { slug } }); i++) {
    slug = `${base}-${i}`;
  }

  const { user, org } = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email, fullName, passwordHash: hashPassword(password), lastLoginAt: new Date() },
    });
    const org = await tx.organization.create({ data: { name: organizationName, slug } });
    await tx.organizationMember.create({
      data: { organizationId: org.id, userId: user.id, role: 'OWNER' },
    });
    return { user, org };
  });

  await AuditLogger.log({
    organizationId: org.id,
    actorId: user.id,
    action: 'organization.created',
    entityType: 'Organization',
    entityId: org.id,
    after: { name: org.name, slug: org.slug },
  }).catch(() => undefined);

  const { token, maxAge } = createSessionToken(user.id);
  const res = jsonSuccess({ redirectTo: `/${org.slug}/events` }, 201);
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return res;
}
