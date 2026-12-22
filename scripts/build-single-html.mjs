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

// Inline module script tags from dist/assets and inline bundled image references inside JS
html = html.replace(
  /<script\s+[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/gi,
  (match, src) => {
    if (/^https?:\/\//i.test(src)) return match;
    const cleanRel = src.replace(/^\.?\//, '');
    const assetPath = path.join(distDir, cleanRel);
    if (!fs.existsSync(assetPath)) return match;
    let js = fs.readFileSync(assetPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    // Inline Vite-emitted ./assets/*.{jpg,png,webp,svg} so single-HTML works standalone offline
    js = js.replace(/\.\/assets\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|svg))/g, (m, file) => {
      const uri = toDataUri(`assets/${file}`);
      return uri || m;
    });
    return `<script type="module">\n${js}\n</script>`;
  }
);

fs.writeFileSync(outHtmlPath, html, 'utf8');
const sizeKb = Math.round(fs.statSync(outHtmlPath).size / 1024);
console.log(`Generated self-contained HTML: ${outHtmlPath} (${sizeKb} KB)`);
