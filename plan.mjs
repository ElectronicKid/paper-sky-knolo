// SPDX-License-Identifier: Apache-2.0
// A bounded decision tree, supplied as data. Only the checker runs.
import {isDeepStrictEqual as equal} from 'node:util';
import {pathToFileURL} from 'node:url';
import {checked,task} from './grade.mjs';
import {ids} from './local.mjs';
import sky from './engine.js';

const goals=['decide','reserve'];
const letters='ABCDEFG';
function shape(o,keys) {
  return o!==null && typeof o==='object' && !Array.isArray(o) &&
    equal(Object.keys(o).sort(),keys.slice().sort());
}

export function prompt(data,id,goal) {
  if(!ids.includes(id)||!goals.includes(goal)) throw Error('Invalid task');
  const {plate,references,rules,observation}=task(data,id);
  return {plate,goal,references,rules,observation,
    instruction:'Return only JSON with fields plate, goal, references (copy these three), and tree. '+
      'Minimize maximum reads. Each internal node is {"read":"B1","dark":subtree,"lit":subtree} '+
      'for one currently missing cell. A failure leaf is the string "impossible" only if no '+
      'completion fits. A success leaf is '+(goal==='decide'?
        'the string "fits" only if every remaining completion fits.':
        'an object {"groups":["AB","C"]} (illustrative names only). Give one partition of all '+
        'stars within budget that works for every completion reaching that leaf.')};
}

// Synthesize one optimal policy using the symbolic planner. The checker below instead
// executes a response on complete worlds and checks the actual columns at each leaf.
export function reference(data,id,goal) {
  const {plate,references}=prompt(data,id,goal);
  const {frames,budget}=data.plates.find(p=>p.plate===id);
  function build(rows) {
    const result=sky.assess(rows,budget);
    const [cell]=result[goal].first;
    if(!cell) {
      if(!result.some) return 'impossible';
      if(goal==='decide') return 'fits';
      return {groups:result.examples.lock.map(b=>b.stars)};
    }
    return {read:cell,dark:build(sky.put(rows,cell,'0')),lit:build(sky.put(rows,cell,'1'))};
  }
  return {plate,goal,references,tree:build(frames)};
}

function completions(frames) {
  const holes=sky.holes(frames), worlds=[];
  for(let i=0;i<2**holes.length;i++){
    let pos=0;
    const rows=frames.map(row=>row.replace(/\?/g,()=>String((i >> pos++) & 1)));
    const columns=Array.from(rows[0],(_,c)=>rows.map(row=>row[c]).join(''));
    worlds.push({rows,columns,cost:new Set(columns).size});
  }
  return worlds;
}

export function judge(data,id,goal,response) {
  const question=prompt(data,id,goal);
  const bad=(error,path,world,extra={})=>({ok:false,error,path,...extra,
    ...(world?{counterexample:{frames:world.rows,requiredChannels:world.cost}}:{})});
  if (!shape(response,['plate','goal','references','tree']) ||
      response.plate!==id || response.goal!==goal) return bad('wrong-task',[]);
  if (!equal(question.references,response.references)) return bad('evidence',[]);

  const {frames,budget}=data.plates.find(p=>p.plate===id);
  const stars=letters.slice(0,frames[0].length);
  const worlds=completions(frames), unanswered=sky.holes(frames);
  let maximum=0,leaves=0,nodes=0,tested=0;
  function visit(node,group,todo,path) {
    if(++nodes>1023) return bad('tree-too-large',path);
    if(shape(node,['read','dark','lit'])) {
      const cell=node.read;
      if(!todo.includes(cell))return bad('not-unread',path);
      const i=cell.charCodeAt(0)-65, r=Number(cell[1])-1;
      const next=todo.filter(c=>c!==cell);
      for(const bit of ['0','1']) {
        const branch=group.filter(w=>w.rows[r][i]===bit);
        if(!branch.length)throw Error('Unexpected correlation');
        const failure=visit(bit==='0'?node.dark:node.lit,branch,next,[...path,cell+'='+bit]);
        if(failure)return failure;
      }
      return;
    }
    leaves++;maximum=Math.max(maximum,path.length);tested+=group.length;
    if(node==='impossible') {
      const witness=group.find(w=>w.cost<=budget);
      if(witness)return bad('a-restoration-fits',path,witness);
      return;
    }
    if(goal==='decide' && node==='fits') {
      const witness=group.find(w=>w.cost>budget);
      if(witness)return bad('a-restoration-fails',path,witness);
      return;
    }
    if(goal!=='reserve'||!shape(node,['groups'])||!Array.isArray(node.groups))
      return bad('wrong-leaf',path);
    const parts=node.groups;
    if(parts.length>budget || !parts.every(s=>typeof s==='string'&&/^[A-G]{1,7}$/.test(s)) ||
       [...parts.join('')].sort().join('')!==stars) return bad('invalid-partition',path);
    for(const w of group) for(const block of parts) {
      const a=stars.indexOf(block[0]);
      for(const other of block.slice(1)) {
        const b=stars.indexOf(other);
        if(w.columns[a]!==w.columns[b]){
          const frame=w.rows.findIndex(row=>row[a]!==row[b])+1;
          return bad('these-stars-diverge',path,w,{pair:block[0]+other,frame});
        }
      }
    }
  }
  const failure=visit(response.tree,worlds,unanswered,[]);
  if(failure)return failure;
  if(tested!==worlds.length)throw Error('Uncovered world');
  const optimal=sky.assess(frames,budget)[goal].reads;
  if(maximum<optimal)throw Error('A policy improved the symbolic bound');
  return {ok:maximum===optimal,sound:true,worlds:tested,leaves,worstReads:maximum,optimal,
    ...(maximum===optimal?{}:{error:'unnecessary-reads'})};
}

async function main(){
  const [command,id,goal,...extra]=process.argv.slice(2);
  if(extra.length||!ids.includes(id)||!goals.includes(goal)||!['task','key','score'].includes(command)) {
    console.error('node plan.mjs task|key|score <plate> decide|reserve');
    process.exitCode=2;
    return;
  }
  const data=checked();
  if(command!=='score') {
    console.log(JSON.stringify((command==='task'?prompt:reference)(data,id,goal),null,2));
    return;
  }
  let text='', response;
  process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin) {
    text+=chunk;
    if(text.length>128000) {
      console.log('{"ok":false,"error":"input-too-long"}');
      process.exitCode=1;
      return;
    }
  }
  try {response=JSON.parse(text);}
  catch {
    console.log('{"ok":false,"error":"json"}');
    process.exitCode=1;
    return;
  }
  const result=judge(data,id,goal,response);
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await main();
