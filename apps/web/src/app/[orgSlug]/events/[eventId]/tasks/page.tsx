import React from 'react';
import { prisma } from '@eventops/db';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { TaskService } from '@/server/services/task.service';
import { TasksClient } from '@/components/features/TasksClient';

export default async function TasksPage({ params }: { params: { orgSlug: string; eventId: string } }) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'task', params.eventId);
  const [tasks, divisions, members] = await Promise.all([
    TaskService.list(actor, params.eventId),
    prisma.division.findMany({
      where: { eventId: params.eventId, deletedAt: null },
      select: { id: true, name: true, code: true },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.user.findMany({
      where: { memberships: { some: { organizationId: actor.organizationId } } },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    }),
  ]);
  const ctx = { organizationId: actor.organizationId, eventId: params.eventId };
  const writableDivisions = divisions.filter((d) => RbacGuard.can(actor, 'write', 'task', { ...ctx, divisionId: d.id })).map((d) => d.id);

  return (
    <TasksClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      currentUserId={actor.userId}
      ownDivisionId={actor.divisionId || null}
      initialTasks={JSON.parse(JSON.stringify(tasks))}
      divisions={divisions}
      members={members}
      writableDivisions={writableDivisions}
      canExport={RbacGuard.can(actor, 'read', 'task', ctx)}
    />
  );
}
