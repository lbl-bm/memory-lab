// Illustrative panel for the local page contract. No browser bindings.
interface Timeline { subscribe(fn: () => void): { unsubscribe(): void } }
export function mountTimeline(timeline: Timeline, panel: string, redraw: () => void) {
  if (panel !== 'history') return
  const handle = timeline.subscribe(redraw)
}
