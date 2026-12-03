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

let html = fs.readFileSync(distHtmlPath, 'utf8');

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

// Inline module script tags from dist/assets
html = html.replace(
  /<script\s+[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/gi,
  (match, src) => {
    if (/^https?:\/\//i.test(src)) return match;
    const cleanRel = src.replace(/^\.?\//, '');
    const assetPath = path.join(distDir, cleanRel);
    if (!fs.existsSync(assetPath)) return match;
    const js = fs.readFileSync(assetPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    return `<script type="module">\n${js}\n</script>`;
  }
);

fs.writeFileSync(outHtmlPath, html, 'utf8');
const sizeKb = Math.round(fs.statSync(outHtmlPath).size / 1024);
console.log(`Generated standalone HTML: ${outHtmlPath} (${sizeKb} KB)`);
