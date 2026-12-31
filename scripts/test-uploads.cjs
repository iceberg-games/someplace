const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function loader(overrides = {}) {
  const cache = new Map();
  function loadFile(file) {
    const absolute = path.resolve(root, file);
    const filename = fs.existsSync(absolute + '.ts') ? absolute + '.ts' : absolute;
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = { exports: {} };
    cache.set(filename, mod);
    const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const localRequire = (name) => {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name.startsWith('@/')) {
        const target = 'src/' + name.slice(2);
        if (Object.hasOwn(overrides, target)) return overrides[target];
        return loadFile(target);
      }
      if (name.startsWith('.')) {
        const target = path.resolve(path.dirname(filename), name);
        const relative = path.relative(root, target);
        if (Object.hasOwn(overrides, relative)) return overrides[relative];
        return loadFile(relative);
      }
      return require(name);
    };
    const context = { module: mod, exports: mod.exports, require: localRequire, Buffer, File, Blob, FormData,
      Request, Response, URL, process: { env: {} }, console, setTimeout, clearTimeout,
      AbortSignal, crypto: globalThis.crypto, Uint8Array };
    vm.runInNewContext(source, context, { filename });
    return mod.exports;
  }
  return loadFile;
}

function png() {
  return fs.readFileSync(path.join(root, 'public/favicon-32.png'));
}
function gif() {
  return fs.readFileSync(path.join(root, 'public/sample-gifs/wave.gif'));
}

function moderation(scores = [{ className: 'Neutral', probability: 1 }], failure = '') {
  const tensor = { slice() { return this; }, dispose() {} };
  const tf = {
    setBackend: async () => true, ready: async () => {},
    tensor3d: () => tensor,
  };
  const load = loader({
    '@tensorflow/tfjs': tf,
    '@tensorflow/tfjs-backend-wasm': {},
    nsfwjs: { load: async () => {
      if (failure === 'error') throw new Error('model unavailable');
      if (failure === 'timeout') return new Promise(() => {});
      return { classify: async () => scores };
    } },
    'src/lib/http': { rateLimit: () => true },
  });
  return load('src/lib/moderation');
}
function input(extra = {}) {
  return { body: '', filename: 'test.png', mime: 'image/png', kind: 'image', bytes: png(), declaredOriginal: false, declaredRights: false, ...extra };
}

test('game violence and memes are allowed; prohibited content is blocked', () => {
  const m = moderation();
  for (const text of ['Gorilla Tag: dismember players', 'beheading in my game', 'gore video from a game', 'grapes and eggplant', 'funny meme']) {
    assert.equal(m.textViolation(text), null, text);
  }
  for (const text of ['porn', 'csam', 'child porn', 'real beheading', 'sex video']) {
    assert.ok(m.textViolation(text), text);
  }
});

test('GIF, PNG and uncertain images publish', async () => {
  const m = moderation([{ className: 'Porn', probability: 0.78 }, { className: 'Neutral', probability: 0.22 }]);
  const d = await m.moderateUpload(input({ filename: 'test.gif', mime: 'image/gif', bytes: gif() }));
  assert.equal(d.status, 'published');
  assert.equal(d.queue, true);
  const normal = await moderation().moderateUpload(input());
  assert.equal(normal.status, 'published');
  assert.equal(normal.queue, false);
});

test('copyright only flags and confirmed explicit content blocks', async () => {
  const d = await moderation().moderateUpload(input({ body: 'Pikachu pokemon', filename: 'pikachu-pokemon.png' }));
  assert.equal(d.status, 'published');
  assert.equal(d.queue, true);
  const explicit = await moderation([{ className: 'Porn', probability: 0.98 }]).moderateUpload(input());
  assert.equal(explicit.status, 'blocked');
});

test('moderation errors, unreadable scans and timeouts fail open', async () => {
  for (const [m, data, timeout] of [
    [moderation(undefined, 'error'), input(), 5000],
    [moderation(), input({ bytes: Buffer.from('not an image but long enough') }), 5000],
    [moderation(undefined, 'timeout'), input(), 1000],
  ]) {
    const d = await m.safeModerateUpload(data, timeout);
    assert.equal(d.status, 'published');
    assert.equal(d.queue, true);
  }
});

