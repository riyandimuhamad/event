'use client';

import React, { useState } from 'react';
import { Download, Upload, FileSpreadsheet } from 'lucide-react';
import { Button, Field, Modal, apiRequest } from '@/components/ui/kit';

type Mapping = { fullName: string; email: string; phone: string; shirtSize: string; division: string };

function parseCsv(text: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const lines = text.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  // Google Forms exports use commas; Excel in id-ID locale often uses semicolons.
  const delimiter = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';

  const parseLine = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = !quoted;
      } else if (ch === delimiter && !quoted) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const values = parseLine(line);
    return Object.fromEntries(headers.map((h, i) => [h, values[i] || '']));
  });
  return { headers, rows };
}

function detect(headers: string[]): Mapping {
  const m: Mapping = { fullName: '', email: '', phone: '', shirtSize: '', division: '' };
  for (const h of headers) {
    const l = h.toLowerCase();
    if (!m.fullName && (l.includes('nama') || l.includes('name'))) m.fullName = h;
    else if (!m.email && l.includes('email')) m.email = h;
    else if (!m.phone && /(phone|hp|wa|whatsapp|telepon|telp)/.test(l)) m.phone = h;
    else if (!m.shirtSize && /(kaos|baju|shirt|size|ukuran)/.test(l)) m.shirtSize = h;
    else if (!m.division && /(divisi|minat|pilihan|division)/.test(l)) m.division = h;
  }
  return m;
}

const VALID_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: (count: number) => void;
  divisions: Array<{ id: string; name: string; code: string }>;
  apiQuery: string;
}

export function VolunteerImportModal({ open, onClose, onImported, divisions, apiQuery }: Props) {
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [mapping, setMapping] = useState<Mapping>({ fullName: '', email: '', phone: '', shirtSize: '', division: '' });
  const [status, setStatus] = useState<'PENDING' | 'APPROVED'>('PENDING');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsv(String(reader.result || ''));
      if (parsed.headers.length === 0) {
        setError('File kosong atau bukan CSV.');
        return;
      }
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setMapping(detect(parsed.headers));
    };
    reader.readAsText(file);
  };

  const downloadTemplate = () => {
    const csv =
      'Nama Lengkap,Email,Nomor WhatsApp,Ukuran Kaos,Divisi\nBudi Santoso,budi@contoh.id,08123456789,L,Logistik\nSiti Rahma,siti@contoh.id,08987654321,M,Acara\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-volunteer.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const matchDivision = (raw: string) => {
    const v = raw.trim().toLowerCase();
    if (!v) return undefined;
    return divisions.find(
      (d) => d.code.toLowerCase() === v || d.name.toLowerCase().includes(v) || v.includes(d.name.toLowerCase())
    )?.id;
  };

  const prepared = rows
    .map((r) => {
      const size = (mapping.shirtSize ? r[mapping.shirtSize] : '').toUpperCase().trim();
      return {
        fullName: (r[mapping.fullName] || '').trim(),
        email: mapping.email ? r[mapping.email]?.trim() || undefined : undefined,
        phone: mapping.phone ? r[mapping.phone]?.trim() || undefined : undefined,
        shirtSize: VALID_SIZES.includes(size) ? size : 'L',
        divisionId: mapping.division ? matchDivision(r[mapping.division] || '') : undefined,
        registrationStatus: status,
      };
    })
    .filter((v) => v.fullName.length > 0);

  const submit = async () => {
    if (!mapping.fullName) return setError('Pilih kolom yang berisi nama lengkap.');
    if (prepared.length === 0) return setError('Tidak ada baris dengan nama yang terisi.');
    setImporting(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/volunteers/import?${apiQuery}`, {
        method: 'POST',
        body: JSON.stringify({ volunteers: prepared }),
      });
      onImported(prepared.length);
      close();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const mapField = (key: keyof Mapping, label: string, required = false) => (
    <Field label={label} required={required}>
      {(id) => (
        <select id={id} value={mapping[key]} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value })} className="input">
          <option value="">{required ? 'Pilih kolom' : 'Tidak dipakai'}</option>
          {headers.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
      )}
    </Field>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      title="Impor volunteer dari CSV"
      description="Ekspor respons Google Form ke CSV, lalu unggah di sini."
      size="lg"
      footer={
        <>
          <Button onClick={close}>Batal</Button>
          <Button variant="primary" onClick={submit} loading={importing} disabled={rows.length === 0}>
            {prepared.length > 0 ? `Impor ${prepared.length} volunteer` : 'Impor'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-6 text-center hover:bg-surface-muted/60">
          {fileName ? (
            <FileSpreadsheet className="w-5 h-5 text-success" />
          ) : (
            <Upload className="w-5 h-5 text-text-muted" />
          )}
          <span className="text-sm font-medium">{fileName || 'Pilih file CSV'}</span>
          <span className="text-xs text-text-muted">
            {fileName ? `${rows.length} baris terbaca · klik untuk ganti file` : 'Kolom dipetakan otomatis bila namanya dikenali'}
          </span>
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" />
        </label>

        {headers.length === 0 ? (
          <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline">
            <Download className="w-3.5 h-3.5" />
            Unduh template CSV
          </button>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {mapField('fullName', 'Kolom nama', true)}
              {mapField('email', 'Kolom email')}
              {mapField('phone', 'Kolom WhatsApp')}
              {mapField('shirtSize', 'Kolom ukuran kaos')}
              {mapField('division', 'Kolom divisi')}
              <Field label="Status awal">
                {(id) => (
                  <select id={id} value={status} onChange={(e) => setStatus(e.target.value as 'PENDING' | 'APPROVED')} className="input">
                    <option value="PENDING">Menunggu seleksi</option>
                    <option value="APPROVED">Langsung diterima</option>
                  </select>
                )}
              </Field>
            </div>

            {prepared.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-border">
                <p className="border-b border-border bg-surface-muted px-3 py-2 text-xs text-text-muted">
                  Pratinjau 3 baris pertama
                </p>
                <table className="table-base">
                  <tbody>
                    {prepared.slice(0, 3).map((v, i) => (
                      <tr key={i}>
                        <td className="font-medium">{v.fullName}</td>
                        <td className="text-text-muted">{v.email || '—'}</td>
                        <td className="text-text-muted">{v.shirtSize}</td>
                        <td className="text-text-muted">{divisions.find((d) => d.id === v.divisionId)?.name || 'Tanpa divisi'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {error && (
          <p className="rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
