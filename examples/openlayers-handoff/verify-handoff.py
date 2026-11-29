"""Verify a known OpenLayers release rule using real local Chromium and Memory Lab."""
import functools
import hashlib
import http.server
import io
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tarfile
import tempfile
import threading

FIXTURE = Path(__file__).resolve().parent
REPO = FIXTURE.parent.parent
UPSTREAM = "https://github.com/openlayers/openlayers.git"
BROWSER_VERSION = "151.0.7922.34"
PINS = {
    "before": "707470d6b2e1bd18a023632fe24c4ca2d9096b5d",
    "after": "2c6709054187dad6617e1f34f704a88a564fbac7",
}


def prepare(d):
    gitdir = d / "openlayers"
    gitdir.mkdir()
    git = ["git", "-C", gitdir, "-c", "credential.helper="]
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    subprocess.run([*git, "init", "--bare", "--quiet"], env=env, check=True, timeout=15)
    subprocess.run([*git, "fetch", "--quiet", "--no-tags", "--depth=1", UPSTREAM, *PINS.values()],
                   env=env, check=True, timeout=75)
    deps = d / "deps"
    deps.mkdir()
    for name in ("package.json", "package-lock.json"):
        shutil.copy2(FIXTURE / name, deps / name)
    subprocess.run(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund",
                    "--registry", "https://registry.npmjs.org/", "--cache", d / "npm-cache"],
                   cwd=deps, check=True, stdout=subprocess.DEVNULL, timeout=60)
    producer, recipient = d / "producer", d / "recipient"
    producer.mkdir()
    recipient.mkdir()
    shutil.copy2(FIXTURE / "scenario.mjs", producer)
    shutil.copy2(FIXTURE / "rule.json", recipient)
    for variant, sha in PINS.items():
        resolved = subprocess.check_output([*git, "rev-parse", f"{sha}^{{commit}}"], text=True, timeout=15)
        if resolved.strip() != sha:
            raise RuntimeError("Unexpected upstream commit")
        src = d / (variant + "-build")
        src.mkdir()
        archive = subprocess.check_output([*git, "archive", sha, "src/ol"], timeout=30)
        with tarfile.open(fileobj=io.BytesIO(archive)) as contents:
            contents.extractall(src, filter="data")
        destination = producer / variant
        destination.mkdir()
        shutil.copy2(FIXTURE / "entry.mjs", src)
        shutil.copy2(FIXTURE / "index.html", destination)
        subprocess.run([REPO / "node_modules/.bin/esbuild", "entry.mjs", "--bundle", "--platform=browser",
                        "--log-level=warning", "--outfile=" + str(destination / "bundle.js")],
                       cwd=src, env={**os.environ, "NODE_PATH": str(deps / "node_modules")},
                       check=True, timeout=25)


