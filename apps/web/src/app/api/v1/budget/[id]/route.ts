import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { BudgetService, BUDGET_TYPES } from '@/server/services/budget.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const UpdateItem = z.object({
  type: z.enum(BUDGET_TYPES).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(2).max(200).optional(),
  plannedAmount: z.number().min(0).optional(),
  actualAmount: z.number().min(0).optional(),
  divisionId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await BudgetService.update(actor, eventId, params.id, await parseBody(req, UpdateItem)));
  } catch (err) {
    return apiError(err, 'Gagal memperbarui pos anggaran');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await BudgetService.remove(await getCurrentActor(orgSlug, eventId), eventId, params.id));
  } catch (err) {
    return apiError(err, 'Gagal menghapus pos anggaran');
  }
}
