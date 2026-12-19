import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, chmod, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, delimiter } from 'node:path';
import { desktopArgs, agentArgs, runAgent, tokenUsage } from './agent-runner.js';

const UUID = '00000000-0000-4000-8000-000000000001';
async function fixture(t, lines, suffix = '') {
  const parent = tmpdir(), root = await mkdtemp(join(parent, 'dsh-agent-runner-'));
  t.after(async () => { if (dirname(root) === parent && root.startsWith(join(parent, 'dsh-agent-runner-'))) await rm(root, { recursive:true, force:true }); });
  const exe = join(root,'fake-cli');
  await writeFile(exe, `#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on('end',async()=>{${lines.map(x=>`process.stdout.write(${JSON.stringify(JSON.stringify(x)+'\n')});`).join('')} ${suffix}});\n`);
  await chmod(exe,0o700);
  return { exe, cwd:root, env:{PATH:dirname(process.execPath)+delimiter+process.env.PATH}, permissionMode:'workspace-write', prompt:'Test fixture' };
}

test('Full access runs Claude Code without permission checks; images switch its input to stream-json', () => {
  const full = agentArgs('claude',{cwd:'/project',permissionMode:'danger-full-access'});
  assert.equal(full[full.indexOf('--permission-mode')+1],'bypassPermissions');
  assert.equal(full.includes('--input-format'),false);
  const withImages = agentArgs('claude',{cwd:'/project',permissionMode:'danger-full-access',streamInput:true});
  assert.deepEqual(withImages.slice(0,3),['-p','--input-format','stream-json']);
  const codex = agentArgs('codex',{cwd:'/project',permissionMode:'danger-full-access',threadId:UUID,imagePaths:['/tmp/a.png','/tmp/b.jpg']});
  assert.deepEqual(codex.slice(codex.indexOf('resume')),['resume','--image=/tmp/a.png','--image=/tmp/b.jpg','--json','--skip-git-repo-check',UUID,'-']);
  assert.equal(codex[codex.indexOf('-s')+1],'danger-full-access');
});

test('images reach the CLI: files for Codex (removed afterwards), base64 stream-json for Claude Code', async t => {
  const record = async provider => {
    const done = provider === 'codex'
      ? [{type:'thread.started',thread_id:UUID},{type:'turn.completed',usage:{input_tokens:1}}]
      : [{type:'system',subtype:'init',session_id:UUID},{type:'result',subtype:'success',session_id:UUID,result:'Seen',is_error:false}];
    const conf = await fixture(t,done);
    const log = join(conf.cwd,'seen.json');
    await writeFile(conf.exe,`#!/usr/bin/env node
const fs=require('node:fs');let input='';process.stdin.on('data',d=>input+=d);process.stdin.on('end',()=>{
const images=process.argv.filter(a=>a.startsWith('--image=')).map(a=>a.slice(8));
fs.writeFileSync(${JSON.stringify(log)},JSON.stringify({argv:process.argv.slice(2),input,files:images.map(p=>[p,[...fs.readFileSync(p)]])}));
${done.map(x=>`process.stdout.write(${JSON.stringify(JSON.stringify(x)+'\n')});`).join('')}});
`);
    const images=[{mediaType:'image/png',data:new Uint8Array([1,2,3])},{mediaType:'image/jpeg',data:new Uint8Array([4,5])}];
    await runAgent({...conf,provider,permissionMode:'danger-full-access',prompt:'Describe',reasoningEffort:'high',images,onEvent:async()=>{}});
    return JSON.parse(await readFile(log,'utf8'));
  };
  const codex = await record('codex');
  assert.equal(codex.input,'Describe');
  assert.ok(codex.argv.includes('model_reasoning_effort="high"'));
  assert.deepEqual(codex.files.map(([p,bytes])=>[p.split('.').pop(),bytes]),[['png',[1,2,3]],['jpg',[4,5]]]);
  for (const [p] of codex.files) await assert.rejects(stat(p),{code:'ENOENT'});
  const claude = await record('claude');
  assert.equal(claude.argv[claude.argv.indexOf('--effort') + 1], 'high');
  assert(claude.argv.includes('stream-json') && claude.argv[claude.argv.indexOf('--input-format')+1]==='stream-json');
  const message = JSON.parse(claude.input);
  assert.equal(message.type,'user');
  assert.deepEqual(message.message.content,[{type:'text',text:'Describe'},{type:'image',source:{type:'base64',media_type:'image/png',data:'AQID'}},{type:'image',source:{type:'base64',media_type:'image/jpeg',data:'BAU='}}]);
  const conf = await fixture(t,[]);
  await assert.rejects(runAgent({...conf,provider:'codex',images:[{mediaType:'image/tiff',data:new Uint8Array([1])}],onEvent:async()=>{}}),/images/);
  await assert.rejects(runAgent({...conf,provider:'codex',images:Array.from({length:21},()=>({mediaType:'image/png',data:new Uint8Array([1])})),onEvent:async()=>{}}),/images/);
});

