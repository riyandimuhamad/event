'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Truck, Phone, Mail, Trash2, UserPlus, ChevronDown } from 'lucide-react';
import { Actor } from '@eventops/shared';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, apiRequest, formatRupiah, cn } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface VendorCrewData {
  id: string;
  fullName: string;
  role: string;
  phone: string | null;
  status: string;
}

interface VendorOrderData {
  id: string;
  description: string;
  amount: bigint | number;
  status: string;
}

interface VendorData {
  id: string;
  name: string;
  category: string;
  contactName: string;
  contactPhone: string | null;
  contactEmail: string | null;
  orders: VendorOrderData[];
  crews: VendorCrewData[];
}

interface VendorsClientProps {
  initialVendors: VendorData[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

const CATEGORIES: Record<string, string> = {
  SOUND: 'Sound system',
  LIGHTING: 'Lighting',
  CATERING: 'Katering',
  EQUIPMENT: 'Panggung & tenda',
  SECURITY: 'Keamanan',
  MEDIA: 'Dokumentasi',
  OTHER: 'Lainnya',
};

const ORDER_STATUS: Record<string, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  ORDERED: { label: 'Dipesan', tone: 'info' },
  CONFIRMED: { label: 'Dikonfirmasi', tone: 'info' },
  DELIVERED: { label: 'Terkirim', tone: 'success' },
  PAID: { label: 'Lunas', tone: 'success' },
  CANCELLED: { label: 'Batal', tone: 'warning' },
};

export function VendorsClient({ initialVendors, actor, orgSlug, eventId }: VendorsClientProps) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const canManage = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';

