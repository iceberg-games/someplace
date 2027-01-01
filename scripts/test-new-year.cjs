
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const ts = require('typescript');

function loader(mocks = {}) {
 const cache = {};
 function load(file) {
  if (cache[file]) return cache[file];
  const out = {};
  cache[file] = out;
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file + '.ts'), 'utf8'), {
   compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  new Function('exports', 'require', code)(out, (name) => {
   if (Object.hasOwn(mocks, name)) return mocks[name];
   if (name.startsWith('@/')) return load('src/' + name.slice(2));
   if (name.startsWith('.')) return load(path.posix.join(path.posix.dirname(file), name));
   return require(name);
  });
  return out;
 }
 return load;
}

test('New Year events are yearly and close after exactly one week', () => {
 const c = loader()('src/lib/new-year');
 const e = c.NEW_YEAR_EVENTS['2027'];
 assert.equal(e.items.length, 12);
 assert.equal(new Set(e.items.map(i => i.id)).size, 12);
 for (const i of e.items) assert(i.label.includes('2027'));
 assert.equal(c.isNewYearActive(e, Date.parse('2027-01-01T03:59:59.999Z')), false);
 assert.equal(c.isNewYearActive(e, Date.parse('2027-01-01T04:00:00Z')), true);
 assert.equal(c.isNewYearActive(e, Date.parse('2027-01-08T03:59:59.999Z')), true);
 assert.equal(c.isNewYearActive(e, Date.parse('2027-01-08T04:00:00Z')), false);
 const next = c.createNewYearEvent(2028);
 assert.equal(next.items.find(i => i.art === 'frame').label, '2027 → 2028');
 assert(!e.items.some(i => next.items.some(n => n.id === i.id)));
});

test('New Year API stores claims, equips only owned items, and keeps them after expiration', async () => {
 const { PGlite } = require('@electric-sql/pglite');
 const db = new PGlite();
 const RealDate = Date;
 let now = RealDate.parse('2027-01-02T12:00:00-04:00');
 global.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(now); }
  static now() { return now; }
 };
 try {
  await db.exec("create table users(id uuid primary key, username text, is_owner boolean default false, is_banned boolean default false);");
  await db.exec(fs.readFileSync(path.join(root, 'migrations/012_new_year.sql'), 'utf8'));
 await db.exec(fs.readFileSync(path.join(root, 'migrations/009_personalization.sql'), 'utf8').split(';')[0] + ';');
 await db.exec(fs.readFileSync(path.join(root, 'migrations/013_new_year_banners_icons.sql'), 'utf8'));
  const owner = { id: '00000000-0000-4000-8000-000000000001', username: 'spof' };
  const a = { id: '00000000-0000-4000-8000-000000000002', username: 'alice' };
  const b = { id: '00000000-0000-4000-8000-000000000003', username: 'bob' };
  await db.query('insert into users(id,username,is_owner) values ($1,$2,true),($3,$4,false),($5,$6,false)', [owner.id, owner.username, a.id, a.username, b.id, b.username]);
  let user = a;
  const sql = async (q, p = []) => {
   if (q.includes('clock_timestamp()')) {
    q = q.replaceAll('clock_timestamp()', "'" + new RealDate(now).toISOString() + "'::timestamptz");
   }
   return (await db.query(q, p)).rows;
  };
  const load = loader({
   '@/lib/db': { sql },
   '@/lib/auth': { currentUser: async () => user },
   '@/lib/http': {
    json: (data, status = 200) => { const r = Response.json(data, { status }); r.cookies = { set() {} }; return r; },
    bad: (error, status = 400) => Response.json({ error }, { status }),
    assertSameOrigin: () => null,
   },
  });
  const route = load('src/app/api/new-year/route');
  const post = async body => {
   const r = await route.POST(new Request('http://localhost/api/new-year', { method: 'POST', body: JSON.stringify(body) }));
   return { status: r.status, data: await r.json() };
  };
  user = null;
  assert.equal((await post({ action: 'claim-all', year: 2027 })).status, 401);
  const server = load('src/lib/new-year-server');
  user = owner;
  let d = await (await route.GET()).json();
  assert.equal(d.owned.length, 12);
  assert.equal(d.equipped.avatar, 'ny-2027-crown');
  assert.equal((await post({ action: 'unequip', slot: 'avatar' })).status, 200);
  const restarted = loader({ '@/lib/db': { sql } })('src/lib/new-year-server');
  await restarted.ensureNewYearGrants();
  assert.equal((await server.equippedNewYear(['spof'])).spof.avatar, undefined);

  await db.exec(fs.readFileSync(path.join(root, 'migrations/013_new_year_banners_icons.sql'), 'utf8'));
  user = a;
  assert.equal((await post({ action: 'equip', itemId: 'ny-2027-hat' })).status, 403);
  assert.equal((await post({ action: 'claim', itemId: 'unknown' })).status, 400);
  const claim = await post({ action: 'claim', itemId: 'ny-2027-hat' });
  assert.equal(claim.status, 200);
  assert.deepEqual(claim.data.owned, ['ny-2027-hat']);
  assert.equal(claim.data.equipped.avatar, 'ny-2027-hat');
  assert.equal((await post({ action: 'claim-all', year: 2027 })).data.owned.length, 12);

  for (const id of ['ny-2027-banner-fireworks','ny-2027-banner-city','ny-2027-icon-fireworks','ny-2027-icon-gold']) {
    user = b;
    assert.equal((await post({action:'equip',itemId:id})).status,403);
    user = a;
    const equipped = await post({action:'equip',itemId:id});
    assert.equal(equipped.status,200);
    assert.equal(equipped.data.equipped[id.includes('banner')?'banner':'icon'],id);
  }
  now = RealDate.parse('2027-01-08T00:00:00-04:00');
  user = b;
  assert.equal((await post({ action: 'claim-all', year: 2027 })).status, 403);
  user = a;
  assert.equal((await post({ action: 'claim', itemId: 'ny-2027-hat' })).status, 403);
  const equip = await post({ action: 'equip', itemId: 'ny-2027-sparkler' });
  assert.equal(equip.status, 200);
  assert.equal(equip.data.owned.length, 12);
  await db.query('delete from users where id=$1', [a.id]);
  assert.equal((await db.query('select * from new_year_inventory where user_id=$1', [a.id])).rows.length, 0);
 } finally {
  global.Date = RealDate;
  await db.close();
 }
});
