// SPDX-License-Identifier: Apache-2.0
// Bind the observed text and the two references an answer must carry.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {sha,bytes,ids,searches,root,json,notebook,receiptBytes} from './local.mjs';

export const keys=['stagebook',...ids];
export const evidence=root;
export function observation(id,markdown) {
  const chunks=markdown.split('\n\n');
  assert.equal(chunks.length,4);
  const [headline,,question,block]=chunks;
  const m=block.match(/^```json\n(.+)\n```$/);
  assert(m, 'Missing observation block');
  const data=JSON.parse(m[1]);
  assert.equal(data.plate,id);
  assert.equal(headline,'# Paper Sky / Plate '+String(ids.indexOf(id)+1).padStart(2,'0')+' / '+id.toUpperCase());
  return {...data,question};
}

export function source(id) {
  assert(keys.includes(id));
  const body=notebook().get(id);
  const loc='source: scores/'+id+'.md\nlocator: lines 1-'+body.split('\n').length;
  return loc+'\n\n'+body.trimEnd();
}

// Requires rechecking the archive with replay.mjs if the distribution is untrusted.
// These consistency checks alone are NOT a Knolo verification.
export function offline(directory=evidence) {
  const pin=json(join(directory,'pin.json'));
  assert.equal(sha(bytes(join(directory,'sky.v5'))),pin.byteSha256);
  const audit=json(join(directory,'audit.json'));
  const plates=[], refs={};
  for (const key of keys) {
    const raw=receiptBytes(key,directory), {receipt}=JSON.parse(raw);
    const {verify,cite}=audit[key];
    assert.equal(verify.ok,true);
    assert.equal(verify.receiptId,receipt.receiptId);
    assert.deepEqual(cite.pack,pin);
    assert.equal(cite.bundleSha256,'sha256-'+sha(raw));
    assert.equal(receipt.stateRoot,pin.stateRoot);
    assert.equal(receipt.byteSha256,pin.byteSha256);
    assert.equal(receipt.query,searches[key]);
    assert.equal(receipt.match,'all');
    assert.equal(receipt.hitCount,1);
    assert.equal(receipt.queryResult.hits.length,1);
    assert.equal(receipt.returned.length,1);
    const [{objectId}]=receipt.queryResult.hits;
    assert.equal(receipt.returned[0].objectId,objectId);
    refs[key]={query:receipt.query,objectId,receiptId:receipt.receiptId,
      bundleSha256:cite.bundleSha256,sourceSha256:sha(source(key))};
    if (key!=='stagebook') plates.push(observation(key,notebook().get(key).trimEnd()));
  }
  return {pin,plates,refs};
}

export function atlas(catalog) {
  return '// Generated locally by replay.mjs. Source observations and citations only.\n'+
    'window.SKY = '+JSON.stringify(catalog,null,2)+';\n';
}
