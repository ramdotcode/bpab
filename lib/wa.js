// Gateway WhatsApp untuk broadcast. Dipilih lewat WA_PROVIDER di .env.local:
//   whacenter (bawaan) — layanan Whacenter, butuh WHACENTER_DEVICE_ID
//   waha               — WAHA milik sendiri di VPS, butuh WAHA_URL + WAHA_API_KEY
// Kunci/ID hanya dipakai di server, tidak pernah dikirim ke browser.

export const providerWa = () => (process.env.WA_PROVIDER || 'whacenter').trim().toLowerCase();

const BASE_WHACENTER = () => process.env.WHACENTER_BASE || 'https://app.whacenter.com';

function setelanWaha() {
  const url = (process.env.WAHA_URL || '').replace(/\/+$/, '');
  const key = process.env.WAHA_API_KEY || '';
  const sesi = process.env.WAHA_SESSION || 'default';
  if (!url) throw new Error('WAHA_URL belum diset di server');
  if (!key) throw new Error('WAHA_API_KEY belum diset di server');
  return { url, key, sesi };
}

// "+62812..." / "0812..." -> "62812..." (format chatId WAHA tanpa tanda +)
function chatIdWaha(nomor) {
  let d = String(nomor || '').replace(/[^0-9]/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return `${d}@c.us`;
}

async function jsonAtauKosong(r) {
  return r.json().catch(() => ({}));
}

// Kirim satu pesan teks. Hasil: { ok, message, raw }.
export async function kirimWa(number, message) {
  if (providerWa() === 'waha') {
    const { url, key, sesi } = setelanWaha();
    const r = await fetch(`${url}/api/sendText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
      body: JSON.stringify({ session: sesi, chatId: chatIdWaha(number), text: message }),
      cache: 'no-store',
    });
    const data = await jsonAtauKosong(r);
    return {
      ok: r.ok,
      message: r.ok ? 'Terkirim' : (data.message || data.error || `WAHA membalas HTTP ${r.status}`),
      raw: data,
    };
  }

  const id = process.env.WHACENTER_DEVICE_ID;
  if (!id) throw new Error('Device ID belum diset di .env.local');
  const form = new FormData();
  form.append('device_id', id);
  form.append('number', number);
  form.append('message', message);
  const r = await fetch(`${BASE_WHACENTER()}/api/send`, { method: 'POST', body: form, cache: 'no-store' });
  const data = await jsonAtauKosong(r);
  const sukses = data.status === true || data.status === 'true' || r.ok;
  return { ok: sukses, message: data.message || (sukses ? 'Terkirim' : 'Gagal'), raw: data };
}

// Status koneksi, diseragamkan: { status: 'CONNECTED' | <status asli>, nama, nomor }.
// Melempar Error berpesan spesifik bila gateway tidak bisa ditanya.
export async function statusWa() {
  if (providerWa() === 'waha') {
    const { url, key, sesi } = setelanWaha();
    let r;
    try {
      r = await fetch(`${url}/api/sessions/${encodeURIComponent(sesi)}`, {
        headers: { 'X-Api-Key': key }, cache: 'no-store',
      });
    } catch (e) {
      throw new Error(`Server tidak bisa menghubungi WAHA (${e.cause?.code || e.message})`);
    }
    if (r.status === 404) throw new Error(`Sesi WAHA "${sesi}" belum dibuat`);
    if (!r.ok) throw new Error(`WAHA membalas HTTP ${r.status}`);
    const d = await jsonAtauKosong(r);
    return {
      status: d.status === 'WORKING' ? 'CONNECTED' : (d.status || ''),
      nama: d.me?.pushName || '',
      nomor: (d.me?.id || '').replace(/@.*/, ''),
    };
  }

  const id = process.env.WHACENTER_DEVICE_ID;
  if (!id) throw new Error('WHACENTER_DEVICE_ID belum diset di server');
  let r;
  try {
    r = await fetch(`${BASE_WHACENTER()}/api/statusDevice?device_id=${encodeURIComponent(id)}`, {
      cache: 'no-store',
    });
  } catch (e) {
    throw new Error(`Server tidak bisa menghubungi ${BASE_WHACENTER()} (${e.cause?.code || e.message})`);
  }
  if (!r.ok) throw new Error(`${BASE_WHACENTER()} membalas HTTP ${r.status}`);
  const data = await r.json().catch(() => null);
  if (!data) throw new Error(`Balasan ${BASE_WHACENTER()} tidak bisa dibaca`);
  if (data.status === false) throw new Error(data.message || 'Whacenter menolak permintaan');
  return data.data || data;
}
