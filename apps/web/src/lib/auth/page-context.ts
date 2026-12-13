import { notFound, redirect } from 'next/navigation';
import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { getCurrentActor, roleLabel } from './session';

/**
 * Shared loader for authenticated app pages: resolves org, actor and shell data,
 * and turns auth failures into the right navigation (login vs 404).
 */
export async function loadShellContext(orgSlug: string, eventId?: string) {
  let actor: Actor;
  try {
    actor = await getCurrentActor(orgSlug, eventId);
  } catch (e) {
    const code = (e as Error).message;
    if (code === 'UNAUTHORIZED') redirect('/login');
    notFound();
  }

  const [org, user, events] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: actor.organizationId } }),
    prisma.user.findUniqueOrThrow({ where: { id: actor.userId } }),
    prisma.event.findMany({
      where: { organizationId: actor.organizationId, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { startsAt: 'desc' },
    }),
  ]);

  return {
    actor,
    org,
    events,
    user: { name: user.fullName, email: user.email, roleLabel: roleLabel(actor) },
  };
}
