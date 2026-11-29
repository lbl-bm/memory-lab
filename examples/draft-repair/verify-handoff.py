"""Run the public draft-editor handoff acceptance test with real Chromium."""
import hashlib
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading

FIXTURE = Path(__file__).resolve().parent
CLI = FIXTURE.parent.parent / "src" / "cli.mjs"
PHASES = ["baseline", "target", "followup"]


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def cli(cwd, *args, expected=0):
    result = subprocess.run(
        ["node", str(CLI), *map(str, args)], cwd=cwd, text=True,
        stdin=subprocess.DEVNULL, capture_output=True, timeout=45,
    )
    require(result.returncode == expected,
            f"{args[0]}: expected exit {expected}, got {result.returncode}\n"
            + result.stderr[-1200:] + result.stdout[-1200:])
    return result.stdout


def sha256(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def manifest(directory):
    return {p.relative_to(directory): sha256(p) for p in sorted(directory.rglob("*"))
            if p.is_file()}


def capture(producer):
    ports, servers, workers, runs = {}, [], [], []
    try:
        for variant in ("before", "after"):
            server = ThreadingHTTPServer(
                ("127.0.0.1", 0), partial(QuietHandler, directory=producer / variant)
            )
            servers.append(server)
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            workers.append(worker)
            ports[variant] = server.server_port
            config = json.loads((FIXTURE / f"{variant}.json").read_text(encoding="utf-8"))
            config["url"] = f"http://127.0.0.1:{server.server_port}"
            (producer / f"{variant}.json").write_text(json.dumps(config), encoding="utf-8")

        for variant in ("before", "after", "before"):
            reports = set((producer / "runs").glob("*/report.json"))
            cli(producer, "run", "--config", producer / f"{variant}.json", "--snapshots")
            new = set((producer / "runs").glob("*/report.json")) - reports
            require(len(new) == 1, "Capture did not yield one distinct report")
            runs.append(new.pop().parent)
    finally:
        for server, worker in zip(servers, workers):
            server.shutdown()
            worker.join()
        for server in servers:
            server.server_close()
    for port in ports.values():
        with socket.socket() as probe:
            probe.settimeout(1)
            require(probe.connect_ex(("127.0.0.1", port)) != 0, "A fixture server is still reachable")
    return runs


def inspect_handoff(receiver, run):
    text = cli(receiver, "handoff", "--run", run)
    handoff = json.loads(cli(receiver, "handoff", "--run", run, "--json"))
    require(handoff["kind"] == "memory-lab-handoff" and handoff["runId"] == run.name
            and handoff["status"] == "ready-for-analysis"
            and handoff["capture"]["finalPhase"] == "followup", "Unexpected handoff status")
    require(f"Memory Lab run: {run.name}" in text and "comparison phase: followup" in text
            and "Snapshot integrity: verified" in text, "Text and JSON handoff disagree")
    evidence = handoff["evidence"]
    integrity = evidence["snapshotIntegrity"]
    rows = integrity["inputs"]
    require(integrity["status"] == "verified" and [row["phase"] for row in rows] == PHASES,
            "Missing verified input digests")
    for row in rows:
        snapshot = Path(evidence["snapshots"][row["phase"]]).resolve()
        require(snapshot.is_relative_to(run) and str(snapshot) in text
                and snapshot.stat().st_size == row["bytes"]
                and sha256(snapshot) == row["sha256"], "Snapshot is not matching copied evidence")
    return rows


def verify_pair(receiver, before, after, inputs, expected):
    before_count, after_count, verdict, rc = expected
    result = json.loads(cli(receiver, "repair-check", "--before", before, "--after", after,
                            "--contract", receiver / "rule.json", "--json", expected=rc))
    require((result["beforeCount"], result["afterCount"], result["verdict"])
            == (before_count, after_count, verdict), "Unexpected repair verdict")
    for side, run in (("before", before), ("after", after)):
        evidence = result["evidence"][side]
        require(evidence["runId"] == run.name and evidence["provenance"] == "verified"
                and not evidence["missing"] and evidence["inputs"] == inputs[run.name],
                "Verifier and handoff disagree on evidence")
    return {"before": before_count, "after": after_count, "verdict": verdict, "exitCode": rc}


def main():
    with tempfile.TemporaryDirectory(prefix="memory-lab-draft-handoff-") as temp:
        home = Path(temp).resolve()
        producer, receiver = home / "producer", home / "recipient"
        producer.mkdir()
        receiver.mkdir()
        for variant in ("before", "after"):
            shutil.copytree(FIXTURE / variant, producer / variant)
        shutil.copy2(FIXTURE / "scenario.mjs", producer)
        shutil.copy2(FIXTURE / "rule.json", receiver)

        originals = capture(producer)
        copied = []
        for run in originals:
            copied.append(receiver / run.name)
            shutil.copytree(run, copied[-1])

        producer.rename(home / "producer-unavailable")
        require(not any(run.exists() for run in originals), "Producer evidence is still reachable")
        before_manifest = manifest(receiver)
        inputs = {run.name: inspect_handoff(receiver, run) for run in copied}
        fixed = verify_pair(receiver, copied[0], copied[1], inputs, (5, 0, "verified-for-rule", 0))
        unchanged = verify_pair(receiver, copied[0], copied[2], inputs, (5, 5, "not-verified", 3))
        require(manifest(receiver) == before_manifest, "Recipient evidence changed")
        print(json.dumps({"handoffs": len(inputs), "snapshotInputsVerified": len(inputs) * len(PHASES),
                          "fixed": fixed, "unchanged": unchanged}))


if __name__ == "__main__":
    main()
