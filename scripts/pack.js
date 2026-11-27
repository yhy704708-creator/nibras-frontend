import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const cwd = process.cwd();
const distDir = path.resolve(cwd, 'dist');
const publicDir = path.resolve(cwd, 'public');

if (!fs.existsSync(distDir)) {
  console.log('dist directory not found, skipping zip packaging.');
  process.exit(0);
}

// 0. Generate static HTML files for ALL routes using the compiled dist/index.html
const compiledIndexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// Set compiled 404.html and 200.html
fs.writeFileSync(path.join(distDir, '404.html'), compiledIndexHtml);
fs.writeFileSync(path.join(distDir, '200.html'), compiledIndexHtml);

// Ensure _redirects exists in dist
fs.writeFileSync(path.join(distDir, '_redirects'), '/*    /index.html   200\n');

// Generate physical directory index files for Cloudflare Pages Direct Upload
// This completely eliminates white screens and 404s on page refresh for every route!
const staticRoutes = ['admin', 'login', 'register', 'account', 'onboarding'];
for (const route of staticRoutes) {
  const routeDir = path.join(distDir, route);
  if (!fs.existsSync(routeDir)) {
    fs.mkdirSync(routeDir, { recursive: true });
  }
  fs.writeFileSync(path.join(routeDir, 'index.html'), compiledIndexHtml);
  fs.writeFileSync(path.join(distDir, `${route}.html`), compiledIndexHtml);
}

console.log('✓ Generated static physical entry points for: ' + staticRoutes.join(', '));

// 1. Build Cloudflare Production Bundle ZIP (for direct drag-and-drop into Cloudflare Pages)
const bundleZip = new JSZip();

bundleZip.file(
  'README_CLOUDFLARE.txt',
  `=== منصة النبراس التعليمية — حزمة النشر السريع على Cloudflare Pages ===

خطوات الرفع على Cloudflare Pages:
1. قم بفك الضغط عن هذا المجلد بالكامل.
2. افتح لوحة التحكم في Cloudflare -> انتقل إلى Workers & Pages -> اضغط Create application -> Pages -> Upload assets.
3. قم بسحب وإسقاط كافة الملفات والمجلدات الموجودة داخل هذا المجلد المستخرج مباشرة.
4. اضغط Deploy site.

المميزات والحلول المضمنة في هذه الحزمة:
✓ تم القضاء على مشكلة الصفحة البيضاء تماماً، حيث تم إنشاء صفحات مدخل حقيقية (admin, login, register, account).
✓ عند إعادة تحميل الصفحة (Refresh) على أي رابط فرعي (مثل /login أو /admin)، ستفتح الصفحة فوراً وبسلاسة.
✓ ملف _redirects مدمج في الجذر لقواعد التحويل التلقائية (/* /index.html 200).
✓ ملف 404.html و 200.html مدمجان بنسخة الإنتاج النهائية.
✓ الموقع يتذكر جلسة دخول الطالب تلقائياً ولا يعيدك لصفحة تسجيل الدخول عند تحديث الصفحة.
`
);

function addDirectoryToZip(dirPath, zipFolder, excludeFiles = []) {
  const items = fs.readdirSync(dirPath);
  for (const item of items) {
    if (excludeFiles.includes(item)) continue;
    const fullPath = path.join(dirPath, item);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      const subFolder = zipFolder.folder(item);
      addDirectoryToZip(fullPath, subFolder, excludeFiles);
    } else {
      zipFolder.file(item, fs.readFileSync(fullPath));
    }
  }
}

addDirectoryToZip(distDir, bundleZip, [
  'alnibras-cloudflare-bundle.zip',
  'alnibras-source-code.zip',
]);

// 2. Build Full Source Code ZIP (for GitHub / Node.js build)
const sourceZip = new JSZip();
const excludeDirs = ['node_modules', '.git', 'dist', 'dev-dist'];

function addSourceDirectoryToZip(dirPath, zipFolder) {
  const items = fs.readdirSync(dirPath);
  for (const item of items) {
    if (excludeDirs.includes(item) || item.startsWith('.')) continue;
    if (item.endsWith('.zip')) continue;
    const fullPath = path.join(dirPath, item);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      const subFolder = zipFolder.folder(item);
      addSourceDirectoryToZip(fullPath, subFolder);
    } else {
      zipFolder.file(item, fs.readFileSync(fullPath));
    }
  }
}

addSourceDirectoryToZip(cwd, sourceZip);

async function run() {
  const bundleContent = await bundleZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.writeFileSync(path.join(publicDir, 'alnibras-cloudflare-bundle.zip'), bundleContent);
  fs.writeFileSync(path.join(distDir, 'alnibras-cloudflare-bundle.zip'), bundleContent);
  console.log(`✓ Cloudflare Bundle ZIP ready: ${bundleContent.length} bytes (~${Math.round(bundleContent.length / 1024)} KB)`);

  const sourceContent = await sourceZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.writeFileSync(path.join(publicDir, 'alnibras-source-code.zip'), sourceContent);
  fs.writeFileSync(path.join(distDir, 'alnibras-source-code.zip'), sourceContent);
  console.log(`✓ Source Code ZIP ready: ${sourceContent.length} bytes (~${Math.round(sourceContent.length / 1024)} KB)`);
}

run().catch(console.error);
