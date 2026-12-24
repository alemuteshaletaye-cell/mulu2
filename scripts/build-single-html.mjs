import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const distHtmlPath = path.join(distDir, 'index.html');
const outHtmlPath = path.join(rootDir, 'bole-fgbc-github.html');

if (!fs.existsSync(distHtmlPath)) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function toDataUri(relPath) {
  const cleanRel = relPath.replace(/^\.?\//, '');
  const fullPath = path.join(distDir, cleanRel);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME[ext];
  if (!mime) return null;
  const b64 = fs.readFileSync(fullPath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

let html = fs.readFileSync(distHtmlPath, 'utf8');

// Inline local icons
html = html.replace(/href="(\.\/(?:icon\.svg|apple-touch-icon\.png))"/gi, (match, href) => {
  const uri = toDataUri(href);
  return uri ? `href="${uri}"` : match;
});

// Strip external PWA manifest & registerSW script tags (single-file HTML cannot load sibling SW files)
html = html.replace(/<link\s+[^>]*rel="manifest"[^>]*>\s*/gi, '');
html = html.replace(
  /<script\s+[^>]*id="vite-plugin-pwa:register-sw"[^>]*><\/script>\s*/gi,
  ''
);

// Inline stylesheet link tags from dist/assets
html = html.replace(
  /<link\s+[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/gi,
  (match, href) => {
    if (/^https?:\/\//i.test(href)) return match;
    const cleanRel = href.replace(/^\.?\//, '');
    const assetPath = path.join(distDir, cleanRel);
    if (!fs.existsSync(assetPath)) return match;
    const css = fs.readFileSync(assetPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>\n${css}\n</style>`;
  }
);

// Inline module script tags from dist/assets, inline bundled image references inside JS,
// and place the script at the end of <body> so the loading screen and error handler run first.
const inlinedModuleScripts = [];
html = html.replace(
  /<script\s+[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/gi,
  (match, src) => {
    if (/^https?:\/\//i.test(src)) return match;
    const cleanRel = src.replace(/^\.?\//, '');
    const assetPath = path.join(distDir, cleanRel);
    if (!fs.existsSync(assetPath)) return match;
    let js = fs.readFileSync(assetPath, 'utf8').replace(/<\/script/gi, '<\\/script');

    // 1. Inline Vite 8 `new URL(`file.jpg`,import.meta.url).href` asset expressions
    let inlinedUrls = 0;
    js = js.replace(
      /new URL\(([`'"])([^`'"]+\.(?:jpg|jpeg|png|webp|svg))\1\s*,\s*import\.meta\.url\)\.href/g,
      (m, _q, file) => {
        const cleanFile = file.replace(/^\.?\//, '').replace(/^assets\//, '');
        const uri = toDataUri(`assets/${cleanFile}`) || toDataUri(cleanFile);
        if (uri) {
          inlinedUrls += 1;
          return JSON.stringify(uri);
        }
        return m;
      }
    );

    // 2. Inline any remaining `./assets/*.{jpg,png,webp,svg}` string paths
    let inlinedPaths = 0;
    js = js.replace(/\.\/assets\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|svg))/g, (m, file) => {
      const uri = toDataUri(`assets/${file}`);
      if (uri) {
        inlinedPaths += 1;
        return uri;
      }
      return m;
    });

    console.log(
      `Inlined JS assets: ${inlinedUrls} import.meta.url expression(s), ${inlinedPaths} ./assets/ path(s)`
    );
    inlinedModuleScripts.push(`<script type="module">\n${js}\n</script>`);
    return '';
  }
);

if (inlinedModuleScripts.length > 0) {
  const block = `${inlinedModuleScripts.join('\n')}\n</body>`;
  html = html.replace(/<\/body>/i, () => block);
}

fs.writeFileSync(outHtmlPath, html, 'utf8');
const sizeKb = Math.round(fs.statSync(outHtmlPath).size / 1024);
console.log(`Generated self-contained HTML: ${outHtmlPath} (${sizeKb} KB)`);
