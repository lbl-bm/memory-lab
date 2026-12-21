export {setup, action, back, assertBaseline, peer} from '../public/scenario.mjs';

export function subject(role) {
  const container = document.getElementById(role === 'opened' ? 'compare' : 'overview');
  const stage = globalThis.Konva.stages.find(item => item.container() === container);
  const matches = stage.find('Image');
  if (matches.length !== 1) throw new Error('Expected one data layer in a live panel');
  return matches[0];
}
