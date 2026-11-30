import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const releases = [
  ['ol', '10.10.0', 'dist/ol.js', 'tLPKn6zl+6uWdPufYlqG/lQzuVUTVmfwahQqVr5+wZNyZecyAtIhMTyOtKpu7ooNDLY2sEjKZNXw9HL+sOjC1A=='],
  ['ol', '10.11.0', 'dist/ol.js', 'OJ+lrx7kx/1O7Xx18Ff9QkVnwZIEL0OuhJQSy2sYgzzDvyZ2qHvuZEGAajbSstUyBwaS1OtQ4RWnY84tRMDdqg=='],
  ['choices.js', '3.0.3', 'assets/scripts/dist/choices.min.js', 'kR6fR7mkYK+fEZo/6zfkVOiuxyAKUbRsx4tI3pWnIw6bYCgPRt2kunsE5DdkIDtwMvIz9+rB7itNCgiqxMDngg=='],
  ['vue', '2.7.16', 'dist/vue.min.js', '4gCtFXaAA3zYZdTp5s4Hl2sozuySsgz4jy1EnpBHNfpMa9dK1ZCG7viqBPCwXtmgc8nHqUsAu3G4gtmXkkY3Sw=='],
];
export async function prepareAssets(directory) {
  await mkdir(directory, { recursive: true });
  const assets = {};
  for (const [name, version, member, checksum] of releases) {
    const id = name + '-' + version, url = 'https://registry.npmjs.org/' + name + '/-/' + id + '.tgz';
    const cache = join(directory, id + '.tgz');
    let bytes;
    try { bytes = await readFile(cache); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw Error(url + ' HTTP ' + response.status);
      bytes = Buffer.from(await response.arrayBuffer());
      if (createHash('sha512').update(bytes).digest('base64') !== checksum) throw Error('Invalid published tarball ' + id);
      await writeFile(cache, bytes, { flag: 'wx' });
    }
    if (createHash('sha512').update(bytes).digest('base64') !== checksum) throw Error('Unexpected tarball ' + id);
    const item = spawnSync('tar', ['-xOzf', '-', 'package/' + member], { input: bytes, windowsHide: true, maxBuffer: 12 * 1024 ** 2 });
    if (item.status !== 0) throw Error(id + ': ' + (item.error?.message ?? item.stderr.toString()));
    assets[id] = { source: item.stdout.toString('utf8'), sha256: createHash('sha256').update(item.stdout).digest('hex'), version };
  }
  return assets;
}
