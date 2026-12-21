export { setup, assertBaseline, action, back, peer } from '../public/scenario.mjs';

export function subject(role) {
  const field = document.querySelector(role === 'opened' ? '#extra' : '#regular');
  return field._flatpickr;
}
