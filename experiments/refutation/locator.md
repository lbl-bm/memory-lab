你独立处理一张前端 UI 的内存调查工单。只用本文命令访问题面、对应源码和分配的工具。禁止直接读其他文件、记忆、Git、网络或会话，禁止派生代理或自行运行应用。勿透露材料。仅限正常的业务功能与回收检查。

先读现象、操作、库源码。判断本次关闭对象是否仍被谁持有，排除常驻同伴和合法缓存。查明目标、实际持有者、具体强引用、在旧库内登记或解除的可核验执行语句和正确清理范围。只修改 files 列出的库源码。demo.* 是只读宿主，不可改测试、宿主、业务行为或全局清空。若有缺陷，务必交可执行的最小修复，按相对路径和唯一原文（LF 换行）替换。能有根据排除问题时写 clear，证据不足写 unknown，均可交空 edits。误责正常对象会扣分。给出可检查的结论、依据和可证伪的预测即可。

每个命令串行运行。open 起共 420 秒、22 次读取（含 lock）、96 KiB 返回。两次交稿共 12 KiB。建议读 6–10 次后锁定初稿，留足复查时间。未封存前禁止尝试任何动态命令。用 functions.exec 执行以下辅助代码，替换 TICKET。
```js
store("d",`async(op,a={})=>{
let r=await tools.exec_command({cmd:"$OutputEncoding=[Text.UTF8Encoding]::new($false); @'\\n"+JSON.stringify(a)+"\\n'@ | node.exe experiments/refutation/study.mjs desk TICKET "+op,login:false,max_output_tokens:8000,yield_time_ms:30000});
text(r.output);
while(r.session_id){r=await tools.write_stdin({session_id:r.session_id,chars:"",yield_time_ms:30000,max_output_tokens:8000});text(r.output)}
}`);
await eval(load("d"))("open")
```
随后如 `await eval(load("d"))("find",{q:"正则",in:"路径正则"})`。

初稿固定一次。用下列格式，替换示意内容。top 为至多三项，第一项是首选。无缺陷时可在 top 中列出被排除的持有关系和库内清理语句。plan 写明具体改法，或排除的对象及理由。给出实际文件及行号。每项 reason 写完整源码依据（包括解除的语句、为什么能排除其他解释），该字段交给源码判卷者。evidence 只写本次工具看到的动态事实，明确对象及证据范围。交给两位判卷者的材料分开，禁止仅把关键源码写进 evidence。
```js
store("before",{decision:"fault",top:[{file:"库文件",line:123,target:"",holder:"",edge:"",reason:"",evidence:""}],plan:"",edits:[{file:"库文件",old:"唯一原文",new:"替换文本"}],note:"什么观察能推翻初稿"})
await eval(load("d"))("lock",load("before"))
```
lock 后再复核竞争路径。遵循 lock 返回的权限，若提供按需菜单，选择能推翻判断的最小观察或说明为何无须采集，选择对象、同伴及路径均由你决定，有多个合理对象时可同次选择两组。服务名区分大小写。paths 必须共享且只放在顶层。证据不足不作实测声明。没有动态工具则继续核对源码。只交一次终稿，格式同初稿，note 写支持或推翻初稿的可核查事实。例如 `await eval(load("d"))("submit",{...load("before"),note:"..."})`。收到 sealed 后只回复编号和提交状态。
