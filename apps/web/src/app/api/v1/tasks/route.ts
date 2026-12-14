import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { TaskService, TASK_PRIORITIES } from '@/server/services/task.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const CreateTask = z.object({
  title: z.string().trim().min(3, 'Judul tugas minimal 3 karakter').max(160),
  description: z.string().max(2000).optional().nullable(),
  divisionId: z.string().uuid('Pilih divisi'),
  assigneeId: z.string().uuid().optional().nullable(),
  dueAt: z.string().optional().nullable(),
  priority: z.enum(TASK_PRIORITIES).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await TaskService.list(await getCurrentActor(orgSlug, eventId), eventId));
  } catch (err) {
    return apiError(err, 'Gagal memuat tugas');
  }
}

export async function POST(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await TaskService.create(actor, eventId, await parseBody(req, CreateTask)), 201);
  } catch (err) {
    return apiError(err, 'Gagal membuat tugas');
  }
}
