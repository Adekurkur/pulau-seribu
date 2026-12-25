import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { cms, session } from './cms.js';
import { db, dir, ensureStore, publicData, row, unpack, route, remoteDatabase } from './lib/store.js';
import { roles } from './public/admin-schema.js';
import { descriptionLink, descriptionLists, descriptionSizes, descriptionText } from './public/description-format.js';
import { price } from './public/domain.js';
const port = Number(process.env.PORT || 3000),
  origin = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'http://localhost:' + port)).replace(/\/$/, '');
const h = x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const join = (a, f) => a.map(f).join('');
const icons = new Map();
function icon(n) {
  if (!icons.has(n)) icons.set(n, readFileSync('public/' + n + '.svg', 'utf8').replace('<svg', '<svg aria-hidden="true"'));
  return icons.get(n);
}
const arrow = icon('arrow-right'),
  pin = icon('map-pin'),
  clock = icon('clock-3');
const chat = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M4 17a10 10 0 1 1 3 3L2 22z"/><path fill="currentColor" stroke="none" d="M8 6q-4 2 1 8t9 2v-1l-4-2-1.5 1.5q-3-1-4-4L10 9 9 6z"/></svg>';
const paras = s => String(s || '').split(/\n\s*\n/).map(p => '<p>' + h(p).replaceAll('\n', '<br>') + '</p>').join('');
const rupiah = amount => 'Rp ' + amount.toLocaleString('id-ID');

function formattedContent(value) {
  if (!Array.isArray(value)) return paras(value);
  const lines = [];
  let line = '';
  let openLink = '';
  for (const { insert, attributes = {} } of value) {
    const segments = insert.split('\n');
    const link = descriptionLink(attributes.link);
    for (const [index, segment] of segments.entries()) {
      if (index) {
        const list = Object.hasOwn(descriptionLists, attributes.list) ? descriptionLists[attributes.list] : '';
        if (openLink) line += '</a>';
        lines.push({ text: line, list });
        line = '';
        openLink = '';
      }
      if (!segment) continue;
      if (link !== openLink) {
        if (openLink) line += '</a>';
        if (link) line += '<a href="' + h(link) + '">';
        openLink = link;
      }
      let text = h(segment);
      if (attributes.bold) text = '<strong>' + text + '</strong>';
      if (attributes.italic) text = '<em>' + text + '</em>';
      if (attributes.underline) text = '<u>' + text + '</u>';
      if (Object.hasOwn(descriptionSizes, attributes.size)) text = '<span class="ql-size-' + h(attributes.size) + '">' + text + '</span>';
      line += text;
    }
  }
  if (line) lines.push({ text: line + (openLink ? '</a>' : ''), list: '' });

  const html = [];
  let openList = '';
  for (const { text, list } of lines) {
    if (list !== openList) {
      if (openList) html.push('</' + openList + '>');
      if (list) html.push('<' + list + '>');
      openList = list;
    }
    const tag = list ? 'li' : 'p';
    html.push('<' + tag + '>' + (text || '<br>') + '</' + tag + '>');
  }
  if (openList) html.push('</' + openList + '>');
  return '<div class="formatted-description">' + html.join('') + '</div>';
}

function packagePriceTable(rows) {
  if (!rows.length) return '';
  const cell = (amount, unit) => `<td><strong>${h(rupiah(amount))}</strong><small>per ${h(unit)}</small></td>`;
  return `<section class="package-prices" id="harga-paket" aria-labelledby="price-table-heading">
    <h2 id="price-table-heading">Tabel harga paket</h2>
    <div class="price-table-wrap">
      <table aria-labelledby="price-table-heading">
        <thead><tr><th scope="col">Tipe kamar / Paket</th><th scope="col">Weekday</th><th scope="col">Weekend</th></tr></thead>
        <tbody>${join(rows, row => `<tr>
          <th scope="row">${h(row.label)}${row.minimum ? `<small>Min. ${h(row.minimum)} orang</small>` : ''}</th>
          ${cell(row.weekday, row.unit)}
          ${cell(row.weekend, row.unit)}
        </tr>`)}</tbody>
      </table>
    </div>
  </section>`;
}

