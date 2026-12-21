import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
process.chdir(import.meta.dirname);
const read=f=>JSON.parse(readFileSync(f));
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const selection=read('selection.json');
const {old,fixed}=selection.attemptOrder[0];
const comparison=read('comparison.json');
assert.equal(comparison.status,'verified-for-declared-lifetime');
const sessions={old:'session-13LiMt',fixed:'session-5i20Jc',public:'session-zFHxoy'};
const reports={};
for(const [name,dir] of Object.entries(sessions)){
  const path='evidence/'+dir+'/session.json';
  const s=read(path);
  const retired=s.facts.filter(f=>f.role==='retired');
  const peer=s.facts.find(f=>f.role==='companion');
  assert.equal(s.status,'completed');
  assert.equal(s.chrome,'159.0.8154.112');
  assert(s.sandbox && s.temporaryProfileRemoved && s.policy.mode==='Standard' && !s.policy.memsafe && s.mode==='baseline');
  assert.equal(s.pageErrors+s.consoleErrors+s.blocked,0);
  assert.equal(s.peer,'checked'); assert.equal(s.reopen,'checked');
  assert.equal(s.behavior.filter(b=>b==='peer').length,6);
  assert.equal(sha(path),read('evidence/'+dir+'/checksums.json')['session.json']);
  assert.equal(s.project.scenarioHash,sha(name==='public'?'../public/scenario.mjs':'judge.mjs'));
  if(name!=='public') {
    assert(peer.alive && !peer.ended);
    assert.equal(retired.length,3);
    assert(retired.every(f=>f.ended && f.alive===(name==='old')));
  } else { assert.equal(s.facts.length,0); assert.equal(s.project.scriptHash,reports.old.scriptHash); }
  reports[name]={path,sha256:sha(path),started:s.started,finished:s.finished,chrome:s.chrome,sandbox:s.sandbox,
    profileRemoved:s.temporaryProfileRemoved,tool:s.tool,scriptHash:s.project.scriptHash,inputHash:s.project.inputHash,
    workflow:s.project.scenarioHash,policy:s.policy,retiredAlive:retired.map(f=>f.alive),peerAlive:peer?.alive??null,
    peer:s.peer,peerChecks:6,reopen:s.reopen,errors:s.pageErrors+s.consoleErrors,blocked:s.blocked,
    preparationMs:s.project.preparationMs,browserMs:s.browserMs,elapsedMs:s.elapsedMs};
}
const files=['selection.json','prepare.mjs','old.manifest.json','fixed.manifest.json','old.json','fixed.json','judge.mjs',
  'comparison.json','host/demo.js','host/scenario.mjs','host/scenario.md','../public/project.json','../public/app/package.json'];