function route(moderationFailure = false) {
  const queries = [];
  const sql = async (text, params = []) => { queries.push({ text, params }); return []; };
  const load = loader({
    'src/lib/auth': { currentUser: async () => ({ id: 'user' }) },
    'src/lib/db': { sql },
    'src/lib/http': {
      assertSameOrigin: () => null, rateLimit: () => true, clientKey: () => 'key',
      bad: (error, status = 400) => Response.json({ error }, { status }),
      json: (data, status = 200) => Response.json(data, { status }),
    },
    'src/lib/store': {
      uploadRoom: async () => null,
      listPosts: async () => {
        const update = [...queries].reverse().find(q => q.text.startsWith('update posts'));
        return [{ id: update?.params[0], status: update?.params[1], blockMessage: update?.params[2] }];
      },
    },
    'src/lib/moderation': {
      safeModerateUpload: moderationFailure
        ? (data) => moderation(undefined, 'error').safeModerateUpload(data)
        : async (data) => ({ status: data.body === 'porn' ? 'blocked' : 'published', message: data.body === 'porn' ? 'Something went wrong' : null,
            reason: data.body.includes('Pikachu') ? 'copyright' : 'ok', checkOne: '', checkTwo: '', queue: data.body.includes('Pikachu') }),
    },
  });
  return { post: load('src/app/api/posts/route').POST, queries };
}

function request(form) {
  return new Request('http://localhost/api/posts', { method: 'POST', body: form });
}

test('GIF picker posts ignore the empty browser file input', async () => {
  const r = route();
  const boundary = '----testboundary';
  const url = 'https://static.klipy.com/example.gif';
  const body =
    '--' + boundary + '\r\nContent-Disposition: form-data; name="gifUrl"\r\n\r\n' + url + '\r\n' +
    '--' + boundary + '\r\nContent-Disposition: form-data; name="gifSource"\r\n\r\nklipy\r\n' +
    '--' + boundary + '\r\nContent-Disposition: form-data; name="files"; filename=""\r\nContent-Type: application/octet-stream\r\n\r\n\r\n' +
    '--' + boundary + '--\r\n';
  const response = await r.post(new Request('http://localhost/api/posts', {
    method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=' + boundary }, body,
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).post.status, 'published');
});

test('file uploads detect actual formats and return useful validation errors', async () => {
  const r = route();
  const good = new FormData();
  good.append('files', new File([gif()], 'animation', { type: 'image/gif' }));
  good.set('body', 'Pikachu pokemon');
  const response = await r.post(request(good));
  assert.equal((await response.json()).post.status, 'published');
  const media = r.queries.find(q => q.text.startsWith('insert into media'));
  assert.equal(media.params[3], 'image/gif');
  assert.equal(media.params[4], 'animation.gif');
  assert.ok(r.queries.some(q => q.text.includes('insert into moderation_items') && q.params.includes('flagged')));

  const wrong = new FormData();
  wrong.append('files', new File(['hello world, this is text'], 'notes.txt', { type: 'text/plain' }));
  const badType = await route().post(request(wrong));
  assert.equal(badType.status, 400);
  assert.match((await badType.json()).error, /not supported/);

  const big = new FormData();
  big.append('files', new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }));
  const tooBig = await route().post(request(big));
  assert.equal(tooBig.status, 413);
  assert.match((await tooBig.json()).error, /File too big \(max 8 MB/);

  const blocked = new FormData();
  blocked.set('body', 'porn');
  const rejection = await route().post(request(blocked));
  assert.equal((await rejection.json()).post.status, 'blocked');
});

test('theme encode/decode round-trip and category/tag/streak helpers', () => {
  const load = loader();
  const theme = load('src/lib/theme');
  const cats = load('src/lib/categories');
  const streaks = load('src/lib/streaks');

  const code = theme.encodeThemeCode(theme.CURATED_STYLES[5], { avatarFrame: 'rainbow', nameEffect: 'neon', glowIntensity: 18 });
  assert.ok(code.startsWith('SP1:'));
  const decoded = theme.decodeThemeCode(code);
  assert.ok(decoded);
  assert.equal(decoded.theme.name, 'Cyber Arcade');
  assert.equal(decoded.customization.avatarFrame, 'rainbow');
  assert.equal(decoded.customization.nameEffect, 'neon');
  assert.equal(decoded.customization.glowIntensity, 18);

  assert.equal(cats.sanitizeCategory('gaming'), 'Gaming');
  assert.equal(cats.sanitizeCategory('unknown'), 'Other');
  assert.deepEqual([...cats.parseTags('#Gaming, memes #3d')], ['gaming', 'memes', '3d']);
  assert.equal(cats.formatDuration(65), '1:05');

  const badges = streaks.computeEarnedBadges({ visitStreak: 4, uploadStreak: 2, postCount: 5, subscriberCount: 10, totalViews: 100 });
  assert.ok(badges.length >= 5);
});