function packagePriceSummary(rates, table) {
  const rows = table.length
    ? table.map(row => ({ amount: Math.min(row.weekday, row.weekend), unit: row.unit }))
    : rates;
  const lowest = rows.reduce((best, row) => {
    if (row.amount > 0 && (!best || row.amount < best.amount)) return row;
    return best;
  }, null);
  return lowest ? `Mulai Dari ${rupiah(lowest.amount)} / ${lowest.unit}` : price([]);
}

const headers = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://www.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'"
};
export const server = http.createServer(async (req, res) => {
  try {
    await ensureStore();
    if (await cms(req, res)) return;
    const {
      pathname: u,
      searchParams: q
    } = new URL(req.url, origin);
    const send = (type, body, status = 200, extra = {}) => {
      res.writeHead(status, {
        ...headers,
        'Content-Type': type,
        ...extra
      });
      res.end(body);
    };
    if (u === '/admin-assets/quill.js') {
      return send('text/javascript', readFileSync(new URL('./node_modules/quill/dist/quill.js', import.meta.url)));
    }
    if (u === '/admin-assets/quill.css') {
      return send('text/css', readFileSync(new URL('./node_modules/quill/dist/quill.core.css', import.meta.url)));
    }
    if (/^\/[\w-]+\.(webp|woff2|svg|js|css)$/.test(u) && existsSync('public' + u)) return send({
      webp: 'image/webp',
      woff2: 'font/woff2',
      svg: 'image/svg+xml',
      js: 'text/javascript',
      css: 'text/css'
    }[u.split('.').pop()], readFileSync('public' + u));
    if (/^\/media\/[a-f0-9]{32}(?:-small)?\.webp$/.test(u)) {
      const id = u.split('/').pop().replace(/(?:-small)?\.webp$/, '');
      const r = unpack(await row('media', id));
      const image = remoteDatabase ? await db.prepare('SELECT body FROM media_files WHERE path=?').get(u) : null;
      if (r?.live && !r.archived && (image || existsSync(dir + u))) return send('image/webp', image ? Buffer.from(image.body) : readFileSync(dir + u), 200, {
        'Cache-Control': 'public, max-age=86400'
      });
      return send('text/plain', 'Gambar tidak ditemukan', 404);
    }
    let preview = null,
      targetPath = u;
    if (u.startsWith('/preview/')) {
      const [,, type, id] = u.split('/'),
        user = await session(req),
        r = unpack(await row(type || '', id || ''));
      if (!user) return send('text/html; charset=utf-8', '<html lang="id"><p>Preview memerlukan login. <a href="/carik">Masuk ke admin</a></p></html>', 401, {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex'
      });
      if (!roles[user.role]?.includes(type)) return send('text/plain', 'Akses ditolak', 403, {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex'
      });
      if (!r || r.archived || !route(type, r.data)) return send('text/plain', 'Preview tidak tersedia', 404, {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex'
      });
      preview = {
        type,
        id
      };
      targetPath = route(type, r.data);
    }
    const data = await publicData(preview),
      settings = data.settings[0];
    if (!settings) return send('text/plain', 'Website sedang disiapkan', 503);
    const get = (type, id) => data[type].find(x => x.id === id);
    const media = id => get('media', id);
    const photo = (id, alt = '', hero = false) => {
      const m = media(id);
      if (!m) return '';
      return '<img src="' + h(hero ? m.url : m.thumb) + '" ' + (hero ? 'fetchpriority="high"' : 'loading="lazy"') + ' alt="' + h(m.alt || alt) + '">';
    };
    const packageGallery = p => {
      const cover = p.image || get('destinations', p.destinationId)?.image;
      const ids = [...new Set([cover, ...(p.gallery ?? [])])].filter(id => media(id));
      if (ids.length < 2) return ids.length ? photo(ids[0], p.title, true) : '';

      const thumbnails = join(ids, (id, index) => {
        const image = media(id);
        const alt = image.alt || p.title;
        return `<button type="button" class="package-thumbnail" data-gallery-src="${h(image.url)}" data-gallery-alt="${h(alt)}"
          aria-pressed="${index === 0}" aria-label="Tampilkan foto ${index + 1}: ${h(alt)}">
          <img src="${h(image.thumb)}" alt="" loading="lazy">
        </button>`;
      });

      return `<div class="package-gallery" role="group" aria-label="Galeri foto paket" data-package-gallery>
        ${photo(ids[0], p.title, true)}
        <div class="package-thumbnails">${thumbnails}</div>
        <div class="package-gallery-controls">
          <button type="button" data-gallery-step="-1" aria-label="Foto sebelumnya">${icon('arrow-left')}</button>
          <button type="button" data-gallery-play>Jeda</button>
          <button type="button" data-gallery-step="1" aria-label="Foto berikutnya">${arrow}</button>
        </div>
      </div>`;
    };
    const hostname = (req.headers.host || '').split(':')[0].toLowerCase();
    const isGtaDomain = hostname === 'gamapulauseribu.com' || hostname === 'www.gamapulauseribu.com';
    const brand = h(settings.brand),
      phone = settings.phone || process.env.WHATSAPP || '',
      email = settings.email || process.env.EMAIL || '',
      ga = preview ? '' : settings.ga || process.env.GA_ID || (isGtaDomain ? 'G-QJVMXS3LN3' : '');
    const whatsappAgents = [
      { phone, label: settings.phoneLabel || 'Agen 1' },
      { phone: settings.phoneSecond, label: settings.phoneSecondLabel || 'Agen 2' }
    ].filter((agent, index) => agent.phone && (index === 0 || agent.phone !== phone));
    const websiteLogo = h(media(settings.logo)?.thumb || '/gama-brand-logo.webp');
    const logo = '<a class="logo" href="/"><img width="52" height="52" src="' + websiteLogo + '" alt=""><span class="logo-name">' + brand + '<small>Gama Travel Agent</small></span></a>';
    const packages = data.packages,
      destinations = data.destinations,
      categories = data.categories;
    const duration = n => n === 1 ? '1 Hari' : n + ' Hari ' + (n - 1) + ' Malam';
    const rates = p => p.rates.map(r => ({
      amount: r.amount,
      unit: r.unit,
      variant: r.variant,
      min: r.min,
      max: r.max,
      ...(r.kind === 'tanggal' ? {
        date: r.start
      } : r.kind === 'musim' ? {
        start: r.start,
        end: r.end
      } : {})
    }));
    const wa = (source, p, label = 'WhatsApp') => '<button type="button" class="wa" data-source="' + source + '" data-wa="' + h(p ? p.title + ' (' + p.code + ')' : '') + '" data-id="' + h(p?.id || '') + '" data-path="' + h(p ? route('packages', p) : '') + '">' + chat + label + '</button>';
    const grid = (s, c = '') => '<div class="grid ' + c + '">' + s + '</div>';
    const section = (title, body, url = '', label = 'Lihat semua') => '<section><div class="row"><h2>' + h(title) + '</h2>' + (url ? '<a class="more" href="' + h(url) + '">' + h(label) + arrow + '</a>' : '') + '</div>' + body + '</section>';
    const links = items => join(items, n => '<a href="' + h(n.path) + '" ' + (targetPath === n.path ? 'aria-current="page"' : '') + '>' + h(n.label) + '</a>');
    const cards = ps => grid(join(ps, p => '<article><a href="' + route('packages', p) + '">' + photo(p.image || get('destinations', p.destinationId)?.image, p.title) + '<div><small>' + h(get('categories', p.categoryId)?.title || 'Paket wisata') + (p.demo ? ' · Contoh' : '') + '</small><h3>' + h(p.title) + '</h3>' + clock + ' ' + duration(p.days) + '</div></a><aside><b>' + h(packagePriceSummary(rates(p), p.weekdayPrices ?? [])) + '</b>' + wa('card', p) + '</aside></article>'));
    const places = ds => grid(join(ds, d => '<a href="' + route('destinations', d) + '" class="place">' + photo(d.image, d.title) + '<strong>' + h(d.title) + '</strong><span>' + arrow + '</span></a>'), 'four');
    const articles = as => grid(join(as, a => '<article><a href="' + route('articles', a) + '">' + photo(a.image, a.title) + '<div><small>' + h(a.category) + '</small><h3>' + h(a.title) + '</h3></div></a></article>'));
    const quotes = rs => join(rs.filter(r => r.permission && r.approved), r => '<blockquote>' + h(r.quote) + ' — ' + h(r.author) + '</blockquote>') || '<p>Belum ada testimoni terverifikasi.</p>';
    const select = (key, label, options, value = '', symbol = '') => '<label>' + (symbol ? icon(symbol) : '') + '<span>' + label + '<select name="' + key + '"><option value="">Semua ' + label + '</option>' + join(options, ([v, t]) => '<option value="' + h(v) + '" ' + (String(v) === value ? 'selected' : '') + '>' + h(t) + '</option>') + '</select></span>' + icon('chevron-down') + '</label>';
    const filters = () => select('pulau', 'Destinasi', destinations.map(d => [d.id, d.title]), q.get('pulau'), 'map-pin') + select('jenis', 'Jenis Paket', categories.map(c => [c.id, c.title]), q.get('jenis'), 'compass') + select('durasi', 'Durasi', [...new Set(packages.map(p => p.days))].sort((a, b) => a - b).map(n => [n, duration(n)]), q.get('durasi'), 'clock-3');
    const search = '<button class="primary">' + icon('search') + 'Cari Paket</button>';
    const pages = new Map();
    function add(path, title, body, entity = {}, parent = '') {
      pages.set(path, {
        title,
        body,
        entity,
        parent
      });
    }
    const home = '<div class="hero">' + join(settings.heroImages, (id, i) => '<div class="slide" ' + (i ? 'hidden' : '') + '>' + photo(id, '', i === 0) + '</div>') + '<div class="wrap heroInside"><div class="intro"><div class="eyebrow">' + h(settings.eyebrow) + '</div><h1>' + h(settings.heroTitle) + '<br><em>' + h(settings.heroAccent) + '</em></h1><p>' + h(settings.heroDescription) + '</p></div><div class="controls"><b class="counter" aria-live="polite">01</b><i></i>' + String(settings.heroImages.length).padStart(2, '0') + '<button aria-label="Foto sebelumnya" data-step="-1">' + icon('arrow-left') + '</button><button aria-label="Foto berikutnya" data-step="1">' + arrow + '</button></div><form class="finder" action="/paket">' + filters() + search + '</form></div></div><main class="wrap home">' + section('Destinasi Pilihan', places(destinations), '/destinasi', 'Lihat semua destinasi') + section('Paket Wisata Pilihan', cards(packages.slice(0, 3)), '/paket', 'Lihat semua paket') + section('Jenis Paket', '<div class="chips">' + join(categories, c => '<a href="' + route('categories', c) + '">' + h(c.title) + '</a>') + '</div>') + '<div class="band"><h2>' + h(settings.ctaTitle) + '</h2><p>' + h(settings.ctaBody) + '</p>' + wa('home', null, 'Konsultasi via WhatsApp') + '</div>' + section('Cerita & Panduan', articles(data.articles.slice(0, 3)), '/blog') + section('Testimoni', quotes(data.testimonials), '/testimoni') + '</main>';
    add('/', 'Wisata Kepulauan Seribu', home, settings);
    const comparable = p => p.rates.filter(r => r.kind === 'dasar' && !r.variant && r.min === 1 && r.max === null && r.unit === 'orang');
    const max = Number(q.get('harga')) || 0,
      term = (q.get('q') || '').toLowerCase().trim();
    const filtered = packages.filter(p => [p.title, p.code, descriptionText(p.description)].join(' ').toLowerCase().includes(term) && (!q.get('pulau') || p.destinationId === q.get('pulau')) && (!q.get('jenis') || p.categoryId === q.get('jenis')) && (!q.get('durasi') || String(p.days) === q.get('durasi')) && (!max || comparable(p).some(r => r.amount <= max)));
    add('/paket', 'Paket Wisata', '<form class="catalog"><input name="q" placeholder="Cari pulau atau paket wisata" aria-label="Kata kunci" value="' + h(q.get('q') || '') + '">' + (packages.some(p => comparable(p).length) ? '<label>Maksimum estimasi Rp per orang<input type="number" min="1" name="harga" value="' + (max || '') + '"></label>' : '') + '<div class="finder">' + filters() + search + '</div></form><div class="row"><b>' + filtered.length + ' paket ditemukan</b><a class="more" href="/paket">Reset filter</a></div>' + (filtered.length ? cards(filtered) : '<p>Belum ada paket yang sesuai. <a href="/paket">Reset filter</a> atau <a href="/kontak">tanyakan perjalanan khusus</a>.</p>'));
    add('/destinasi', 'Destinasi', '<div class="chips">' + join(data.regions, r => '<a href="' + route('regions', r) + '">' + h(r.title) + '</a>') + '</div>' + places(destinations));
    for (const r of data.regions) add(route('regions', r), r.title, '<p>' + h(r.province) + ', ' + h(r.country) + '</p>' + places(destinations.filter(d => d.regionId === r.id)), r, '/destinasi');
    const catalog = (item) => item.gallery?.length ? '<h2>Galeri foto</h2><div class="photo-catalog">' + join(item.gallery.filter(id => id !== item.image), id => photo(id, item.title)) + '</div>' : '';
    for (const c of categories) add(route('categories', c), c.title, photo(c.image, c.title, true) + paras(c.description) + catalog(c) + cards(packages.filter(p => p.categoryId === c.id)), c, '/paket');
    for (const d of destinations) add(route('destinations', d), d.title, photo(d.image, d.title, true) + formattedContent(d.description) + catalog(d) + (d.map ? '<a href="' + h(d.map) + '" target="_blank" rel="noopener">' + pin + ' Lihat peta destinasi</a>' : '') + section('Paket terkait', cards(packages.filter(p => p.destinationId === d.id))), d, '/destinasi');
    for (const p of packages) {
      const schedule = p.schedules.filter(s => s.active && s.date >= new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)),
        rs = rates(p),
        tablePrices = p.weekdayPrices ?? [],
        showEstimate = !tablePrices.length && rs.length > 0;
      const scheduleText = join(schedule, s => '<li>' + h(s.date) + (s.end ? ' – ' + h(s.end) : '') + (s.variant ? ' · ' + h(s.variant) : '') + ' · Kapasitas indikatif ' + s.capacity + ' ' + h(s.unit) + '</li>');
      const meeting = get('meetingPoints', p.meetingPointId);
      const facility = ids => '<ul>' + join(ids, id => '<li>' + h(get('facilities', id)?.title || '') + '</li>') + '</ul>';
      const information = [
        p.showItinerary && ('<h2>Rencana perjalanan</h2><ol>' + join(p.itinerary, i => '<li><strong>Hari ' + i.day + (i.time ? ' · ' + h(i.time) : '') + '</strong> ' + h(i.activity) + '</li>') + '</ol>'),
        p.showFacilities && ('<h3>Fasilitas</h3>' + (p.included.length ? 'Termasuk' + facility(p.included) : '<p>Konfirmasikan fasilitas dengan tim.</p>') + (p.excluded.length ? 'Di luar paket' + facility(p.excluded) : '')),
        p.showMeetingPoint && ('<h3>Titik temu</h3>' + (meeting ? '<p><strong>' + h(meeting.title) + '</strong><br>' + h(meeting.address) + '</p>' + (meeting.map ? '<a href="' + h(meeting.map) + '" target="_blank" rel="noopener">Buka peta titik temu ↗</a>' : '') : '<p>Dermaga dan jam berkumpul perlu dikonfirmasi.</p>')),
        p.showTerms && ('<h3>Ketentuan</h3>' + paras(p.terms || 'Mintalah rincian biaya, perubahan jadwal dan pembatalan sebelum menyetujui penawaran.')),
        p.showReviews && ('<h3>Ulasan</h3>' + quotes(data.testimonials.filter(t => t.packageId === p.id)))
      ].filter(Boolean).join('');
      const detail = '<div class="detail"><div>' + packageGallery(p) + formattedContent(p.description) + packagePriceTable(tablePrices) + information + '</div><form id="inquiry"' + (showEstimate ? ' data-rates="' + h(JSON.stringify(rs)) + '"' : '') + '><small>' + h(p.code) + ' · ' + duration(p.days) + '</small><h2 id="price">' + h(packagePriceSummary(rs, tablePrices)) + '</h2>' + (p.demo ? '<p>Contoh paket untuk ditinjau. Rute dan fasilitas belum disahkan.</p>' : '') + '<p>Harga estimasi dapat berubah sesuai tanggal, jumlah peserta dan varian. Konfirmasi harga akhir dengan tim.</p><b>Jadwal ' + h(p.scheduleMode) + '</b>' + (p.scheduleMode === 'tetap' ? schedule.length ? '<ul>' + scheduleText + '</ul>' : '<p>Tanggal keberangkatan belum diumumkan.</p>' : '<p>Ajukan tanggal untuk dikonfirmasi.</p>') + '<p>Kapasitas merupakan informasi, bukan ketersediaan langsung.</p>' + (p.variants.length ? select('variant', 'Varian', p.variants.map(v => [v.name, v.name])) : '') + '<label>Tanggal pilihan' + (p.scheduleMode === 'tetap' && schedule.length ? '<select name="date"><option value="">Pilih tanggal</option>' + join([...new Set(schedule.map(s => s.date))], date => '<option>' + date + '</option>') + '</select>' : '<input type="date" name="date" min="' + new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10) + '">') + '</label><label>Jumlah peserta<input name="count" type="number" min="1" max="9999" placeholder="Opsional"></label>' + (showEstimate ? '<p id="price-estimate" aria-live="polite" hidden></p>' : '') + wa('detail', p, 'Tanya via WhatsApp') + '<button type="button" id="share">' + icon('copy') + ' Salin tautan</button></form></div>';
      add(route('packages', p), p.title, detail, p, '/paket');
    }
    add('/blog', 'Cerita & Panduan', articles(data.articles));
    for (const a of data.articles) add(route('articles', a), a.title, photo(a.image, a.title, true) + formattedContent(a.body) + '<a class="more" href="/paket">Cari paket ' + arrow + '</a>', a, '/blog');
    for (const p of data.pages) add(route('pages', p), p.title, photo(p.image, p.title, true) + paras(p.body), p);
    add('/faq', 'Pertanyaan Umum', join(data.faqs, f => '<details><summary>' + h(f.title) + '</summary>' + paras(f.body) + '</details>'));
    add('/testimoni', 'Testimoni', quotes(data.testimonials));
    const contactNumbers = whatsappAgents.length > 1
      ? '<ul>' + join(whatsappAgents, agent => '<li>' + h(agent.label) + ' · +' + h(agent.phone) + '</li>') + '</ul>'
      : '<p>' + h(whatsappAgents.length ? '+' + whatsappAgents[0].phone : 'Nomor resmi belum tersedia. Anda dapat menyalin contoh pesan.') + '</p>';
    add('/kontak', 'Kontak', '<p>Sampaikan pulau tujuan, tanggal dan jumlah peserta untuk meminta penawaran.</p>' + wa('contact') + contactNumbers + (email ? '<a href="mailto:' + h(email) + '">' + h(email) + '</a>' : ''));
    if (!preview) {
      const redir = await db.prepare('SELECT target FROM redirects WHERE source=?').get(u);
      if (redir && pages.has(redir.target)) {
        res.writeHead(301, {
          Location: redir.target,
          ...headers
        });
        res.end();
        return;
      }
    }
    if (u === '/robots.txt') return send('text/plain', 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /carik\nDisallow: /api/\nDisallow: /preview/\nSitemap: ' + origin + '/sitemap.xml');
    if (u === '/sitemap.xml') return send('application/xml', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + join([...pages.entries()].filter(([, p]) => !p.entity.noindex), ([path]) => '<url><loc>' + h(origin + path) + '</loc></url>') + '</urlset>');
    const found = pages.get(targetPath),
      {
        title,
        body,
        entity,
        parent
      } = found || {
        title: 'Halaman tidak ditemukan',
        body: '<a href="/">Kembali ke beranda</a>',
        entity: {},
        parent: ''
      };
    const publicContentRestriction = found && !preview && /^\/(?:destinasi|paket)(?:\/|$)/.test(targetPath)
      ? ' data-protected-content'
      : '';
    const metaTitle = (entity.seoTitle || title) + ' | ' + settings.brand,
      description = entity.seoDescription || descriptionText(entity.description) || title + ' — Informasi perjalanan Kepulauan Seribu bersama ' + settings.brand,
      share = media(entity.shareImage || entity.image || settings.shareImage || settings.heroImages[0]);
    const extra = [['/faq', 'FAQ'], ['/testimoni', 'Testimoni'], ['/kontak', 'Kontak'], ...data.pages.map(p => [route('pages', p), p.title])].map(([path, label]) => ({
      path,
      label
    }));
    const nav = settings.navigation.filter(n => n.enabled);
    const agentPicker = whatsappAgents.length > 1 ? `<dialog id="whatsapp-agents" aria-labelledby="whatsapp-agents-title">
      <form method="dialog"><button type="submit" aria-label="Tutup pilihan agen">${icon('x')}</button></form>
      <h3 id="whatsapp-agents-title">Pilih agen WhatsApp</h3>
      <div class="whatsapp-agent-options">
        ${join(whatsappAgents, agent => `<a data-agent-phone="${h(agent.phone)}" target="_blank" rel="noopener noreferrer">
          ${chat}<span><strong>${h(agent.label)}</strong><small>+${h(agent.phone)}</small></span>${arrow}
        </a>`)}
      </div>
    </dialog>` : '';
    const html = '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + h(metaTitle) + '</title><meta name="description" content="' + h(description) + '"><link rel="canonical" href="' + h(origin + targetPath) + '"><meta property="og:title" content="' + h(metaTitle) + '"><meta property="og:description" content="' + h(description) + '"><meta property="og:type" content="website"><meta property="og:url" content="' + h(origin + targetPath) + '">' + (share ? '<meta property="og:image" content="' + h(origin + share.url) + '">' : '') + (preview || entity.noindex || !found ? '<meta name="robots" content="noindex,nofollow">' : '') + '<link rel="icon" href="' + websiteLogo + '"><link rel="stylesheet" href="/style.css?v=public-content"><script type="module" src="/client.js?v=public-content"></script></head><body data-product="' + h(entity.code ? entity.id : '') + '" data-brand="' + brand + '" data-phone="' + h(whatsappAgents[0]?.phone || '') + '" data-ga="' + h(ga) + '">' + (preview ? '<div class="preview-banner">Preview draft · Hanya tim internal yang dapat melihat halaman ini. <a href="/carik">Kembali ke admin</a></div>' : '') + '<header class="' + (targetPath === '/' ? 'overlay' : '') + '"><div class="wrap row">' + logo + '<nav>' + links(nav) + '</nav>' + wa('header', null, 'Hubungi Kami') + '<button class="toggle" aria-label="Menu" aria-expanded="false">' + icon('menu') + '</button></div></header>' + (targetPath === '/' ? body : '<main class="wrap inner"' + publicContentRestriction + '><div class="crumb"><a href="/">Beranda</a> / ' + (parent && pages.has(parent) ? '<a href="' + parent + '">' + h(pages.get(parent).title) + '</a> / ' : '') + h(title) + '</div><h1>' + h(title) + '</h1>' + body + '</main>') + '<footer><div class="wrap">' + logo + '<div class="footlinks">' + links(nav) + links(extra) + '</div><p>' + h(settings.footer) + '</p><label><input type="checkbox" id="consent"> Izinkan analitik kunjungan</label></div></footer>' + agentPicker + '<dialog id="whatsapp-preview"><form method="dialog"><button aria-label="Tutup">' + icon('x') + '</button></form><h3>Pratinjau WhatsApp</h3><p>Nomor resmi belum diatur. Belum ada pesan yang dikirim.</p><textarea readonly aria-label="Pesan"></textarea><button id="copy" class="primary">Salin pesan</button></dialog></body></html>';
    send('text/html; charset=utf-8', html, found ? 200 : 404, preview ? {
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow'
    } : {
      'Cache-Control': 'no-cache'
    });
  } catch (e) {
    console.error('Server:', e);
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'text/plain; charset=utf-8'
      });
      res.end('Terjadi gangguan. Silakan coba lagi.');
    } else res.end();
  }
});
if (process.env.NO_LISTEN !== '1' && !process.env.VERCEL) server.listen(port, process.env.HOST || '127.0.0.1');
export default server;
