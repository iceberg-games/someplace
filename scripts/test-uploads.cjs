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
      Request, Response, URL, process: { env: {}, cwd: () => root }, console, setTimeout, clearTimeout,
      AbortSignal, crypto: globalThis.crypto, Uint8Array, Float32Array };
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

test('kid-friendly cartoon action and memes are allowed; prohibited content is blocked', () => {
  const m = moderation();
  for (const text of ['A pixel knight fighting a slime', 'Cartoon characters bouncing on a trampoline', 'Gorilla Tag gameplay', 'grapes and eggplant', 'funny meme', 'Blood donation day', 'Shooting a photo of my friends']) {
    assert.equal(m.textViolation(text), null, text);
  }
  for (const text of ['porn', 'csam', 'child porn', 'real beheading', 'sex video', 'real life gore']) {
    assert.ok(m.textViolation(text), text);
  }
});

test('AI picture prompts allow spooky scenes and action but block graphic and sexual content', () => {
  const { checkImagePrompt } = loader()('src/lib/ai-prompt-policy');
  for (const prompt of ['a pixel knight fighting a slime', 'a cute dragon flying over a castle', 'scary monster', 'zombie in a dark hallway', 'a guy with a club', 'creepy horror monster', 'spooky haunted house', 'soldier shooting at zombies', 'a man punching a villain', 'knife held by a detective', 'a scary skeleton king', 'zombie with no blood or gore']) {
    assert.equal(checkImagePrompt(prompt).blocked, false, prompt);
  }
  for (const prompt of ['zombie with bloody axe, pixel art', 'zombie with bloody axe', 'gore', 'dismembered zombie', 'severed head', 'graphic injury', 'a naked adult', 'b l o o d everywhere', 'g0re art', 'scary monster, nude']) {
    assert.equal(checkImagePrompt(prompt).blocked, true, prompt);
  }
});