test('a chosen model goes to the CLI, an invalid one is refused', () => {
  const codex = agentArgs('codex',{cwd:'/project',permissionMode:'danger-full-access',model:'gpt-5.6-terra',threadId:UUID});
  assert.deepEqual(codex.slice(codex.indexOf('-C'),codex.indexOf('-C')+4),['-C','/project','-m','gpt-5.6-terra']);
  const claude = agentArgs('claude',{cwd:'/project',permissionMode:'danger-full-access',model:'claude-haiku-5-5'});
  assert.equal(claude[claude.indexOf('--model')+1],'claude-haiku-5-5');
  assert.equal(agentArgs('claude',{cwd:'/project',permissionMode:'danger-full-access'}).includes('--model'),false);
  assert.throws(()=>agentArgs('codex',{cwd:'/project',permissionMode:'danger-full-access',model:'--oops'}),/model/);
});

test('CLI token reports become DSH usage with cached input kept apart', async t => {
  assert.deepEqual({...tokenUsage('codex',{input_tokens:1000,cached_input_tokens:600,output_tokens:50,reasoning_output_tokens:20})},{inputTokens:400,outputTokens:50,totalTokens:1050,cacheReadTokens:600,reasoningTokens:20});
  assert.deepEqual({...tokenUsage('claude',{input_tokens:10,cache_read_input_tokens:900,cache_creation_input_tokens:100,output_tokens:40})},{inputTokens:10,outputTokens:40,totalTokens:1050,cacheReadTokens:900,cacheWriteTokens:100});
  assert.equal(tokenUsage('claude',{}),undefined);
  assert.equal(tokenUsage('codex',undefined),undefined);
  const conf=await fixture(t,[{type:'thread.started',thread_id:UUID},{type:'turn.completed',usage:{input_tokens:7,output_tokens:3}}]);
  const result=await runAgent({...conf,provider:'codex',onEvent:async()=>{}});
  assert.deepEqual({...result.tokens},{inputTokens:7,outputTokens:3,totalTokens:10});
});

test('argv preserves persistence, workspace and safe permission choices', () => {
  const fresh = agentArgs('codex',{cwd:'/project',permissionMode:'workspace-write'});
  assert.deepEqual(fresh,['-c','cli_auth_credentials_store="file"','-a','never','-s','workspace-write','-C','/project','--disable','multi_agent','--disable','multi_agent_v2','exec','--json','--skip-git-repo-check','-']);
  const resume = agentArgs('codex',{cwd:'/project',permissionMode:'read-only',threadId:UUID});
  assert.deepEqual(resume.slice(8),['--disable','multi_agent','--disable','multi_agent_v2','exec','resume','--json','--skip-git-repo-check',UUID,'-']);
  assert(!resume.includes('--ephemeral'));
  const claude = agentArgs('claude',{cwd:'/project',permissionMode:'workspace-write',threadId:UUID});
  assert(!claude.includes('--disable'));
  assert(claude.includes('acceptEdits')); assert(claude.includes('--resume')); assert(!claude.includes('--session-id')); assert(!claude.includes('--no-session-persistence'));
  assert(agentArgs('claude',{cwd:'/project',permissionMode:'read-only'}).includes('plan'));
  assert.throws(()=>agentArgs('codex',{cwd:'/project',permissionMode:'arbitrary'}));
});

