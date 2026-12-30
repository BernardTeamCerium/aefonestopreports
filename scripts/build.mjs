// Copies the Chart.js browser bundle into public/vendor so it is served as a static file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules', 'chart.js', 'dist', 'chart.umd.js');
fs.mkdirSync(path.join(root, 'public', 'vendor'), { recursive: true });
fs.copyFileSync(src, path.join(root, 'public', 'vendor', 'chart.umd.js'));
console.log('Copied chart.umd.js -> public/vendor/');

// The Manrope font is served from this site too, so no outside font service is used.
fs.copyFileSync(path.join(root, 'node_modules', '@fontsource-variable', 'manrope', 'files', 'manrope-latin-wght-normal.woff2'), path.join(root, 'public', 'vendor', 'manrope.woff2'));
console.log('Copied manrope.woff2 -> public/vendor/');
