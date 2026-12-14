import { prisma } from '@eventops/db';
import { Actor, RbacResource } from '@eventops/shared';
import { formatDate } from '@/lib/format';
import { assertCan, assertEventInOrg } from './event-scope';
import { BudgetService } from './budget.service';

export const EXPORT_TYPES = ['volunteers', 'attendance', 'benefits', 'tasks', 'incidents', 'budget', 'rundown'] as const;
export type ExportType = (typeof EXPORT_TYPES)[number];

const RESOURCE: Record<ExportType, RbacResource> = {
  volunteers: 'volunteer',
  attendance: 'checkin',
  benefits: 'benefit',
  tasks: 'task',
  incidents: 'incident',
  budget: 'budget',
  rundown: 'rundown',
};

function cell(v: unknown) {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? formatDate(v, true) : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(header: string[], rows: unknown[][]) {
  // BOM so Excel opens UTF-8 correctly.
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export class ExportService {
  static async csv(actor: Actor, eventId: string, type: ExportType) {
    const event = await assertEventInOrg(actor, eventId);
    // Exports carry personal data: read access to the module plus a management role (or the
    // benefit/budget read rule for those modules).
    const resource = RESOURCE[type];
    assertCan(actor, 'read', resource, eventId);
    if (type === 'volunteers' || type === 'attendance' || type === 'benefits') {
      const manager = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER' || actor.eventRole === 'DIVISION_HEAD';
      if (!manager) throw new Error('FORBIDDEN');
    }
    const scopeDivision = actor.eventRole === 'DIVISION_HEAD' ? actor.divisionId : undefined;

    let header: string[] = [];
    let rows: unknown[][] = [];

    if (type === 'volunteers') {
      const list = await prisma.volunteer.findMany({
        where: { eventId, deletedAt: null, ...(scopeDivision ? { divisionId: scopeDivision } : {}) },
        include: { division: { select: { name: true } } },
        orderBy: { code: 'asc' },
      });
      header = ['Kode', 'Nama', 'Email', 'Telepon', 'Divisi', 'Ukuran kaos', 'Status', 'Terdaftar'];
      rows = list.map((v) => [v.code, v.fullName, v.email, v.phone, v.division?.name, v.shirtSize, v.registrationStatus, v.createdAt]);
    } else if (type === 'attendance') {
      const list = await prisma.volunteerShift.findMany({
        where: { shift: { eventId, ...(scopeDivision ? { divisionId: scopeDivision } : {}) }, volunteer: { deletedAt: null } },
        include: { volunteer: { select: { code: true, fullName: true } }, shift: { select: { name: true, startsAt: true, endsAt: true } } },
        orderBy: [{ shift: { startsAt: 'asc' } }, { volunteer: { code: 'asc' } }],
      });
      header = ['Kode', 'Nama', 'Shift', 'Mulai shift', 'Selesai shift', 'Status', 'Check-in', 'Check-out'];
      rows = list.map((a) => [a.volunteer.code, a.volunteer.fullName, a.shift.name, a.shift.startsAt, a.shift.endsAt, a.status, a.checkedInAt, a.checkedOutAt]);
    } else if (type === 'benefits') {
      const list = await prisma.benefit.findMany({ where: { eventId }, orderBy: [{ kind: 'asc' }, { id: 'asc' }] });
      const volIds = list.filter((b) => b.recipientType === 'VOLUNTEER').map((b) => b.recipientId);
      const comIds = list.filter((b) => b.recipientType === 'COMMITTEE').map((b) => b.recipientId);
      const [vols, coms] = await Promise.all([
        prisma.volunteer.findMany({ where: { id: { in: volIds } }, select: { id: true, code: true, fullName: true } }),
        prisma.committeeMember.findMany({ where: { id: { in: comIds } }, select: { id: true, user: { select: { fullName: true } } } }),
      ]);
      const names = new Map<string, string>([
        ...vols.map((v) => [v.id, `${v.code} ${v.fullName}`] as [string, string]),
        ...coms.map((c) => [c.id, c.user?.fullName || '—'] as [string, string]),
      ]);
      header = ['Penerima', 'Jenis penerima', 'Jenis', 'Nominal (Rp)', 'Status'];
      rows = list.map((b) => [names.get(b.recipientId) || b.recipientId, b.recipientType, b.kind === 'FEE' ? 'Fee' : 'Sertifikat', b.amount ? Number(b.amount) : '', b.status]);
    } else if (type === 'tasks') {
      const list = await prisma.task.findMany({
        where: { eventId },
        include: { division: { select: { name: true } }, assignee: { select: { fullName: true } } },
        orderBy: [{ division: { sortOrder: 'asc' } }, { createdAt: 'asc' }],
      });
      header = ['Divisi', 'Tugas', 'Penanggung jawab', 'Prioritas', 'Status', 'Tenggat', 'Selesai'];
      rows = list.map((t) => [t.division.name, t.title, t.assignee?.fullName, t.priority, t.status, t.dueAt, t.completedAt]);
    } else if (type === 'incidents') {
      const list = await prisma.incident.findMany({ where: { eventId }, orderBy: { createdAt: 'asc' } });
      header = ['Waktu', 'Judul', 'Kategori', 'Tingkat', 'Lokasi', 'Status', 'Penanganan', 'Ditangani'];
      rows = list.map((i) => [i.createdAt, i.title, i.category, i.severity, i.location, i.status, i.resolution, i.resolvedAt]);
    } else if (type === 'rundown') {
      const list = await prisma.rundownItem.findMany({ where: { eventId }, include: { division: { select: { name: true } } }, orderBy: { startsAt: 'asc' } });
      header = ['Mulai', 'Selesai', 'Agenda', 'Lokasi', 'PIC', 'Status', 'Catatan'];
      rows = list.map((r) => [r.startsAt, r.endsAt, r.title, r.location, r.division?.name, r.status, r.notes]);
    } else {
      const b = await BudgetService.overview(actor, eventId);
      header = ['Jenis', 'Kategori', 'Uraian', 'Divisi', 'Rencana (Rp)', 'Realisasi (Rp)', 'Sumber'];
      rows = [
        ...b.items.map((i) => [i.type === 'EXPENSE' ? 'Pengeluaran' : 'Pemasukan', i.category, i.description, i.division?.name, i.plannedAmount, i.actualAmount, 'Anggaran']),
        ...b.linked.map((l) => [l.type === 'EXPENSE' ? 'Pengeluaran' : 'Pemasukan', '', l.label, l.division, l.planned, l.actual, l.source]),
      ];
    }

    const slug = event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { filename: `${slug}-${type}.csv`, body: toCsv(header, rows) };
  }
}
