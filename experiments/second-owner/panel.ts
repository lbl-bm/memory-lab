interface Session {
  subscribe(listener: () => void): { unsubscribe(): void }
  ping(): void
}

// The exporter survives individual panels. Finishing one job must not clear the others.
export const pendingExports = new Map<string, { render(): string }>()

export class ExportPanel {
  updates = 0
  render() { return 'page-' + this.updates }

  showAndClose(session: Session) {
    const lease = session.subscribe(() => this.updates++)
    try {
      session.ping()
      pendingExports.set('A', this)
    } finally {
      lease.unsubscribe()
    }
  }
}
