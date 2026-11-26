import { fail, handler } from '@/lib/api';
import { kirimWa } from '@/lib/wa';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Gateway (Whacenter / WAHA) dipilih lewat WA_PROVIDER — lihat lib/wa.js.
export const POST = handler(async (req) => {
  const { number, message } = await req.json();
  if (!number || !message) return fail(400, 'number & message wajib diisi');
  return NextResponse.json(await kirimWa(number, message));
}, 502);
