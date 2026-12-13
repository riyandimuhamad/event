'use client';

import React, { useState } from 'react';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui/kit';
import { VolunteerIdCard } from './volunteer-id-card';

export function MyIdCardButton(props: {
  eventName: string;
  volunteer: { code: string; fullName: string; divisionName: string | null; shiftName: string | null };
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" icon={<QrCode className="h-4 w-4" />} onClick={() => setOpen(true)}>
        Tampilkan ID card
      </Button>
      <VolunteerIdCard open={open} onClose={() => setOpen(false)} eventName={props.eventName} volunteer={props.volunteer} />
    </>
  );
}
