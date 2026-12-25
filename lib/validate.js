import { schemas, defaults, route } from '../public/admin-schema.js';
import { descriptionLink, descriptionLists, descriptionMarks, descriptionSizes, descriptionText } from '../public/description-format.js';
import { records, db } from './store.js';
export class Fault extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = m => {
  throw new Fault(m);
};
const dateValid = x => /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const safePath = x => /^\/(?:[a-z0-9-]+\/?)*$/.test(x);

function descriptionOperations(operations, max, label) {
  let length = 0;
  return operations.map(operation => {
    if (!operation || typeof operation.insert !== 'string' || !operation.insert ||
        Object.keys(operation).some(key => key !== 'insert' && key !== 'attributes')) {
      fail(label + ' hanya menerima teks');
    }
    length += operation.insert.length;
    if (length > max + 1 || /[\u0000-\u0008]/.test(operation.insert)) fail(label + ' terlalu panjang atau tidak valid');

    const { insert, attributes } = operation;
    if (!attributes) return { insert };
    if (typeof attributes !== 'object' || Array.isArray(attributes)) fail(label + ' memiliki format tidak valid');
    for (const [name, value] of Object.entries(attributes)) {
      let valid = descriptionMarks.includes(name) && value === true;
      if (name === 'size') valid = typeof value === 'string' && Object.hasOwn(descriptionSizes, value);
      if (name === 'list') valid = typeof value === 'string' && Object.hasOwn(descriptionLists, value) && /^\n+$/.test(insert);
      if (name === 'link') valid = !!descriptionLink(value);
      if (!valid) fail(label + ' memiliki format tidak didukung');
    }
    return { insert, attributes };
  });
}

