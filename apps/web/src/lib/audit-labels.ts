const ACTION_LABELS: Record<string, string> = {
  'organization.created': 'membuat organisasi',
  'organization.updated': 'memperbarui profil organisasi',
  'member.added': 'menambah anggota tim',
  'member.role_changed': 'mengubah peran anggota',
  'member.removed': 'mengeluarkan anggota tim',
  'member.password_reset': 'mengatur ulang kata sandi anggota',
  'event.created': 'membuat event',
  'event.updated': 'memperbarui detail event',
  'division.created': 'menambah divisi',
  'division.deleted': 'menghapus divisi',
  'division.updated': 'memperbarui divisi',
  'committee.created': 'menambah panitia',
  'committee.updated': 'memperbarui data panitia',
  'committee.deleted': 'menghapus panitia',
  'volunteer.created': 'menambah volunteer',
  'volunteer.updated': 'memperbarui data volunteer',
  'volunteer.deleted': 'menghapus volunteer',
  'volunteer.bulk_imported': 'mengimpor volunteer dari CSV',
  'volunteer.checked_in': 'mencatat check-in volunteer',
  'requisition.created': 'mengajukan kebutuhan',
  'requisition.approved': 'menyetujui kebutuhan',
  'requisition.status_submitted': 'mengirim kebutuhan',
  'requisition.status_approved': 'menyetujui kebutuhan',
  'requisition.status_rejected': 'menolak kebutuhan',
  'requisition.status_in_progress': 'mulai mengerjakan kebutuhan',
  'requisition.status_fulfilled': 'menandai kebutuhan terpenuhi',
  'requisition.status_closed': 'menutup kebutuhan',
  'requisition.status_draft': 'mengembalikan kebutuhan ke draft',
  'inventory.created': 'menambah barang logistik',
  'inventory.stock_updated': 'mengubah stok',
  'inventory.picked_up': 'mencatat pengambilan perlengkapan',
  'consumption.slot_created': 'membuat slot konsumsi',
  'vendor_order.created': 'membuat pesanan vendor',
  'vendor_order.status_changed': 'mengubah status pesanan vendor',
  'consumption.slot_closed': 'menutup slot konsumsi',
  'consumption.slot_reopened': 'membuka kembali slot konsumsi',
  'consumption.distributed': 'memberikan jatah konsumsi',
  'vendor.created': 'menambah vendor',
  'vendor.deleted': 'menghapus vendor',
  'vendor_crew.created': 'menambah kru vendor',
  'talent.created': 'menambah talent',
  'talent.deleted': 'menghapus talent',
  'talent.updated': 'memperbarui kontrak talent',
  'talent_show.created': 'menjadwalkan penampilan',
  'sponsor.created': 'menambah sponsor',
  'sponsor.deleted': 'menghapus sponsor',
  'sponsor_deliverable.created': 'menambah deliverable sponsor',
  'sponsor_deliverable.updated': 'memperbarui deliverable sponsor',
  'benefit.generated': 'membuat daftar fee & sertifikat',
  'benefit.processing': 'memproses pencairan fee',
  'benefit.certificate_printed': 'mencetak sertifikat',
  'benefit.certificate_delivered': 'menandai sertifikat diterima',
  'benefit.disbursed': 'mencairkan fee',
  'task.created': 'membuat tugas',
  'task.updated': 'memperbarui tugas',
  'task.status_changed': 'mengubah status tugas',
  'task.deleted': 'menghapus tugas',
  'rundown.created': 'menambah agenda rundown',
  'rundown.updated': 'memperbarui agenda rundown',
  'rundown.status_changed': 'mengubah status agenda rundown',
  'rundown.deleted': 'menghapus agenda rundown',
  'budget.created': 'menambah pos anggaran',
  'budget.updated': 'memperbarui pos anggaran',
  'budget.deleted': 'menghapus pos anggaran',
  'incident.reported': 'melaporkan insiden',
  'incident.resolved': 'menandai insiden tertangani',
  'incident.reopened': 'membuka kembali insiden',
  'requisition.commented': 'mengomentari kebutuhan',
  'volunteer.self_registered': 'mendaftar sebagai volunteer',
  'volunteer.checked_out': 'mencatat check-out volunteer',
  'event.registration_opened': 'membuka pendaftaran volunteer',
  'event.registration_closed': 'menutup pendaftaran volunteer',
  'vendor_crew.checked_in': 'mencatat kehadiran kru vendor',
  'vendor_crew.checked_out': 'mencatat kru vendor pulang',
  'talent.communication_logged': 'mencatat komunikasi talent',
};

export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] || action.replace(/[._]/g, ' ');
}

/** Picks a human-friendly subject from the audit `after` snapshot, if any. */
export function auditSubject(after: unknown): string | null {
  if (!after || typeof after !== 'object') return null;
  const a = after as Record<string, unknown>;
  for (const key of ['title', 'name', 'fullName', 'companyName', 'code', 'label', 'description']) {
    if (typeof a[key] === 'string' && a[key]) return a[key] as string;
  }
  return null;
}

export function relativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'baru saja';
  if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} hari lalu`;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
}
