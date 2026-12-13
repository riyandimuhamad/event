import { prisma } from '@eventops/db';

/**
 * Where a user lands after signing in:
 * - no organization yet → onboarding (create an EO or wait to be invited)
 * - owners and admins → the organization's event list
 * - everyone else → the latest event they take part in
 */
export async function landingPathFor(userId: string): Promise<string> {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId },
    include: { organization: true },
    orderBy: { joinedAt: 'asc' },
  });

  if (!membership) return '/onboarding';

  const orgSlug = membership.organization.slug;
  if (membership.role === 'OWNER' || membership.role === 'ADMIN') {
    return `/${orgSlug}/events`;
  }

  const event = await prisma.event.findFirst({
    where: { organizationId: membership.organizationId, deletedAt: null, status: { not: 'ARCHIVED' } },
    orderBy: { startsAt: 'desc' },
  });

  return event ? `/${orgSlug}/events/${event.id}/overview` : `/${orgSlug}/events`;
}