function fields(input, defs, all, prefix = '') {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Format formulir tidak valid');
  const out = {};
  for (const f of defs) {
    let v = input[f.key] ?? defaults([f])[f.key],
      label = prefix + f.label;
    if (f.type === 'richtext' && Array.isArray(v)) {
      v = descriptionOperations(v, f.max, label);
      if (f.required && !descriptionText(v)) fail(label + ' wajib diisi');
    } else if (['rows', 'refs', 'medias', 'lines'].includes(f.type)) {
      if (!Array.isArray(v) || v.length > 200) fail(label + ' maksimal 200 item');
      if (f.type === 'rows') v = v.map((r, i) => fields(r, f.fields, all, label + ' #' + (i + 1) + ' · '));else {
        if (v.some(x => typeof x !== 'string' || x.length > 3000)) fail(label + ' tidak valid');
        v = v.map(x => x.trim()).filter(Boolean);
      }
    } else if (f.type === 'boolean') {
      if (typeof v !== 'boolean') fail(label + ' harus ya/tidak');
    } else if (f.type === 'number') {
      if (v !== null && (!Number.isSafeInteger(v) || v < (f.min ?? 0) || v > (f.max ?? 1000000000000))) fail(label + ' di luar batas');
    } else {
      if (typeof v !== 'string') fail(label + ' harus teks');
      v = v.trim();
      if (v.length > (f.max ?? 2000) || /[\u0000-\u0008]/.test(v)) fail(label + ' terlalu panjang atau tidak valid');
      if (v && f.type === 'slug' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) fail(label + ' gunakan huruf kecil, angka, dan tanda hubung');
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail(label + ' tidak valid');
      if (v && f.type === 'url') {
        try {
          if (new URL(v).protocol !== 'https:') fail(label + ' harus HTTPS');
        } catch {
          fail(label + ' harus URL HTTPS');
        }
      }
      if (v && f.type === 'path' && !safePath(v)) fail(label + ' harus path internal, contoh /paket');
      if (v && f.type === 'date' && !dateValid(v)) fail(label + ' tidak valid');
      if (f.type === 'select' && !f.options.includes(v)) fail(label + ' tidak valid');
    }
    if (f.required && (v === '' || v === null || Array.isArray(v) && !v.length)) fail(label + ' wajib diisi');
    const collection = f.type === 'media' || f.type === 'medias' ? 'media' : f.collection;
    if (collection) for (const id of Array.isArray(v) ? v : [v]) if (id && !all.some(r => r.type === collection && r.id === id && !r.archived)) fail(label + ' merujuk data yang tidak tersedia');
    out[f.key] = v;
  }
  return out;
}
export function references(type, d) {
  const refs = [];
  for (const f of schemas[type].fields) {
    const c = ['media', 'medias'].includes(f.type) ? 'media' : f.collection;
    if (c) for (const id of Array.isArray(d[f.key]) ? d[f.key] : [d[f.key]]) if (id) refs.push({
      type: c,
      id
    });
  }
  return refs;
}
export async function validate(type, id, input, publish = false) {
  if (!schemas[type]) fail('Jenis konten tidak dikenal');
  const all = await records(),
    d = fields(input, schemas[type].fields, all);
  const dest = route(type, d);
  if (dest && ['packages', 'destinations', 'articles', 'pages', 'categories', 'regions'].includes(type)) {
    const reserved = ['/admin', '/carik', '/paket', '/destinasi', '/blog', '/faq', '/testimoni', '/kontak', '/api', '/media', '/robots', '/sitemap'];
    if (type === 'pages' && (reserved.includes(dest) || ['admin', 'api', 'media'].includes(d.slug))) fail('Slug digunakan halaman sistem');
    if (all.some(r => !(r.type === type && r.id === id) && [r.data, r.live].filter(Boolean).some(x => route(r.type, x) === dest))) fail('Slug sudah digunakan');
  }
  if (type === 'packages') {
    if (all.some(r => r.type === type && r.id !== id && r.data.code.toLowerCase() === d.code.toLowerCase())) fail('Kode paket sudah digunakan');
    if (d.itinerary.some(x => x.day > d.days)) fail('Hari itinerary melebihi durasi paket');
    if (d.included.some(x => d.excluded.includes(x))) fail('Fasilitas tidak boleh sekaligus termasuk dan tidak termasuk');
    const names = d.variants.map(v => v.name);
    if (new Set(names).size !== names.length) fail('Nama varian harus unik');
    for (const r of [...d.rates, ...d.schedules]) if (r.variant && !names.includes(r.variant)) fail('Nama varian pada harga atau jadwal tidak ditemukan');
    for (const r of d.rates) {
      if (r.max !== null && r.max < r.min) fail('Jumlah maksimum lebih kecil dari minimum');
      if (r.kind !== 'dasar' && !r.start) fail('Tanggal berlaku tarif wajib diisi');
      if (r.kind === 'musim' && (!r.end || r.end < r.start)) fail('Periode musim tidak valid');
      if (r.kind === 'dasar' && (r.start || r.end)) fail('Tarif dasar tidak memakai tanggal');
      if (r.kind === 'tanggal' && r.end) fail('Tarif tanggal khusus hanya memakai tanggal mulai');
    }
    for (let i = 0; i < d.rates.length; i++) for (let j = i + 1; j < d.rates.length; j++) {
      const a = d.rates[i],
        b = d.rates[j];
      const range = r => r.kind === 'dasar' ? ['0000', '9999'] : r.kind === 'tanggal' ? [r.start, r.start] : [r.start, r.end];
      const [as, ae] = range(a),
        [bs, be] = range(b);
      if (a.kind === b.kind && a.variant === b.variant && as <= be && bs <= ae && a.min <= (b.max ?? Infinity) && b.min <= (a.max ?? Infinity)) fail('Aturan harga ' + (i + 1) + ' dan ' + (j + 1) + ' bertumpuk. Pisahkan periode atau jumlah peserta.');
    }
    for (const s of d.schedules) if (s.end && s.end < s.date) fail('Tanggal selesai mendahului tanggal mulai');
    if (new Set(d.schedules.map(s => s.date + '|' + s.variant)).size !== d.schedules.length) fail('Jadwal dan varian duplikat');
  }
  if (type === 'settings') {
    for (const key of ['phone', 'phoneSecond']) {
      if (!d[key]) continue;
      d[key] = d[key].replace(/[\s().-]/g, '').replace(/^\+/, '').replace(/^08/, '628');
      if (!/^[1-9]\d{7,14}$/.test(d[key])) fail('Masukkan nomor WhatsApp yang valid, misalnya 0812… atau +62812…');
    }
    if (d.phoneSecond && d.phoneSecond === (d.phone || process.env.WHATSAPP)) fail('Nomor WhatsApp agen 1 dan agen 2 harus berbeda');
    if (d.ga && !/^G-[A-Z0-9]+$/.test(d.ga)) fail('ID Google Analytics tidak valid');
    if (!d.heroImages.length) fail('Pilih minimal satu foto beranda');
    if (d.navigation.length > 8) fail('Navigasi utama maksimal 8 menu');
    if (new Set(d.navigation.map(x => x.path)).size !== d.navigation.length) fail('Tujuan menu tidak boleh duplikat');
    if (publish) {
      const paths = ['/', '/paket', '/destinasi', '/blog', '/faq', '/testimoni', '/kontak', ...all.filter(r => r.live && !r.archived).map(r => route(r.type, r.live))];
      const redirects = await db.prepare('SELECT source,target FROM redirects').all();
      if (d.navigation.some(n => n.enabled && !paths.includes(n.path) && !paths.includes(redirects.find(r => r.source === n.path)?.target))) fail('Menu aktif harus menuju halaman yang sudah dipublikasikan');
    }
  }
  if (publish) {
    if (type === 'testimonials' && (!d.permission || !d.approved)) fail('Testimoni memerlukan izin dan verifikasi');
    for (const r of references(type, d)) if (!all.some(x => x.type === r.type && x.id === r.id && x.live && !x.archived)) fail('Publikasikan data terkait terlebih dahulu (' + schemas[r.type].label + ')');
  }
  return d;
}
