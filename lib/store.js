import * as seed from '../data.js';
import { schemas, defaults, route } from '../public/admin-schema.js';
export { db, dir, transaction, remoteDatabase, readOnlyDeployment } from './database.js';
import { db, transaction } from './database.js';
async function initialize() {
  await db.exec(`
CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY,hash TEXT,role TEXT);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY,email TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS entities (type TEXT,id TEXT,data TEXT,live TEXT,version INTEGER DEFAULT 1,archived INTEGER DEFAULT 0,updated TEXT,PRIMARY KEY(type,id));
CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY,actor TEXT,type TEXT,entity TEXT,action TEXT,at TEXT,before TEXT,after TEXT);
CREATE TABLE IF NOT EXISTS redirects (source TEXT PRIMARY KEY,target TEXT);
CREATE TABLE IF NOT EXISTS resets (token TEXT PRIMARY KEY,email TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS media_files (path TEXT PRIMARY KEY,body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS business_documents (id TEXT PRIMARY KEY,kind TEXT NOT NULL,number TEXT NOT NULL UNIQUE,data TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS business_profile (id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY,value TEXT);
`);
  if (!(await db.prepare('PRAGMA table_info(users)').all()).some(c => c.name === 'active')) await db.exec('ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1');
}
let initialization;
export async function ensureStore() {
  if (!initialization) initialization = (async () => {
    await initialize();
    await transaction(async () => {
      if (!(await db.prepare("SELECT value FROM meta WHERE key='v2'").get())) await migrate();
      if (!(await db.prepare("SELECT value FROM meta WHERE key='gta-about-v1'").get())) {
        const about = await db.prepare("SELECT * FROM entities WHERE type='pages' AND id='tentang'").get();
        if (about) {
          const current = JSON.parse(about.data);
          const published = about.live && JSON.parse(about.live);
          const oldCopy = text => text && (text.includes('## Your Journey, Our Commitment') || text.includes('## Perjalanan Kami Baru Dimulai'));
          const body = [
            'GTA — Gama Travel Agent membantu Anda merencanakan perjalanan ke Kepulauan Seribu. Temukan informasi destinasi, pilihan paket, fasilitas, dan perkiraan biaya agar perjalanan sesuai dengan kebutuhan Anda.',
            'Perjalanan sesuai kebutuhan Anda\nUntuk liburan bersama keluarga, teman, komunitas, atau rekan kerja, pilih pulau, durasi, jumlah peserta, dan kegiatan yang Anda inginkan. Jelajahi paket ke Pulau Pari, Pulau Tidung, Pulau Harapan, Pulau Pramuka, serta destinasi lain yang tersedia di website.',
            'Informasi yang jelas\nSebelum memesan, Anda dapat meninjau rincian paket dan mendiskusikan jadwal, fasilitas, titik keberangkatan, serta biaya dengan tim GTA. Rincian akhir perjalanan kami sampaikan melalui penawaran.',
            'Hubungi kami\nCeritakan rencana perjalanan Anda kepada tim GTA untuk mendapatkan rekomendasi paket dan penawaran.'
          ].join('\n\n');
          const nextData = oldCopy(current.body) ? {...current, body} : current;
          const nextLive = oldCopy(published?.body) ? {...published, body} : published;
          if (nextData !== current || nextLive !== published) {
            await db.prepare("UPDATE entities SET data=?,live=?,version=version+1,updated=? WHERE type='pages' AND id='tentang'").run(JSON.stringify(nextData),nextLive?JSON.stringify(nextLive):null,new Date().toISOString());
            await log('system','pages','tentang','Rapikan halaman Tentang Kami',{data:current,live:published},{data:nextData,live:nextLive});
          }
        }
        await db.prepare('INSERT INTO meta(key,value) VALUES(?,?)').run('gta-about-v1','1');
      }
      if (!(await db.prepare("SELECT value FROM meta WHERE key='gta-brand-v1'").get())) {
        const settings = await row('settings', 'site');
        if (settings) {
          const convert = value => {
            if (!value) return value;
            const d = JSON.parse(value);
            if (d.brand === 'GamaTour') d.brand = 'GTA';
            if (d.heroTitle === 'GamaTour') d.heroTitle = 'GTA';
            if (d.heroAccent === 'Gemanya Pulau Seribu') d.heroAccent = 'Gama Travel Agent';
            if (d.heroDescription === 'Temukan paket wisata pilihan dan jelajahi keindahan Kepulauan Seribu, hanya selangkah dari Jakarta.') d.heroDescription = 'Gemanya Pulau Seribu. Temukan paket wisata pilihan dan jelajahi keindahan Kepulauan Seribu, hanya selangkah dari Jakarta.';
            if (d.footer?.includes('Pratinjau GamaTour')) d.footer = d.footer.replace('Pratinjau GamaTour', 'Pratinjau GTA · Gama Travel Agent');
            return JSON.stringify(d);
          };
          const data = convert(settings.data), live = convert(settings.live);
          if (data !== settings.data || live !== settings.live) {
            await db.prepare("UPDATE entities SET data=?,live=?,version=version+1,updated=? WHERE type='settings' AND id='site'").run(data, live, new Date().toISOString());
            await log('system', 'settings', 'site', 'Perbarui identitas GTA', {data: JSON.parse(settings.data), live: settings.live && JSON.parse(settings.live)}, {data: JSON.parse(data), live: live && JSON.parse(live)});
          }
        }
        await db.prepare('INSERT INTO meta(key,value) VALUES(?,?)').run('gta-brand-v1','1');
      }
    });
  })().catch(e => {
    initialization = null;
    throw e;
  });
  return initialization;
}
export async function log(actor, type, entity, action, before = null, after = null) {
  await db.prepare('INSERT INTO history(actor,type,entity,action,at,before,after) VALUES(?,?,?,?,?,?,?)').run(actor, type, entity, action, new Date().toISOString(), JSON.stringify(before), JSON.stringify(after));
}
export const row = async (type, id) => await db.prepare('SELECT * FROM entities WHERE type=? AND id=?').get(type, id);
export const unpack = r => r && {
  ...r,
  data: JSON.parse(r.data),
  live: r.live ? JSON.parse(r.live) : null
};
export const records = async () => (await db.prepare('SELECT * FROM entities ORDER BY updated DESC,id').all()).map(unpack);
async function migrate() {
  const pending = [];
  const old = await db.prepare('SELECT data FROM content WHERE id=1').get();
  const s = old ? JSON.parse(old.data) : {
    ...seed
  };
  const put = (type, id, values, published = true) => {
    const d = {
      ...defaults(schemas[type].fields),
      ...values
    };
    pending.push([type, id, JSON.stringify(d), published ? JSON.stringify(d) : null, new Date().toISOString()]);
  };
  const medium = n => 'seed-' + n;
  for (const n of [3, 4, 6, 8, 10, 11, 12]) put('media', medium(n), {
    title: 'Ilustrasi pantai ' + n,
    alt: 'Ilustrasi suasana laut dan pulau tropis',
    credit: 'Unsplash — foto ilustrasi, bukan dokumentasi destinasi',
    url: '/' + n + '-1920.webp',
    thumb: '/' + n + '-720.webp',
    bytes: 0
  });
  put('regions', 'seribu', {
    title: s.region.name,
    slug: 'kepulauan-seribu',
    province: s.region.province,
    country: s.region.country
  });
  s.categories.forEach((title, i) => put('categories', 'cat-' + i, {
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')
  }));
  s.destinations.forEach(d => put('destinations', d.id, {
    title: d.name,
    slug: d.id,
    description: d.desc,
    regionId: 'seribu',
    image: medium(d.img)
  }));
  s.packages.forEach(p => {
    const included = (p.included || []).map((title, i) => {
      const id = p.id + '-inc-' + i;
      put('facilities', id, {
        title
      });
      return id;
    });
    const excluded = (p.excluded || []).map((title, i) => {
      const id = p.id + '-exc-' + i;
      put('facilities', id, {
        title
      });
      return id;
    });
    const meetingPointId = p.meeting ? p.id + '-meeting' : '';
    if (meetingPointId) put('meetingPoints', meetingPointId, {
      title: p.meeting,
      address: p.meeting,
      map: p.map || ''
    });
    put('packages', p.id, {
      included,
      excluded,
      meetingPointId,
      gallery: (p.gallery || []).map(medium),
      title: s.categories[p.type] + ' ' + s.destinations.find(d => d.id === p.place)?.name,
      slug: p.id.toLowerCase(),
      code: p.id,
      categoryId: 'cat-' + p.type,
      destinationId: p.place,
      description: p.desc,
      days: p.days,
      demo: p.demo,
      image: medium(s.destinations.find(d => d.id === p.place)?.img || 3),
      itinerary: p.plan.map((activity, i) => ({
        day: i + 1,
        time: '',
        activity
      })),
      terms: p.terms,
      variants: p.variants.map(name => ({
        name,
        description: ''
      })),
      rates: p.rates.map(r => ({
        variant: r.variant || '',
        kind: r.date ? 'tanggal' : r.start ? 'musim' : 'dasar',
        amount: r.amount,
        unit: r.unit,
        min: r.min || 1,
        max: r.max || null,
        start: r.date || r.start || '',
        end: r.end || ''
      })),
      scheduleMode: p.fixed ? 'tetap' : 'fleksibel',
      schedules: p.dates.map(date => ({
        date,
        end: '',
        variant: '',
        capacity: p.quota || 1,
        unit: 'peserta',
        active: true
      }))
    }, p.status === 'published');
  });
  s.posts.forEach(([id, category, img, title, ...body]) => put('articles', id, {
    title,
    slug: id,
    category,
    image: medium(img),
    body: body.join('\n\n')
  }));
  s.faq.forEach(([title, body], i) => put('faqs', 'faq-' + i, {
    title,
    body
  }));
  s.reviews.forEach((r, i) => put('testimonials', 'review-' + i, {
    title: r.author,
    author: r.author,
    quote: r.quote,
    source: r.source,
    permission: !!r.permission,
    approved: !!r.approved,
    packageId: r.packageId || ''
  }, !!r.permission && !!r.approved));
  for (const [id, title, body] of [['tentang', 'Tentang Kami', 'Kami membantu Anda memilih perjalanan ke Kepulauan Seribu. Bandingkan pulau, durasi dan aktivitas sebelum berdiskusi dengan tim.'], ['syarat', 'Syarat & Ketentuan', 'Draf untuk ditinjau. Konfirmasikan biaya akhir, fasilitas, jadwal dan aturan pembatalan secara tertulis sebelum menyetujui perjalanan. Mengirim pertanyaan tidak membuat reservasi. Situs tidak menerima pembayaran.'], ['privasi', 'Kebijakan Privasi', 'Draf untuk ditinjau. Tanggal dan jumlah peserta diolah di perangkat untuk membuat pesan WhatsApp. Anda menentukan kapan mengirim pesan.\n\nAnalitik hanya dimuat setelah persetujuan dan konfigurasi tersedia. Anda dapat mencabut persetujuan di footer. Hapus data situs di browser untuk menghapus cookie. Hubungi kontak resmi untuk permintaan terkait data.']]) put('pages', id, {
    title,
    slug: id,
    body
  });
  put('settings', 'site', {
    brand: 'GTA',
    phone: s.settings?.phone || '',
    email: s.settings?.email || '',
    ga: '',
    eyebrow: 'Kepulauan Seribu, Jakarta',
    heroTitle: 'GTA',
    heroAccent: 'Gama Travel Agent',
    heroDescription: 'Gemanya Pulau Seribu. Temukan paket wisata pilihan dan jelajahi keindahan Kepulauan Seribu, hanya selangkah dari Jakarta.',
    heroImages: [medium(3), medium(10), medium(4)],
    ctaTitle: 'Butuh bantuan memilih pulau?',
    ctaBody: 'Bandingkan durasi dan rencana perjalanan, lalu tanyakan detailnya langsung ke tim kami.',
    footer: 'Pratinjau GTA · Gama Travel Agent · Foto ilustrasi dari Unsplash. Paket masih berupa contoh.',
    navigation: Object.entries({
      '/': 'Beranda',
      '/destinasi': 'Destinasi',
      '/paket': 'Paket Wisata',
      '/blog': 'Blog',
      '/tentang': 'Tentang Kami'
    }).map(([path, label]) => ({
      path,
      label,
      enabled: true
    }))
  });
  for (const args of pending) await db.prepare('INSERT INTO entities VALUES(?,?,?,?,1,0,?)').run(...args);
  if (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='audit'").get()) {
    for (const a of await db.prepare('SELECT * FROM audit ORDER BY id').all()) await db.prepare('INSERT INTO history(actor,type,entity,action,at,before,after) VALUES(?,?,?,?,?,?,?)').run(a.actor, 'legacy', 'phase2', a.action, a.at, 'null', 'null');
  }
  await db.prepare('INSERT INTO meta VALUES(?,?)').run('v2', '1');
  await log('system', 'migration', 'v2', 'Migrasi konten Phase 1');
}
export async function publicData(preview) {
  const data = {};
  for (const type of Object.keys(schemas)) data[type] = [];
  for (const r of await records()) {
    const d = preview?.type === r.type && preview.id === r.id ? r.data : r.live;
    if (d && !r.archived) data[r.type].push({
      id: r.id,
      ...d
    });
  }
  return data;
}
export { route };
