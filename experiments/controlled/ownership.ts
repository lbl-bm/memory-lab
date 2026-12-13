// Synthetic source-only controls. No subscription is executed.
interface Handle { unsubscribe(): void }
interface Stream { subscribe(callback: () => void): Handle }
declare function use(): void
declare function publish(h: Handle): void

export function missing(stream: Stream) {
  const sub = stream.subscribe(use)
  use()
}
export function symmetric(stream: Stream) {
  const sub = stream.subscribe(use)
  try { use() } finally { sub.unsubscribe() }
}
export function shared(stream: Stream) {
  return stream.subscribe(use)
}
export function delegated(stream: Stream) {
  const sub = stream.subscribe(use)
  publish(sub)
}
export function uncertain(stream: Stream, done: boolean) {
  const sub = stream.subscribe(use)
  if (done) sub.unsubscribe()
}
export function deferred(stream: Stream) {
  const sub = stream.subscribe(use)
  return () => sub.unsubscribe()
}
export function shadow(stream: Stream, other: Handle) {
  const sub = stream.subscribe(use)
  { const sub = other; sub.unsubscribe() }
}
export function alias(stream: Stream) {
  const sub = stream.subscribe(use)
  const copy = sub
  copy.unsubscribe()
}
