import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

/**
 * Produces the artifact that gets uploaded to Cloudflare Pages:
 * one zip with the built files at its root.
 *
 * It deliberately does NOT package the source code. Earlier versions wrote
 * alnibras-source-code.zip into public/, which meant the whole codebase was
 * published with the site and downloadable by any visitor.
 */

const cwd = process.cwd();
const distDir = path.resolve(cwd, 'dist');
const outputPath = path.resolve(cwd, 'nibras-frontend.zip');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run vite build first.');
  process.exit(1);
}

const compiledIndexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// SPA fallbacks for Cloudflare Pages.
fs.writeFileSync(path.join(distDir, '404.html'), compiledIndexHtml);
fs.writeFileSync(path.join(distDir, '200.html'), compiledIndexHtml);
fs.writeFileSync(path.join(distDir, '_redirects'), '/*    /index.html   200\n');

// Physical entry points, so a refresh on /login or /admin never 404s.
const staticRoutes = ['admin', 'login', 'register', 'account', 'onboarding', 'subscription'];
for (const route of staticRoutes) {
  const routeDir = path.join(distDir, route);
  fs.mkdirSync(routeDir, { recursive: true });
  fs.writeFileSync(path.join(routeDir, 'index.html'), compiledIndexHtml);
  fs.writeFileSync(path.join(distDir, `${route}.html`), compiledIndexHtml);
}
console.log(`✓ Static entry points: ${staticRoutes.join(', ')}`);

function addDirectory(dirPath, zipFolder) {
  for (const item of fs.readdirSync(dirPath)) {
    if (item.startsWith('.')) continue;
    if (item.endsWith('.zip')) continue;
    const fullPath = path.join(dirPath, item);
    if (fs.statSync(fullPath).isDirectory()) {
      addDirectory(fullPath, zipFolder.folder(item));
    } else {
      zipFolder.file(item, fs.readFileSync(fullPath));
    }
  }
}

const zip = new JSZip();
addDirectory(distDir, zip);

const buffer = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
});
fs.writeFileSync(outputPath, buffer);
console.log(`✓ Pages upload ready: ${path.basename(outputPath)} (${Math.round(buffer.length / 1024)} KB)`);
