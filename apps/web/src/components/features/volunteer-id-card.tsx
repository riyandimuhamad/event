'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';
import { Button, Modal } from '@/components/ui/kit';

interface Props {
  open: boolean;
  onClose: () => void;
  eventName: string;
  volunteer: { code: string; fullName: string; divisionName: string | null; shiftName: string | null } | null;
}

/** Printable ID card; the QR encodes the volunteer code that the day-of check-in station reads. */
export function VolunteerIdCard({ open, onClose, eventName, volunteer }: Props) {
  const [qr, setQr] = useState<string>('');

  useEffect(() => {
    if (!volunteer) return;
    QRCode.toDataURL(volunteer.code, { margin: 1, width: 320, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setQr(''));
  }, [volunteer]);

  const print = () => {
    if (!volunteer || !qr) return;
    const w = window.open('', '_blank', 'width=420,height=640');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${volunteer.code}</title>
      <style>
        body{font-family:system-ui,sans-serif;margin:0;display:flex;justify-content:center;padding:24px}
        .card{width:54mm;border:1px solid #ddd;border-radius:8px;padding:12px;text-align:center}
        .ev{font-size:9px;color:#666;text-transform:uppercase;letter-spacing:.05em}
        .name{font-size:14px;font-weight:600;margin:8px 0 2px}
        .div{font-size:10px;color:#555}
        img{width:36mm;height:36mm;margin:10px auto 4px;display:block}
        .code{font-family:monospace;font-size:12px;font-weight:600}
        .role{margin-top:8px;font-size:9px;background:#4338CA;color:#fff;border-radius:4px;padding:3px}
      </style></head><body><div class="card">
      <div class="ev">${eventName}</div>
      <div class="name">${volunteer.fullName}</div>
      <div class="div">${volunteer.divisionName || ''}</div>
      <img src="${qr}" alt="QR" />
      <div class="code">${volunteer.code}</div>
      <div class="role">VOLUNTEER</div>
      </div><script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ID card volunteer"
      description="QR berisi kode volunteer untuk check-in hari H."
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Tutup</Button>
          <Button variant="primary" icon={<Printer className="w-4 h-4" />} onClick={print} disabled={!qr}>
            Cetak
          </Button>
        </>
      }
    >
      {volunteer && (
        <div className="mx-auto w-60 rounded-xl border border-border p-5 text-center">
          <p className="text-[10px] uppercase tracking-wider text-text-muted truncate">{eventName}</p>
          <p className="mt-3 text-base font-semibold leading-tight">{volunteer.fullName}</p>
          <p className="mt-0.5 text-xs text-text-muted">{volunteer.divisionName || 'Belum ada divisi'}</p>
          <div className="mx-auto mt-4 h-36 w-36 rounded-lg bg-surface-muted">
            {qr && <img src={qr} alt={`QR ${volunteer.code}`} className="h-36 w-36 rounded-lg" />}
          </div>
          <p className="mt-2 font-mono text-sm font-semibold">{volunteer.code}</p>
          {volunteer.shiftName && <p className="mt-1 text-[11px] text-text-muted">{volunteer.shiftName}</p>}
          <p className="mt-3 rounded bg-accent py-1 text-[10px] font-medium tracking-wider text-white">VOLUNTEER</p>
        </div>
      )}
    </Modal>
  );
}
