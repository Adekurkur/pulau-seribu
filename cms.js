import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { db, dir, row, records, unpack, transaction, log, route, remoteDatabase, readOnlyDeployment } from './lib/store.js';
import { schemas, roles, defaults, packageSectionFields, canPublishContent } from './public/admin-schema.js';
import { validate, references, Fault } from './lib/validate.js';
import { documentApi, printDocument } from './lib/documents.js';
const digest = s => createHash('sha256').update(s).digest('hex');
const hash = p => {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(p, salt, 64).toString('hex');
};
const dummy = hash('unavailable-account');
function verify(p, h) {
  const [salt, key] = h.split(':');
  return typeof p === 'string' && p.length <= 128 && timingSafeEqual(Buffer.from(key, 'hex'), scryptSync(p, salt, 64));
}
function password(p) {
  if (typeof p !== 'string' || p.length < 12 || p.length > 128) throw new Fault('Password harus 12–128 karakter');
}
function email(e) {
  if (typeof e !== 'string' || e.length > 254 || !/^\S+@\S+\.\S+$/.test(e)) throw new Fault('Email tidak valid');
  return e.toLowerCase();
}
export async function session(req) {
  const t = (req.headers.cookie || '').match(/(?:^|; )cms=([a-f0-9]{64})(?:;|$)/)?.[1];
  return t && (await db.prepare('SELECT users.email,users.role,sessions.token FROM sessions JOIN users USING(email) WHERE token=? AND expires>? AND active=1').get(digest(t), Date.now()));
}
const can = (user, type) => roles[user.role]?.includes(type);
const secure = () => (process.env.VERCEL || process.env.SITE_URL?.startsWith('https:')) ? '; Secure' : '';
const attempts = new Map();
function throttle(req) {
  const key = req.socket.remoteAddress;
  let a = attempts.get(key);
  if (!a || Date.now() > a.until) a = {
    n: 0,
    until: Date.now() + 900000
  };
  attempts.set(key, a);
  if (++a.n > 15) throw new Fault('Terlalu banyak percobaan. Tunggu 15 menit.', 429);
}
async function body(req, limit = 1000000) {
  if (Number(req.headers['content-length']) > limit) {
    req.resume();
    throw new Fault('Ukuran unggahan melebihi batas.', 413);
  }
  let size = 0,
    chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Fault('Ukuran unggahan melebihi batas.', 413);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const publicUser = u => ({
  email: u.email,
  role: u.role,
  active: !!u.active
});
function requireSuperAdmin(user) {
  if (user.role !== 'Super Admin') throw new Fault('Hanya Super Admin dapat melakukan tindakan ini.', 403);
}
function requirePublisher(user, type) {
  if (!canPublishContent(user.role) || !can(user, type)) throw new Fault('Anda tidak memiliki izin publikasi atau arsip untuk konten ini.', 403);
}
function assertVersion(r, v) {
  if (!r || r.version !== v) throw new Fault('Konten sudah berubah. Muat ulang sebelum menyimpan agar perubahan rekan Anda tetap terjaga.', 409);
}
async function checkArchive(type, id) {
  if (type === 'settings') throw new Fault('Pengaturan website tidak dapat diarsipkan');
  for (const r of await records()) if (!(r.type === type && r.id === id) && !r.archived && [r.data, r.live].filter(Boolean).some(d => references(r.type, d).some(x => x.type === type && x.id === id))) throw new Fault('Masih digunakan oleh ' + schemas[r.type].label + ' “' + (r.data.title || r.id) + '”. Lepaskan hubungan terlebih dahulu.');
  const r = unpack(await row(type, id)),
    paths = [route(type, r.data), r.live && route(type, r.live)].filter(Boolean);
  for (const p of [...paths]) for (const a of await db.prepare('SELECT source FROM redirects WHERE target=?').all(p)) paths.push(a.source);
  const settings = unpack(await row('settings', 'site'));
  if (paths.length && [settings.data, settings.live].filter(Boolean).some(s => s.navigation.some(n => n.enabled && paths.includes(n.path)))) throw new Fault('Halaman masih digunakan navigasi. Ubah menu terlebih dahulu.');
}
async function save(user, type, id, data, version, action) {
  if (!can(user, type)) throw new Fault('Anda tidak memiliki hak akses untuk konten ini.', 403);
  const existing = unpack(await row(type, id));
  if (action === 'publish') requirePublisher(user, type);
  if (existing) assertVersion(existing, version);else if (version !== 0) throw new Fault('Konten tidak ditemukan', 404);
  if (schemas[type].singleton && id !== 'site') throw new Fault('Pengaturan tidak dapat diduplikasi');
  if (existing?.archived) throw new Fault('Pulihkan arsip sebelum mengedit');
  if (user.role === 'Operasional') {
    if (!existing) throw new Fault('Operasional tidak dapat membuat paket', 403);
    const omit = data => {
      const { schedules, scheduleMode, ...content } = {
        ...defaults(packageSectionFields),
        weekdayPrices: [],
        ...data
      };
      return content;
    };
    if (JSON.stringify(omit(data)) !== JSON.stringify(omit(existing.data))) throw new Fault('Operasional hanya boleh mengubah jadwal dan kapasitas.', 403);
  }
  let d = await validate(type, id, data, action === 'publish');
  if (type === 'media') {
    if (!existing) throw new Fault('Gunakan unggah media');
    d = {
      ...d,
      url: existing.data.url,
      thumb: existing.data.thumb,
      bytes: existing.data.bytes
    };
  }
  const p = route(type, d),
    old = existing?.live && route(type, existing.live);
  if (action === 'publish' && p && (await db.prepare('SELECT * FROM redirects WHERE source=? AND target<>?').get(p, old || ''))) throw new Fault('Slug tersebut tersimpan sebagai redirect. Gunakan slug lain.');
  await transaction(async () => {
    if (action === 'publish' && old && p !== old) {
      await db.prepare('DELETE FROM redirects WHERE source=?').run(p);
      await db.prepare('UPDATE redirects SET target=? WHERE target=?').run(p, old);
      await db.prepare('INSERT OR REPLACE INTO redirects VALUES(?,?)').run(old, p);
    }
    const live = action === 'publish' ? d : existing?.live;
    const next = {
      data: d,
      live: live || null,
      archived: 0,
      version: (existing?.version || 0) + 1
    };
    await db.prepare('INSERT INTO entities(type,id,data,live,version,archived,updated) VALUES(?,?,?,?,?,0,?) ON CONFLICT(type,id) DO UPDATE SET data=excluded.data,live=excluded.live,version=excluded.version,updated=excluded.updated').run(type, id, JSON.stringify(d), live ? JSON.stringify(live) : null, next.version, new Date().toISOString());
    await log(user.email, type, id, action === 'publish' ? 'Publikasi' : 'Simpan draft', existing ? {
      data: existing.data,
      live: existing.live,
      archived: existing.archived
    } : null, next);
  });
  return unpack(await row(type, id));
}
export async function cms(req, res) {
  const url = new URL(req.url, 'http://localhost'),
    path = url.pathname;
  const panel = path === '/carik' || path === '/carik/';
  const documentPrint = path.match(/^\/(carik|admin)\/document\/([a-f0-9-]{36})\/print$/);
  const oldPanel = path === '/admin' || path === '/admin/';
  const oldDocument = documentPrint?.[1] === 'admin';
  if (!path.startsWith('/api/admin') && !panel && !oldPanel && !documentPrint) return false;
  const headers = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
  };
  const send = (status, data) => {
    res.writeHead(status, {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8'
    });
    res.end(JSON.stringify(data));
  };
  if (oldPanel || oldDocument) {
    const destination = oldDocument ? '/carik' + path.slice('/admin'.length) : '/carik';
    res.writeHead(308, { ...headers, Location: destination + url.search });
    res.end();
    return true;
  }
  if (panel) {
    res.writeHead(200, {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8'
    });
    res.end(readFileSync('admin.html'));
    return true;
  }
  try {
    if (documentPrint) {
      const viewer = await session(req);
      if (!viewer) throw new Fault('Masuk ke admin terlebih dahulu', 401);
      const printable = await printDocument(documentPrint[2], viewer);
      res.writeHead(200, {...headers, 'Content-Type':'text/html; charset=utf-8'});
      res.end(printable);
      return true;
    }
    if (readOnlyDeployment && path !== '/api/admin/status') throw new Fault('CMS online memerlukan database persisten. Hubungkan Turso di Vercel.', 503);
    const user = await session(req);
    if (!['GET', 'POST'].includes(req.method)) throw new Fault('Metode tidak didukung', 405);
    if (req.method === 'POST') {
      const expected = process.env.SITE_URL || (process.env.VERCEL ? 'https://' : 'http://') + req.headers.host;
      if (req.headers.origin !== expected) throw new Fault('Sumber permintaan tidak valid', 403);
      if (path !== '/api/admin/upload' && !req.headers['content-type']?.startsWith('application/json')) throw new Fault('Gunakan JSON', 415);
    }
    const b = req.method === 'POST' && path !== '/api/admin/upload' ? JSON.parse((await body(req)).toString()) : {};
    const count = (await db.prepare('SELECT COUNT(*) n FROM users').get()).n;
    if (path === '/api/admin/status' && req.method === 'GET') {
      send(200, {
        setup: count === 0 && !readOnlyDeployment,
        storageReady: !readOnlyDeployment,
        user: user ? {
          email: user.email,
          role: user.role
        } : null,
        setupTokenRequired: !!process.env.SETUP_TOKEN
      });
      return true;
    }
    if (path === '/api/admin/setup' && req.method === 'POST') {
      if (count) throw new Fault('Setup telah selesai', 409);
      throttle(req);
      if (process.env.SETUP_TOKEN) {
        if (b.setupToken !== process.env.SETUP_TOKEN) throw new Fault('Token setup salah', 403);
      } else if (process.env.VERCEL || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) throw new Fault('Setup awal hanya melalui localhost atau SETUP_TOKEN', 403);
      const e = email(b.email);
      password(b.password);
      await transaction(async () => {
        await db.prepare('INSERT INTO users(email,hash,role,active) VALUES(?,?,?,1)').run(e, hash(b.password), 'Super Admin');
        await log(e, 'users', e, 'Buat Super Admin', null, {
          email: e,
          role: 'Super Admin',
          active: true
        });
      });
      send(201, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/login' && req.method === 'POST') {
      throttle(req);
      const e = typeof b.email === 'string' ? b.email.toLowerCase() : '',
        u = await db.prepare('SELECT * FROM users WHERE email=?').get(e);
      if (!verify(b.password, u?.hash || dummy) || !u?.active) throw new Fault('Email atau password salah', 401);
      const token = randomBytes(32).toString('hex');
      await db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
      await db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), u.email, Date.now() + 8 * 3600000);
      res.setHeader('Set-Cookie', 'cms=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800' + secure());
      await log(e, 'users', e, 'Login');
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/reset' && req.method === 'POST') {
      throttle(req);
      password(b.password);
      const r = typeof b.token === 'string' && (await db.prepare('SELECT * FROM resets WHERE token=? AND expires>?').get(digest(b.token), Date.now()));
      if (!r || !(await db.prepare('SELECT email FROM users WHERE email=? AND active=1').get(r.email))) throw new Fault('Tautan reset tidak valid atau telah kedaluwarsa', 400);
      await transaction(async () => {
        await db.prepare('UPDATE users SET hash=? WHERE email=?').run(hash(b.password), r.email);
        await db.prepare('DELETE FROM resets WHERE email=?').run(r.email);
        await db.prepare('DELETE FROM sessions WHERE email=?').run(r.email);
        await log(r.email, 'users', r.email, 'Reset password');
      });
      send(200, {
        ok: true
      });
      return true;
    }
    if (!user) throw new Fault('Silakan masuk terlebih dahulu', 401);
    if (await documentApi(path, req.method, b, user, send)) return true;
    if (path === '/api/admin/logout' && req.method === 'POST') {
      await db.prepare('DELETE FROM sessions WHERE token=?').run(user.token);
      res.setHeader('Set-Cookie', 'cms=; Path=/; Max-Age=0' + secure());
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/password' && req.method === 'POST') {
      const u = await db.prepare('SELECT * FROM users WHERE email=?').get(user.email);
      if (!verify(b.current, u.hash)) throw new Fault('Password lama tidak sesuai');
      password(b.password);
      await transaction(async () => {
        await db.prepare('UPDATE users SET hash=? WHERE email=?').run(hash(b.password), user.email);
        await db.prepare('DELETE FROM sessions WHERE email=?').run(user.email);
        await db.prepare('DELETE FROM resets WHERE email=?').run(user.email);
        await log(user.email, 'users', user.email, 'Ganti password');
      });
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/content' && req.method === 'GET') {
      send(200, {
        records: (await records()).filter(r => r.type !== 'settings' || can(user, 'settings')),
        permissions: roles[user.role],
        publish: canPublishContent(user.role)
      });
      return true;
    }
    if (path === '/api/admin/save' && req.method === 'POST') {
      if (!schemas[b.type] || typeof b.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(b.id) || !['draft', 'publish'].includes(b.action)) throw new Fault('Permintaan tidak valid');
      send(200, await save(user, b.type, b.id, b.data, b.version, b.action));
      return true;
    }
    if (path === '/api/admin/archive' && req.method === 'POST') {
      requirePublisher(user, b.type);
      const r = unpack(await row(b.type, b.id));
      assertVersion(r, b.version);
      await checkArchive(b.type, b.id);
      await transaction(async () => {
        await db.prepare('UPDATE entities SET live=NULL,archived=1,version=version+1,updated=? WHERE type=? AND id=?').run(new Date().toISOString(), b.type, b.id);
        await log(user.email, b.type, b.id, 'Arsipkan', {
          data: r.data,
          live: r.live,
          archived: r.archived
        }, {
          data: r.data,
          live: null,
          archived: 1
        });
      });
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/unarchive' && req.method === 'POST') {
      requirePublisher(user, b.type);
      const r = unpack(await row(b.type, b.id));
      assertVersion(r, b.version);
      await transaction(async () => {
        await db.prepare('UPDATE entities SET archived=0,version=version+1 WHERE type=? AND id=?').run(b.type, b.id);
        await log(user.email, b.type, b.id, 'Pulihkan arsip', {
          archived: 1
        }, {
          archived: 0
        });
      });
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/history' && req.method === 'GET') {
      const type = url.searchParams.get('type'),
        id = url.searchParams.get('id');
      const superAdmin = user.role === 'Super Admin';
      const admin = user.role === 'Admin';
      const historyTypes = admin ? [...roles.Admin, 'business_documents'] : roles[user.role];
      if (!superAdmin && (type ? !historyTypes?.includes(type) : !admin)) throw new Fault('Akses riwayat ditolak', 403);
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get('offset')) || 0));
      const page = ' ORDER BY id DESC LIMIT 50 OFFSET ?';
      let entries;
      if (type) entries = await db.prepare('SELECT * FROM history WHERE type=? AND entity=?' + page).all(type, id, offset);
      else if (superAdmin) entries = await db.prepare('SELECT * FROM history' + page).all(offset);
      else entries = await db.prepare(`SELECT * FROM history WHERE type IN (${historyTypes.map(() => '?').join(',')})` + page).all(...historyTypes, offset);
      send(200, entries.map(r => ({
        ...r,
        before: JSON.parse(r.before),
        after: JSON.parse(r.after)
      })));
      return true;
    }
    if (path === '/api/admin/restore' && req.method === 'POST') {
      const h = await db.prepare('SELECT * FROM history WHERE id=?').get(b.historyId);
      if (!h || !can(user, h.type) || user.role === 'Operasional') throw new Fault('Pemulihan tidak diizinkan', 403);
      const snapshot = JSON.parse(h.after)?.data;
      if (!snapshot) throw new Fault('Versi ini tidak berisi konten yang dapat dipulihkan');
      const result = await save(user, h.type, h.entity, snapshot, b.version, 'draft');
      await log(user.email, h.type, h.entity, 'Pulihkan versi ' + h.id, null, {
        data: result.data
      });
      send(200, result);
      return true;
    }
    if (path === '/api/admin/users' && req.method === 'GET') {
      requireSuperAdmin(user);
      send(200, (await db.prepare('SELECT email,role,active FROM users ORDER BY email').all()).map(publicUser));
      return true;
    }
    if (path === '/api/admin/users' && req.method === 'POST') {
      requireSuperAdmin(user);
      const e = email(b.email),
        old = await db.prepare('SELECT * FROM users WHERE email=?').get(e);
      if (!Object.hasOwn(roles, b.role) || typeof b.active !== 'boolean') throw new Fault('Role atau status tidak valid');
      if (!old) password(b.password);
      if (old?.role === 'Super Admin' && (b.role !== 'Super Admin' || !b.active) && (await db.prepare("SELECT COUNT(*) n FROM users WHERE role='Super Admin' AND active=1").get()).n <= 1) throw new Fault('Minimal satu Super Admin aktif harus tersedia');
      await transaction(async () => {
        await db.prepare('INSERT INTO users(email,hash,role,active) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role,active=excluded.active').run(e, old?.hash || hash(b.password), b.role, b.active ? 1 : 0);
        await db.prepare('DELETE FROM sessions WHERE email=?').run(e);
        await log(user.email, 'users', e, old ? 'Ubah pengguna' : 'Buat pengguna', old ? publicUser(old) : null, {
          email: e,
          role: b.role,
          active: b.active
        });
      });
      send(200, {
        ok: true
      });
      return true;
    }
    if (path === '/api/admin/reset-link' && req.method === 'POST') {
      requireSuperAdmin(user);
      const e = email(b.email);
      if (!(await db.prepare('SELECT email FROM users WHERE email=? AND active=1').get(e))) throw new Fault('Pengguna aktif tidak ditemukan', 404);
      const token = randomBytes(32).toString('hex');
      await transaction(async () => {
        await db.prepare('DELETE FROM resets WHERE email=?').run(e);
        await db.prepare('INSERT INTO resets VALUES(?,?,?)').run(digest(token), e, Date.now() + 1800000);
        await log(user.email, 'users', e, 'Buat tautan reset (30 menit)');
      });
      send(200, {
        path: '/carik#reset=' + token
      });
      return true;
    }
    if (path === '/api/admin/upload' && req.method === 'POST') {
      if (!can(user, 'media')) throw new Fault('Tidak memiliki izin unggah', 403);
      if ((await db.prepare("SELECT COUNT(*) n FROM entities WHERE type='media'").get()).n >= 2000) throw new Fault('Batas penyimpanan 2.000 gambar tercapai', 413);
      const mime = req.headers['content-type']?.split(';')[0];
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) throw new Fault('Pilih JPG, PNG, atau WebP', 415);
      const bytes = await body(req, process.env.VERCEL ? 4 * 1024 * 1024 : 8 * 1024 * 1024),
        img = sharp(bytes, {
          limitInputPixels: 25000000,
          failOn: 'warning'
        }),
        info = await img.metadata();
      if (!['jpeg', 'png', 'webp'].includes(info.format) || mime !== 'image/' + info.format || info.pages > 1) throw new Fault('Isi atau format gambar tidak sesuai', 415);
      const alt = decodeURIComponent(req.headers['x-alt'] || ''),
        credit = decodeURIComponent(req.headers['x-credit'] || ''),
        title = decodeURIComponent(req.headers['x-title'] || '');
      const d = await validate('media', 'new', {
          title,
          alt,
          credit
        }),
        id = randomBytes(16).toString('hex');
      const big = await img.clone().rotate().resize({
        width: 1920,
        height: 1920,
        fit: 'inside',
        withoutEnlargement: true
      }).webp({
        quality: 84
      }).toBuffer();
      const small = await img.clone().rotate().resize({
        width: 720,
        height: 720,
        fit: 'inside',
        withoutEnlargement: true
      }).webp({
        quality: 80
      }).toBuffer();
      if (!remoteDatabase) {
        writeFileSync(dir + '/media/' + id + '.webp', big, {flag: 'wx'});
        writeFileSync(dir + '/media/' + id + '-small.webp', small, {flag: 'wx'});
      }
      const data = {
        ...d,
        url: '/media/' + id + '.webp',
        thumb: '/media/' + id + '-small.webp',
        bytes: big.length + small.length
      };
      await transaction(async () => {
        if (remoteDatabase) {
          await db.prepare('INSERT INTO media_files(path,body) VALUES(?,?)').run(data.url, big);
          await db.prepare('INSERT INTO media_files(path,body) VALUES(?,?)').run(data.thumb, small);
        }
        await db.prepare('INSERT INTO entities VALUES(?,?,?,?,1,0,?)').run('media', id, JSON.stringify(data), JSON.stringify(data), new Date().toISOString());
        await log(user.email, 'media', id, 'Unggah media', null, {
          data
        });
      });
      send(201, unpack(await row('media', id)));
      return true;
    }
    throw new Fault('Endpoint tidak ditemukan', 404);
  } catch (e) {
    if (!(e instanceof Fault) && !(e instanceof SyntaxError)) console.error('CMS:', e.message);
    send(e.status || 400, {
      error: e instanceof SyntaxError ? 'Data permintaan tidak valid' : e.message
    });
  }
  return true;
}
