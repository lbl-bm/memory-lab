// Local invocation adapter. No network, timers or framework-specific runtime.
class RenderFrame {
  constructor(request) {
    this.key = request.key;
    this.values = Array.from({ length: request.size }, (_, i) => (request.key + i) % 97);
  }
}

class Dispatcher {
  pending = new Set();
  inFlight = 0;
  constructor(complete) { this.complete = complete; }

  async invoke(request, gate) {
    const frame = new RenderFrame(request);
    this.inFlight++;
    if (request.sample === 'export') this.pending.add(frame);
    try {
      await gate;
      return frame.values.reduce((sum, x) => sum + x, 0);
    } finally {
      this.inFlight--;
      this.complete(this.pending, frame);
    }
  }
  teardown() { this.pending.clear(); }
}

export async function createAdapter(build) {
  const { complete } = await import('./' + build.revision + '.mjs');
  return new Dispatcher(complete);
}
