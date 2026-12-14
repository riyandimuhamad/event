import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { BudgetService, BUDGET_TYPES } from '@/server/services/budget.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const CreateItem = z.object({
  type: z.enum(BUDGET_TYPES),
  category: z.string().trim().min(2, 'Kategori minimal 2 karakter').max(60),
  description: z.string().trim().min(2, 'Uraian minimal 2 karakter').max(200),
  plannedAmount: z.number().min(0, 'Nominal tidak boleh negatif'),
  actualAmount: z.number().min(0).optional(),
  divisionId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await BudgetService.overview(await getCurrentActor(orgSlug, eventId), eventId));
  } catch (err) {
    return apiError(err, 'Gagal memuat anggaran');
  }
}

export async function POST(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await BudgetService.create(actor, eventId, await parseBody(req, CreateItem)), 201);
  } catch (err) {
    return apiError(err, 'Gagal menambah pos anggaran');
  }
}