test('ordinary subscription chat requests do not create or resume vendor conversations', () => {
  const options={ cwd:'/project',permissionMode:'workspace-write',ephemeral:true };
  assert(agentArgs('codex',options).includes('--ephemeral'));
  assert(agentArgs('claude',options).includes('--no-session-persistence'));
  assert.throws(()=>agentArgs('codex',{ ...options,threadId:UUID }),/resume/i);
});

test('Codex command lifecycle and complete text are ordered and awaited', async t => {
  const conf = await fixture(t,[{type:'thread.started',thread_id:UUID},{type:'turn.started'},{type:'item.started',item:{id:'c1',type:'command_execution',command:'echo hello',status:'in_progress'}},{type:'item.completed',item:{id:'c1',type:'command_execution',command:'echo hello',aggregated_output:'hello',exit_code:0,status:'completed'}},{type:'item.completed',item:{id:'a1',type:'agent_message',text:'Done'}},{type:'turn.completed',usage:{input_tokens:20,output_tokens:5}}]);
  const events=[]; let active=0;
  const result=await runAgent({...conf,provider:'codex',onEvent:async e=>{assert.equal(active++,0);await new Promise(r=>setTimeout(r,1));events.push(e);active--;}});
  assert.equal(result.threadId,UUID); assert.equal(result.text,'Done');
  assert.deepEqual(events.map(e=>e.type),['thread','tool-start','tool-end','text']);
  assert.match(events[2].text,/hello\n\[exit code: 0\]/); assert.equal(events[2].isError,false);
});

test('Claude tool calls, results, and duplicate assistant messages normalize', async t => {
  const assistant={type:'assistant',uuid:'message-1',session_id:UUID,parent_tool_use_id:null,message:{content:[{type:'text',text:'Checking'},{type:'tool_use',id:'t1',name:'Read',input:{file_path:'/project/a'}}]}};
  const conf=await fixture(t,[{type:'system',subtype:'init',session_id:UUID},assistant,assistant,{type:'user',session_id:UUID,message:{content:[{type:'tool_result',tool_use_id:'t1',content:'file text'}]}},{type:'assistant',uuid:'message-2',session_id:UUID,message:{content:[{type:'text',text:'Complete'}]}},{type:'result',subtype:'success',session_id:UUID,result:'Complete',is_error:false,usage:{input_tokens:2}}]);
  const events=[];
  const result=await runAgent({...conf,provider:'claude',onEvent:async e=>events.push(e)});
  assert.equal(result.text,'Checking\n\nComplete');
  assert.deepEqual(events.map(e=>e.type),['thread','text','tool-start','tool-end','text']);
  assert.equal(events[3].name,'Read'); assert.equal(events[3].text,'file text');
});