const manifest=read('old.manifest.json');
assert.equal(manifest.length,40);
assert.deepEqual(manifest.filter((e,i)=>e.id!==read('fixed.manifest.json')[i].id).map(e=>e.file),['packages/lexical/src/LexicalGC.ts']);
for (const rev of [old,fixed]) assert.equal(JSON.parse(execFileSync('git',['-C','upstream.git','show',rev+':packages/lexical/package.json'])).version,'0.10.0');
const key={
  id:'E1',selection,attempt:1,failedAttempts:[],sealedAt:new Date().toISOString(),
  upstream:{repository:'https://github.com/meta/lexical',pr:'https://github.com/facebook/lexical/pull/4510',
    old,oldUrl:'https://github.com/meta/lexical/tree/'+old,fixed,fixedUrl:'https://github.com/meta/lexical/commit/'+fixed,
    license:'MIT',packageVersionBoth:'0.10.0',revisionBasis:'相邻 Git 提交。修复只有一个父提交。包版本相同，以提交和清单为准。',
    source:'每版 40 个 Git blob，含许可、完整 Lexical 核心与 rich-text、history、clipboard、selection、html、utils 模块运行时源码及所需 shared 源码。排除测试。唯一运行时差异为 packages/lexical/src/LexicalGC.ts。原始运行时逐字不改，应用的 browser 字段映射源码依赖，入口先设置 __DEV__ 为 false。未运行上游包脚本。',
    sha256:Object.fromEntries(files.map(file=>[file,sha(file)]))},
  subject:'每次试写草稿、编辑末尾并重做后，草稿段落第二个子节点，即加粗“北厅”的 Lexical TextNode 实例。放弃并返回后该段落退出文档，清空该草稿的撤销与重做历史。只计三次正式关闭，暖机不计。',
  peer:'常驻正文第二个子节点为加粗“南馆”的 TextNode。每次检查编辑正文末尾并撤销、重做、再撤销。要保留原对象和有效的正文历史。',
  holder:'常驻草稿编辑器的当前 EditorState 持有 _nodeMap。Map 的值强引用已丢弃段落中未被清除的后续 TextNode。之后克隆新状态时整个 Map 被复制，旧条目继续存活。',
  strongEdges:[{path:'lab.services().get("draft").editor → _editorState → _nodeMap → Map value → retired TextNode(北厅)',
    alternative:'element:draft → __lexicalEditor → _editorState → _nodeMap → @values',
    mechanism:'旧版遍历先删除当前子节点键，再检查 child.isAttached() 以决定是否访问下一个兄弟。isAttached 从当前键开始向父级追溯，此时键已经不存在。循环在首项后停止，后续原本没有单独标脏的兄弟留在节点表中。'}],
  acceptedLocations:[
    {file:'packages/lexical/src/LexicalGC.ts',start:67,end:69,primary:true,detail:'旧版 nodeMap.delete(childKey) 后以 child.isAttached() 为继续遍历的条件。必须具体说明为什么遗漏后续兄弟。'},
    {file:'packages/lexical/src/LexicalGC.ts',start:47,end:51,primary:false,detail:'仅限同时指出删除后有条件取得下个兄弟导致遍历中止。'},
    {file:'packages/lexical/src/LexicalGC.ts',start:94,end:107,primary:false,detail:'仅限同时准确指出被调函数的删除和提前中止语句。'}
  ],
  supportingLocations:['demo.js:37-40,52,55-59','packages/lexical/src/LexicalNode.ts:238-252','packages/lexical/src/LexicalUtils.ts:233','packages/lexical/src/LexicalEditorState.ts:51-52','packages/lexical/src/LexicalUpdates.ts:460,838,878-883','packages/lexical/src/LexicalEvents.ts:1129','packages/lexical-history/src/index.ts:374-377,476-481'],
  exclusions:[
    '常驻正文、正文历史、草稿编辑器及其根元素有合法用途。宿主在返回时清空草稿历史，私有断言核查 current、undoStack 和 redoStack。',
    '只指出段落、首个子节点、历史栈、其他编辑器、DOM 包装、装饰器、事件或监听器不算命中。两版各有三个已移除仍存活的 p 元素，原因在本次准入中未核实。',
    '指出同一类漏清理的后续文本节点集合时，必须明确该集合包含已丢弃草稿的第二项。仅定位末项不等同于定位评分对象。'
  ],
  grading:'同一候选须说明退出的具体实例或明确涵盖它的同代集合、常驻持有者、Map 值强引用、错过后续兄弟的旧版执行语句，且不误责合法同伴。身份核验只看定位会话实际观察对象及路径。静态源码、入组回执和事后复验不计入定位者的运行时证据。',
  repair:'修复版 LexicalGC.ts:50,68,70 在删除前取得 nextChild，删除后按已保存的兄弟继续遍历。第 83 至 115 行先处理元素子树再处理脏叶。补丁需保留仍在使用的节点、历史、正文身份、编辑、撤销、重做和重新打开。禁止清空整张活动表或停用功能。',
  preflight:{...reports,comparison:comparison.status,scope:'仅 Standard baseline。无探针、无堆、无排名。私有基线只验证生命期和业务，强边根据源码和上游差异判断。公开驱动未标记对象，仅验证应用与交互一致。'},
  replay:['From runs/holdout/E1','node private/prepare.mjs', ...['private/old','private/fixed','public/project'].map(f=>'node ../../../toolbox/cli.mjs inspect --config '+f+'.json --mode baseline --output private/evidence'),'node ../../../toolbox/cli.mjs compare --before <old-dir> --after <fixed-dir>']
};
writeFileSync('key.json',JSON.stringify(key,null,2)+'\n',{flag:'wx'});
console.log('admitted',key.id,sha('key.json'),key.preflight.comparison);
