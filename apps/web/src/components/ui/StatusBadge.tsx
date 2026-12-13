import React from 'react';
import {
  Pencil,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  CheckSquare,
  Lock,
  MapPin,
  Wallet,
  FileText,
  FileCheck,
  AlertTriangle,
  CircleDot,
} from 'lucide-react';
import { t } from '@/lib/i18n';
import { Badge } from './kit';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

interface StatusBadgeProps {
  status: string;
  context?: 'requisition' | 'volunteer' | 'benefit' | 'certificate' | 'event' | 'priority';
}

type Def = { label: string; tone: Tone; Icon?: React.ComponentType<{ className?: string }> };

const MAP: Record<string, Record<string, Def>> = {
  requisition: {
    DRAFT: { label: t('requisition.status.DRAFT'), tone: 'neutral', Icon: Pencil },
    SUBMITTED: { label: t('requisition.status.SUBMITTED'), tone: 'info', Icon: Send },
    APPROVED: { label: t('requisition.status.APPROVED'), tone: 'success', Icon: CheckCircle2 },
    REJECTED: { label: t('requisition.status.REJECTED'), tone: 'danger', Icon: XCircle },
    IN_PROGRESS: { label: t('requisition.status.IN_PROGRESS'), tone: 'info', Icon: Clock },
    FULFILLED: { label: t('requisition.status.FULFILLED'), tone: 'success', Icon: CheckSquare },
    CLOSED: { label: t('requisition.status.CLOSED'), tone: 'neutral', Icon: Lock },
  },
  priority: {
    LOW: { label: t('requisition.priority.LOW'), tone: 'neutral' },
    MEDIUM: { label: t('requisition.priority.MEDIUM'), tone: 'info' },
    HIGH: { label: t('requisition.priority.HIGH'), tone: 'warning', Icon: AlertTriangle },
    URGENT: { label: t('requisition.priority.URGENT'), tone: 'danger', Icon: AlertTriangle },
  },
  volunteer: {
    PENDING: { label: t('volunteers.status.PENDING'), tone: 'warning', Icon: Clock },
    APPROVED: { label: t('volunteers.status.APPROVED'), tone: 'success', Icon: CheckCircle2 },
    REJECTED: { label: t('volunteers.status.REJECTED'), tone: 'danger', Icon: XCircle },
    WITHDRAWN: { label: 'Mengundurkan diri', tone: 'neutral', Icon: XCircle },
    CHECKED_IN: { label: 'Check-in', tone: 'success', Icon: MapPin },
  },
  benefit: {
    UNPAID: { label: t('postEvent.feeStatus.UNPAID'), tone: 'warning', Icon: Wallet },
    PROCESSING: { label: t('postEvent.feeStatus.PROCESSING'), tone: 'info', Icon: Clock },
    PAID: { label: t('postEvent.feeStatus.PAID'), tone: 'success', Icon: CheckCircle2 },
  },
  certificate: {
    NOT_PRINTED: { label: t('postEvent.certStatus.NOT_PRINTED'), tone: 'neutral', Icon: FileText },
    PRINTED: { label: t('postEvent.certStatus.PRINTED'), tone: 'info', Icon: FileCheck },
    DELIVERED: { label: t('postEvent.certStatus.DELIVERED'), tone: 'success', Icon: CheckCircle2 },
  },
  event: {
    DRAFT: { label: 'Draft', tone: 'neutral', Icon: Pencil },
    ACTIVE: { label: 'Aktif', tone: 'success', Icon: CircleDot },
    ARCHIVED: { label: 'Diarsipkan', tone: 'neutral', Icon: Lock },
  },
};

export function StatusBadge({ status, context = 'requisition' }: StatusBadgeProps) {
  const def = MAP[context]?.[status] || { label: status, tone: 'neutral' as Tone };
  const Icon = def.Icon;
  return (
    <Badge tone={def.tone} icon={Icon ? <Icon className="w-3 h-3" /> : undefined}>
      {def.label}
    </Badge>
  );
}
