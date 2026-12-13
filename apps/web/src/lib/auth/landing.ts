import { prisma } from '@eventops/db';

/**
 * Where a user lands after signing in: org managers see the event list,
 * everyone else goes straight to the event they take part in.
 */
export async function landingPathFor(userId: string): Promise<string> {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    include: { organization: true },
    orderBy: { joinedAt: 'asc' },
  });

  if (!membership) return '/login?error=no-org';

  const orgSlug = membership.organization.slug;
  if (membership.role === 'OWNER' || membership.role === 'ADMIN') {
    return `/${orgSlug}/events`;
  }

  const event = await prisma.event.findFirst({
    where: { organizationId: membership.organizationId, deletedAt: null },
    orderBy: { startsAt: 'desc' },
  });

  return event ? `/${orgSlug}/events/${event.id}/overview` : `/${orgSlug}/events`;
}
