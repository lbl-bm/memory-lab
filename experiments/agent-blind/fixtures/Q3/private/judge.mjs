export { setup, action, back, assertBaseline, peer } from '../public/scenario.mjs';

export function subject(role) {
  const selector = role === 'opened' ? '#preview' : '#stock';
  const [table] = window.Tabulator.findTable(selector);
  const leaf = table.rowManager.getDisplayRows().find(row => row.data.id === 3);
  if (!leaf?.element?.isConnected || !table.element.contains(leaf.element)) {
    throw Error('Expected a visible row');
  }
  return leaf;
}