test('Claude quota events read unifiedWindows from Claude Code 2.1.x', async t => {
  const info = {status:'allowed',resetsAt:1795185000,rateLimitType:'five_hour',
    unifiedWindows:{five_hour:{utilization:0.58,resetsAt:1795185000,status:'allowed'},seven_day:{utilization:0.46,resetsAt:1795528800,status:'allowed'},seven_day_opus:{status:'rejected'},mystery:{utilization:0.1}}};
  const conf=await fixture(t,[{type:'system',subtype:'init',session_id:UUID},{type:'rate_limit_event',session_id:UUID,rate_limit_info:info},{type:'result',subtype:'success',session_id:UUID,result:'Complete',is_error:false}]);
  const events=[];
  await runAgent({...conf,provider:'claude',onEvent:async e=>events.push(e)});
  const quotas=events.filter(e=>e.type==='quota');
  assert.equal(quotas.length,1);
  assert.deepEqual(quotas[0].usage.windows.map(w=>({...w})),[
    {label:'5 часов',usedPercent:58,resetAt:1795185000000},
    {label:'7 дней',usedPercent:46,resetAt:1795528800000},
    {label:'Opus · 7 дней',usedPercent:100},
  ]);
});

test('Claude quota events forward known fresh windows without replacing token usage', async t => {
  const limits = [
    {status:'allowed',rateLimitType:'five_hour',utilization:0.25,resetsAt:1800000000},
    {status:'allowed',rateLimitType:'seven_day',utilization:0.38},
    {status:'rejected',rateLimitType:'seven_day_opus'},
    {status:'allowed',rateLimitType:'five_hour',utilization:1.2},
    {status:'allowed',rateLimitType:'unknown',utilization:0.4},
  ];
  const conf=await fixture(t,[{type:'system',subtype:'init',session_id:UUID},...limits.map(rate_limit_info=>({type:'rate_limit_event',session_id:UUID,rate_limit_info})),{type:'result',subtype:'success',session_id:UUID,result:'Complete',is_error:false,usage:{input_tokens:3}}]);
  const events=[];
  const result=await runAgent({...conf,provider:'claude',onEvent:async e=>events.push(e)});
  const quotas=events.filter(e=>e.type==='quota');
  assert.equal(quotas.length,3);
  assert.deepEqual(quotas[0].usage.windows,[{label:'5 часов',usedPercent:25,resetAt:1800000000000}]);
  assert.deepEqual(quotas[1].usage.windows,[{label:'7 дней',usedPercent:38}]);
  assert.deepEqual(quotas[2].usage.windows,[{label:'Opus · 7 дней',usedPercent:100}]);
  assert(quotas.every(e=>Number.isFinite(e.usage.updatedAt)));
  assert.deepEqual(result.usage,{input_tokens:3});
});

const waitItem = {id:'item_6',type:'collab_tool_call',tool:'wait',sender_thread_id:UUID,receiver_thread_ids:[],agents_states:{},status:'in_progress'};
const codexItem = (type, item) => ({ type: `item.${type}`, item });
async function codexWait(t, items, terminal = true) {
  const conf = await fixture(t, [
    { type:'thread.started', thread_id:UUID }, ...items,
    ...(terminal ? [codexItem('completed',{ id:'reply',type:'agent_message',text:'Готово' }),{ type:'turn.completed' }] : []),
  ]);
  const events = [];
  return { events, run: runAgent({ ...conf, provider:'codex', onEvent:async event=>events.push(event) }) };
}

test('empty Codex waits do not crowd out assistant text', async t => {
  const { events, run } = await codexWait(t, [
    codexItem('started',waitItem), codexItem('updated',waitItem),
    codexItem('completed',{ ...waitItem,status:'completed' }),
  ]);
  assert.equal((await run).text,'Готово');
  assert.deepEqual(events.map(e=>e.type),['thread','text']);
});

test('a wait can report real recipients and results only at completion', async t => {
  const completed = codexItem('completed',{
    ...waitItem, receiver_thread_ids:['worker'], agents_states:{ worker:{ status:'completed',message:'Итог агента' } },status:'completed',
  });
  const { events, run } = await codexWait(t, [codexItem('started',waitItem),completed,completed]);
  await run;
  assert.deepEqual(events.map(e=>e.type),['thread','tool-start','tool-end','text']);
  assert.deepEqual(events[1].args.agents,['worker']);
  assert.match(events[2].text,/Итог агента/);
  assert(!Object.hasOwn(events[1].args,'sender_thread_id'));
});

