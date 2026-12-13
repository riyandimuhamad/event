import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@eventops/db';
import { getSessionUserId } from '@/lib/auth/session';
import { readStoredFile } from '@/lib/storage/local-storage';
import { jsonError } from '@/lib/api-response';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError('UNAUTHORIZED', 'Silakan masuk terlebih dahulu', 401);

  const file = await prisma.file.findUnique({ where: { id: params.id } }).catch(() => null);
  if (!file) return jsonError('NOT_FOUND', 'File tidak ditemukan', 404);

  // Only members of the owning organization may download.
  const member = await prisma.organizationMember.findFirst({
    where: { organizationId: file.organizationId, userId },
  });
  if (!member) return jsonError('NOT_FOUND', 'File tidak ditemukan', 404);

  try {
    const data = await readStoredFile(file.storageKey);
    return new NextResponse(data, {
      headers: {
        'Content-Type': file.mimeType,
        'Content-Disposition': `inline; filename="${encodeURIComponent(file.originalName)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch {
    return jsonError('NOT_FOUND', 'File tidak ditemukan di penyimpanan', 404);
  }
}
