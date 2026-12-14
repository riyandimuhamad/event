import { NextRequest } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { ReportService } from '@/server/services/report.service';
import { apiError, jsonSuccess } from '@/lib/api-response';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const actor = await getCurrentActor(searchParams.get('orgSlug') || '', params.id);
    const cursor = searchParams.get('cursor') || undefined;
    if (cursor && !/^\d+$/.test(cursor)) throw new Error('Cursor tidak valid');
    return jsonSuccess(
      await ReportService.activity(actor, params.id, { cursor, entityType: searchParams.get('entityType') || undefined })
    );
  } catch (err) {
    return apiError(err, 'Gagal memuat log aktivitas');
  }
}