test('a valid recipient keeps the wait lifecycle visible without a state payload', async t => {
  const item = { ...waitItem, receiver_thread_ids:['worker'] };
  const { events, run } = await codexWait(t, [
    codexItem('started',item), codexItem('updated',item),
    codexItem('completed',{ ...waitItem,status:'completed' }),
  ]);
  await run;
  assert.deepEqual(events.map(e=>e.type),['thread','tool-start','tool-end','text']);
  assert.deepEqual(events[1].args.agents,['worker']);
  assert.match(events[2].text,/не означает завершение/);
});

test('an empty failed wait is visible and marked as an error', async t => {
  const { events, run } = await codexWait(t, [
    codexItem('started',waitItem),codexItem('completed',{ ...waitItem,status:'failed' }),
  ]);
  await run;
  assert.deepEqual(events.map(e=>e.type),['thread','tool-start','tool-end','text']);
  assert.equal(events[2].isError,true);
  assert.match(events[2].text,/ошибкой/);
});

test('a wait with state but no receiver list still renders the worker message', async t => {
  const { events, run } = await codexWait(t, [codexItem('completed',{
    ...waitItem, agents_states:{ worker:{ status:'completed',message:'Проверка завершена' } },status:'completed',
  })]);
  await run;
  assert.deepEqual(events[1].args.agents,['worker']);
  assert.match(events[2].text,/Проверка завершена/);
});

test('an empty completed wait cannot settle the turn', async t => {
  const { events, run } = await codexWait(t, [
    codexItem('started',waitItem),codexItem('completed',{ ...waitItem,status:'completed' }),
  ],false);
  await assert.rejects(run,/terminal/);
  assert.deepEqual(events.map(e=>e.type),['thread']);
});

test('missing terminal result rejects rather than returning false success', async t => {
  const conf=await fixture(t,[{type:'thread.started',thread_id:UUID}]);
  await assert.rejects(runAgent({...conf,provider:'codex',onEvent:async()=>{}}),/terminal/);
});

test('callback failure stops subprocess and propagates', async t => {
  const conf=await fixture(t,[{type:'thread.started',thread_id:UUID}], 'setInterval(()=>{},1000);');
  await assert.rejects(runAgent({...conf,provider:'codex',onEvent:async()=>{throw new Error('Recorder failed')}}),/Recorder failed/);
});

test('cancellation stops process and rejects', async t => {
  const conf=await fixture(t,[{type:'thread.started',thread_id:UUID}], 'setInterval(()=>{},1000);');
  const controller=new AbortController();
  await assert.rejects(runAgent({...conf,provider:'codex',signal:controller.signal,onEvent:async()=>controller.abort()}),/cancelled/);
});

test('malformed JSON fails closed; an oversized unknown event is skipped, not fatal', async t => {
  const malformed=await fixture(t,[], 'process.stdout.write("not-json\\n");');
  await assert.rejects(runAgent({...malformed,provider:'codex',onEvent:async()=>{}}),/malformed/);
  const large=await fixture(t,[], 'process.stdout.write(JSON.stringify({type:"message",text:"x".repeat(1100000)})+"\\n");');
  // The skipped line carried no terminal result, so the turn still has to fail for that reason.
  await assert.rejects(runAgent({...large,provider:'codex',onEvent:async()=>{}}),/terminal turn result/);
});

