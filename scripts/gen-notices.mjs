// Throwaway: assemble THIRD-PARTY-NOTICES mechanically from on-disk licence files.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const NM = join(ROOT, 'node_modules');

// Runtime/build components actually present in dist (from sourcemap scan).
const PKGS = [
  'mediabunny',
  '@mediabunny/aac-encoder',
  'workbox-core',
  'workbox-precaching',
  'workbox-routing',
  'workbox-strategies',
];

const LICENSE_NAMES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'COPYING', 'license', 'license.md'];
const NOTICE_NAMES = ['NOTICE', 'NOTICE.md', 'NOTICE.txt'];

function findFile(dir, names) {
  if (!existsSync(dir)) return null;
  const entries = readdirSync(dir);
  for (const n of names) {
    const hit = entries.find((e) => e.toLowerCase() === n.toLowerCase());
    if (hit) return join(dir, hit);
  }
  return null;
}

function pkgMeta(pkg) {
  const p = join(NM, pkg, 'package.json');
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return {};
  }
}

const intro = `# Third-party notices

Wavewell is distributed under the GNU AGPL-3.0-or-later (see LICENSE). It bundles the
third-party components listed below, each of which remains under its own licence. The full
licence text of each component, as shipped in its published package, is reproduced verbatim.
`;

let out = intro;
for (const pkg of PKGS) {
  const dir = join(NM, pkg);
  const meta = pkgMeta(pkg);
  const version = meta.version ? ` ${meta.version}` : '';
  const license = meta.license ? ` — ${meta.license}` : '';
  const home = meta.homepage || (meta.repository && (meta.repository.url || meta.repository)) || '';
  out += `\n\n---\n\n## ${pkg}${version}${license}\n`;
  if (home) out += `\n${String(home).replace(/^git\+/, '').replace(/\.git$/, '')}\n`;
  const lf = findFile(dir, LICENSE_NAMES);
  if (lf) {
    out += `\n\`\`\`\n${readFileSync(lf, 'utf8').trim()}\n\`\`\`\n`;
  } else {
    out += `\n(No licence file shipped in the package. Declared licence: ${meta.license || 'unknown'}.)\n`;
  }
  const nf = findFile(dir, NOTICE_NAMES);
  if (nf) {
    out += `\n### NOTICE\n\n\`\`\`\n${readFileSync(nf, 'utf8').trim()}\n\`\`\`\n`;
  }
}

writeFileSync(join(ROOT, 'THIRD-PARTY-NOTICES.md'), out);
writeFileSync(join(ROOT, 'public', 'third-party-notices.txt'), out.replace(/```/g, ''));
console.log('wrote THIRD-PARTY-NOTICES.md and public/third-party-notices.txt');
for (const pkg of PKGS) {
  const lf = findFile(join(NM, pkg), LICENSE_NAMES);
  console.log(`  ${pkg}: ${lf ? 'licence found' : 'NO LICENCE FILE'}`);
}
