import { prisma, withOrgScope } from '@eventops/db';
import { Actor, RbacGuard } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { MembershipService } from './membership.service';

export class TalentService {
  public static async getTalents(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'read', 'talent', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    return prisma.talent.findMany({
      where: { eventId },
      include: {
        shows: { orderBy: { startsAt: 'asc' } },
        communications: { orderBy: { occurredAt: 'desc' }, take: 20 },
      },
      orderBy: { name: 'asc' },
    });
  }

  public static async logCommunication(
    actor: Actor,
    eventId: string,
    talentId: string,
    input: { channel: string; summary: string; occurredAt?: string | null }
  ) {
    if (!RbacGuard.can(actor, 'write', 'talent', { organizationId: actor.organizationId, eventId, talentId })) {
      throw new Error('FORBIDDEN');
    }
    const talent = await prisma.talent.findFirst({ where: { id: talentId, eventId, event: { organizationId: actor.organizationId } } });
    if (!talent) throw new Error('NOT_FOUND');
    if (!['EMAIL', 'PHONE', 'WHATSAPP', 'IN_PERSON'].includes(input.channel)) throw new Error('Saluran komunikasi tidak valid');
    const summary = input.summary.trim();
    if (summary.length < 3) throw new Error('Ringkasan minimal 3 karakter');
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) throw new Error('Waktu tidak valid');
    const row = await prisma.talentCommunication.create({
      data: { talentId, channel: input.channel, summary, occurredAt, loggedBy: actor.userId },
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'talent.communication_logged',
      entityType: 'Talent',
      entityId: talent.id,
      after: { name: talent.name, channel: input.channel },
    });
    return row;
  }

  public static async createTalent(
    actor: Actor,
    eventId: string,
    data: {
      name: string;
      category: string;
      managementName?: string;
      managementContact?: string;
      managementEmail?: string;
      riderNotes?: string;
      fee?: number;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'talent', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    // Partner accounts with this email get access to the organization right away.
    await MembershipService.linkAccountByEmail(prisma, actor.organizationId, data.managementEmail);
    const created = await prisma.talent.create({
      data: {
        eventId,
        name: data.name,
        category: data.category,
        managementName: data.managementName,
        managementContact: data.managementContact,
        managementEmail: data.managementEmail?.trim().toLowerCase() || null,
        riderNotes: data.riderNotes,
        fee: data.fee ? BigInt(data.fee) : null,
        contractStatus: 'SIGNED',
      },
      include: {
        shows: true,
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'talent.created',
      entityType: 'Talent',
      entityId: created.id,
      after: { name: created.name, category: created.category },
    });

    return created;
  }

  public static async createTalentShow(
    actor: Actor,
    eventId: string,
    talentId: string,
    data: {
      stageName: string;
      startsAt: Date;
      endsAt: Date;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'talent', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const talent = await prisma.talent.findFirst({
      where: { id: talentId, eventId, event: { organizationId: actor.organizationId } },
    });
    if (!talent) throw new Error('NOT_FOUND');
    // Rule B10: cancelled talents cannot be scheduled.
    if (talent.contractStatus === 'CANCELLED') {
      throw new Error('Talent dengan kontrak dibatalkan tidak bisa dijadwalkan');
    }
    if (!(data.endsAt > data.startsAt)) {
      throw new Error('Waktu selesai harus setelah waktu mulai');
    }

    const created = await prisma.talentShow.create({
      data: {
        talentId,
        stageName: data.stageName,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        status: 'SCHEDULED',
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'talent_show.created',
      entityType: 'TalentShow',
      entityId: created.id,
      after: { talentId, stageName: data.stageName },
    });

    return created;
  }

  public static async updateContractStatus(
    actor: Actor,
    eventId: string,
    talentId: string,
    contractStatus: 'DRAFT' | 'SIGNED' | 'CANCELLED'
  ) {
    if (!RbacGuard.can(actor, 'write', 'talent', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
    const talent = await prisma.talent.findFirst({ where: { id: talentId, eventId } });
    if (!talent) throw new Error('NOT_FOUND');

    const updated = await prisma.talent.update({ where: { id: talent.id }, data: { contractStatus } });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'talent.updated',
      entityType: 'Talent',
      entityId: talent.id,
      before: { contractStatus: talent.contractStatus },
      after: { name: talent.name, contractStatus },
    });

    return updated;
  }

  public static async deleteTalent(actor: Actor, eventId: string, talentId: string) {
    if (!RbacGuard.can(actor, 'write', 'talent', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const talent = await prisma.talent.findFirst({
      where: { id: talentId, eventId },
    });

    if (!talent) throw new Error('NOT_FOUND');

    await prisma.talentShow.deleteMany({ where: { talentId: talent.id } });
    await prisma.talent.delete({ where: { id: talent.id } });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'talent.deleted',
      entityType: 'Talent',
      entityId: talent.id,
      before: { name: talent.name },
    });

    return talent;
  }
}
