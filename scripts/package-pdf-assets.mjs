// Generated font assets may not exist when Next evaluates tracing include globs.
// Complete both PDF function traces after the build, before Vercel packages them.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function walkFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }

  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

const root = process.cwd();
const staticDir = path.join(root, '.next/static');
assert(existsSync(staticDir), `Missing Next.js static output directory: ${staticDir}`);

const allStaticFiles = walkFiles(staticDir);
const cssFiles = allStaticFiles.filter((file) => file.endsWith('.css'));
assert(cssFiles.length > 0, `No generated CSS files found under ${staticDir}`);

const woff2ByName = new Map();
for (const file of allStaticFiles) {
  if (file.endsWith('.woff2')) {
    woff2ByName.set(path.basename(file), file);
  }
}

const assets = new Set(cssFiles);
const fontFacePattern = /@font-face\s*\{[^}]*\}/g;
const targetFamilyPattern = /font-family:\s*['"]?(?:Geist|Hind Siliguri)['"]?\s*[;}]/;
const fontUrlPattern = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^'")\s]+))\s*\)/g;
const inlineFontPattern = /^data:(?:font\/woff2|application\/font-woff2)(?:;[^,]*)?;base64,/i;

let fontFaces = 0;

for (const file of cssFiles) {
  const css = readFileSync(file, 'utf8');
  for (const rule of css.match(fontFacePattern) || []) {
    if (!targetFamilyPattern.test(rule) || !rule.includes('url(')) {
      continue;
    }

    const fontUrls = [...rule.matchAll(fontUrlPattern)].map(
      (match) => match[1] ?? match[2] ?? match[3],
    );
    const fontUrl = fontUrls.find(
      (url) => inlineFontPattern.test(url) || /\.woff2(?:[?#]|$)/i.test(url),
    );
    assert(fontUrl, 'PDF font URL format changed; update renderer and packaging together');

    if (!inlineFontPattern.test(fontUrl)) {
      const fileName = path.basename(fontUrl.replace(/[?#].*$/, ''));
      assert(/^[a-zA-Z0-9_.-]+\.woff2$/i.test(fileName), 'PDF font URL format changed');
      const font = woff2ByName.get(fileName);
      assert(font && existsSync(font), `PDF font file missing in .next/static: ${fileName}`);
      assets.add(font);
    }
    fontFaces++;
  }
}

assert(fontFaces > 0, 'English/Bengali PDF fonts missing from generated CSS');

for (const route of ['archive/[resource]/[version]', 'workflows/[...path]']) {
  const traceFile = path.join(root, '.next/server/app/api/admin', route, 'route.js.nft.json');
  assert(existsSync(traceFile), `Missing route trace file: ${traceFile}`);
  const trace = JSON.parse(readFileSync(traceFile, 'utf8'));
  const traceDir = path.dirname(traceFile);
  const tracedAssets = [...assets].map((file) =>
    path.relative(traceDir, file).replaceAll('\\', '/'),
  );
  trace.files = [...new Set([...(trace.files ?? []), ...tracedAssets])];
  writeFileSync(traceFile, JSON.stringify(trace));
}

console.log(
  `PDF packaging verified: ${fontFaces} font faces, ${assets.size} assets in both function traces.`,
);
