# Independent editor run

Work offline within this packet. The app folder contains the public old source needed to build the UI. Read the symptom and actions, then choose observations yourself. Do not read outside the packet or use a network service. Do not change the app or the supplied tools. Use the same local host and business interactions in both modes. Keep host controls outside the instrumented source root. Use a temporary profile per Chrome launch, sandbox on and a loopback-only server. No remote resources, credentials, extensions, heap dumps, external diagnostics or MemSafe.

## Freeze before measuring

You may debug visible UI behavior without probing, recording retention, inspecting post-GC objects or running any rankings. Choose observation subjects from the old code and ordinary public lifecycle. Assign distinct labels and generations. Include a live control. Keep weak identities independently in both modes. Confirm closure independently of collection. Do not use a leak hypothesis to filter writes, select evidence after seeing results or supply a special-case matcher. Keep a single script, support APP_ROOT for the local input folder, and hash the script and tools before any scored run. Use new output paths, never overwrite an attempt.

Use real Chrome 159.0.8154.59 and Node 24.13.0. Launch three fresh sessions off, then three fresh sessions on. Steps in each session use setup, warmup, return-1, return-2, return-3, followup. Warmup is excluded. After every return including warmup call collectSample(cdp,phase,index,250) from src/runner.mjs. It waits 250 ms and collects twice. Wait another 1000 ms before a final followup sample using that same helper. Same renderer throughout a session. Limit UI waits to 10000 ms and each session to 120000 ms. Perform the one final identity read before any additional business-only reopen check. Do not read WeakRef targets in a polling loop.

## Frozen interfaces

Use esbuild from src/build-dependencies.mjs with writePlugin(sourceRoot,sites) from src/write-sites.mjs for the app in the on arm only. Bundle the generic observer entry separately with no plugin. This entry loads before the app in the on arm.

```js
import { observationMeter } from './src/observation-meter.mjs';
import { ownershipObserver, nativeBudget } from './src/ownership-observer.mjs';
import { installResourceObserver } from './src/resource-observer.mjs';
const meter = observationMeter();
const writes = globalThis.__mlWrites = ownershipObserver(meter);
const observer = installResourceObserver({ registry: { sites: [] }, epochId: crypto.randomUUID(), meter, ...nativeBudget });
globalThis.probe = { meter, writes, observer };
```

Use meter.phase(name) before each phase. Declare each observed identity once with observer.trackObject(object,String(label)) and pass the returned objectId to writes.watch(object,objectId,label). At most 64 declarations including controls. Use the identical subject choices and weak references without instrumentation in the off mode. No extra write logs. Collect the terminal journal with writes.snapshot() once. Save meter.report() as counts. Save native resources, events and objects as lengths and report coverage from observer.report(). Use lifecycle facts with label, phase, objectId, role, ended and alive. Use role retired for measured ended instances only, warmup for warmup and companion for a live control. Each fact requires individual business and identity evidence.

In Node use verifyWrites(journal,sites,bundle,readSource) from src/write-sites.mjs to produce sources from the exact bytes. Use projection(counts,report,journal) and assessOwnership(journal,sources,facts) from src/ownership-report.mjs unchanged. Shared limits are 512 resources, 2048 events and 4096 identities. No retries or changes after seeing scored information. Record unrelated UI or environmental failures separately.

## Submission

For each launch save a JSON receipt with Chrome version and isolation, script digest, elapsed time, business assertions, samples, lifecycle facts, and any errors. Save the journal, counters and coverage for on sessions. Preserve source verification, budget projection and the unchanged ranking for each on session. Seal the script and all JSON files in a SHA256SUMS manifest. A predicted holder needs a verified write and an edge to the ended identity in the top three. Static observations must stay separate. Do not replace an empty ranking with an inference.
