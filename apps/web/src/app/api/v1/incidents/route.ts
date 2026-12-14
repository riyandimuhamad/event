import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentActor } from '@/lib/auth/session';
import { IncidentService, INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '@/server/services/incident.service';
import { apiError, eventParams, jsonSuccess, parseBody } from '@/lib/api-response';

const CreateIncident = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(160),
  description: z.string().max(2000).optional().nullable(),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(INCIDENT_SEVERITIES),
  location: z.string().max(120).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    return jsonSuccess(await IncidentService.list(await getCurrentActor(orgSlug, eventId), eventId));
  } catch (err) {
    return apiError(err, 'Gagal memuat insiden');
  }
}

export async function POST(req: NextRequest) {
  try {
    const { orgSlug, eventId } = eventParams(req);
    const actor = await getCurrentActor(orgSlug, eventId);
    return jsonSuccess(await IncidentService.create(actor, eventId, await parseBody(req, CreateIncident)), 201);
  } catch (err) {
    return apiError(err, 'Gagal mencatat insiden');
  }
}
