import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'crypto';
import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';

export const SESSION_COOKIE = 'eventops_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET wajib diisi (minimal 32 karakter) di environment production');
  }
  // Development fallback only; never used in production builds.
  return 'eventops-development-only-secret-do-not-use-in-prod';
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

/** Token format: `<userId>.<expiresEpochSeconds>.<hmac>`. Stateless, so no session table is needed. */
export function createSessionToken(userId: string): { token: string; maxAge: number } {
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${userId}.${expires}`;
  return { token: `${payload}.${sign(payload)}`, maxAge: SESSION_TTL_SECONDS };
}

export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, expires, mac] = parts;
  const expected = sign(`${userId}.${expires}`);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(expires) * 1000 < Date.now()) return null;
  return userId;
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

export function getSessionUserId(): string | null {
  return verifySessionToken(cookies().get(SESSION_COOKIE)?.value);
}

export async function getSessionUser() {
  const userId = getSessionUserId();
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        include: { organization: true },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

/**
 * Resolves the signed-in user's org and event role.
 * Throws UNAUTHORIZED (no valid session), NOT_FOUND (unknown org) or FORBIDDEN (not a member).
 */
export async function getCurrentActor(orgSlug: string, eventId?: string): Promise<Actor> {
  const userId = getSessionUserId();
  if (!userId) {
    throw new Error('UNAUTHORIZED');
  }

  const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!org) {
    throw new Error('NOT_FOUND');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { memberships: { where: { organizationId: org.id } } },
  });

  if (!user) {
    throw new Error('UNAUTHORIZED');
  }
  if (user.memberships.length === 0) {
    throw new Error('FORBIDDEN');
  }

  const orgRole = (user.memberships[0].role as 'OWNER' | 'ADMIN' | 'MEMBER') || 'MEMBER';

  let eventRole: Actor['eventRole'] = undefined;
  let divisionId: string | undefined = undefined;
  let sponsorId: string | undefined;
  let talentId: string | undefined;
  let vendorId: string | undefined;

  if (eventId) {
    // Tenant isolation (C1): the event must belong to the organization in the URL. Without this an
    // owner of one EO could pass another EO's event id and act on it with their own role.
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId);
    const event = isUuid
      ? await prisma.event.findFirst({ where: { id: eventId, organizationId: org.id, deletedAt: null }, select: { id: true } })
      : null;
    if (!event) throw new Error('NOT_FOUND');

    const divHead = await prisma.division.findFirst({
      where: { eventId, headUserId: user.id, deletedAt: null },
    });

    if (divHead) {
      eventRole = 'DIVISION_HEAD';
      divisionId = divHead.id;
    } else if (orgRole === 'OWNER') {
      eventRole = 'OWNER';
    } else if (orgRole === 'ADMIN') {
      eventRole = 'EVENT_MANAGER';
    } else {
      const committee = await prisma.committeeMember.findFirst({
        where: { eventId, userId: user.id, deletedAt: null },
      });
      if (committee) {
        eventRole = 'COMMITTEE';
        divisionId = committee.divisionId;
      } else {
        const volunteer = await prisma.volunteer.findFirst({
          where: { eventId, userId: user.id, deletedAt: null },
        });
        if (volunteer) {
          eventRole = 'VOLUNTEER';
          divisionId = volunteer.divisionId || undefined;
        } else {
          // External partners are linked by their account: sponsor rep user, talent management email,
          // or vendor contact email.
          const sponsor = await prisma.sponsor.findFirst({ where: { eventId, repUserId: user.id } });
          if (sponsor) {
            eventRole = 'SPONSOR_REP';
            sponsorId = sponsor.id;
          } else {
            const talent = await prisma.talent.findFirst({
              where: { eventId, managementEmail: { equals: user.email, mode: 'insensitive' } },
            });
            if (talent) {
              eventRole = 'TALENT_MANAGER';
              talentId = talent.id;
            } else {
              const vendor = await prisma.vendor.findFirst({
                where: { organizationId: org.id, deletedAt: null, contactEmail: { equals: user.email, mode: 'insensitive' } },
              });
              if (vendor) {
                eventRole = 'VENDOR_ADMIN';
                vendorId = vendor.id;
              }
            }
          }
        }
      }
    }
  } else {
    eventRole = orgRole === 'OWNER' ? 'OWNER' : orgRole === 'ADMIN' ? 'EVENT_MANAGER' : undefined;
  }

  return {
    userId: user.id,
    organizationId: org.id,
    orgRole,
    eventId,
    eventRole,
    divisionId,
    sponsorId,
    talentId,
    vendorId,
  };
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Owner EO',
  EVENT_MANAGER: 'Event Manager',
  DIVISION_HEAD: 'Kepala Divisi',
  COMMITTEE: 'Panitia',
  VOLUNTEER: 'Volunteer',
  TALENT_MANAGER: 'Talent Manager',
  SPONSOR_REP: 'Perwakilan Sponsor',
  VENDOR_ADMIN: 'Admin Vendor',
  VENDOR_CREW: 'Kru Vendor',
};

export function roleLabel(actor: Actor): string {
  if (actor.eventRole) return ROLE_LABELS[actor.eventRole] || actor.eventRole;
  return actor.orgRole === 'OWNER' ? 'Owner EO' : actor.orgRole === 'ADMIN' ? 'Admin' : 'Anggota';
}