def verify(d):
    prod=d/'producer'; dst=d/'recipient'
    cli=REPO/'src/cli.mjs'
    def sha(p):
     with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
    env={'PATH':os.environ['PATH'],'HOME':str(d/'emptyhome'),'MEMORY_LAB_CHROME':os.environ['MEMORY_LAB_CHROME'],'LC_ALL':'C.UTF-8'}
    (d/'emptyhome').mkdir(exist_ok=True)
    def invoke(cwd,*args,rc=0):
     r=subprocess.run(['node',cli,*map(str,args)],cwd=cwd,env=env,stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=45)
     assert r.returncode==rc,(args[0],r.returncode,r.stderr[-650:],r.stdout[-1000:])
     return r.stdout
    class Frozen(http.server.BaseHTTPRequestHandler):
     def __init__(self,*args,payloads,served,**kw):
      self.payloads=payloads;self.served=served;super().__init__(*args,**kw)
     def log_message(self,*args):pass
     def do_GET(self):
      row=self.payloads.get(self.path)
      if row is None:self.send_error(404);return
      body,kind=row
      self.send_response(200);self.send_header('Content-Type',kind)
      self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store')
      self.end_headers();self.wfile.write(body)
      if self.path=='/bundle.js':self.served.append(hashlib.sha256(body).hexdigest())
    servers=[];ports=[];rows=[];served={}
    try:
     for v in ('before','after'):
      served[v]=[]
      payloads={'/':((prod/v/'index.html').read_bytes(),'text/html'),'/bundle.js':((prod/v/'bundle.js').read_bytes(),'text/javascript')}
      server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Frozen,payloads=payloads,served=served[v]))
      t=threading.Thread(target=server.serve_forever,daemon=True);t.start();servers.append((server,t))
      ports.append(server.server_port)
      cfg={'url':f'http://127.0.0.1:{server.server_port}','scenario':'scenario.mjs','outRoot':'runs','cycles':3,'warmupCycles':1,'settleMs':160}
      (prod/(v+'.json')).write_text(json.dumps(cfg))
     for v in ('before','after','before'):
      prev=set((prod/'runs').glob('*/report.json'))
      responses_before=len(served[v])
      invoke(prod,'run','--config',prod/(v+'.json'),'--snapshots')
      new=set((prod/'runs').glob('*/report.json'))-prev
      assert len(new)==1
      r=new.pop();data=json.loads(r.read_bytes());assert data['status']=='completed'
      sample=next(x for x in data['samples'] if x['phase']=='followup')
      digest=sha(prod/v/'bundle.js')
      assert served[v][responses_before:]==[digest], 'expected one successful frozen script response per capture'
      rows.append({'path':r.parent,'bundle':digest,'count':sample['diagnostic']['documentKeyListeners']})
    finally:
     for server,t in servers:server.shutdown();t.join();server.server_close()
    for p in ports:
     with socket.socket() as s:s.settimeout(.3);assert s.connect_ex(('127.0.0.1',p))!=0
    for row in rows:shutil.copytree(row['path'],dst/row['path'].name)
    prod.rename(d/'producer-unavailable')
    assert not any(row['path'].exists() for row in rows)
    def manifest():
     return {str(p.relative_to(dst)):sha(p) for p in sorted(dst.rglob('*')) if p.is_file()}
    start=manifest()
    evidence={}
    for row in rows:
     name=row['path'].name; path=dst/name
     h=json.loads(invoke(dst,'handoff','--run',path,'--json'))
     human=invoke(dst,'handoff','--run',path)
     assert h['runId']==name and h['capture']['finalPhase']=='followup' and h['status']=='ready-for-analysis'
     ints=h['evidence']['snapshotIntegrity']
     assert ints['status']=='verified' and [x['phase'] for x in ints['inputs']]==['baseline','target','followup']
     assert name in human and 'Snapshot integrity: verified' in human
     for q in ints['inputs']:
      p=Path(h['evidence']['snapshots'][q['phase']]);assert p.is_relative_to(path) and sha(p)==q['sha256']
     evidence[name]=ints['inputs']
    def pair(i,j,rc):
     a=rows[i]['path'].name;b=rows[j]['path'].name
     x=json.loads(invoke(dst,'repair-check','--before',dst/a,'--after',dst/b,'--contract',dst/'rule.json','--json',rc=rc))
     assert x['evidence']['before']['inputs']==evidence[a] and x['evidence']['after']['inputs']==evidence[b]
     return {k:x[k] for k in ['verdict','beforeCount','afterCount']}
    yes=pair(0,1,0); no=pair(0,2,3)
    assert yes=={'verdict':'verified-for-rule','beforeCount':8,'afterCount':0}
    assert no=={'verdict':'not-verified','beforeCount':8,'afterCount':8}
    assert manifest()==start
    p={'copiedRuns':3,'verifiedInputDigests':9,'unchangedFiles':len(start),'fixed':yes,'unchanged':no,
       'bundles':[x['bundle'] for x in rows],'producerPathAbsent':True,'fixtureServersStopped':True,'functionalActiveKeyPairAndRealWheel':True,'fixedBytesPerScriptRequest':True}
    print(json.dumps(p),flush=True)

if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O so evidence assertions remain enabled")
    browser = os.environ.get("MEMORY_LAB_CHROME")
    if not browser or BROWSER_VERSION not in subprocess.check_output(
        [browser, "--version"], text=True, timeout=10
    ).strip().split():
        raise RuntimeError("Set MEMORY_LAB_CHROME to Chromium " + BROWSER_VERSION)
    with tempfile.TemporaryDirectory(prefix="memory-lab-openlayers-handoff-") as temp:
        work = Path(temp).resolve()
        prepare(work)
        verify(work)
