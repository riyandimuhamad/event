import { prisma } from '@eventops/db';

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  link?: string;
}

/**
 * In-app notifications (PRD M12). Delivery never blocks the action that triggered it: failures are
 * logged and swallowed so a notification problem cannot roll back a task or a requisition.
 */
export class NotificationService {
  static async notify(userIds: Array<string | null | undefined>, input: NotificationInput, exceptUserId?: string) {
    const ids = Array.from(new Set(userIds.filter((id): id is string => !!id && id !== exceptUserId)));
    if (ids.length === 0) return;
    try {
      await prisma.notification.createMany({
        data: ids.map((userId) => ({ userId, type: input.type, title: input.title, body: input.body, link: input.link })),
      });
    } catch (err) {
      console.error('notification failed', err);
    }
  }

  /** Heads of the given divisions (used for requisitions and tasks addressed to a division). */
  static async divisionHeads(divisionIds: Array<string | null | undefined>) {
    const ids = divisionIds.filter((d): d is string => !!d);
    if (ids.length === 0) return [];
    const divisions = await prisma.division.findMany({ where: { id: { in: ids } }, select: { headUserId: true } });
    return divisions.map((d) => d.headUserId);
  }

  /** App path inside an event, e.g. eventPath(org, event, 'requisitions?open=…'). */
  static async eventPath(organizationId: string, eventId: string, page: string) {
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { slug: true } });
    return org ? `/${org.slug}/events/${eventId}/${page}` : undefined;
  }

  static async list(userId: string) {
    const [items, unread] = await Promise.all([
      prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items, unread };
  }

  static async markRead(userId: string, id?: string) {
    await prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
  }
}
