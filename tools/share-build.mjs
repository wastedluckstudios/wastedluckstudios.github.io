// Puts the newest GitHub release of a game behind a hidden address and a password on the studio's site.
//
//   node tools/share-build.mjs <game.json> <secret.json> [--force] [--dry <folder>]
//
// <game.json>    what testers see: { repo, name, theme, files: [{ asset, label, steps: [] }] }
// <secret.json>  { address, password }. NEVER in a public repository: this one is public.
//
// How it keeps a secret in a public repository:
// - The hidden address is not written anywhere. 404.html answers every unknown address, makes a fingerprint of it and looks
//   for gate/<fingerprint>.json. Nobody can read the address out of the fingerprint.
// - Everything, the name of the game included, is encrypted (AES-256-GCM) with a key made from address AND password.
// - The builds lie as encrypted pieces in a commit of their own under refs/builds/, not in a branch. So they are in nobody's
//   clone. The pieces are cut by content: what did not change since the last release is not uploaded again.
//
// It works with git objects only and a temporary index, so it never touches files in the folder it runs in.
// Needs node 20 or newer, git, and gh signed in to an account that can read the game and write to this site.
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ITER = 1_000_000; // also written into the gate file, the page reads it from there
const ID_ITER = 300_000; // the same number stands in 404.html
const SITE = 'https://wastedluckstudios.github.io';
const RAW = 'https://raw.githubusercontent.com/wastedluckstudios/wastedluckstudios.github.io';
const root = fileURLToPath(new URL('../', import.meta.url));

const args = process.argv.slice(2);
const force = args.includes('--force');
const dry = args.includes('--dry') ? path.resolve(args[args.indexOf('--dry') + 1]) : null;
const [gameFile, secretFile] = args;
if (!gameFile || !secretFile) throw new Error('Use: node tools/share-build.mjs <game.json> <secret.json> [--force]');
const game = JSON.parse(readFileSync(gameFile, 'utf8'));
const { address, password } = JSON.parse(readFileSync(secretFile, 'utf8'));
if (!/^[a-z0-9-]{8,}$/.test(address)) throw new Error('The address: at least 8 small letters, digits or hyphens.');
if (!password || password.length < 12) throw new Error('The password: at least 12 characters.');

