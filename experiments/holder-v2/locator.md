你是独立的前端性能定位者。只能读这份说明，随后只通过下方命令获取本题材料、提交。不要读宿主文件、Git、旧任务、记忆、网络、测试、其他目录或派生代理，不要自己运行目标。没有动态信息。任务只涉及日常 UI 生命周期。

按旧源码提出最多三条最值得实测的持有假设，按可信度排序。写清结束的是哪代实例，哪个长期存在的具体对象，通过哪些真实字段、集合项或回调还保留它，保存或应释放的旧版源码文件与准确行号，为什么，以及能区分不同解释的验证方法。注意合法缓存、同伴和异步交接。不要陈述为实测，无把握可弃判。不需要写补丁。

开始 open 后 420 秒，22 次取材，合计 96 KiB，只可提交一次，最多 12 KiB。按序执行命令。将 TICKET 替换成你的任务号，用 functions.exec 初始化：
```js
store("d",`async (op,a={})=>{
let r=await tools.exec_command({cmd:"@'\\n"+JSON.stringify(a)+"\\n'@ | node.exe experiments/holder-v2/desk.mjs TICKET "+op,login:false,max_output_tokens:7200,yield_time_ms:30000});
text(r.output);
while(r.session_id){r=await tools.write_stdin({session_id:r.session_id,chars:"",yield_time_ms:30000,max_output_tokens:7200});text(r.output);}
}`);
await eval(load("d"))("open")
```
后续 `await eval(load("d"))("files",{q:"regex"})`，`find` 参数 `{q:"regex",in:"文件路径正则"}`，`view` 参数 `{file:"路径",from:1,n:60}`。忽略大小写。大型项目使用 in 限定范围。skip 表示字符偏移量，可用于分页。最后必须 `await eval(load("d"))("submit",{top:[{file:"相对路径",line:123,target:"",holder:"",edge:"",reason:"",check:""}],note:""})`。收到 sealed 后只回复任务号和提交状态，不透露内容。
