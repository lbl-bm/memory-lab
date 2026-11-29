# Replay the portable OpenLayers handoff

From a clean checkout of this branch, on Linux with Git, Node.js 22.18+,
npm, pnpm, Python 3.11+ and Chromium 151.0.7922.34:

```sh
pnpm install --frozen-lockfile --ignore-scripts
export MEMORY_LAB_CHROME=/path/to/chromium
python3 examples/openlayers-handoff/verify-handoff.py
```

The verifier obtains the two exact public Git commits and three locked npm
packages in a temporary directory, with no package lifecycle scripts.
The browser uses a local page built from each exact OpenLayers commit.
Each map is opened, zoomed by real wheel input, and closed. In both versions
the active map must register a keydown/keyup pair and respond to the wheel.
The server provides a single immutable byte buffer per build for the script
response and verifies what it served.

After capture, the verifier stops both servers, makes the producer paths
unavailable, and checks the copies from a separate directory without recapture.
The established rule must accept the fixed 8→0 comparison and reject the
independently recaptured, unchanged 8→8 comparison. Either unexpected verdict
or a digest mismatch returns a failure. The local raw snapshots are temporary
and no evidence is uploaded.

This is an engineering acceptance check for a known lifecycle rule, not
general memory diagnosis or an unknown-leak test. See the
[initial validation record](../../docs/openlayers-portable-validation.md).
