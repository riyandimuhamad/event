import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { assertCan, assertDivision, assertEventInOrg } from './event-scope';

export const BUDGET_TYPES = ['EXPENSE', 'INCOME'] as const;
export type BudgetType = (typeof BUDGET_TYPES)[number];

export interface BudgetInput {
  type: BudgetType;
  category: string;
  description: string;
  plannedAmount: number;
  actualAmount?: number;
  divisionId?: string | null;
  notes?: string | null;
}

const include = { division: { select: { id: true, name: true, code: true } } } as const;

function toBig(n: number | undefined, label: string) {
  if (n === undefined) return undefined;
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} tidak valid`);
  return BigInt(Math.round(n));
}

export class BudgetService {
  /**
   * Budget lines plus the money already committed elsewhere in the system: vendor orders (expense),
   * talent fees (expense) and sponsor packages (income). Those are shown read-only next to the plan.
   */
  static async overview(actor: Actor, eventId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'budget', eventId);
    const [items, orders, talents, sponsors] = await Promise.all([
      prisma.budgetItem.findMany({ where: { eventId }, include, orderBy: [{ type: 'asc' }, { category: 'asc' }, { createdAt: 'asc' }] }),
      prisma.vendorOrder.findMany({
        where: { eventId, status: { not: 'CANCELLED' } },
        include: { vendor: { select: { name: true } }, division: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.talent.findMany({ where: { eventId, contractStatus: { not: 'CANCELLED' }, fee: { not: null } }, orderBy: { name: 'asc' } }),
      prisma.sponsor.findMany({ where: { eventId }, orderBy: { companyName: 'asc' } }),
    ]);

    const linked = [
      ...orders.map((o) => ({
        id: o.id,
        source: 'VENDOR_ORDER' as const,
        type: 'EXPENSE' as const,
        label: `${o.vendor.name} · ${o.description}`,
        division: o.division?.name || null,
        planned: Number(o.amount),
        actual: o.status === 'PAID' ? Number(o.amount) : 0,
        status: o.status,
      })),
      ...talents.map((t) => ({
        id: t.id,
        source: 'TALENT_FEE' as const,
        type: 'EXPENSE' as const,
        label: `Fee talent · ${t.name}`,
        division: null,
        planned: Number(t.fee || 0),
        actual: 0,
        status: t.contractStatus,
      })),
      ...sponsors.map((s) => ({
        id: s.id,
        source: 'SPONSOR' as const,
        type: 'INCOME' as const,
        label: `Sponsor · ${s.companyName} (${s.packageName})`,
        division: null,
        planned: Number(s.packageValue),
        actual: Number(s.amountPaid),
        status: s.paymentStatus,
      })),
    ];

    const sum = (type: BudgetType, key: 'planned' | 'actual') =>
      items.filter((i) => i.type === type).reduce((a, i) => a + Number(key === 'planned' ? i.plannedAmount : i.actualAmount), 0) +
      linked.filter((l) => l.type === type).reduce((a, l) => a + l[key], 0);

    return {
      items: items.map((i) => ({ ...i, plannedAmount: Number(i.plannedAmount), actualAmount: Number(i.actualAmount) })),
      linked,
      totals: {
        expensePlanned: sum('EXPENSE', 'planned'),
        expenseActual: sum('EXPENSE', 'actual'),
        incomePlanned: sum('INCOME', 'planned'),
        incomeActual: sum('INCOME', 'actual'),
      },
    };
  }

  static async create(actor: Actor, eventId: string, input: BudgetInput) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'budget', eventId);
    await assertDivision(eventId, input.divisionId);
    const item = await prisma.budgetItem.create({
      data: {
        eventId,
        type: input.type,
        category: input.category.trim(),
        description: input.description.trim(),
        plannedAmount: toBig(input.plannedAmount, 'Anggaran')!,
        actualAmount: toBig(input.actualAmount ?? 0, 'Realisasi')!,
        divisionId: input.divisionId || null,
        notes: input.notes?.trim() || null,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'budget.created',
      entityType: 'BudgetItem',
      entityId: item.id,
      after: { type: item.type, description: item.description, planned: Number(item.plannedAmount) },
    });
    return { ...item, plannedAmount: Number(item.plannedAmount), actualAmount: Number(item.actualAmount) };
  }

  static async update(actor: Actor, eventId: string, itemId: string, input: Partial<BudgetInput>) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'budget', eventId);
    const item = await prisma.budgetItem.findFirst({ where: { id: itemId, eventId } });
    if (!item) throw new Error('NOT_FOUND');
    if (input.divisionId) await assertDivision(eventId, input.divisionId);
    const updated = await prisma.budgetItem.update({
      where: { id: itemId },
      data: {
        type: input.type,
        category: input.category?.trim(),
        description: input.description?.trim(),
        plannedAmount: toBig(input.plannedAmount, 'Anggaran'),
        actualAmount: toBig(input.actualAmount, 'Realisasi'),
        divisionId: input.divisionId === undefined ? undefined : input.divisionId || null,
        notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'budget.updated',
      entityType: 'BudgetItem',
      entityId: item.id,
      before: { planned: Number(item.plannedAmount), actual: Number(item.actualAmount) },
      after: { planned: Number(updated.plannedAmount), actual: Number(updated.actualAmount) },
    });
    return { ...updated, plannedAmount: Number(updated.plannedAmount), actualAmount: Number(updated.actualAmount) };
  }

  static async remove(actor: Actor, eventId: string, itemId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'budget', eventId);
    const item = await prisma.budgetItem.findFirst({ where: { id: itemId, eventId } });
    if (!item) throw new Error('NOT_FOUND');
    await prisma.budgetItem.delete({ where: { id: itemId } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'budget.deleted',
      entityType: 'BudgetItem',
      entityId: item.id,
      before: { description: item.description, planned: Number(item.plannedAmount) },
    });
    return { id: itemId };
  }
}
