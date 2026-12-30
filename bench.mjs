// SPDX-License-Identifier: Apache-2.0
import {ids} from './local.mjs';
import {checked,task,oracle,batch} from './grade.mjs';

async function input() {
  let body='';
  process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin) {
    body+=chunk;
    if(body.length>160000) throw Error('Input exceeds 160,000 characters.');
  }
  return body.trim()?body.trim().split(/\r?\n/):[];
}
const [cmd,id,...more]=process.argv.slice(2);
if (more.length || (id!==undefined&&!ids.includes(id)) || !['tasks','key','score'].includes(cmd)) {
  console.error('node bench.mjs tasks|key|score [plate]');
  process.exitCode=2;
} else {
  const data=checked(), expected=id?[id]:ids;
  if(cmd==='score') {
    const report=batch(data,await input(),expected);
    console.log(JSON.stringify(report,null,2));
    if(!report.ok) process.exitCode=1;
  } else {
    for(const name of expected) console.log(JSON.stringify((cmd==='key'?oracle:task)(data,name)));
  }
}
