import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { assertCan, assertEventInOrg } from './event-scope';
import { BudgetService } from './budget.service';

const countBy = <T,>(rows: T[], key: (r: T) => string) =>
  rows.reduce<Record<string, number>>((acc, r) => {
    const k = key(r);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

export class ReportService {
  /** Final event report: one summary of every module, for the post-event wrap-up and stakeholders. */
  static async summary(actor: Actor, eventId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'report', eventId);

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { id: true, name: true, venueName: true, startsAt: true, endsAt: true, currentPhase: true, expectedAttendees: true },
    });

    const [divisions, committee, volunteers, assignments, slots, requisitions, tasks, incidents, crews, crewAttendance, talents, sponsors, deliverables, benefits, budget] =
      await Promise.all([
        prisma.division.findMany({ where: { eventId, deletedAt: null }, select: { id: true, name: true, code: true }, orderBy: { sortOrder: 'asc' } }),
        prisma.committeeMember.count({ where: { eventId, deletedAt: null } }),
        prisma.volunteer.findMany({ where: { eventId, deletedAt: null }, select: { registrationStatus: true, divisionId: true } }),
        prisma.volunteerShift.findMany({
          where: { shift: { eventId }, volunteer: { deletedAt: null }, status: { not: 'CANCELLED' } },
          select: { checkedInAt: true, checkedOutAt: true, shift: { select: { divisionId: true } } },
        }),
        prisma.consumptionSlot.findMany({ where: { eventId }, orderBy: { startsAt: 'asc' }, select: { label: true, targetRecipients: true, servedCount: true } }),
        prisma.requisition.findMany({ where: { eventId }, select: { status: true } }),
        prisma.task.findMany({ where: { eventId }, select: { status: true, divisionId: true } }),
        prisma.incident.findMany({ where: { eventId }, select: { status: true, category: true, severity: true } }),
        prisma.vendorCrew.count({ where: { eventId, status: 'ACTIVE' } }),
        prisma.crewAttendance.count({ where: { vendorCrew: { eventId }, checkedInAt: { not: null } } }),
        prisma.talent.findMany({ where: { eventId }, select: { contractStatus: true, shows: { select: { id: true } } } }),
        prisma.sponsor.count({ where: { eventId } }),
        prisma.sponsorDeliverable.findMany({ where: { sponsor: { eventId } }, select: { status: true } }),
        prisma.benefit.findMany({ where: { eventId }, select: { kind: true, status: true, amount: true } }),
        BudgetService.overview(actor, eventId).catch(() => null),
      ]);

    const approved = volunteers.filter((v) => v.registrationStatus === 'APPROVED').length;
    const checkedIn = assignments.filter((a) => a.checkedInAt).length;
    const fees = benefits.filter((b) => b.kind === 'FEE');
    const certs = benefits.filter((b) => b.kind === 'CERTIFICATE');

    return {
      event,
      generatedAt: new Date(),
      team: { divisions: divisions.length, committee, volunteersTotal: volunteers.length, volunteersApproved: approved },
      volunteerStatus: countBy(volunteers, (v) => v.registrationStatus),
      attendance: {
        assignments: assignments.length,
        checkedIn,
        checkedOut: assignments.filter((a) => a.checkedOutAt).length,
        crewTotal: crews,
        crewCheckedIn: crewAttendance,
      },
      perDivision: divisions.map((d) => {
        const a = assignments.filter((x) => x.shift.divisionId === d.id);
        const t = tasks.filter((x) => x.divisionId === d.id);
        return {
          name: d.name,
          code: d.code,
          volunteers: volunteers.filter((v) => v.divisionId === d.id && v.registrationStatus === 'APPROVED').length,
          assignments: a.length,
          checkedIn: a.filter((x) => x.checkedInAt).length,
          tasks: t.length,
          tasksDone: t.filter((x) => x.status === 'DONE').length,
        };
      }),
      consumption: slots,
      requisitions: countBy(requisitions, (r) => r.status),
      tasks: { total: tasks.length, done: tasks.filter((t) => t.status === 'DONE').length },
      incidents: {
        total: incidents.length,
        open: incidents.filter((i) => i.status === 'OPEN').length,
        high: incidents.filter((i) => i.severity === 'HIGH').length,
        byCategory: countBy(incidents, (i) => i.category),
      },
      talents: { total: talents.length, signed: talents.filter((t) => t.contractStatus === 'SIGNED').length, shows: talents.reduce((a, t) => a + t.shows.length, 0) },
      sponsors: { total: sponsors, deliverables: deliverables.length, delivered: deliverables.filter((d) => d.status === 'DELIVERED').length },
      benefits: {
        fees: fees.length,
        feesPaid: fees.filter((f) => f.status === 'PAID').length,
        feeTotal: fees.reduce((a, f) => a + Number(f.amount || 0), 0),
        feePaidTotal: fees.filter((f) => f.status === 'PAID').reduce((a, f) => a + Number(f.amount || 0), 0),
        certificates: certs.length,
        certificatesDelivered: certs.filter((c) => c.status === 'DELIVERED').length,
      },
      budget: budget?.totals ?? null,
    };
  }

  /** Activity log for an event, newest first, with the actor's name resolved. */
  static async activity(actor: Actor, eventId: string, opts: { cursor?: string; limit?: number; entityType?: string } = {}) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'report', eventId);
    const limit = Math.min(Math.max(opts.limit || 50, 1), 100);
    const rows = await prisma.auditLog.findMany({
      where: {
        organizationId: actor.organizationId,
        eventId,
        ...(opts.entityType ? { entityType: opts.entityType } : {}),
        ...(opts.cursor ? { id: { lt: BigInt(opts.cursor) } } : {}),
      },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const ids = Array.from(new Set(page.map((r) => r.actorId).filter((x): x is string => !!x)));
    const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
    const name = new Map(users.map((u) => [u.id, u.fullName]));
    return {
      items: page.map((r) => ({
        id: r.id.toString(),
        action: r.action,
        entityType: r.entityType,
        after: r.after,
        before: r.before,
        actorName: r.actorId ? name.get(r.actorId) || 'Pengguna dihapus' : 'Sistem',
        createdAt: r.createdAt,
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id.toString() : null,
    };
  }
}
