import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { TaskService, TASK_PRIORITIES, TASK_STATUSES } from '@/server/services/task.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const UpdateTask = z.object({
  title: z.string().trim().min(3, 'Judul tugas minimal 3 karakter').max(160).optional(),
  description: z.string().max(2000).optional().nullable(),
  divisionId: z.string().uuid().optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  dueAt: z.string().optional().nullable(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await TaskService.update(actor, eventId, params.id, await parseBody(req, UpdateTask)));
  } catch (err) {
    return apiError(err, 'Gagal memperbarui tugas');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await TaskService.remove(await getCurrentActor(orgSlug, eventId), eventId, params.id));
  } catch (err) {
    return apiError(err, 'Gagal menghapus tugas');
  }
}
