import { NextRequest, NextResponse } from 'next/server';
import { getCurrentActor } from '@/lib/auth/session';
import { ExportService, EXPORT_TYPES, ExportType } from '@/server/services/export.service';
import { apiError, jsonError } from '@/lib/api-response';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') as ExportType;
    if (!EXPORT_TYPES.includes(type)) return jsonError('BAD_REQUEST', 'Jenis ekspor tidak dikenal', 400);
    const actor = await getCurrentActor(searchParams.get('orgSlug') || '', params.id);
    const { filename, body } = await ExportService.csv(actor, params.id, type);
    return new NextResponse(body, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    return apiError(err, 'Gagal mengekspor data');
  }
}
