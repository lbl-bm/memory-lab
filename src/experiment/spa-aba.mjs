import { assertSameState } from '../runner.mjs';
import { isDeepStrictEqual } from 'node:util';

// Contract only. The caller supplies both the page and checkpoint collector.
// The existing browser runner owns browser creation and network policy.
export async function exerciseABA(scenario, page, load, checkpoint) {
  for (const key of ['setup', 'action', 'back', 'assertBaseline', 'followup'])
    if (typeof scenario[key] !== 'function') throw Error('Missing scenario hook: ' + key);
  await scenario.setup(page);
  const home = structuredClone(await scenario.assertBaseline(page));
  if (!home || !Object.keys(home).length) throw Error('Missing A-state evidence');
  const homeAgain = async () => assertSameState(home, await scenario.assertBaseline(page));
  for (let i = 0; i < load.warmupCycles; i++) {
    await scenario.action(page);
    await scenario.back(page);
    await homeAgain();
  }
  await checkpoint('baseline', 0, home);
  for (let cycle = 1; cycle <= load.cycles; cycle++) {
    const state = await scenario.action(page);
    if (!state || !Object.keys(state).length || isDeepStrictEqual(home, state)) throw Error('Missing B-state evidence');
    if (cycle === 1) await checkpoint('target', cycle, state);
    await scenario.back(page);
    await homeAgain();
    await checkpoint(cycle === 1 ? 'final' : 'back', cycle, home);
  }
  await scenario.followup(page);
  await homeAgain();
  await checkpoint('followup', load.cycles, home);
}
