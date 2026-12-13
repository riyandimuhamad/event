'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';
import { Button, Modal } from '@/components/ui/kit';

/** Minimal typing for the browser's built-in BarcodeDetector (Chrome/Edge on Android, ChromeOS, macOS). */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

function getDetector(): BarcodeDetectorLike | null {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ['qr_code', 'code_128'] });
  } catch {
    return null;
  }
}

/**
 * Camera scanner for volunteer ID cards. Uses the native BarcodeDetector, so no extra library is shipped;
 * on browsers without it the modal explains that the code can be typed or scanned with a USB scanner.
 */
export function QrScannerModal({ open, onClose, onDetected }: { open: boolean; onClose: () => void; onDetected: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const detector = getDetector();
    if (!detector) {
      setError('Browser ini belum mendukung pemindaian kamera. Gunakan Chrome di Android, atau ketik kode volunteer.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Kamera tidak tersedia di perangkat ini.');
      return;
    }

    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      if (stopped || !videoRef.current) return;
      try {
        const codes = await detector.detect(videoRef.current);
        const hit = codes.find((c) => c.rawValue.trim());
        if (hit) {
          stopped = true;
          if ('vibrate' in navigator) navigator.vibrate?.(60);
          onDetected(hit.rawValue.trim().toUpperCase());
          return;
        }
      } catch {
        /* frame not ready yet */
      }
      timer = setTimeout(tick, 250);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => undefined);
        }
        tick();
      })
      .catch(() => setError('Izin kamera ditolak. Izinkan akses kamera di pengaturan browser, lalu coba lagi.'));

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onDetected]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan ID card"
      description="Arahkan kamera ke QR di ID card volunteer. Check-in berjalan otomatis setelah kode terbaca."
      footer={<Button onClick={onClose}>Tutup</Button>}
    >
      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface-muted px-4 py-8 text-center">
          <CameraOff className="h-6 w-6 text-text-subtle" />
          <p className="max-w-xs text-[13px] text-text-muted">{error}</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-[#161514]">
          <video ref={videoRef} className="aspect-square w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgb(0_0_0/0.35)]" />
        </div>
      )}
    </Modal>
  );
}
