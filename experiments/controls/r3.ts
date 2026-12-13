interface Session { subscribe(callback: () => void): { unsubscribe(): void }; clear(): void }
interface Request { mode: 'export' | 'preview'; deliver(): void }

export function openExport(session: Session, request: Request) {
  if (request.mode !== 'export') return () => {}
  const lease = session.subscribe(() => request.deliver())
  return () => session.clear()
}