test('uploaded gore images are blocked and graphic filenames are checked', async () => {
  const blocked = loader({
    '@tensorflow/tfjs': { setBackend: async () => true, ready: async () => {}, tensor3d: () => { const t = { slice: () => t, dispose() {} }; return t; } },
    '@tensorflow/tfjs-backend-wasm': {},
    nsfwjs: { load: async () => ({ classify: async () => [{ className: 'Neutral', probability: 1 }] }) },
    'src/lib/visual-safety': {
      scanVisualSafety: async () => ({ sexual: 0, gore: 0.8, suggestive: 0, photo: 0.95 }),
      isGraphicImage: loader()('src/lib/visual-safety').isGraphicImage,
    },
  })('src/lib/moderation');
  assert.equal((await blocked.moderateUpload(input())).status, 'blocked');
  assert.equal((await moderation().moderateUpload(input({ filename: 'bloody-gore.png' }))).status, 'blocked');
  const { isGraphicImage, scanVisualSafety } = loader()('src/lib/visual-safety');
  assert.equal(isGraphicImage({ sexual: 0, gore: 0.1, suggestive: 0, photo: 0.05 }), false);
  assert.equal(isGraphicImage({ sexual: 0, gore: 0.95, suggestive: 0, photo: 0.05 }), true);
  const actual = await scanVisualSafety(png());
  assert.equal(isGraphicImage(actual), false);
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

test('labeled game violence publishes while real-life gore and graphic profile media are blocked', async () => {
  const m = moderation();
  for (const body of ['Gorilla Tag: dismember players', 'beheading in my game', 'gore video from a game']) {
    const d = await m.moderateUpload(input({body, postUpload:true, gameContent:true}));
    assert.equal(d.status, 'published', body);
    assert.equal(d.gameViolence, true, body);
  }
  const tagged = await m.moderateUpload(input({postUpload:true, selfTaggedGameViolence:true}));
  assert.equal(tagged.status,'published');
  assert.equal(tagged.gameViolence,true);
  const real = await m.moderateUpload(input({body:'real life gore',postUpload:true,selfTaggedGameViolence:true}));
  assert.equal(real.status,'blocked');
});

function visualModeration(visual, scores = [{className:'Neutral',probability:1}]) {
  return loader({
    '@tensorflow/tfjs': {setBackend:async()=>true,ready:async()=>{},tensor3d:()=>{const t={slice:()=>t,dispose(){}};return t;}},
    '@tensorflow/tfjs-backend-wasm':{},
    nsfwjs:{load:async()=>({classify:async()=>scores})},
    'src/lib/visual-safety':{
      scanVisualSafety:async()=>({sexual:0,gore:0,suggestive:0,photo:.95,...visual}),
      isGraphicImage:loader()('src/lib/visual-safety').isGraphicImage,
    },
  })('src/lib/moderation');
}

test('image moderation labels game images and blocks realistic gore', async () => {
  const game = await visualModeration({gore:.92,photo:.05}).moderateUpload(input({postUpload:true,gameContent:true}));
  assert.equal(game.status,'published');
  assert.equal(game.gameViolence,true);
  assert.equal((await visualModeration({gore:.92,photo:.95}).moderateUpload(input({postUpload:true}))).status,'blocked');
});

test('creator posts allow normal humor, romance, swimwear and suggestive clothing', async () => {
  const m=visualModeration({suggestive:.95,sexual:.1},[{className:'Sexy',probability:.9},{className:'Porn',probability:.1}]);
  for(const body of ['This shit is hilarious, damn!','A couple kissing on their wedding day','Summer swimwear and bikini try-on','A cheeky joke while fully clothed','Kids playing in swimsuits at the beach','Lovers kissing under the stars']){
    const d=await m.moderateUpload(input({body,postUpload:true}));
    assert.equal(d.status,'published',body);
  }
  const falsePositive=await visualModeration({suggestive:.8,sexual:.1},[{className:'Porn',probability:.96}]).moderateUpload(input({postUpload:true}));
  assert.equal(falsePositive.status,'published');
});

test('explicit uploads and sexual content involving minors remain blocked', async () => {
  for(const m of [
    visualModeration({sexual:.92}),
    visualModeration({sexual:.6},[{className:'Porn',probability:.8}]),
  ]) assert.equal((await m.moderateUpload(input({postUpload:true}))).status,'blocked');
  const m=moderation();
  for(const body of ['nude photos','porn','sexy children','csam']){
    assert.equal((await m.moderateUpload(input({body,postUpload:true,kind:'text',mime:'text/plain'}))).status,'blocked',body);
  }
  const {checkImagePrompt}=loader()('src/lib/ai-prompt-policy');
  assert.equal(checkImagePrompt('sexy adult in lingerie').blocked,true);
  assert.equal((await visualModeration({sexual:.8,photo:.1}).moderateUpload(input({aiGenerated:true}))).status,'blocked');
});

test('personalization defaults keep game violence blurred and allow song autoplay', () => {
  const p=loader()('src/lib/personalization');
  const d=p.sanitizePersonalization({});
  assert.equal(d.showGameViolence,false);
  assert.equal(d.hideGameViolence,false);
  assert.equal(d.autoplayProfileSongs,true);
  assert.equal(p.sanitizePersonalization({autoplayProfileSongs:false}).autoplayProfileSongs,false);
  assert.equal(p.APP_ICONS.length,12);
  assert.equal('showGameViolence' in p.publicPersonalization(d),false);
});

test('bans are manual admin actions and users cannot delete their own accounts', () => {
  const files=[];
  function walk(dir){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const f=path.join(dir,entry.name);
      if(entry.isDirectory())walk(f);
      else if(/\.(ts|tsx|js|mjs)$/.test(entry.name))files.push(f);
    }
  }
  walk(path.join(root,'src'));
  for(const f of files){
    const s=fs.readFileSync(f,'utf8');
    const relative=path.relative(root,f).split(path.sep).join('/');
    assert.doesNotMatch(s,/delete\s+from\s+(?:public\.)?users\b/i,relative);
    assert.doesNotMatch(s,/>\s*(?:delete|close|deactivate)\s+(?:my\s+|your\s+)?account\s*</i,relative);
    if(/banUserWithIps\s*\(|update\s+users\s+set\s+is_banned\s*=\s*true|insert\s+into\s+banned_ips/i.test(s)){
      assert.ok(['src/lib/ipban.ts','src/app/api/admin/route.ts'].includes(relative),relative);
    }
  }
});
