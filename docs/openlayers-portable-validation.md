# Portable capture and repair verification with OpenLayers

This is a known-fix engineering check on a small local page using real
OpenLayers source, not a blind test, unknown-leak discovery, or a production
memory benchmark.

- Memory Lab: `ea13ea3fc8c11eecc8d1da5f0f28fb1dc0997ac4`.
- OpenLayers before: `707470d6b2e1bd18a023632fe24c4ca2d9096b5d`.
- OpenLayers after: `2c6709054187dad6617e1f34f704a88a564fbac7`
  ([upstream target cleanup](https://github.com/openlayers/openlayers/pull/17640)).
- Runtime: Linux, Node.js 24.22.3 and Chromium 151.0.7922.34.

## What was checked

The same local page and scenario open a map with one MouseWheelZoom
interaction, set zoom to 3, and close the map with `setTarget(null)`.
Each of three captures (before, after, and a fresh before control) used
one warm-up and three measured cycles. An opened map must have one
viewport and the expected zoom state; a closed map must have no viewport.
Each browser fetched its served bundle and matched the expected SHA-256.

The declared rule counts direct document `keydown` and `keyup` listeners
after close and follow-up; a count above zero fails in this isolated page.
After capture, both loopback servers were stopped, the original producer
directory was moved, and three complete run folders were copied by basename
to a separate working directory. The recipient ran `handoff` (text and JSON)
and `repair-check` against the copied evidence only.

| Comparison | Follow-up count | Outcome |
| --- | --- | --- |
| Before to fixed | 8 to 0 | `verified-for-rule`, exit 0 |
| Before to a separate still-unfixed capture | 8 to 8 | `not-verified`, exit 3 |

The recipient verified all nine selected snapshot digests; the 28 files
in the recipient inputs were unchanged. No new capture ran on that side.
These counts measure the declared listener rule, not retained bytes,
heap collection, overall production behavior, or a general diagnosis.
Raw snapshots and third-party checkouts are not included in the repository.
The [draft-editor example](../examples/draft-repair/README.md) is the
self-contained runnable example for the same CLI workflow.
