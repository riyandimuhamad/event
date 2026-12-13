import { PrismaClient } from '@prisma/client';
import { hashPassword } from './password';

/**
 * Development seed: empties the database and creates user accounts only.
 * No organization (EO) and no event exist afterwards — the first account to sign in creates its EO
 * through onboarding, then adds the other accounts to its team. See docs/AKUN.md.
 */

export const SEED_PASSWORD = 'eventops2026';

export const SEED_ACCOUNTS = [
  { email: 'owner@eventops.local', fullName: 'Rina Wulandari', intendedRole: 'Owner EO' },
  { email: 'manager@eventops.local', fullName: 'Andi Pratama', intendedRole: 'Event Manager (Admin)' },
  { email: 'kadiv.acara@eventops.local', fullName: 'Dewi Lestari', intendedRole: 'Kepala Divisi' },
  { email: 'kadiv.logistik@eventops.local', fullName: 'Bayu Saputra', intendedRole: 'Kepala Divisi' },
  { email: 'panitia@eventops.local', fullName: 'Fajar Nugroho', intendedRole: 'Panitia' },
  { email: 'volunteer@eventops.local', fullName: 'Putri Maharani', intendedRole: 'Volunteer' },
  { email: 'vendor@eventops.local', fullName: 'Hendra Gunawan', intendedRole: 'Admin Vendor' },
  { email: 'sponsor@eventops.local', fullName: 'Maya Safira', intendedRole: 'Perwakilan Sponsor' },
  { email: 'talent@eventops.local', fullName: 'Yoga Prasetyo', intendedRole: 'Manajer Talent' },
] as const;

const prisma = new PrismaClient();

async function clearDatabase() {
  // Reverse dependency order.
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.fileLink.deleteMany();
  await prisma.file.deleteMany();
  await prisma.benefitEvent.deleteMany();
  await prisma.benefit.deleteMany();
  await prisma.consumptionDistribution.deleteMany();
  await prisma.consumptionSlot.deleteMany();
  await prisma.sponsorDeliverable.deleteMany();
  await prisma.sponsor.deleteMany();
  await prisma.talentCommunication.deleteMany();
  await prisma.talentShow.deleteMany();
  await prisma.talent.deleteMany();
  await prisma.crewAttendance.deleteMany();
  await prisma.vendorCrew.deleteMany();
  await prisma.vendorOrder.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.requisitionEvent.deleteMany();
  await prisma.requisitionItem.deleteMany();
  await prisma.task.deleteMany();
  await prisma.requisition.deleteMany();
  await prisma.printJob.deleteMany();
  await prisma.inventoryDistribution.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.volunteerShift.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.volunteer.deleteMany();
  await prisma.committeeMember.deleteMany();
  await prisma.divisionMember.deleteMany();
  await prisma.division.deleteMany();
  await prisma.eventPhase.deleteMany();
  await prisma.event.deleteMany();
  await prisma.organizationMember.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Seed menghapus seluruh data dan tidak dijalankan di production.');
  }

  console.log('Mengosongkan database...');
  await clearDatabase();

  console.log('Membuat akun...');
  const passwordHash = hashPassword(SEED_PASSWORD);
  await prisma.user.createMany({
    data: SEED_ACCOUNTS.map((a) => ({ email: a.email, fullName: a.fullName, passwordHash })),
  });

  console.log(`Selesai: ${SEED_ACCOUNTS.length} akun, tanpa organisasi dan event. Lihat docs/AKUN.md.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