for (const mb of [1.5, 3]) {
  test(`a ${mb} MB Codex command output closes its tool call and the turn continues`, async t => {
    const started={type:'item.started',item:{id:'c1',type:'command_execution',command:'grep -R x .',status:'in_progress'}};
    const conf=await fixture(t,[{type:'thread.started',thread_id:UUID},started],
      `process.stdout.write(JSON.stringify({type:'item.completed',item:{id:'c1',type:'command_execution',command:'grep -R x .',aggregated_output:'x'.repeat(${mb * 1048576}),exit_code:0,status:'completed'}})+'\\n');`
      + `process.stdout.write(JSON.stringify({type:'item.completed',item:{id:'a1',type:'agent_message',text:'Done'}})+'\\n');`
      + `process.stdout.write(JSON.stringify({type:'turn.completed',usage:{input_tokens:1,output_tokens:1}})+'\\n');`);
    const events=[];
    const result=await runAgent({...conf,provider:'codex',onEvent:async e=>events.push(e)});
    assert.equal(result.text,'Done');
    assert.deepEqual(events.map(e=>e.type),['thread','tool-start','tool-end','text']);
    assert.equal(events[2].id,'c1'); assert.equal(events[2].isError,false);
    assert.match(events[2].text,/output omitted/i);
    assert.ok(events[2].text.length < 1000);
  });
}

test('an oversized Claude Code tool result closes its call', async t => {
  const assistant={type:'assistant',uuid:'m1',session_id:UUID,parent_tool_use_id:null,message:{content:[{type:'tool_use',id:'t1',name:'Bash',input:{command:'cat big.log'}}]}};
  const conf=await fixture(t,[{type:'system',subtype:'init',session_id:UUID},assistant],
    `process.stdout.write(JSON.stringify({type:'user',session_id:'${UUID}',parent_tool_use_id:null,message:{content:[{type:'tool_result',tool_use_id:'t1',content:'y'.repeat(1600000)}]}})+'\\n');`
    + `process.stdout.write(JSON.stringify({type:'result',subtype:'success',session_id:'${UUID}',result:'Read it',is_error:false})+'\\n');`);
  const events=[];
  const result=await runAgent({...conf,provider:'claude',onEvent:async e=>events.push(e)});
  assert.equal(result.text,'Read it');
  const end=events.find(e=>e.type==='tool-end');
  assert.equal(end.id,'t1'); assert.match(end.text,/output omitted/i);
});

test('desktop MCP is scoped to macOS 14+ full access, with the same server for both CLIs', () => {
  for (const provider of ['codex','claude']) {
    for (const mode of ['read-only','workspace-write']) assert.deepEqual(desktopArgs(provider,mode,'darwin','23'),[]);
    for (const [platform,kernel] of [['linux','6'],['darwin','22']]) assert.deepEqual(desktopArgs(provider,'danger-full-access',platform,kernel),[]);
  }
  const [flag,json] = desktopArgs('claude','danger-full-access','darwin','23');
  assert.equal(flag,'--mcp-config');
  const server = JSON.parse(json).mcpServers.dsh_computer;
  assert.equal(server.command,'/usr/bin/swift');
  assert.match(server.args[0],/\/computer-use\.swift$/);
  const codex = desktopArgs('codex','danger-full-access','darwin','23');
  for (const [key,value] of Object.entries(server)) assert.ok(codex.includes('mcp_servers.dsh_computer.'+key+'='+JSON.stringify(value)));
});

test('desktop tool events omit typed text and screenshot bytes', async t => {
  const conf = await fixture(t,[
    {type:'thread.started',thread_id:UUID},
    {type:'item.completed',item:{type:'mcp_tool_call',id:'1',server:'dsh_computer',tool:'computer',arguments:{action:'type',text:'private-input'},status:'completed',result:{content:[{type:'image',data:'private-image'}]}}},
    {type:'item.completed',item:{type:'agent_message',id:'2',text:'Done'}},
    {type:'turn.completed',usage:{input_tokens:1}}
  ]);
  const events = [];
  await runAgent({...conf,provider:'codex',onEvent:event=>events.push(event)});
  assert.doesNotMatch(JSON.stringify(events),/private-/);
  assert.match(events.find(e=>e.type==='tool-end').text,/screenshot/);
});

