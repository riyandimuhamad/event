import { NextRequest } from 'next/server';
import { z } from 'zod';
import { RegistrationService } from '@/server/services/registration.service';
import { apiError, jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { clientIp, rateLimit } from '@/lib/security/rate-limit';

const Register = z.object({
  fullName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid'),
  phone: z
    .string()
    .trim()
    .regex(/^(\+62|62|0)8[0-9]{7,12}$/, 'Nomor WhatsApp tidak valid (contoh: 081234567890)'),
  shirtSize: z.string().optional().nullable(),
  divisionId: z.string().uuid().optional().nullable().or(z.literal('')),
  motivation: z.string().max(500).optional().nullable(),
  website: z.string().optional(), // honeypot
});

/** Public volunteer sign-up. No session; rate limited per IP. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const limit = rateLimit(`register:${clientIp(req.headers)}`, 10, 10 * 60 * 1000);
    if (!limit.allowed) {
      return jsonError('RATE_LIMITED', `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(limit.retryAfterSeconds / 60)} menit.`, 429);
    }
    const body = await parseBody(req, Register);
    if (body.website) return jsonSuccess({ code: 'VOL-0000', eventName: '' }, 201);
    return jsonSuccess(await RegistrationService.register(params.id, { ...body, divisionId: body.divisionId || null }), 201);
  } catch (err) {
    return apiError(err, 'Pendaftaran gagal');
  }
}
