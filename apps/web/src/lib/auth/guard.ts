import { notFound } from 'next/navigation';
import { Actor, RbacGuard, RbacResource } from '@eventops/shared';

/** Server-page guard: a module the actor cannot read renders as 404, matching what the navigation hides. */
export function requireRead(actor: Actor, resource: RbacResource, eventId: string) {
  if (!RbacGuard.can(actor, 'read', resource, { organizationId: actor.organizationId, eventId })) {
    notFound();
  }
}
