// SPDX-License-Identifier: Apache-2.0
// Pinned local CLIs only. The child environment uses an isolated home and includes no inherited credentials.
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {spawn, execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export const root = dirname(fileURLToPath(import.meta.url));
export const bytes = path => readFileSync(path);
export const read = path => readFileSync(path, 'utf8');
export const json = path => JSON.parse(read(path));
export const sha = data => createHash('sha256').update(data).digest('hex');
export const save = (path, data) => writeFileSync(path,data,{flag:'wx',mode:0o600});
export const dump = (path, obj) => save(path,JSON.stringify(obj,null,2)+'\n');
export const mkdir = dir => mkdirSync(dir,{mode:0o700});
export const ids=['drift','glint','orbit','prism','flare','crane','ripple','dawn','tide'];
export const searches = {
  stagebook:'stagebook edition', ...Object.fromEntries(ids.map(id=>[id,'starplate '+id])),
  broad:'starplate', partial:'starplate marigold', empty:'marigold'
};
export const versions={cli:'6.2.11',mcp:'0.2.4',box:'0.1.2',core:'6.2.4',tools:'0.2.2'};
const programs={cli:'cli/bin/knolo.mjs',mcp:'mcp/bin/knolo-mcp.mjs',box:'box/bin/knolo-box.mjs'};

// Recreate the exact Box input files in scratch space, with no ambient repository scan.
export function notebook() {
  const text=read(join(root,'SCORES.md')).replaceAll('\r\n','\n');
  const parts=text.split(/\n<!-- scores\/([a-z]+)\.md -->\n/);
  const names=['stagebook',...ids];
  assert.equal(parts.length,1+names.length*2);
  const sheets=new Map();
  for (let i=0; i<names.length; i++) {
    const key=parts[1+2*i], body=parts[2+2*i];
    assert.equal(key,names[i]);
    assert(body.endsWith('\n') && body.startsWith('# Paper Sky / '));
    sheets.set(key,body);
  }
  return sheets;
}

// Keep two standalone CLI examples. Store the other eleven records together, serialized
// exactly as the CLI emits them (two-space JSON indentation, one trailing LF).
export const standalone=k=>k==='drift'||k==='stagebook';
export function receiptBytes(key,dir=root) {
  assert(Object.hasOwn(searches,key));
  if(standalone(key)) return bytes(join(dir,key+'.receipt.json'));
  const corpus=json(join(dir,'other-receipts.json'));
  assert.deepEqual(Object.keys(corpus).sort(),Object.keys(searches).filter(k=>!standalone(k)).sort());
  return Buffer.from(JSON.stringify(corpus[key],null,2)+'\n');
}

export function tools(tmp, external) {
  const mods=realpathSync(external||join(root,'node_modules'));
  const lib=join(mods,'@knolo');
  for (const [p,v] of Object.entries(versions))
    assert.equal(json(join(lib,p,'package.json')).version,v,'Check @knolo/'+p+' version');
  const home=join(tmp,'home');
  mkdir(home);
  const env={HOME:home,USERPROFILE:home,TMPDIR:tmp,TMP:tmp,TEMP:tmp,LANG:'C'};
  const opts={cwd:tmp,env,timeout:15000,encoding:'utf8',maxBuffer:2**20};
  const args=(key,params)=>['--permission','--allow-fs-read='+mods,'--allow-fs-read='+root,
    '--allow-fs-read='+tmp,'--allow-fs-write='+tmp,join(lib,programs[key]),...params];
  const run=(key,...params)=>JSON.parse(execFileSync(process.execPath,args(key,params),opts));

  function build() {
    const src=join(tmp,'scores'), files=notebook();
    mkdir(src);
    for(const [k,value] of files) save(join(src,k+'.md'),value);
    const cfg=join(tmp,'box.json'), output=join(tmp,'out'), share=join(tmp,'clean');
    dump(cfg,{output,agentId:'observatory',agents:['observatory'],sessionId:'paper-sky',
      grokHome:home,autoRebuild:false,scopes:{
        files:{roots:[src]},skills:{roots:[]},memory:{roots:[]},transcripts:{roots:[]}
      }});
    const summary=run('box','build','--config',cfg);
    assert.deepEqual(summary.map(s=>[s.id,s.pinMatches,s.stale]),[['files',true,false]]);
    const exp=run('box','export','--config',cfg,'--out',share,'--license','Apache-2.0');
    assert(exp.ok && exp.images.length===1 && exp.images[0].scope==='files');
    assert.deepEqual([exp.overrides,exp.confirmations,exp.findings],[[],[],[]]);
    const {sha256,stateRoot,chunks}=exp.images[0];
    assert.equal(chunks,files.size);
    const image=bytes(join(share,'files.v5'));
    assert.equal(sha(image),sha256);
    return {image,policy:json(join(output,'policy.json')),pin:{byteSha256:sha256,stateRoot}};
  }

  // One outstanding request. The adapter reads only the small synthetic mount it created.
  async function connect(pin,image,policy) {
    const data=join(tmp,'sky.v5'), file=join(tmp,'policy.json'), config=join(tmp,'mcp.json');
    save(data,image); dump(file,policy);
    dump(config,{agentId:'observatory',sessionId:'paper-sky',auditDir:join(tmp,'audit'),
      mounts:[{id:'files',path:data,sha256:pin.byteSha256,stateRoot:pin.stateRoot,
        policyPath:file,agents:['observatory'],principal:'box:reader'}]});
    const proc=spawn(process.execPath,args('mcp',['--config',config]),
      {cwd:tmp,env,stdio:['pipe','pipe','inherit'],timeout:180000});
    const exited=once(proc,'close');
    const stdout=createInterface({input:proc.stdout,crlfDelay:Infinity})[Symbol.asyncIterator]();
    let id=0;
    const send=x=>proc.stdin.write(JSON.stringify({jsonrpc:'2.0',...x})+'\n');
    async function rpc(method,params) {
      send({id:++id,method,params});
      const line=await stdout.next();
      assert(!line.done,'MCP ended early');
      const msg=JSON.parse(line.value);
      assert(msg.id===id && !msg.error,'MCP request refused');
      return msg.result;
    }
    async function call(name,params) {
      const result=await rpc('tools/call',{name,arguments:params});
      assert(!result.isError,'Local '+name+' failed');
      return JSON.parse(result.content[0].text);
    }
    try {
      const intro=await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},
        clientInfo:{name:'paper-sky',version:'1.0.0'}});
      assert.equal(intro.serverInfo.version,versions.mcp);
      send({method:'notifications/initialized',params:{}});
      const {results}=await call('knolo_verify',{});
      assert.equal(results.length,1);
      assert(results[0].valid && results[0].imageId==='files');
      for (const [k,v] of Object.entries(pin)) assert.equal(results[0][k],v);
    } catch (e) {proc.kill(); throw e;}
    return {data,config,call,async close() {
      proc.stdin.end(); const [code]=await exited; assert.equal(code,0,'MCP exit');
    }};
  }

  function exportReceipt(id,config,file) {
    assert(/^qr_[a-f0-9]{24}$/.test(id));
    const r=run('cli','receipt','export',id,'--config',config,'--out',file);
    assert(r.ok);
  }
  function verify(file,data,pin) {
    const checked=run('cli','receipt','verify',file,'--pack',data);
    const cited=run('cli','receipt','cite',file,'--pack',data);
    assert(checked.ok && checked.decision==='allow' && checked.integrity==='record-and-replay');
    assert.equal(cited.bundleSha256,'sha256-'+sha(bytes(file)));
    assert.deepEqual(cited.pack,pin);
    for (const [k,v] of Object.entries(pin)) assert.equal(checked[k],v);
    return {verify:checked,cite:cited};
  }
  return {build,connect,exportReceipt,verify};
}
