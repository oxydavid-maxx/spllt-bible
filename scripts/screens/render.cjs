/**
 * Draw the app's own screens from the code, at any version: no phone, no emulator, no screenshots from anybody.
 * (維護者 2026-12-24: 「你本來就有 data, 因為是你設計的，不需要我的手機來截圖。」)
 *
 *   node scripts/screens/render.cjs --scene points-old --ref f21f4ba --out before.png
 *   node scripts/screens/render.cjs --scene points --out now.png        (no --ref: the working tree)
 *
 * A scene (scripts/screens/scenes/<name>.tsx) puts real components from `@app/…` on a 390-wide page with made-up
 * data. The components, the colours and the sizes are the product's; only React Native itself is react-native-web.
 */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '../..'), esbuild = require(path.join(root, 'node_modules/esbuild'));
const arg = (name, fallback) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] : fallback; };
const scene = arg('scene'), ref = arg('ref'), out = path.resolve(arg('out', `${scene}.png`)), width = Number(arg('width', 390));
if (!/^[\w-]+$/.test(scene ?? '')) throw new Error('--scene <name of a file in scripts/screens/scenes>');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qingmu-screens-'));
let app = root;
if (ref) {
  app = path.join(work, 'app'); fs.mkdirSync(app);
  const tar = path.join(work, 'app.tar');
  execFileSync('git', ['-C', root, 'archive', '-o', tar, ref, 'src', 'data', 'assets', 'package.json']);
  execFileSync('tar', ['-xf', 'app.tar', '-C', 'app'], { cwd: work });
}
const glyphs = path.join(root, 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons');
// What a browser cannot run: a stand-in that draws nothing.
const NATIVE = /^(expo-[a-z-]+|@react-native-community\/.*|@youversion\/.*|react-native-(webview|get-random-values).*)$/;
// scenes/<name>.stubs.cjs (optional): [[/services\/authSession$/, 'export const …'], …] for modules that need a phone or a server.
const stubFile = path.join(__dirname, 'scenes', `${scene}.stubs.cjs`), stubs = fs.existsSync(stubFile) ? require(stubFile) : [];
const plugin = { name: 'qingmu', setup(build) {
  stubs.forEach(([filter, contents], i) => { build.onResolve({ filter }, () => ({ path: String(i), namespace: 'stub' })); });
  build.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ loader: 'tsx', resolveDir: root, contents: stubs[Number(a.path)][1] }));
  build.onResolve({ filter: /^@app\// }, (a) => build.resolve(`./${a.path.slice(5)}`, { resolveDir: app, kind: a.kind }));
  build.onResolve({ filter: /vector-icons\/MaterialCommunityIcons$/ }, () => ({ path: 'icons', namespace: 'icons' }));
  build.onLoad({ filter: /.*/, namespace: 'icons' }, () => ({ loader: 'tsx', resolveDir: root, contents: `import React from 'react';import { Text } from 'react-native';const g = ${fs.readFileSync(path.join(glyphs, 'glyphmaps/MaterialCommunityIcons.json'), 'utf8').trim()} as Record<string, number>;export default ({ name, size, color }: any) => <Text style={{ fontFamily: 'mci', fontSize: size, lineHeight: size, color }}>{String.fromCodePoint(g[name])}</Text>;` }));
  build.onResolve({ filter: NATIVE }, () => ({ path: 'nothing', namespace: 'nothing' }));
  build.onLoad({ filter: /.*/, namespace: 'nothing' }, () => ({ loader: 'js', contents: 'const n = new Proxy(function () { return null; }, { get: (t, k) => (k === "__esModule" ? true : k === "then" ? undefined : k === Symbol.toPrimitive ? () => "" : n) }); module.exports = n;' }));
} };
(async () => {
  await esbuild.build({ entryPoints: [path.join(__dirname, 'scenes', `${scene}.tsx`)], bundle: true, outfile: path.join(work, 'bundle.js'), platform: 'browser', jsx: 'automatic', plugins: [plugin], nodePaths: [path.join(root, 'node_modules')], alias: { 'react-native': 'react-native-web' },
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.json'], mainFields: ['browser', 'module', 'main'], loader: { '.js': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.ttf': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', global: 'window', 'process.env.EXPO_OS': '"web"' }, logLevel: 'error' });
  fs.copyFileSync(path.join(glyphs, 'Fonts/MaterialCommunityIcons.ttf'), path.join(work, 'mci.ttf'));
  fs.writeFileSync(path.join(work, 'index.html'), `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:mci;src:url(mci.ttf)}body{margin:0;background:#F2F4F6;font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif}#root{width:${width}px;display:flex;flex-direction:column}</style><div id="root"></div><script>window.process={env:{}}</script><script src="bundle.js"></script>`);
  const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((file) => file && fs.existsSync(file));
  if (!chrome) throw new Error('Set CHROME_PATH');
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--allow-file-access-from-files', '--virtual-time-budget=2500', `--user-data-dir=${path.join(work, 'chrome')}`, `--window-size=${Math.max(width, 500)},${arg('height', 1200)}`, `--screenshot=${out}`, `file:///${path.join(work, 'index.html').replace(/\\/g, '/')}`], { stdio: 'pipe', timeout: 60_000 });
  // --words: every word a member sees on it, one per line, to check nothing is lost in a new design.
  if (process.argv.includes('--words')) {
    const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--virtual-time-budget=2500', `--user-data-dir=${path.join(work, 'chrome2')}`, '--dump-dom', `file:///${path.join(work, 'index.html').replace(/\\/g, '/')}`], { encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 26 });
    fs.writeFileSync(`${out}.txt`, [...new Set(dom.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n').split('\n').map((x) => x.trim()).filter((x) => /[\u4e00-\u9fff]/.test(x)))].join('\n'));
  }
  console.log(out);
})().catch((error) => { console.error(String(error).slice(0, 3000)); process.exitCode = 1; }).finally(() => { try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* Chrome may still hold its profile; the temp folder is cleaned by the system. */ } });