  const [expanded, setExpanded] = useState<string | null>(null);
  const [vendorOpen, setVendorOpen] = useState(false);
  const [vendorForm, setVendorForm] = useState({ name: '', category: 'SOUND', contactName: '', contactPhone: '', contactEmail: '' });
  const [crewFor, setCrewFor] = useState<VendorData | null>(null);
  const [crewForm, setCrewForm] = useState({ fullName: '', role: '', phone: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const vendors = initialVendors;

  const submitVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!vendorForm.name.trim() || !vendorForm.contactName.trim()) return setError('Nama vendor dan nama PIC wajib diisi');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/vendors?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          ...vendorForm,
          contactPhone: vendorForm.contactPhone || undefined,
          contactEmail: vendorForm.contactEmail || undefined,
        }),
      });
      toast.success('Vendor ditambahkan', vendorForm.name);
      setVendorOpen(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crewFor) return;
    setError(null);
    if (!crewForm.fullName.trim() || !crewForm.role.trim()) return setError('Nama dan peran kru wajib diisi');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/vendors/${crewFor.id}/crews?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ ...crewForm, phone: crewForm.phone || undefined }),
      });
      toast.success('Kru ditambahkan', `${crewForm.fullName} · ${crewFor.name}`);
      setExpanded(crewFor.id);
      setCrewFor(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const removeVendor = async (v: VendorData) => {
    const ok = await toast.confirm({
      title: `Hapus vendor ${v.name}?`,
      message: 'Data kru dan pesanan vendor ini ikut terhapus.',
      confirmLabel: 'Hapus vendor',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/vendors/${v.id}?${qs}`, { method: 'DELETE' });
      toast.success('Vendor dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus vendor', (err as Error).message);
    }
  };

  const totalCrew = vendors.reduce((a, v) => a + v.crews.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor & kru"
        description={`${vendors.length} vendor · ${totalCrew} kru lapangan terdaftar untuk event ini.`}
        actions={
          canManage && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setVendorForm({ name: '', category: 'SOUND', contactName: '', contactPhone: '', contactEmail: '' });
                setError(null);
                setVendorOpen(true);
              }}
            >
              Tambah vendor
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        {vendors.length === 0 ? (
          <EmptyState
            icon={<Truck className="w-5 h-5" />}
            title="Belum ada vendor"
            description="Catat vendor sound, katering, panggung, dan keamanan beserta kru lapangannya."
          />
        ) : (
          <ul className="divide-y divide-border">
            {vendors.map((v) => {
              const open = expanded === v.id;
              const orderTotal = v.orders.reduce((a, o) => a + Number(o.amount), 0);
              return (
                <li key={v.id}>
                  <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : v.id)}
                      aria-expanded={open}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <ChevronDown className={cn('mt-0.5 w-4 h-4 text-text-subtle transition-transform flex-shrink-0', open && 'rotate-180')} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{v.name}</span>
                          <Badge>{CATEGORIES[v.category] || v.category}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-text-muted">
                          PIC {v.contactName}
                          {v.contactPhone && ` · ${v.contactPhone}`}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-4 pl-7 sm:pl-0 text-[13px]">
                      <span className="text-text-muted">
                        <span className="font-medium text-text tabular-nums">{v.crews.length}</span> kru
                      </span>
                      <span className="text-text-muted">
                        <span className="font-medium text-text tabular-nums">{v.orders.length}</span> pesanan
                        {orderTotal > 0 && <span> · {formatRupiah(orderTotal)}</span>}
                      </span>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<UserPlus className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setCrewForm({ fullName: '', role: '', phone: '' });
                              setError(null);
                              setCrewFor(v);
                            }}
                          >
                            Kru
                          </Button>
                          <Button size="sm" variant="ghost" aria-label={`Hapus ${v.name}`} onClick={() => removeVendor(v)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {open && (
                    <div className="grid gap-4 border-t border-border-subtle bg-surface-muted/40 px-4 py-4 sm:pl-11 lg:grid-cols-3">
                      <div>
                        <p className="text-xs font-medium text-text-muted">Kontak</p>
                        <ul className="mt-2 space-y-1 text-[13px]">
                          <li>{v.contactName}</li>
                          {v.contactPhone && (
                            <li className="flex items-center gap-1.5 text-text-muted">
                              <Phone className="w-3 h-3" />
                              {v.contactPhone}
                            </li>
                          )}
                          {v.contactEmail && (
                            <li className="flex items-center gap-1.5 text-text-muted">
                              <Mail className="w-3 h-3" />
                              {v.contactEmail}
                            </li>
                          )}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-text-muted">Kru lapangan</p>
                        {v.crews.length === 0 ? (
                          <p className="mt-2 text-[13px] text-text-subtle">Belum ada kru.</p>
                        ) : (
                          <ul className="mt-2 space-y-1.5 text-[13px]">
                            {v.crews.map((c) => (
                              <li key={c.id}>
                                <span>{c.fullName}</span>
                                <span className="text-text-muted"> · {c.role}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-medium text-text-muted">Pesanan</p>
                        {v.orders.length === 0 ? (
                          <p className="mt-2 text-[13px] text-text-subtle">Belum ada pesanan untuk event ini.</p>
                        ) : (
                          <ul className="mt-2 space-y-1.5 text-[13px]">
                            {v.orders.map((o) => (
                              <li key={o.id} className="flex items-start justify-between gap-2">
                                <span className="min-w-0">
                                  {o.description}
                                  <span className="block text-xs text-text-muted">{formatRupiah(Number(o.amount))}</span>
                                </span>
                                <Badge tone={ORDER_STATUS[o.status]?.tone || 'neutral'}>{ORDER_STATUS[o.status]?.label || o.status}</Badge>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal
        open={vendorOpen}
        onClose={() => setVendorOpen(false)}
        title="Tambah vendor"
        footer={
          <>
            <Button onClick={() => setVendorOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="vendor-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="vendor-form" onSubmit={submitVendor} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama vendor" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Kategori">
            {(id) => (
              <select id={id} value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} className="input">
                {Object.entries(CATEGORIES).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Nama PIC" required>
            {(id) => (
              <input id={id} value={vendorForm.contactName} onChange={(e) => setVendorForm({ ...vendorForm, contactName: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Telepon PIC">
            {(id) => (
              <input id={id} type="tel" value={vendorForm.contactPhone} onChange={(e) => setVendorForm({ ...vendorForm, contactPhone: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Email PIC">
            {(id) => (
              <input id={id} type="email" value={vendorForm.contactEmail} onChange={(e) => setVendorForm({ ...vendorForm, contactEmail: e.target.value })} className="input" />
            )}
          </Field>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={!!crewFor}
        onClose={() => setCrewFor(null)}
        title="Tambah kru"
        description={crewFor ? `Kru lapangan dari ${crewFor.name}` : undefined}
        footer={
          <>
            <Button onClick={() => setCrewFor(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="crew-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="crew-form" onSubmit={submitCrew} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama lengkap" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={crewForm.fullName} onChange={(e) => setCrewForm({ ...crewForm, fullName: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Peran" required>
            {(id) => (
              <input
                id={id}
                value={crewForm.role}
                onChange={(e) => setCrewForm({ ...crewForm, role: e.target.value })}
                className="input"
                placeholder="Operator audio"
              />
            )}
          </Field>
          <Field label="Telepon">
            {(id) => (
              <input id={id} type="tel" value={crewForm.phone} onChange={(e) => setCrewForm({ ...crewForm, phone: e.target.value })} className="input" />
            )}
          </Field>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
