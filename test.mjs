// SPDX-License-Identifier: Apache-2.0
// Fast local checks. Uses the archived references. See replay.mjs for the official CLI pass.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import sky from './engine.js';
import {batch,checked,oracle,score,task} from './grade.mjs';
import {judge,reference} from './plan.mjs';
import {ids,json,searches,sha,receiptBytes} from './local.mjs';
import {evidence} from './catalog.mjs';

const data=checked();
let count=0;
function test(name,check) {
  check(); console.log('ok', ++count,'-',name);
}
const run=id=>oracle(data,id);
const ref=id=>data.refs[id];
const audit=json(join(evidence,'audit.json'));
const bundle=k=>JSON.parse(receiptBytes(k));
const domain={
  drift:[2,3,4,1,3],glint:[2,2,4,0,2],orbit:[3,5,5,0,0],
  prism:[2,4,6,0,6],flare:[2,3,3,0,0],crane:[3,5,5,5,5],
  ripple:[2,4,4,6,6],dawn:[3,3,3,0,0],tide:[3,5,5,4,4]
};
test('thirteen distinct records, all cited',()=>{
  assert.equal(new Set(Object.values(audit).map(x=>x.verify.receiptId)).size,13);
  for(const [k,q] of Object.entries(searches)) {
    const {receipt}=bundle(k), pair=audit[k];
    assert.equal(receipt.query,q);
    assert.equal(receipt.receiptId,pair.verify.receiptId);
    assert.equal(pair.cite.bundleSha256,'sha256-'+sha(receiptBytes(k)));
    assert.deepEqual(pair.cite.pack,data.pin);
    assert.equal(pair.verify.integrity,'record-and-replay');
  }
});
test('same ranked hits do not imply the same match quality',()=>{
  const [a,b,c]=['broad','partial','empty'].map(k=>bundle(k).receipt);
  assert.deepEqual(a.queryResult.hits,b.queryResult.hits);
  assert.notEqual(a.queryResult.planRoot,b.queryResult.planRoot);
  assert.deepEqual([a,b,c].map(r=>[r.match,r.hitCount]),[['all',3],['partial',3],['none',0]]);
});
test('exact query, source and references are paired',()=>{
  for(const k of ids) {
    const t=task(data,k);
    assert(t.rules.startsWith('source: scores/stagebook.md\n'));
    assert(t.observation.startsWith('source: scores/'+k+'.md\n'));
    assert.equal(t.references.rules.objectId,ref('stagebook').objectId);
    assert.equal(t.references.observation.bundleSha256,ref(k).bundleSha256);
    assert.equal(run(k).references.observation.objectId,ref(k).objectId);
  }
});
test('reference answers match hand targets',()=>{
  for(const k of ids) {
    const a=run(k);
    assert.deepEqual([...a.cost,a.decide.reads,a.reserve.reads],domain[k]);
    assert(score(data,a).ok);
  }
});
test('one read decides drift but does not reserve it',()=>{
  const a=run('drift');
  assert.deepEqual(a.decide.first,['D1']);
  const board=['000?','01??'];
  assert.equal(sky.assess(sky.put(board,'D1','1'),2).some,false);
  const dark=sky.assess(sky.put(board,'D1','0'),2);
  assert(dark.every && !dark.fixed && dark.reserve.reads===2);
  assert.equal(board[0],'000?');
});
test('odd cycle: no triangle, budget impossible',()=>{
  const orbit=data.plates.find(p=>p.plate==='orbit');
  const a=sky.assess(orbit.frames,2);
  assert.deepEqual(a.conflicts.sort(),['AB','AE','BC','CD','DE']);
  assert.deepEqual(a.decide,{reads:0,first:[]});
  assert(!a.some);
});
test('a global guarantee need not supply a panel',()=>{
  assert.deepEqual(run('glint').fits,[true,true,false]);
  assert.deepEqual(run('prism').fits,[true,true,false]);
});
test('active dialogue has exactly two optimal opening moves',()=>{
  assert.deepEqual(run('tide').decide.first,['B1','C1']);
  const a=run('tide');
  a.decide.first.reverse();
  assert(score(data,a).ok);
  assert.equal(a.decide.first[0],'C1','input order changed');
});
test('reject valid wrong-plate receipt, valid broad receipt and swapped role',()=>{
  const a=run('drift');
  a.references.observation=run('glint').references.observation;
  assert.deepEqual(score(data,a).errors,['evidence']);
  a.references.observation=run('drift').references.observation;
  a.references.observation.bundleSha256=audit.broad.cite.bundleSha256;
  assert.deepEqual(score(data,a).errors,['evidence']);
  a.references.observation=a.references.rules;
  assert.deepEqual(score(data,a).errors,['evidence']);
});
test('reject crossed receipt pairs, bad claims, or wrong optimal plans independently',()=>{
  const a=run('glint');
  a.fits[2]=true;
  assert.deepEqual(score(data,a).errors,['quantifiers']);
  a.cost[2]=2;
  a.reserve.reads=0;
  a.reserve.first=[];
  assert.deepEqual(score(data,a).errors,['bounds','quantifiers','reserve-depth','reserve-first']);
  const b=run('tide');
  b.decide.first=['B1','B1'];
  b.references.rules.objectId=ref('tide').objectId;
  assert.deepEqual(score(data,b).errors,['evidence','decide-first']);
});
test('reject answer coercion, extra text fields and duplicate or missing cases',()=>{
  const a=run('dawn');
  a.cost[0]='3';
  a.decide=null;
  a.comment='outside schema';
  assert.deepEqual(score(data,a).errors,['shape','bounds','decide-format']);
  const lines=ids.map(k=>JSON.stringify(run(k)));
  const gold=batch(data,lines);
  assert(gold.ok && gold.correct===9);
  assert(!batch(data,[]).ok);
  assert(!batch(data,lines.slice(1)).ok);
  assert(!batch(data,[lines[0],lines[0],...lines.slice(2)]).ok);
  assert(!batch(data,['null','{}','{}','{','NaN']).ok);
  assert(!batch(data,[' '.repeat(17000)]).ok);
});
test('reject malformed plates and out-of-domain coordinates',()=>{
  for(const board of [[],[''],['0','11'],['0X'],['012'],[null],['?'.repeat(8)],Array(2)])
    assert.throws(()=>sky.assess(board,1));
  for(const k of [0,1.1,3,'1',Infinity]) assert.throws(()=>sky.assess(['11'],k));
  for(const c of ['B1','A0','B8','ZZ',[],['A1']]) assert.throws(()=>sky.put(['?'],c,'1'));
  assert.throws(()=>sky.put(['?'],'A1',1));
  assert.throws(()=>sky.assess(['?????','?????'],2),/nine/);
});
test('complementing each bit keeps all costs and optimal opening cells',()=>{
  for(const p of data.plates) {
    const flipped=p.frames.map(f=>f.replace(/[01]/g,x=>x==='1'?'0':'1'));
    const a=sky.assess(flipped,p.budget);
    assert.deepEqual([a.best,a.adapt,a.lock],run(p.plate).cost);
    for(const k of ['decide','reserve']) assert.deepEqual(a[k],run(p.plate)[k]);
  }
});
test('run both reference trees in all 33,007 worlds, including the fixed panel at each leaf',()=>{
  let tested=0;
  for(const plate of ids) for(const goal of ['decide','reserve']) {
    const report=judge(data,plate,goal,reference(data,plate,goal));
    assert(report.ok && report.sound);
    assert.equal(report.worstReads,run(plate)[goal].reads);
    tested+=report.worlds;
  }
  assert.equal(tested,66014);
});
test('an incorrect decision yields a concrete counterexample and path',()=>{
  const r=reference(data,'drift','decide');
  r.tree.lit='fits';
  const report=judge(data,'drift','decide',r);
  assert.equal(report.error,'a-restoration-fails');
  assert.deepEqual(report.path,['D1=1']);
  assert.deepEqual(report.counterexample,{frames:['0001','0100'],requiredChannels:3});
  r.tree.dark='impossible';
  assert.equal(judge(data,'drift','decide',r).error,'a-restoration-fits');
});
test('a fixed panel that works on one restoration can fail on another',()=>{
  const r=reference(data,'glint','reserve');
  r.tree={groups:['AB','CD']};
  const result=judge(data,'glint','reserve',r);
  assert.equal(result.error,'these-stars-diverge');
  assert.equal(result.frame,1);
  assert.equal(result.counterexample.requiredChannels,2);
  r.tree={groups:['AC','BD','D']};
  assert.equal(judge(data,'glint','reserve',r).error,'invalid-partition');
  r.tree='fits';
  assert.equal(judge(data,'glint','reserve',r).error,'wrong-leaf');
});
test('separate correctness from efficiency, reject repeated reads and cross-task evidence',()=>{
  const r=reference(data,'drift','decide');
  r.tree.dark={read:'C2',dark:'fits',lit:'fits'};
  const result=judge(data,'drift','decide',r);
  assert(!result.ok && result.sound && result.worstReads===2 && result.optimal===1);
  assert.equal(result.error,'unnecessary-reads');
  r.tree.dark.read='D1';
  assert.equal(judge(data,'drift','decide',r).error,'not-unread');
  assert.equal(judge(data,'drift','reserve',r).error,'wrong-task');
  r.references.observation=run('tide').references.observation;
  assert.equal(judge(data,'drift','decide',r).error,'evidence');
});
test('different optimal trees and group orders count equally',()=>{
  const r=reference(data,'glint','reserve');
  r.tree={read:'D1',
    dark:{read:'B1',dark:{groups:['C','DAB']},lit:{groups:['DA','CB']}},
    lit:{read:'B1',dark:{groups:['DC','BA']},lit:{groups:['CBD','A']}}};
  const report=judge(data,'glint','reserve',r);
  assert(report.ok && report.worlds===4);
});
console.log('PASS |',count,'checks');
