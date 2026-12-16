// Executed only by the Node selected from the source checkout, never by the Memory Lab host.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';

const [, , root, repo, sha, out] = process.argv;
const exec = (cmd, args, cwd) => execFileSync(cmd, args, {
  cwd, windowsHide: true, timeout: 60000, maxBuffer: 8 * 1024 ** 2, encoding: 'utf8',
}).trim();
const git = (...args) => exec('git', ['-C', repo, ...args]);
const hash = data => createHash('sha256').update(data).digest('hex');
const tree = new Map(git('ls-tree', '-r', sha).split('\n').map(line => {
  const [meta, path] = line.split('\t');
  return [path, meta.split(' ')[2]];
}));
const checked = new Set();
function verify(file) {
  const key = relative(root, file).replaceAll('\\', '/');
  if (checked.has(key)) return;
  const bytes = readFileSync(file);
  const blob = b => createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex');
  const expected = tree.get(key);
  if (blob(bytes) !== expected && blob(Buffer.from(bytes.toString().replaceAll('\r\n','\n'))) !== expected)
    throw Error('Source mismatch: ' + key);
  checked.add(key);
}

verify(join(root, '.nvmrc'));
const node = readFileSync(join(root, '.nvmrc'), 'utf8').trim();
assert.equal(process.versions.node, node, 'Code - OSS .nvmrc');
const tools = resolve('runs/oss-tools');
const cli = join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const npm = exec(process.execPath, [cli, '--version']);
const locks = {};
for (const dir of ['.', 'build', 'remote/web']) {
  const cwd = join(root, dir);
  const path = join(cwd, 'package-lock.json');
  verify(join(cwd, 'package.json'));
  verify(path);
  locks[dir] = hash(readFileSync(path));
  exec(process.execPath, [cli, 'ci', '--ignore-scripts', '--dry-run', '--offline', '--legacy-peer-deps',
    '--no-audit', '--no-fund', '--no-update-notifier', '--cache=' + join(tools, 'npm-cache')], cwd);
}

function archive(pkg) {
  const path = join(tools, pkg.resolved.split('/').at(-1));
  const bytes = readFileSync(path);
  assert.equal('sha512-' + createHash('sha512').update(bytes).digest('base64'), pkg.integrity, 'npm integrity');
  return path;
}
const packages = JSON.parse(readFileSync(join(root, 'build/package-lock.json'))).packages;
for (const name of ['esbuild', '@esbuild/win32-x64']) {
  const dest = join(out, 'node_modules', name);
  mkdirSync(dest, {recursive:true});
  exec('tar.exe', ['-xf', archive(packages['node_modules/' + name]), '--strip-components=1', '-C', dest]);
}
const esbuild = createRequire(join(out, 'build.cjs'))('esbuild');
assert.equal(esbuild.version, packages['node_modules/esbuild'].version);
const build = async options => {
  const built = await esbuild.build({ ...options, metafile: true });
  for (const path of Object.keys(built.metafile.inputs)) {
    if (path !== '<stdin>' && !path.startsWith('font:')) verify(resolve(path.split('?')[0]));
  }
  return built;
};
const src = join(root, 'src');
const sites = [];
const instrumentation = process.argv[6] === '--writes'
  ? [(await import('../../../src/write-sites.mjs')).writePlugin(root, sites)] : [];
const font = JSON.parse(readFileSync(join(root, 'remote/web/package-lock.json'))).packages['node_modules/@vscode/codicons'];
const output = await build({
  stdin: { contents: readFileSync(new URL('host.ts', import.meta.url), 'utf8'), resolveDir: src, loader: 'ts' },
  bundle: true, format: 'esm', write: false, outfile: 'app.js', logLevel: 'silent',
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  external: ['@microsoft/1ds-core-js', '@microsoft/1ds-post-js'],
  loader: { '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.woff': 'dataurl' },
  plugins: [...instrumentation, { name: 'locked-font', setup(b) {
    b.onResolve({ filter: /codicon\.ttf$/ }, args => {
      if (existsSync(resolve(args.resolveDir, args.path))) return;
      return { path: args.path, namespace: 'font' };
    });
    b.onLoad({ filter: /.*/, namespace: 'font' }, () => {
      const path = archive(font);
      return { contents: execFileSync('tar.exe', ['-xOf', path, 'package/dist/codicon.ttf']), loader: 'dataurl' };
    });
  } }],
});
const [js, css] = output.outputFiles.map(o => o.contents);
if (instrumentation.length) {
  sites.sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(join(out, 'sites.json'), JSON.stringify(sites));
}
const layout = 'vs/workbench/services/keybinding/browser/keyboardLayouts/layout.contribution.win';
const workerPath = 'vs/editor/common/services/editorWebWorkerMain';
const extPath = 'vs/workbench/api/worker/extensionHostWorkerMain';
const framePath = 'vs/workbench/services/extensions/worker/webWorkerExtensionHostIframe.html';
verify(join(src, framePath));
const frame = readFileSync(join(src, framePath));
async function moduleBytes(path) {
  const result = await build({
    entryPoints: [join(src, path + '.ts')], bundle: true, format: 'esm', write: false,
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  });
  return result.outputFiles[0].contents;
}
const keyboard = await moduleBytes(layout);
const worker = await moduleBytes(workerPath);
const extension = await moduleBytes(extPath);
const hashes = {};
for (const [file, data] of Object.entries({ js, css, keyboard, worker, frame, extension })) {
  writeFileSync(join(out, file), data);
  hashes[file] = hash(data);
}
for (const file of ['index.html', 'fake.html', 'service-worker.js']) {
  verify(join(src, 'vs/workbench/contrib/webview/browser/pre', file));
}
console.log(JSON.stringify({ node, npm, locks, esbuild: esbuild.version, checked: checked.size,
  tree: git('rev-parse', sha + '^{tree}'), hashes, layout, workerPath, extPath, framePath }));
