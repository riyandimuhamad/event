import { prisma, withOrgScope } from '@eventops/db';
import { Actor, RbacGuard } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { MembershipService } from './membership.service';

/** Order lifecycle: DRAFT → CONFIRMED → DELIVERED → PAID; anything not yet paid can be cancelled. */
export const ORDER_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
};

function isEventManager(actor: Actor) {
  return actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';
}

export class VendorService {
  public static async getVendors(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'read', 'vendor', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    return prisma.vendor.findMany({
      where: withOrgScope(actor.organizationId, {
        deletedAt: null,
      }),
      include: {
        orders: { where: { eventId } },
        crews: {
          where: { eventId, status: 'ACTIVE' },
          include: { attendances: { orderBy: { checkedInAt: 'desc' }, take: 1 } },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  public static async createVendor(
    actor: Actor,
    data: {
      name: string;
      category: string;
      contactName: string;
      contactPhone?: string;
      contactEmail?: string;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'vendor', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    // Partner accounts with this email get access to the organization right away.
    await MembershipService.linkAccountByEmail(prisma, actor.organizationId, data.contactEmail);
    const created = await prisma.vendor.create({
      data: {
        organizationId: actor.organizationId,
        name: data.name,
        category: data.category.toUpperCase(),
        contactName: data.contactName,
        contactPhone: data.contactPhone,
        contactEmail: data.contactEmail?.trim().toLowerCase() || null,
      },
      include: {
        orders: true,
        crews: true,
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'vendor.created',
      entityType: 'Vendor',
      entityId: created.id,
      after: { name: created.name, category: created.category },
    });

    return created;
  }

  public static async createVendorCrew(
    actor: Actor,
    eventId: string,
    vendorId: string,
    data: {
      fullName: string;
      role: string;
      phone?: string;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'vendor', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    await this.assertVendorInOrg(actor, vendorId);
    const created = await prisma.vendorCrew.create({
      data: {
        eventId,
        vendorId,
        fullName: data.fullName,
        role: data.role,
        phone: data.phone,
        status: 'ACTIVE',
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'vendor_crew.created',
      entityType: 'VendorCrew',
      entityId: created.id,
      after: { fullName: created.fullName, vendorId, role: created.role },
    });

    return created;
  }

  private static async assertVendorInOrg(actor: Actor, vendorId: string) {
    const vendor = await prisma.vendor.findFirst({
      where: { id: vendorId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!vendor) throw new Error('NOT_FOUND');
    return vendor;
  }

  /** Records a purchase from a vendor for one division of the event (e.g. sound rental for Acara). */
  public static async createVendorOrder(
    actor: Actor,
    eventId: string,
    vendorId: string,
    data: { description: string; amount: number; divisionId: string; dueAt?: string | null }
  ) {
    if (!isEventManager(actor)) throw new Error('FORBIDDEN');
    const vendor = await this.assertVendorInOrg(actor, vendorId);
    const division = await prisma.division.findFirst({
      where: { id: data.divisionId, eventId, organizationId: actor.organizationId },
    });
    if (!division) throw new Error('Divisi tidak ditemukan di event ini');
    if (!Number.isFinite(data.amount) || data.amount <= 0) throw new Error('Nilai pesanan harus lebih dari 0');

    const created = await prisma.vendorOrder.create({
      data: {
        eventId,
        vendorId,
        divisionId: division.id,
        description: data.description.trim(),
        amount: BigInt(Math.round(data.amount)),
        dueAt: data.dueAt ? new Date(data.dueAt) : null,
        status: 'DRAFT',
      },
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'vendor_order.created',
      entityType: 'VendorOrder',
      entityId: created.id,
      after: { vendor: vendor.name, description: created.description, amount: Number(created.amount), division: division.name },
    });
    return { ...created, amount: Number(created.amount) };
  }

  public static async updateVendorOrderStatus(actor: Actor, eventId: string, orderId: string, status: string) {
    if (!isEventManager(actor)) throw new Error('FORBIDDEN');
    const order = await prisma.vendorOrder.findFirst({
      where: { id: orderId, eventId, vendor: { organizationId: actor.organizationId } },
    });
    if (!order) throw new Error('NOT_FOUND');
    const allowed = ORDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(status)) {
      throw new Error(`Status pesanan tidak bisa diubah dari ${order.status} ke ${status}`);
    }
    const updated = await prisma.vendorOrder.update({ where: { id: order.id }, data: { status } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'vendor_order.status_changed',
      entityType: 'VendorOrder',
      entityId: order.id,
      before: { status: order.status },
      after: { status, description: order.description },
    });
    return { ...updated, amount: Number(updated.amount) };
  }

  /** Day-of attendance for vendor crew: check in, or check out the open record. */
  public static async recordCrewAttendance(actor: Actor, eventId: string, crewId: string, direction: 'IN' | 'OUT') {
    if (!RbacGuard.can(actor, 'write', 'checkin', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
    const crew = await prisma.vendorCrew.findFirst({
      where: { id: crewId, eventId, status: 'ACTIVE', vendor: { organizationId: actor.organizationId } },
      include: { vendor: { select: { name: true } }, attendances: { where: { checkedOutAt: null, checkedInAt: { not: null } } } },
    });
    if (!crew) throw new Error('NOT_FOUND');
    const now = new Date();
    const open = crew.attendances[0];
    if (direction === 'IN') {
      if (open) throw new Error(`${crew.fullName} sudah tercatat hadir.`);
      await prisma.crewAttendance.create({ data: { vendorCrewId: crew.id, checkedInAt: now } });
    } else {
      if (!open) throw new Error(`${crew.fullName} belum check-in.`);
      await prisma.crewAttendance.update({ where: { id: open.id }, data: { checkedOutAt: now } });
    }
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: direction === 'IN' ? 'vendor_crew.checked_in' : 'vendor_crew.checked_out',
      entityType: 'VendorCrew',
      entityId: crew.id,
      after: { fullName: crew.fullName, vendor: crew.vendor.name, at: now },
    });
    return { id: crew.id, fullName: crew.fullName, direction, at: now };
  }

  public static async deleteVendor(actor: Actor, vendorId: string) {
    if (!RbacGuard.can(actor, 'write', 'vendor', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    const vendor = await prisma.vendor.findFirst({
      where: withOrgScope(actor.organizationId, { id: vendorId, deletedAt: null }),
    });

    if (!vendor) throw new Error('NOT_FOUND');

    const updated = await prisma.vendor.update({
      where: { id: vendor.id },
      data: { deletedAt: new Date() },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'vendor.deleted',
      entityType: 'Vendor',
      entityId: vendor.id,
      before: { name: vendor.name },
    });

    return updated;
  }
}
