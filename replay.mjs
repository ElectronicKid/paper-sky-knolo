// SPDX-License-Identifier: Apache-2.0
// Build, export, mount, search, read, verify, cite and bind the returned object to its source.
// With no --capture, no part of the checked-out example is written.
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {root,tools,searches,bytes,sha,save,read,json,dump,mkdir,standalone,receiptBytes} from './local.mjs';
import {keys,source,offline,atlas,evidence} from './catalog.mjs';
const {values:{modules,capture}}=parseArgs({options:{modules:{type:'string'},capture:{type:'string'}}});
const dest=capture===undefined ? root : resolve(capture);
const dir=dest, collected={};
const tmp=realpathSync(mkdtempSync(join(tmpdir(),'paper-sky-')));
if (capture!==undefined) {
  assert(capture.length,'--capture needs a new directory');
  mkdir(dest);
}
const control={broad:['all',3],partial:['partial',3],empty:['none',0]};
const items=Object.keys(searches);

function bind(receipt, expected, pin, output) {
  assert.equal(receipt.imageId,'files');
  assert.deepEqual(receipt.caller,{agentId:'observatory',sessionId:'paper-sky'});
  assert.equal(receipt.query,expected);
  assert.equal(receipt.stateRoot,pin.stateRoot);
  assert.equal(receipt.byteSha256,pin.byteSha256);
  const summary=output.receipts[0];
  assert.equal(receipt.match,summary.match);
  assert.equal(receipt.hitCount,output.hits.length);
  assert.equal(receipt.queryResult.planRoot,summary.planRoot);
  assert.equal(receipt.queryResult.resultRoot,summary.resultRoot);
  assert.equal(receipt.queryResult.stateRoot,pin.stateRoot);
  assert.equal(receipt.queryResult.plan.limit,3);
  const ids=output.hits.map(h=>h.objectId);
  assert.deepEqual(receipt.queryResult.hits,ids.map(objectId=>({objectId,kind:'chunk'})));
  assert.deepEqual(receipt.returned.map(h=>h.objectId),ids);
}

async function run() {
  const t=tools(tmp,modules);
  const {pin,image,policy}=t.build();
  const archive=join(dir,'sky.v5');
  if(capture) {
    save(archive,image); dump(join(dir,'pin.json'),pin); dump(join(dir,'policy.json'),policy);
  }
  assert.deepEqual(pin,json(join(dir,'pin.json')));
  assert.deepEqual(policy,json(join(dir,'policy.json')));
  assert(image.equals(bytes(archive)),'Image does not reproduce');
  const c=await t.connect(pin,bytes(archive),policy);
  const audit={}, exact=new Map(),controls=[];
  try {
    for(const [key,query] of Object.entries(searches)) {
      const result=await c.call('knolo_search',{query,limit:3});
      assert.equal(result.receipts.length,1);
      const [meta]=result.receipts;
      assert.equal(meta.stateRoot,pin.stateRoot);
      assert.deepEqual([meta.match,result.hits.length],control[key]||['all',1],key);
      const hitIds=[];
      for(const hit of result.hits) {
        for(const k of Object.keys(meta)) assert.equal(hit[k],meta[k]);
        const {objectId,imageId,stateRoot}=hit;
        const g=await c.call('knolo_get',{objectId,imageId,stateRoot});
        assert.deepEqual([g.imageId,g.objectId,g.stateRoot,g.kind],['files',objectId,pin.stateRoot,'chunk']);
        if (keys.includes(key)) {
          assert.equal(g.content,source(key),'Pack/source mismatch: '+key);
          assert(!exact.has(objectId),'Ambiguous direct query');
          exact.set(objectId,key);
        } else {
          assert.equal(g.content,source(exact.get(objectId)));
        }
        hitIds.push(objectId);
      }
      if(control[key]) controls.push(hitIds);
      const fresh=join(tmp,key+'.json'), archived=join(tmp,'saved-'+key+'.json');
      t.exportReceipt(meta.receiptId,c.config,fresh);
      const live=t.verify(fresh,c.data,pin);
      assert.equal(live.verify.receiptId,meta.receiptId);
      const {receipt}=json(fresh);
      bind(receipt,query,pin,result);
      if(capture) {
        if(standalone(key)) save(join(dir,key+'.receipt.json'),bytes(fresh));
        else collected[key]=json(fresh);
        save(archived,bytes(fresh));
      } else save(archived,receiptBytes(key,dir));
      // Recorded IDs, timestamps and bundle hashes may differ. Query semantics must not.
      audit[key]=capture ? live : t.verify(archived,c.data,pin);
      const frozen=json(archived).receipt;
      assert.equal(audit[key].verify.receiptId,frozen.receiptId);
      bind(frozen,query,pin,result);
      console.log(key.padEnd(10),meta.match.padEnd(7),hitIds.length,'hit(s), bound');
    }
  } finally {await c.close();}
  assert.equal(exact.size,keys.length);
  assert.deepEqual(controls[0],controls[1],'Control rankings changed');
  if(capture) dump(join(dir,'other-receipts.json'),collected);
  if(capture) dump(join(dir,'audit.json'),audit);
  assert.deepEqual(json(join(dir,'audit.json')),audit);
  const cat=offline(dir), page=join(dest,'atlas.js');
  if(capture) {
    save(page,atlas(cat));
    for(const key of items) assert.equal('sha256-'+sha(receiptBytes(key,dir)),audit[key].cite.bundleSha256);
  }
  assert.equal(read(page),atlas(cat));
  assert.equal(new Set(Object.values(audit).map(x=>x.verify.receiptId)).size,items.length);
  console.log('PASS |',exact.size,'direct sources |',controls.length,'controls |',items.length,
    capture ? 'receipts captured' : 'archived + '+items.length+' live receipts verified and cited');
  console.log(JSON.stringify(pin));
  if(!capture) assert.equal(dir,evidence);
}
try {await run();}
finally {
  // Only this invocation's isolated scratch tree, never the archive or capture destination.
  rmSync(tmp,{recursive:true,force:true});
}
