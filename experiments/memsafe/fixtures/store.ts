export const outbox = new Map<string, () => string>()
outbox.set('peer', () => 'two')
export function buffer(item: { title: string }) {
  const copy = item
  const fn = () => copy.title
  const dest = outbox
  dest.set('current', fn)
}