const env = { ...process.env };
const git = (a, o = {}) =>
  execFileSync('git', a, { cwd: root, env: { ...env, ...o.env }, input: o.input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', o.quiet ? 'ignore' : 'inherit'] });
const line = (a, o) => git(a, o).toString().trim();
const gh = (...a) => execFileSync('gh', a, { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

const seal = (key, aad, plain, iv = randomBytes(12)) => {
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  return Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
};
const open = (key, aad, box) => {
  const d = createDecipheriv('aes-256-gcm', key, box.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(box.subarray(-16));
  return Buffer.concat([d.update(box.subarray(12, -16)), d.final()]);
};

/** Cuts where the content says so (2 to 16 MB), so a change early in a file does not move every cut behind it. */
const GEAR = Uint32Array.from({ length: 256 }, (_, i) => createHash('sha256').update('gear' + i).digest().readUInt32LE(0));
function pieces(b) {
  const out = [];
  for (let from = 0; from < b.length; ) {
    const end = Math.min(b.length, from + (16 << 20));
    let i = Math.min(end, from + (2 << 20));
    for (let h = 0; i < end; i++) {
      h = ((h << 1) + GEAR[b[i]]) >>> 0;
      if (h >>> 10 === 0) { i++; break; }
    }
    out.push(b.subarray(from, i));
    from = i;
  }
  return out;
}

const id = pbkdf2Sync(address, 'wasted-luck-gate', ID_ITER, 16, 'sha256').toString('hex');
const gatePath = `gate/${id}.json`;
const refs = `refs/builds/${id}/`;

git(['fetch', '-q', 'origin', 'main']);
let old = null;
try { old = JSON.parse(line(['show', `FETCH_HEAD:${gatePath}`], { quiet: true })); } catch { /* the first time */ }
const salt = old ? Buffer.from(old.salt, 'base64') : randomBytes(16);
const key = pbkdf2Sync(address + '\n' + password, salt, ITER, 32, 'sha256');
const sub = (use) => createHmac('sha256', key).update(use).digest();
const [pieceKey, nameKey, ivKey] = ['piece', 'name', 'iv'].map(sub);

const release = JSON.parse(gh('release', 'view', '-R', game.repo, '--json', 'tagName,name,publishedAt,body'));
const about = createHash('sha256').update(JSON.stringify([game, release])).digest('hex');
if (old && !force && !dry) {
  let live = null;
  try { live = JSON.parse(open(key, id, Buffer.from(old.data, 'base64'))); } catch { /* another password: make it new */ }
  if (live?.about === about) {
    console.log(`${release.tagName} is already on the page for testers.`);
    process.exit(0);
  }
}

const temp = mkdtempSync(path.join(tmpdir(), 'share-build-'));
try {
  console.log(`Fetching ${release.tagName} of ${game.name}...`);
  gh('release', 'download', release.tagName, '-R', game.repo, '-D', temp, ...game.files.flatMap((f) => ['-p', f.asset]));

  const blobs = new Map();
  const files = game.files.map((f) => {
    const whole = readFileSync(path.join(temp, f.asset));
    const parts = pieces(whole).map((plain) => {
      const name = createHmac('sha256', nameKey).update(plain).digest('hex').slice(0, 40);
      if (!blobs.has(name)) {
        // The iv follows from the content: the same piece becomes the same file again and need not be uploaded twice.
        const iv = createHmac('sha256', ivKey).update(plain).digest().subarray(0, 12);
        const box = seal(pieceKey, name, plain, iv);
        if (dry) {
          mkdirSync(path.join(dry, 'pieces'), { recursive: true });
          writeFileSync(path.join(dry, 'pieces', name), box);
        }
        blobs.set(name, dry ? null : line(['hash-object', '-w', '--stdin'], { input: box }));
      }
      return name;
    });
    return { name: f.asset, label: f.label, steps: f.steps ?? [], size: whole.length, parts };
  });

  let base = '/pieces/';
  let commit;
  if (!dry) {
    const tree = line(['mktree'], { input: [...blobs].map(([n, sha]) => `100644 blob ${sha}\t${n}\n`).join('') });
    const who = { GIT_AUTHOR_NAME: 'build', GIT_AUTHOR_EMAIL: 'build@users.noreply.github.com', GIT_COMMITTER_NAME: 'build', GIT_COMMITTER_EMAIL: 'build@users.noreply.github.com' };
    commit = line(['commit-tree', tree, '-m', 'build'], { env: who });
    base = `${RAW}/${commit}/`;
  }
  const before = dry ? [] : line(['ls-remote', 'origin', `${refs}*`]).split('\n').filter(Boolean).map((l) => l.split('\t')[1]).sort();
  const page = { about, name: game.name, theme: game.theme, tag: release.tagName, title: release.name, date: release.publishedAt, notes: release.body, base, files };
  const gate = JSON.stringify({ v: 1, salt: salt.toString('base64'), iter: ITER, data: seal(key, id, Buffer.from(JSON.stringify(page))).toString('base64') }) + '\n';

  if (dry) {
    mkdirSync(path.join(dry, 'gate'), { recursive: true });
    writeFileSync(path.join(dry, gatePath), gate);
    console.log(`Written to ${dry}, nothing published.`);
  } else {
    // What the last build already has up there need not be sent again: git must know its list of files for that.
    if (before.length) git(['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', before.at(-1)], { quiet: true });
    const ref = refs + String(Date.now());
    console.log('Uploading the encrypted build...');
    git(['push', '-q', 'origin', `${commit}:${ref}`]);

    const blob = line(['hash-object', '-w', '--stdin'], { input: gate });
    for (let go = 1; ; go++) {
      git(['fetch', '-q', 'origin', 'main']);
      const head = line(['rev-parse', 'FETCH_HEAD']);
      const index = { GIT_INDEX_FILE: path.join(temp, 'index') };
      git(['read-tree', head], { env: index });
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},${gatePath}`], { env: index });
      const next = line(['commit-tree', line(['write-tree'], { env: index }), '-p', head, '-m', 'Testers: new build'], {});
      try { git(['push', '-q', 'origin', `${next}:refs/heads/main`]); break; } catch (e) { if (go === 5) throw e; }
    }
    // The build before this one stays, for whoever is downloading it right now. Older ones go.
    const tooOld = before.slice(0, -1);
    if (tooOld.length) git(['push', '-q', 'origin', ...tooOld.map((r) => ':' + r)]);
    console.log(`${release.tagName} is out for testers in about a minute: ${SITE}/${address}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
