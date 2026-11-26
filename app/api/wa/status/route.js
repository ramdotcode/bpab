import { ok, handler } from '@/lib/api';
import { statusWa } from '@/lib/wa';

export const dynamic = 'force-dynamic';

// Pesan galatnya dibuat spesifik: "tidak terhubung" bisa berarti setelan server kosong,
// server tidak bisa menghubungi gateway, atau WA-nya memang putus. Lihat lib/wa.js.
export const GET = handler(async () => ok({ data: await statusWa() }), 502);
