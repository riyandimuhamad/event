import { prisma } from '@eventops/db';
import { Actor, RbacGuard } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';

export const INVENTORY_CATEGORIES = ['SHIRT', 'ID_CARD', 'LANYARD', 'WRISTBAND', 'OTHER'] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export class InventoryService {
  private static assertRead(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'read', 'logistics', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
  }

  private static assertWrite(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'write', 'logistics', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
  }

  private static async assertEvent(actor: Actor, eventId: string) {
    const event = await prisma.event.findFirst({ where: { id: eventId, organizationId: actor.organizationId, deletedAt: null } });
    if (!event) throw new Error('NOT_FOUND');
    return event;
  }

  public static async getOverview(actor: Actor, eventId: string) {
    this.assertRead(actor, eventId);
    await this.assertEvent(actor, eventId);

    const [items, sizeDemand, recent] = await Promise.all([
      prisma.inventoryItem.findMany({ where: { eventId }, orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      prisma.volunteer.groupBy({
        by: ['shirtSize'],
        where: { eventId, deletedAt: null, registrationStatus: 'APPROVED' },
        _count: { _all: true },
      }),
      prisma.inventoryDistribution.findMany({
        where: { inventoryItem: { eventId }, status: 'TAKEN' },
        orderBy: { takenAt: 'desc' },
        take: 8,
        include: { inventoryItem: { select: { name: true } } },
      }),
    ]);

    const recipientIds = recent.map((r) => r.recipientId);
    const volunteers = recipientIds.length
      ? await prisma.volunteer.findMany({ where: { id: { in: recipientIds } }, select: { id: true, fullName: true, code: true } })
      : [];
    const volById = new Map(volunteers.map((v) => [v.id, v]));

    return {
      items,
      shirtDemand: sizeDemand
        .filter((s) => s.shirtSize)
        .map((s) => ({ size: s.shirtSize as string, count: s._count._all })),
      recent: recent.map((r) => ({
        id: r.id,
        itemName: r.inventoryItem.name,
        takenAt: r.takenAt,
        volunteer: volById.get(r.recipientId) || null,
      })),
    };
  }

  public static async createItem(
    actor: Actor,
    eventId: string,
    data: { category: InventoryCategory; name: string; variant?: string; totalStock: number }
  ) {
    this.assertWrite(actor, eventId);
    await this.assertEvent(actor, eventId);
    if (!Number.isInteger(data.totalStock) || data.totalStock < 0) {
      throw new Error('Stok harus bilangan bulat 0 atau lebih');
    }

    const item = await prisma.inventoryItem.create({
      data: {
        eventId,
        category: data.category,
        name: data.name,
        variant: data.variant || null,
        totalStock: data.totalStock,
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'inventory.created',
      entityType: 'InventoryItem',
      entityId: item.id,
      after: { name: item.name, totalStock: item.totalStock },
    });
    return item;
  }

  /** Rule B5: stock changes are audited and may never drop below what has already been handed out. */
  public static async updateStock(actor: Actor, eventId: string, itemId: string, totalStock: number) {
    this.assertWrite(actor, eventId);
    const item = await prisma.inventoryItem.findFirst({ where: { id: itemId, eventId, event: { organizationId: actor.organizationId } } });
    if (!item) throw new Error('NOT_FOUND');
    if (!Number.isInteger(totalStock) || totalStock < item.distributed) {
      throw new Error(`Stok tidak boleh kurang dari jumlah yang sudah diambil (${item.distributed})`);
    }

    const updated = await prisma.inventoryItem.update({ where: { id: item.id }, data: { totalStock } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'inventory.stock_updated',
      entityType: 'InventoryItem',
      entityId: item.id,
      before: { totalStock: item.totalStock },
      after: { name: item.name, totalStock },
    });
    return updated;
  }

  /** What a volunteer is entitled to pick up and what they already took. */
  public static async lookupPickup(actor: Actor, eventId: string, code: string) {
    this.assertRead(actor, eventId);
    const volunteer = await prisma.volunteer.findFirst({
      where: { eventId, organizationId: actor.organizationId, code: code.trim().toUpperCase(), deletedAt: null },
      include: { division: { select: { name: true } } },
    });
    if (!volunteer) throw new Error('Kode volunteer tidak ditemukan');

    const items = await prisma.inventoryItem.findMany({ where: { eventId } });
    const taken = await prisma.inventoryDistribution.findMany({
      where: { recipientType: 'VOLUNTEER', recipientId: volunteer.id, status: 'TAKEN', inventoryItem: { eventId } },
      include: { inventoryItem: true },
    });
    const takenCategories = new Set(taken.map((t) => t.inventoryItem.category));

    // One item per category; shirts must match the registered size.
    const entitled = items.filter((i) => {
      if (takenCategories.has(i.category)) return false;
      if (i.category === 'SHIRT') return !!volunteer.shirtSize && i.variant?.toUpperCase() === volunteer.shirtSize.toUpperCase();
      return true;
    });

    return {
      volunteer: {
        id: volunteer.id,
        code: volunteer.code,
        fullName: volunteer.fullName,
        shirtSize: volunteer.shirtSize,
        divisionName: volunteer.division?.name || null,
        registrationStatus: volunteer.registrationStatus,
      },
      entitled: entitled.map((i) => ({ id: i.id, name: i.name, category: i.category, remaining: i.totalStock - i.distributed })),
      taken: taken.map((t) => ({ id: t.id, name: t.inventoryItem.name, takenAt: t.takenAt })),
    };
  }

  /** Rule B5: stock is checked under a row lock so concurrent pickups can never push it negative. */
  public static async recordPickup(actor: Actor, eventId: string, volunteerId: string, itemIds: string[]) {
    this.assertWrite(actor, eventId);
    if (itemIds.length === 0) throw new Error('Pilih minimal satu barang');

    const volunteer = await prisma.volunteer.findFirst({
      where: { id: volunteerId, eventId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!volunteer) throw new Error('NOT_FOUND');
    if (volunteer.registrationStatus !== 'APPROVED') {
      throw new Error('Hanya volunteer yang sudah diterima yang boleh mengambil perlengkapan');
    }

    return prisma.$transaction(async (tx) => {
      const results = [];
      for (const itemId of itemIds) {
        const locked = await tx.$queryRaw<Array<{ id: string; name: string; category: string; total_stock: number; distributed: number }>>`
          SELECT id, name, category, total_stock, distributed FROM inventory_items
          WHERE id = ${itemId}::uuid AND event_id = ${eventId}::uuid FOR UPDATE`;
        const item = locked[0];
        if (!item) throw new Error('Barang tidak ditemukan');
        if (item.total_stock - item.distributed <= 0) throw new Error(`Stok ${item.name} habis`);

        const already = await tx.inventoryDistribution.findFirst({
          where: { recipientType: 'VOLUNTEER', recipientId: volunteer.id, status: 'TAKEN', inventoryItem: { eventId, category: item.category } },
        });
        if (already) throw new Error(`${volunteer.fullName} sudah mengambil ${item.name}`);

        const dist = await tx.inventoryDistribution.create({
          data: {
            inventoryItemId: item.id,
            recipientType: 'VOLUNTEER',
            recipientId: volunteer.id,
            quantity: 1,
            status: 'TAKEN',
            takenAt: new Date(),
            handedBy: actor.userId,
          },
        });
        await tx.inventoryItem.update({ where: { id: item.id }, data: { distributed: { increment: 1 } } });
        results.push(dist);
      }

      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId,
          actorId: actor.userId,
          action: 'inventory.picked_up',
          entityType: 'Volunteer',
          entityId: volunteer.id,
          after: { code: volunteer.code, fullName: volunteer.fullName, items: itemIds.length },
        },
        tx
      );
      return results;
    });
  }
}
