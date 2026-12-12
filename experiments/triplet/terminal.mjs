// Match src/memlab-worker.mjs in noninteractive pipes. No analysis overrides.
for (const [key, value] of [['columns', 120], ['rows', 40]]) {
  if (!process.stdout[key]) Object.defineProperty(process.stdout, key, { value });
}
