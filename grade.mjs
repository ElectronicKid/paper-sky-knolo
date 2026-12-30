// SPDX-License-Identifier: Apache-2.0
// A host can score a static response without running any code supplied by an agent.
import {isDeepStrictEqual as same} from 'node:util';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import sky from './engine.js';
import {atlas,offline,source} from './catalog.mjs';
import {root,read,ids} from './local.mjs';

export function checked() {
  const data=offline();
  assert.equal(read(join(root,'atlas.js')),atlas(data),'Source or reference changed. Run replay.mjs.');
  return data;
}
function pair(data,id) {
  const ref=k=>{
    const {objectId,bundleSha256}=data.refs[k];
    return {objectId,bundleSha256};
  };
  return {rules:ref('stagebook'),observation:ref(id)};
}
export function task(data,id) {
  assert(ids.includes(id));
  return {plate:id,references:pair(data,id),rules:source('stagebook'),observation:source(id),
    responseFormat:{
      plate:'repeat plate',references:'copy both reference pairs exactly',
      cost:'[best, adapt, lock] integers',fits:'[some, every, fixed] booleans',
      decide:'{reads: integer, first: array of all optimal cell names}',
      reserve:'{reads: integer, first: array of all optimal cell names}'
    }};
}
export function oracle(data,id) {
  const {frames,budget}=data.plates.find(p=>p.plate===id);
  const a=sky.assess(frames,budget);
  return {plate:id,references:pair(data,id),cost:[a.best,a.adapt,a.lock],
    fits:[a.some,a.every,a.fixed],decide:a.decide,reserve:a.reserve};
}

export function score(data,response) {
  if (!ids.includes(response?.plate)) return {ok:false,errors:['unknown-plate']};
  const id=response.plate, truth=oracle(data,id), errors=[];
  if(!same(Object.keys(truth).sort(),Object.keys(response).sort())) errors.push('shape');
  if(!same(truth.references,response.references)) errors.push('evidence');
  if(!same(truth.cost,response.cost)) errors.push('bounds');
  if(!same(truth.fits,response.fits)) errors.push('quantifiers');
  for (const name of ['decide','reserve']) {
    const plan=response[name];
    if (!plan || !same(Object.keys(plan).sort(),['first','reads']) ||
        !Array.isArray(plan.first) || !plan.first.every(x=>typeof x==='string')) {
      errors.push(name+'-format');
      continue;
    }
    if (plan.reads!==truth[name].reads) errors.push(name+'-depth');
    if (!same(plan.first.slice().sort(),truth[name].first.slice().sort())) errors.push(name+'-first');
  }
  return {plate:id,ok:!errors.length,errors};
}

// Fail closed on missing cases, duplicate IDs or malformed output. No model text is echoed.
export function batch(data,lines,expected=ids) {
  const seen=new Set(), results=[];
  for(const line of lines) {
    if(line.length>16384 || results.length>=expected.length)
      return {ok:false,errors:['size-or-count']};
    let entry;
    try { entry=JSON.parse(line); } catch {results.push({ok:false,errors:['json']});continue;}
    if(!expected.includes(entry?.plate)) {
      results.push({ok:false,errors:['unexpected-plate']}); continue;
    }
    if(seen.has(entry.plate)) {results.push({plate:entry.plate,ok:false,errors:['duplicate']});continue;}
    seen.add(entry.plate);
    results.push(score(data,entry));
  }
  const missing=expected.filter(id=>!seen.has(id));
  const correct=results.filter(r=>r.ok).length;
  return {ok:!missing.length&&results.every(r=>r.ok),correct,total:expected.length,missing,results};
}
