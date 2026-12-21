export { setup, action, back, assertBaseline, peer } from '../public/scenario.mjs';

export function subject(role) {
  const options = document.getElementById('inventory').options;
  const group = options.columnApi.getProvidedColumnGroup(role === 'opened' ? 'schedule' : 'item');
  if (!group || group.isPadding() || !group.isExpandable()) throw Error('Expected live expandable header group');
  return group;
}
