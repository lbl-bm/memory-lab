# Hand off and verify a local draft-editor run

This example is a self-contained synthetic draft editor. It shows how one
developer can collect evidence and another developer or a coding agent can
read the same evidence and check a declared release rule without recapturing
anything. It is not a real-product benchmark or proof of garbage collection.

## One-command acceptance check

After installing dependencies as below, run this from the repository root
with Python 3.11+ and a local Chromium binary:

```sh
python3 examples/draft-repair/verify-handoff.py
```

The check uses temporary directories and its own loopback servers. It stops
the servers, makes the original capture paths unavailable, and checks the
copied evidence with the real CLI. It exits nonzero if either handoff view,
any selected input digest, or either repair verdict disagrees. It prints
one JSON summary and does not leave raw snapshots behind.

## 1. Producer: capture three runs

Use a clean checkout with Node.js 22.18 or later, pnpm, Python 3 and Chromium.
Run `pnpm install --frozen-lockfile --ignore-scripts` from the repository root.
If the CLI cannot find Chromium, set `MEMORY_LAB_CHROME` to its executable.

Start the two fixture servers from the repository root in separate terminals:

```sh
python3 -m http.server 48431 --bind 127.0.0.1 --directory examples/draft-repair/before
python3 -m http.server 48432 --bind 127.0.0.1 --directory examples/draft-repair/after
```

In a third terminal, collect these three runs in this order:

```sh
node src/cli.mjs run --config examples/draft-repair/before.json --snapshots
node src/cli.mjs run --config examples/draft-repair/after.json --snapshots
node src/cli.mjs run --config examples/draft-repair/before.json --snapshots
```

For each command, record the directory containing the emitted `reportPath`.
The last command gives a **distinct** unrepaired run for the negative check.
Copy each complete run directory to a different working location without
renaming it or changing its internal layout. Then stop both fixture servers.
Do not upload raw heap snapshots; they may contain application data.

## 2. Recipient: open the copied evidence

In a separate checkout of the same version with dependencies installed,
set `BEFORE`, `AFTER` and `STILL_BROKEN` to the three copied run directories.
The producer's working directory and servers are not needed for these steps.

```sh
node src/cli.mjs handoff --run "$BEFORE"
node src/cli.mjs handoff --run "$BEFORE" --json
```

The text and JSON should identify the same run ID and the `followup` phase,
and report verified snapshot integrity. The JSON reports the selected input
digests and a structured `nextActions[].argv` for optional analysis from the
copied run. The handoff does not label the observations as a leak or a repair.

## 3. Recipient: check the declared rule

```sh
node src/cli.mjs repair-check --before "$BEFORE" --after "$AFTER" --contract examples/draft-repair/rule.json
node src/cli.mjs repair-check --before "$BEFORE" --after "$STILL_BROKEN" --contract examples/draft-repair/rule.json
```

Both checks use the same scenario, which asserts editing, saving and reopening
the draft. The first should report `verified-for-rule` and exit 0: responses
from the closed editor fall from **5 to 0**. The second should report
`not-verified` and exit 3: responses remain **5 to 5**. Add `--json` to either
command for the same decision with structured before/after evidence.

The result covers the selected follow-up callback rule only. It does not
measure object collection or prove the application has no other leaks.
