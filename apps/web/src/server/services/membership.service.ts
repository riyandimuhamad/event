import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma, hashPassword } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';

type Db = Prisma.TransactionClient | typeof prisma;

export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';
const ROLE_RANK: Record<OrgRole, number> = { MEMBER: 0, ADMIN: 1, OWNER: 2 };

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function isOrgManager(actor: Actor) {
  return actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN';
}

/** Readable one-time password, e.g. `kx7m-p2qa-9fhd`. */
export function generateTemporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export class MembershipService {
  /** Adds the user to the organization without ever lowering an existing role. */
  static async ensureMember(db: Db, organizationId: string, userId: string, role: OrgRole = 'MEMBER') {
    const existing = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!existing) {
      return db.organizationMember.create({ data: { organizationId, userId, role } });
    }
    if (ROLE_RANK[role] > ROLE_RANK[existing.role as OrgRole]) {
      return db.organizationMember.update({ where: { id: existing.id }, data: { role } });
    }
    return existing;
  }

  /**
   * When a committee member, volunteer or partner is recorded with an email that already has an
   * account, link that account and give it access to the organization. Returns the user id or null.
   */
  static async linkAccountByEmail(db: Db, organizationId: string, email?: string | null) {
    if (!email) return null;
    const user = await db.user.findUnique({ where: { email: normalizeEmail(email) } });
    if (!user) return null;
    await this.ensureMember(db, organizationId, user.id);
    return user.id;
  }

  /**
   * Called after sign-in and sign-up: records that were created with this email before the account
   * existed are linked now, so the person sees their events right away.
   */
  static async claimPendingLinks(userId: string, email: string) {
    const mail = normalizeEmail(email);
    const insensitive = { equals: mail, mode: 'insensitive' as const };

    const [committee, volunteers, sponsors, talents, vendors] = await Promise.all([
      prisma.committeeMember.findMany({ where: { userId: null, deletedAt: null, email: insensitive } }),
      prisma.volunteer.findMany({ where: { userId: null, deletedAt: null, email: insensitive } }),
      prisma.sponsor.findMany({ where: { repUserId: null, repEmail: insensitive }, include: { event: true } }),
      prisma.talent.findMany({ where: { managementEmail: insensitive }, include: { event: true } }),
      prisma.vendor.findMany({ where: { deletedAt: null, contactEmail: insensitive } }),
    ]);

    const orgIds = new Set<string>([
      ...committee.map((c) => c.organizationId),
      ...volunteers.map((v) => v.organizationId),
      ...sponsors.map((s) => s.event.organizationId),
      ...talents.map((t) => t.event.organizationId),
      ...vendors.map((v) => v.organizationId),
    ]);
    if (orgIds.size === 0) return 0;

    await prisma.$transaction(async (tx) => {
      if (committee.length) {
        await tx.committeeMember.updateMany({ where: { id: { in: committee.map((c) => c.id) } }, data: { userId } });
      }
      if (volunteers.length) {
        await tx.volunteer.updateMany({ where: { id: { in: volunteers.map((v) => v.id) } }, data: { userId } });
      }
      if (sponsors.length) {
        await tx.sponsor.updateMany({ where: { id: { in: sponsors.map((s) => s.id) } }, data: { repUserId: userId } });
      }
      for (const orgId of Array.from(orgIds)) {
        await this.ensureMember(tx, orgId, userId);
      }
    });
    return orgIds.size;
  }

  static async listMembers(actor: Actor) {
    if (!isOrgManager(actor)) throw new Error('FORBIDDEN');
    const members = await prisma.organizationMember.findMany({
      where: { organizationId: actor.organizationId },
      include: { user: { select: { id: true, fullName: true, email: true, lastLoginAt: true } } },
      orderBy: { joinedAt: 'asc' },
    });
    return members.map((m) => ({
      id: m.id,
      userId: m.user.id,
      fullName: m.user.fullName,
      email: m.user.email,
      role: m.role as OrgRole,
      joinedAt: m.joinedAt,
      lastLoginAt: m.user.lastLoginAt,
    }));
  }

  /**
   * Adds a person to the organization. A new account is created when the email is unknown; its
   * temporary password is returned once so the manager can hand it over.
   */
  static async addMember(actor: Actor, input: { email: string; fullName: string; role: OrgRole }) {
    if (!isOrgManager(actor)) throw new Error('FORBIDDEN');
    if (input.role === 'OWNER' && actor.orgRole !== 'OWNER') {
      throw new Error('Hanya Owner yang bisa menambahkan Owner lain');
    }
    const email = normalizeEmail(input.email);

    const result = await prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email } });
      let temporaryPassword: string | null = null;
      if (!user) {
        temporaryPassword = generateTemporaryPassword();
        user = await tx.user.create({
          data: { email, fullName: input.fullName.trim(), passwordHash: hashPassword(temporaryPassword) },
        });
      }
      const existing = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId: actor.organizationId, userId: user.id } },
      });
      if (existing) throw new Error(`${email} sudah menjadi anggota organisasi ini`);
      await tx.organizationMember.create({
        data: { organizationId: actor.organizationId, userId: user.id, role: input.role },
      });
      return { user, temporaryPassword };
    });

    await MembershipService.claimPendingLinks(result.user.id, email);
    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'member.added',
      entityType: 'OrganizationMember',
      entityId: result.user.id,
      after: { fullName: result.user.fullName, role: input.role, newAccount: !!result.temporaryPassword },
    });

    return {
      userId: result.user.id,
      fullName: result.user.fullName,
      email,
      temporaryPassword: result.temporaryPassword,
    };
  }

  static async updateRole(actor: Actor, memberId: string, role: OrgRole) {
    if (!isOrgManager(actor)) throw new Error('FORBIDDEN');
    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: actor.organizationId },
    });
    if (!member) throw new Error('NOT_FOUND');
    if ((role === 'OWNER' || member.role === 'OWNER') && actor.orgRole !== 'OWNER') {
      throw new Error('Hanya Owner yang bisa mengubah peran Owner');
    }
    if (member.role === 'OWNER' && role !== 'OWNER') await this.assertAnotherOwner(actor.organizationId, member.id);

    const updated = await prisma.organizationMember.update({ where: { id: member.id }, data: { role } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'member.role_changed',
      entityType: 'OrganizationMember',
      entityId: member.userId,
      before: { role: member.role },
      after: { role },
    });
    return updated;
  }

  static async removeMember(actor: Actor, memberId: string) {
    if (!isOrgManager(actor)) throw new Error('FORBIDDEN');
    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: actor.organizationId },
      include: { user: { select: { fullName: true } } },
    });
    if (!member) throw new Error('NOT_FOUND');
    if (member.userId === actor.userId) throw new Error('Anda tidak bisa mengeluarkan diri sendiri');
    if (member.role === 'OWNER') {
      if (actor.orgRole !== 'OWNER') throw new Error('Hanya Owner yang bisa mengeluarkan Owner');
      await this.assertAnotherOwner(actor.organizationId, member.id);
    }

    await prisma.organizationMember.delete({ where: { id: member.id } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'member.removed',
      entityType: 'OrganizationMember',
      entityId: member.userId,
      before: { fullName: member.user.fullName, role: member.role },
    });
  }

  /**
   * Issues a new temporary password for a member who forgot theirs (there is no email channel).
   * Only allowed when the account belongs to this organization alone, so an admin of one EO can never
   * take over an account that is also used in another organization.
   */
  static async resetPassword(actor: Actor, memberId: string) {
    if (!isOrgManager(actor)) throw new Error('FORBIDDEN');
    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: actor.organizationId },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
    if (!member) throw new Error('NOT_FOUND');
    if (member.userId === actor.userId) throw new Error('Ganti kata sandi Anda sendiri lewat menu Akun saya');
    if (member.role === 'OWNER' && actor.orgRole !== 'OWNER') {
      throw new Error('Hanya Owner yang bisa mengatur ulang kata sandi Owner');
    }
    const otherOrgs = await prisma.organizationMember.count({
      where: { userId: member.userId, organizationId: { not: actor.organizationId } },
    });
    if (otherOrgs > 0) {
      throw new Error('Akun ini juga dipakai di organisasi lain. Pemiliknya perlu mengganti kata sandi sendiri.');
    }

    const temporaryPassword = generateTemporaryPassword();
    await prisma.user.update({ where: { id: member.userId }, data: { passwordHash: hashPassword(temporaryPassword) } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: 'member.password_reset',
      entityType: 'OrganizationMember',
      entityId: member.userId,
      after: { fullName: member.user.fullName },
    });
    return { fullName: member.user.fullName, email: member.user.email, temporaryPassword };
  }

  private static async assertAnotherOwner(organizationId: string, exceptMemberId: string) {
    const owners = await prisma.organizationMember.count({
      where: { organizationId, role: 'OWNER', id: { not: exceptMemberId } },
    });
    if (owners === 0) throw new Error('Organisasi harus punya minimal satu Owner');
  }
}
