import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { NotificationService } from './notification.service';
import { assertCan, assertDivision, assertEventInOrg, parseDate } from './event-scope';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface TaskInput {
  title: string;
  description?: string | null;
  divisionId: string;
  assigneeId?: string | null;
  dueAt?: string | null;
  priority?: TaskPriority;
}

const include = {
  division: { select: { id: true, name: true, code: true } },
  assignee: { select: { id: true, fullName: true } },
} as const;

async function assertAssignee(organizationId: string, assigneeId?: string | null) {
  if (!assigneeId) return null;
  const member = await prisma.organizationMember.findFirst({ where: { organizationId, userId: assigneeId }, select: { userId: true } });
  if (!member) throw new Error('Penanggung jawab harus anggota tim EO');
  return assigneeId;
}

export class TaskService {
  static async list(actor: Actor, eventId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'task', eventId);
    return prisma.task.findMany({
      where: { eventId },
      include,
      orderBy: [{ status: 'asc' }, { dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });
  }

  static async create(actor: Actor, eventId: string, input: TaskInput) {
    const event = await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'task', eventId, input.divisionId);
    await assertDivision(eventId, input.divisionId);
    const assigneeId = await assertAssignee(actor.organizationId, input.assigneeId);
    const task = await prisma.task.create({
      data: {
        eventId,
        divisionId: input.divisionId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        assigneeId,
        dueAt: parseDate(input.dueAt, 'Tenggat'),
        priority: input.priority || 'MEDIUM',
        createdBy: actor.userId,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'task.created',
      entityType: 'Task',
      entityId: task.id,
      after: { title: task.title, division: task.division.name, priority: task.priority },
    });
    if (assigneeId) {
      await NotificationService.notify(
        [assigneeId],
        {
          type: 'task.assigned',
          title: 'Tugas baru untuk Anda',
          body: `${task.title} · ${event.name}`,
          link: await NotificationService.eventPath(actor.organizationId, eventId, 'tasks'),
        },
        actor.userId
      );
    }
    return task;
  }

  static async update(actor: Actor, eventId: string, taskId: string, input: Partial<TaskInput> & { status?: TaskStatus }) {
    const event = await assertEventInOrg(actor, eventId);
    const task = await prisma.task.findFirst({ where: { id: taskId, eventId } });
    if (!task) throw new Error('NOT_FOUND');
    assertCan(actor, 'write', 'task', eventId, task.divisionId);
    if (input.divisionId && input.divisionId !== task.divisionId) {
      assertCan(actor, 'write', 'task', eventId, input.divisionId);
      await assertDivision(eventId, input.divisionId);
    }
    const assigneeId = input.assigneeId === undefined ? undefined : await assertAssignee(actor.organizationId, input.assigneeId);
    const status = input.status;
    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        title: input.title?.trim(),
        description: input.description === undefined ? undefined : input.description?.trim() || null,
        divisionId: input.divisionId,
        assigneeId,
        dueAt: input.dueAt === undefined ? undefined : parseDate(input.dueAt, 'Tenggat'),
        priority: input.priority,
        status,
        completedAt: status ? (status === 'DONE' ? task.completedAt || new Date() : null) : undefined,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: status && status !== task.status ? 'task.status_changed' : 'task.updated',
      entityType: 'Task',
      entityId: task.id,
      before: { title: task.title, status: task.status, assigneeId: task.assigneeId },
      after: { title: updated.title, status: updated.status, assigneeId: updated.assigneeId },
    });
    if (assigneeId && assigneeId !== task.assigneeId) {
      await NotificationService.notify(
        [assigneeId],
        {
          type: 'task.assigned',
          title: 'Tugas baru untuk Anda',
          body: `${updated.title} · ${event.name}`,
          link: await NotificationService.eventPath(actor.organizationId, eventId, 'tasks'),
        },
        actor.userId
      );
    }
    if (status === 'DONE' && task.status !== 'DONE' && task.createdBy) {
      await NotificationService.notify(
        [task.createdBy],
        {
          type: 'task.done',
          title: 'Tugas selesai',
          body: `${updated.title} ditandai selesai`,
          link: await NotificationService.eventPath(actor.organizationId, eventId, 'tasks'),
        },
        actor.userId
      );
    }
    return updated;
  }

  static async remove(actor: Actor, eventId: string, taskId: string) {
    await assertEventInOrg(actor, eventId);
    const task = await prisma.task.findFirst({ where: { id: taskId, eventId } });
    if (!task) throw new Error('NOT_FOUND');
    assertCan(actor, 'write', 'task', eventId, task.divisionId);
    await prisma.task.delete({ where: { id: taskId } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'task.deleted',
      entityType: 'Task',
      entityId: task.id,
      before: { title: task.title, status: task.status },
    });
    return { id: taskId };
  }
}