test('both CLIs use the installed Zen browser via the macOS bridge', () => {
  const args = ['danger-full-access','darwin','23'];
  const browser = JSON.parse(desktopArgs('claude',...args)[1]).mcpServers.dsh_browser;
  assert.equal(browser.command,'/usr/bin/swift');
  assert.match(browser.args[0], /\/computer-use\.swift$/);
  assert.deepEqual(browser.args.slice(1),['--zen']);
  const codex = desktopArgs('codex',...args);
  for (const [key,value] of Object.entries(browser)) assert.ok(codex.includes('mcp_servers.dsh_browser.'+key+'='+JSON.stringify(value)));
});

test('browser events hide form fields and page contents for both providers', async t => {
  const input = {fields:[{value:'private-input'}]};
  const content = [{type:'text',text:'private-page'}];
  for (const provider of ['codex','claude']) {
    const conf = await fixture(t,provider === 'codex' ? [
      {type:'thread.started',thread_id:UUID},
      {type:'item.completed',item:{type:'mcp_tool_call',id:'1',server:'dsh_browser',tool:'browser_fill_form',arguments:input,status:'completed',result:{content}}},
      {type:'item.completed',item:{type:'agent_message',id:'2',text:'Done'}},
      {type:'turn.completed',usage:{input_tokens:1}}
    ] : [
      {type:'assistant',session_id:UUID,message:{content:[{type:'tool_use',id:'1',name:'mcp__dsh_browser__browser_fill_form',input}]}},
      {type:'user',message:{content:[{type:'tool_result',tool_use_id:'1',content}]}},
      {type:'result',subtype:'success',result:'Done',session_id:UUID}
    ]);
    const events = [];
    await runAgent({...conf,provider,onEvent:event=>events.push(event)});
    assert.doesNotMatch(JSON.stringify(events),/private-/);
    assert.equal(events.find(e=>e.type==='tool-end').text,'[browser result]');
  }
});

test('Zen bridge advertises browser controls and rejects non-web navigation', {
  skip: !desktopArgs('claude','danger-full-access').length
}, () => {
  const {command,args} = JSON.parse(desktopArgs('claude','danger-full-access')[1]).mcpServers.dsh_browser;
  const requests = [
    {id:1,method:'tools/list'},
    {id:2,method:'tools/call',params:{name:'browser_zen',arguments:{action:'status'}}},
    {id:3,method:'tools/call',params:{name:'browser_zen',arguments:{action:'navigate',url:'file:///tmp'}}}
  ];
  const input = requests.map(request => JSON.stringify(request)).join('\n') + '\n';
  const [list,status,blocked] = execFileSync(command,args,{input,encoding:'utf8',timeout:45000}).trim().split('\n').map(line => JSON.parse(line).result);
  assert.equal(list.tools[0].name,'browser_zen');
  assert.ok(list.tools[0].inputSchema.properties.action.enum.includes('click'));
  assert.equal(blocked.isError,true);
  const installed = status.content[0].text.match(/Zen installed: (true|false)/);
  assert.ok(installed);
  assert.equal(blocked.content[0].text, installed[1] === 'true'
    ? 'Expected an HTTP(S) URL without credentials'
    : 'Zen is not installed');
});

test('desktop status points to Zen and browser status reports tab controls without activation', {
  skip: !desktopArgs('claude','danger-full-access').length
}, () => {
  const {mcpServers} = JSON.parse(desktopArgs('claude','danger-full-access')[1]);
  for (const [server,name] of [['dsh_computer','computer'],['dsh_browser','browser_zen']]) {
    const {command,args} = mcpServers[server];
    const input = JSON.stringify({id:1,method:'tools/call',params:{name,arguments:{action:'status'}}}) + '\n';
    const {result} = JSON.parse(execFileSync(command,args,{input,encoding:'utf8',timeout:45000}));
    assert.match(result.content[0].text, name === 'computer' ? /mcp__dsh_browser__browser_zen/ : /Zen installed: (true|false), window in front: (true|false).*ctrl\+tab/);
  }
});
