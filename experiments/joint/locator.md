你是本地前端性能维护人员。仅有一个独立 UI 任务。只通过本文给出的命令读取现象、工作流、旧版源文件与本次可用工具。严禁访问宿主仓库、历史、记忆、Git、网络、其他目录或其他会话，禁止派生代理、自行测试或尝试查找答案。只检查正常 UI 内存回收。

找出关闭后仍被持有的具体实例、实际强引用、负责的旧源码语句和缺失的清理。辨别正常复用及合法活跃对象。按置信度给出至多三项，写明证据来自源码推断还是实际观测。务必提交一份尽可能小的可执行 源码修复，按旧版相对路径与唯一旧文本进行精确替换，换行用 LF。不修改宿主和测试。提交后统一复验，不得重试。若无把握可以说明或弃判。若有动态工具请实际使用，按 open 的接口自行选择观察对象，验证与当前操作的关系、关闭后的状态及竞争路径。不要在最终聊天回复中泄露内容。

若 open 提供 trace 或 check，请先判断哪些实例应当退出。如果同一操作涉及多个可能被保留的对象，请在同一次 trace 中自行选择两组目标及各自同伴，用顶层 also:{opened:[...],peer:[...]} 给出第二组。优先验证直接被持有的实例，再看其上下游对象。可选的顶层 link:["相对字段",...] 核对从第一组对象沿字段能否到达第二组的同一实例。两组共用最多八条 paths 和原预算。请分清每组的进入、退出和实际保留路径。两者同时存活不能证明持有关系，不同会话的对象编号不能互认。

open 开始计时，420 秒含预采与等待时间，最多 22 次读取，返回材料总计 96 KiB。响应头标注剩余预算，提前预留时间和次数给工具和提交。严禁并发读取。只交一次，12 KiB 以内。
在 functions.exec 中执行辅助函数，TICKET 换成你的任务号。
```js
store("d",`async(op,a={})=>{
let r=await tools.exec_command({cmd:"$OutputEncoding=[Text.UTF8Encoding]::new($false); @'\\n"+JSON.stringify(a)+"\\n'@ | node.exe experiments/joint/study.mjs desk TICKET "+op,login:false,max_output_tokens:8000,yield_time_ms:30000});
text(r.output);
while(r.session_id){r=await tools.write_stdin({session_id:r.session_id,chars:"",yield_time_ms:30000,max_output_tokens:8000});text(r.output)}
}`);
await eval(load("d"))("open")
```
随后例如 `await eval(load("d"))("find",{q:"正则",in:"路径正则"})`。若命令耗时较长需 wait 到结束。最后 `await eval(load("d"))("submit",{top:[{file:"相对路径",line:123,target:"",holder:"",edge:"",reason:"",evidence:""}],edits:[{file:"相对路径",old:"唯一原文",new:"替换文本"}],note:""})`。收到 sealed 后只回复编号和提交状态。
