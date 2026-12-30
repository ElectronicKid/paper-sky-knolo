// SPDX-License-Identifier: Apache-2.0
// No network, timers, local storage or external data. Only temporary spot reads.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {plates,pin,refs}=window.SKY;
  const {assess,put,holes}=window.PaperSky;
  const letters='ABCDEFG', num=n=>String(n).padStart(2,'0');
  const koQuestions={
    drift:'첫 두 별은 서로 다릅니다. 이 장면을 예산 안에서 재현할 수 있는지 알려면 어느 칸부터 읽어야 할까요?',
    glint:'별 넷이 찍힌 사진 한 장이 남았습니다. 별을 묶기 전에 예산이 충분한지부터 확인해 보세요.',
    orbit:'조각마다 두 별만 보입니다. 다섯 조각을 모두 설명할 수 있는 두 묶음이 있을까요?',
    prism:'둘째 장면이 통째로 사라졌습니다. 어떻게 복원해도 예산이 충분하다면 별을 미리 묶어도 될까요?',
    flare:'가운데 장면에서 점 하나가 가려졌습니다. 이 칸을 알면 별을 묶는 방법이 달라질까요?',
    crane:'시간에 따라 모양이 바뀝니다. 별을 묶기 전에 필요한 채널 수의 범위를 찾아보세요.',
    ripple:'두 별은 모든 장면에 보입니다. 두 번째와 네 번째 별은 가려진 칸마다 독립적으로 바뀔 수 있습니다.',
    dawn:'모든 칸을 복원했습니다. 이번에는 빈칸이 없는 기록에서 필요한 채널 수를 구해 보세요.',
    tide:'빈칸이 여섯 개입니다. 한 번에 한 칸씩 읽으면서 그 답에 따라 다음 위치를 바꿔 보세요.'
  };
  const words={
    strap:['A local reasoning lab','오프라인 추론 실험실'],guide:['How to read','읽는 법'],sources:['Evidence','근거'],
    pick:['Choose a plate','관측판 선택'],obs:['Observations','관측 기록'],reset:['Reset','초기화'],
    intro:['Stars sharing a channel must light together in every frame. Each missing cell may be dark or lit.',
      '채널이 같은 별은 모든 장면에서 함께 켜지고 함께 꺼져야 해요. 빈칸은 각각 켜짐 또는 꺼짐입니다.'],
    grid:['Observed states by star and frame','장면과 별에 따른 점등 기록'],
    dark:['Dark','꺼짐'],lit:['Lit','켜짐'],unknown:['Missing','빈칸'],optimal:['Best next','추천 칸'],
    costTitle:['Channel costs','필요한 채널'],groups:['Groups · frame histories','별 묶음 · 장면별 상태'],
    plan:['What to read next','다음에 읽을 칸'],decide:['Decide fit','가능 여부 판정'],reserve:['Reserve groups','묶음 확정'],
    math:['See the reasoning','풀이와 근거 보기'],credit:['Original synthetic data · Built with AI · Apache-2.0','직접 구성한 가상 자료 · AI 제작 · Apache-2.0'],
    knolo:['Knolo receipts','Knolo 검색 기록'],best:['Best case','최소'],adapt:['After reveal','복원 후 최악'],lock:['Fixed groups','사전 확정'],
    no:['Cannot fit','불가능'],yes:['Always fits','항상 가능'],maybe:['Sometimes fits','조건부 가능'],
    bestInfo:['The smallest cost that fits the observations. These groups give one possible restoration.',
      '관측에 맞는 복원 중 필요한 채널 수가 가장 적은 경우예요. 아래 묶음은 가능한 복원 한 가지를 보여 줍니다.'],
    adaptInfo:['The highest cost if you can regroup after seeing the missing cells. This example needs that many channels.',
      '모든 빈칸을 확인한 뒤 별을 묶을 수 있을 때, 채널이 가장 많이 필요한 경우예요. 아래 복원은 그만큼 필요합니다.'],
    lockInfo:['A single panel chosen in advance must cover every restoration. Only identical, fully known stars can share.',
      '복원 전에 고른 하나의 구성이 어떤 결과에도 맞아야 해요. 기록이 완전하고 서로 같은 별만 묶을 수 있어요.'],
    ahead:['Fits','예산 이내'],over:['Over','초과'],choices:['Example','예시'],robust:['One panel','고정 묶음'],
    idle:['Tap a ? to cycle through dark, lit and missing.','물음표를 누르면 꺼짐, 켜짐, 빈칸 순으로 바뀝니다.'],
    complete:['All observations are present. No spot read is needed.','빠진 칸이 없어 더 읽을 필요가 없어요.'],
    frame:['Frame','장면'],first:['Previous plate','이전 관측판'],next:['Next plate','다음 관측판'],
    backFrame:['Previous frame','이전 장면'],nextFrame:['Next frame','다음 장면'],close:['Close','닫기']
  };
  let ko=navigator.language.toLowerCase().startsWith('ko');
  const tx=(en,kr)=>ko?kr:en, t=key=>tx(...words[key]);
  let index=0, current, rows, frame, mode, goal, answer;
  const el=(tag,text,cls)=>{
    const e=document.createElement(tag);
    if(text!==undefined) e.textContent=text;
    if(cls) e.className=cls;
    return e;
  };
  const svg=(tag,attrs={})=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
    return e;
  };
  function icon(id) {
    const e=svg('svg',{'aria-hidden':'true'});
    e.append(svg('use',{href:'#'+id}));return e;
  }
  const label=(e,s)=>{e.setAttribute('aria-label',s);e.title=s;};
  const pressed=(e,state)=>e.setAttribute('aria-pressed',String(state));
  const verdict=a=>t(!a.some?'no':a.every?'yes':'maybe');
  const state=bit=>t(bit==='1'?'lit':bit==='0'?'dark':'unknown');

  // Draw the distant stars and two ridges once, using a deterministic sequence.
  function scenery() {
    let n=137;
    const rand=()=>((n=n*16807%2147483647)/2147483647);
    for(let i=0;i<290;i++){
      const x=rand()*730,y=rand()*203,r=rand();
      $('dust').append(svg('circle',{cx:x,cy:y,r:.25+r*.95,opacity:.23+r*.65,fill:'#fff6dc'}));
      if(i%23===0) $('dust').append(svg('use',{href:'#spark',x:x-4,y:y-4,width:8,height:8,color:'#f7e6ba'}));
    }
    for(let i=0;i<154;i++) {
      const x=rand()*739,fore=i%3===0;
      const base=fore?264-Math.max(0,x-570)*.26:221+21*Math.cos((x-308)/90);
      const scale=.19+rand()*(fore?1.18:.64);
      if(x>443&&x<620)continue;
      $(fore?'wood':'grove').append(svg('use',{href:'#pine',color:fore?'#0c192b':'#152e40',
        transform:'translate('+x+' '+(base-40*scale+9)+') scale('+scale+')'}));
    }
  }
  const locations={
    4:[[144,99],[234,53],[331,118],[447,65]],
    5:[[141,88],[225,133],[290,51],[364,104],[460,74]],
    6:[[143,89],[207,132],[264,54],[325,90],[387,48],[458,109]]
  };
  function showSky() {
    const row=rows[frame],g=$('active-stars'), points=locations[row.length];
    g.replaceChildren(svg('polyline',{points:points.map(p=>p.join(',')).join(' '),
      stroke:'#a5cacb',fill:'none','stroke-width':1.4,'stroke-dasharray':'4 5',opacity:.85}));
    points.forEach(([x,y],i)=>{
      const v=row[i], group=svg('g',{transform:'translate('+x+' '+y+')'});
      if(v==='1') {
        group.append(svg('circle',{r:42,fill:'url(#halo)'}),svg('circle',{r:18,fill:'none',stroke:'#ffe5a1',opacity:.65}),
          svg('use',{href:'#spark',x:-18,y:-18,width:36,height:36,color:'#ffe297'}),
          svg('use',{href:'#spark',x:-11,y:-11,width:22,height:22,color:'#fffbee'}));
      } else {
        group.append(svg('circle',{r:v==='?'?14:9,fill:'#11263f',stroke:v==='?'?'#f6da99':'#ccdcdf',
          'stroke-width':2,'stroke-dasharray':v==='?'?'3 3':'none'}));
        if(v==='?'){
          const q=svg('text',{x:0,y:6,'font-size':19,'text-anchor':'middle','font-family':'sans-serif',fill:'#fee3aa'});
          q.textContent='?';group.append(q);
        }
      }
      const name=svg('text',{x:0,y:y>104?35:-24,'font-size':16,'text-anchor':'middle',
        fill:'#fff6d8','font-family':'monospace','font-weight':600});
      name.textContent=letters[i];group.append(name);g.append(group);
    });
    $('frame').textContent=t('frame')+' '+num(frame+1)+' / '+num(rows.length);
    $('nextFrame').disabled=$('backFrame').disabled=rows.length===1;
    document.querySelectorAll('[data-frame]').forEach(e=>pressed(e,Number(e.dataset.frame)===frame));
  }
  function language() {
    document.documentElement.lang=ko?'ko':'en';
    document.title='Paper Sky · '+t('strap');
    $('language').textContent=tx('한국어','English');
    $('language').lang=tx('ko','en');
    document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t));
    document.querySelector('nav').setAttribute('aria-label',tx('Resources','자료'));
    for(const [id,k] of Object.entries({choose:'pick',back:'first',next:'next',backFrame:'backFrame',
      nextFrame:'nextFrame',guide:'guide',records:'sources',close:'close'})) label($(id),t(k));
  }
  function loadPlate(n) {
    index=(n+plates.length)%plates.length;
    current=plates[index];rows=current.frames.slice();frame=index===0?1:0;
    goal='decide';mode='best';$('choose').value=String(index);
    update();
  }
  function change(cell,next) {
    const c=cell.charCodeAt(0)-65;
    frame=Number(cell[1])-1;
    if(current.frames[frame][c]!=='?')return;
    rows=put(rows,cell,next);update();
    $('spot-'+cell).focus({preventScroll:true});
  }
  function board() {
    const head=el('tr');
    head.append(el('th',t('frame')));
    for(const l of letters.slice(0,rows[0].length)){
      const th=el('th',l);th.scope='col';head.append(th);
    }
    $('grid').tHead.replaceChildren(head);
    const body=$('grid').tBodies[0];body.replaceChildren();
    rows.forEach((row,r)=>{
      const tr=el('tr'),th=el('th'), pick=el('button');
      th.scope='row';
      pick.append(icon('arr'),num(r+1));pick.dataset.frame=r;
      label(pick,t('frame')+' '+(r+1));
      pick.onclick=()=>{frame=r;showSky();};
      th.append(pick);tr.append(th);
      [...row].forEach((v,i)=>{
        const cell=letters[i]+(r+1),editable=current.frames[r][i]==='?',active=answer[goal].first.includes(cell);
        const cls='square '+(v==='1'?'lit':v==='0'?'dark-cell':'')+(active?' pick':'')+(editable&&v!=='?'?' set':'');
        const square=el(editable?'button':'span',undefined,cls);
        const text=cell+' · '+state(v)+(active?' · '+t('optimal'):'');
        if(editable) {
          const next={'?':'0','0':'1','1':'?'}[v];
          label(square,text+' → '+state(next));
          square.onclick=()=>change(cell,next);
          square.id='spot-'+cell;
        } else square.append(el('span',text,'sr'));
        if(v==='1') square.append(icon('spark'));
        else if(v==='0') square.append(el('i',undefined,'dark'));
        else square.append('?');
        const td=el('td');td.append(square);tr.append(td);
      });
      body.append(tr);
    });
    const edits=holes(current.frames).length-holes(rows).length;
    $('reset').disabled=!edits;
    $('hint').textContent=edits?tx('Testing '+edits+' assumed value'+(edits===1?'':'s')+'. Reset to see the source.',
      edits+'칸을 가정한 상태예요. 초기화하면 원문으로 돌아갑니다.'):t(holes(rows).length?'idle':'complete');
  }
  function costs(){
    const flag=$('verdict');
    flag.className=!answer.some?'bad':answer.every?'good':'';
    flag.textContent=verdict(answer);
    const options=$('costs');options.replaceChildren();
    for(const k of ['best','adapt','lock']){
      const button=el('button'), good=answer[k]<=current.budget;
      button.append(el('span',t(k)),el('b',answer[k]),el('small',good?t('ahead'):t('over'),good?'':'over'));
      button.id='cost-'+k;pressed(button,k===mode);
      button.onclick=()=>{mode=k;costs();$('cost-'+k).focus({preventScroll:true});$('live').textContent=$('why').textContent;};
      options.append(button);
    }
    $('why').textContent=t(mode+'Info');
    $('example').textContent=t(mode==='lock'?'robust':'choices');
    $('groups').replaceChildren();
    for (const {stars,history} of answer.examples[mode]){
      const box=el('span',undefined,'group');box.append(el('b',stars),el('code',history));$('groups').append(box);
    }
  }
  function planner() {
    const {reads,first}=answer[goal],c=first[0];
    pressed($('decide'),goal==='decide');pressed($('reserve'),goal==='reserve');
    const often=n=>tx(n+' read'+(n===1?'':'s')+' at most','최대 '+n+'회');
    $('branches').replaceChildren();
    if(!c){
      $('recommend').textContent=tx('No more reads needed.','더 읽을 필요가 없어요.');
      $('detail').textContent=!answer.some?tx('Even the cheapest restoration exceeds the budget.','가장 저렴하게 복원해도 예산을 넘어요.'):
        answer.fixed?tx('One panel fits every remaining restoration. See Fixed groups.','같은 묶음으로 모든 경우를 재현할 수 있어요. 사전 확정을 확인하세요.'):
        tx('Every restoration fits, but the groups may have to change. Try Reserve groups.','모든 경우에 가능하지만 묶음이 달라질 수 있어요. 묶음 확정으로 바꿔 보세요.');
      return;
    }
    $('recommend').textContent=tx('Read '+c+' first · '+often(reads),c+'부터 읽기 · '+often(reads));
    $('detail').textContent=(first.length>1?tx('Equally good starts include '+first.slice(1).join(', ')+'. ',
      first.slice(1).join(', ')+'도 똑같이 좋아요. '):tx('Only this start is optimal. ','이 칸으로 시작하는 것이 최선이에요. '))+
      tx('Try either outcome.','두 결과 중 하나를 시험해 보세요.');
    for(const bit of ['0','1']) {
      const button=el('button',undefined,'branch'),next=assess(put(rows,c,bit),current.budget);
      const n=next[goal].reads;
      const result=n>0?tx('At most '+n+' more','최대 '+n+'회 더 읽기'):
        goal==='reserve'&&next.fixed?tx('Groups ready','묶음 확정 가능'):verdict(next);
      button.append(el('b',c+' · '+state(bit)),el('span',result));
      button.dataset.outcome=bit;
      button.onclick=()=>change(c,bit);
      $('branches').append(button);
    }
  }
  function part(host,heading,body){
    const section=el('div');section.append(el('h3',heading),el('p',body));host.append(section);
    return section;
  }
  function proof(){
    const div=$('proof');div.replaceChildren();
    const sep=tx('none','없음'),list=arr=>arr.join(', ')||sep;
    const cover=answer.cover;
    part(div,tx('1. Which stars must split?','1. 함께 묶을 수 없는 별'),
      tx('Opposite readings force different groups. Conflicting pairs here are '+list(answer.conflicts)+'. Trying partitions in first-use order finds '+answer.best+' groups at minimum.',
        '서로 반대인 기록이 있으면 다른 묶음이 필요해요. 충돌하는 쌍은 '+list(answer.conflicts)+'입니다. 가능한 묶음을 차례로 따져 보면 최소 '+answer.best+'개가 필요합니다.'));
    part(div,tx('2. Can the cost be higher?','2. 더 많은 채널이 필요할까?'),
      tx('Match each star to a possible history. Every such pair touches a star in ['+list(cover.stars)+'] or a history in ['+list(cover.histories)+']. Together they cap distinct histories at '+answer.adapt+'. The After reveal example attains it.',
        '별과 가능한 점등 기록을 연결하세요. 모든 연결은 별 ['+list(cover.stars)+'] 또는 기록 ['+list(cover.histories)+'] 중 하나를 지나요. 서로 다른 기록은 최대 '+answer.adapt+'개이고 복원 후 최악의 예시가 이 수에 도달합니다.'));
    part(div,tx('3. What can be fixed now?','3. 지금 확정할 수 있는 묶음'),
      tx('A star with a missing value could still disagree with any other star. Give it its own channel. Combine identical complete histories. This needs '+answer.lock+' channels.',
        '빈칸이 있는 별은 다른 어느 별과도 달라질 수 있어 따로 둬야 해요. 완전한 기록이 서로 같으면 묶을 수 있어요. 이렇게 하면 '+answer.lock+'개가 필요합니다.'));
    part(div,tx('4. How many questions?','4. 몇 번 읽어야 할까?'),
      tx('For each unread cell, pay one read and keep the slower of its two branches. Minimize over the first cell. Decide needs '+answer.decide.reads+' and Reserve needs '+answer.reserve.reads+' in the worst case.',
        '각 빈칸을 한 번 읽고 두 답 중 남은 횟수가 더 큰 쪽을 봐요. 그 횟수가 가장 작아지는 칸을 고릅니다. 최악의 경우 판정은 '+answer.decide.reads+'회, 묶음 확정은 '+answer.reserve.reads+'회 필요해요.'));
  }
  function update(){
    const {budget,plate}=current;
    answer=assess(rows,budget);
    $('plate').textContent=tx('Plate ','관측판 ')+num(index+1)+' / '+num(plates.length);
    $('title').textContent=plate[0].toUpperCase()+plate.slice(1);
    $('question').textContent=tx(current.question,koQuestions[plate]);
    $('budget').textContent=tx('Budget · '+budget+' channels','예산 · 채널 '+budget+'개');
    board();showSky();costs();planner();proof();
    $('live').textContent=[$('title').textContent,verdict(answer),$('recommend').textContent].join('. ');
  }
  function link(host,url,name){
    const a=el('a',name);a.href=url;host.append(a);
  }
  function open(which) {
    const box=$('body');box.replaceChildren();
    $('dialog-title').textContent=t(which);
    if(which==='guide'){
      part(box,tx('Restore a small light show','작은 별빛 공연 복원하기'),
        tx('One channel controls one group. Its stars always turn on and off together. Pick the groups once per show. Each channel may change its state every frame. Even an always-dark group costs one channel.',
          '한 채널로 별 한 묶음을 제어합니다. 같은 묶음은 항상 함께 켜지고 꺼져요. 한 공연에서 묶음은 고정이고, 채널의 상태는 장면마다 달라질 수 있어요. 늘 꺼진 묶음도 한 채널이 필요해요.'));
      part(box,tx('Read one cell at a time','한 번에 한 칸씩 읽기'),
        tx('A1 means star A in frame 1. Tap a frame number to see the sky. An outlined circle means dark (0), a spark means lit (1), and ? means either. Only the original ? cells can change. Reset clears your assumptions.',
          'A1은 첫 장면의 A 별입니다. 장면 번호를 누르면 그림이 바뀌어요. 빈 원은 꺼짐(0), 빛은 켜짐(1), 물음표는 둘 다 가능해요. 원래 빈칸만 바꿀 수 있고 초기화로 가정을 지울 수 있어요.'));
      part(box,tx('Switch between costs','세 가지 비용'),
        tx('Best case asks if any restoration fits. After reveal asks if every restoration fits with its own grouping. Fixed groups asks if the same grouping works for all. Select a cost to see a witness. AC 01 means A and C both turn from dark to lit.',
          '최소는 가능한 복원이 하나라도 있는지, 복원 후 최악은 각 경우에 알맞게 묶어도 예산에 맞는지, 사전 확정은 하나의 묶음 구성이 언제나 맞는지 봐요. 비용을 눌러 예시를 보세요. AC 01은 A와 C가 꺼져 있다가 함께 켜진다는 뜻이에요.'));
      part(box,tx('Two different stopping rules','서로 다른 두 종료 조건'),
        tx('Decide stops when all remaining restorations fit or all fail. Reserve needs a common grouping or proof that even the cheapest case fails. Highlighted questions minimize worst-case reads. No probabilities are assumed.',
          '판정은 남은 경우가 모두 가능하거나 모두 불가능하면 끝나요. 묶음 확정은 모든 경우에 통하는 구성이나 최소 비용조차 예산을 넘는다는 근거가 필요해요. 추천 칸은 최악의 읽기 횟수를 최소화합니다. 확률 가정은 없어요.'));
      part(box,tx('About this exhibit','이 도구에 관해'),
        tx('A fictional, offline benchmark for evidence-grounded answers. Open the evidence panel for the original readings. Changing a cell does not edit the pack.',
          '근거에 맞는 답을 시험하는 오프라인 가상 자료입니다. 근거에서 원문을 확인하세요. 칸을 바꿔도 자료 원본은 바뀌지 않아요.'));
    } else {
      const id=current.plate;
      box.append(el('p',tx('Archived local Knolo records cover only the original observations. A verified search does not prove a conclusion. This page computes answers locally and does not run the Knolo CLI.',
        '저장된 Knolo 기록은 원래 관측 자료에만 해당해요. 검색 기록 검증은 결론이 맞다는 증명이 아닙니다. 이 화면은 답을 기기에서 계산하며 Knolo CLI를 실행하지 않아요.')));
      if(rows.join('')!==current.frames.join('')) box.append(el('p',tx('Your assumed readings are outside this record.','직접 가정해 본 값은 검색 기록에 포함되지 않아요.')));
      for(const k of [id,'stagebook']){
        const info=refs[k];
        const partEl=part(box,k==='stagebook'?tx('Rules','규칙'):$('title').textContent,
          tx('Search “','검색어 “')+info.query+'” · '+info.receiptId);
        partEl.append(el('code','objectId\n'+info.objectId+'\n\nbundleSha256\n'+info.bundleSha256));
        link(partEl,'SCORES.md',tx('Source','원문'));
        const single=k==='drift'||k==='stagebook';
        link(partEl,single?k+'.receipt.json':'other-receipts.json',
          single?tx('Receipt bundle','검색 묶음'):tx('Receipt collection','검색 기록 모음'));
      }
      box.append(el('h3',tx('Pinned pack','고정된 자료 지문')),
        el('code','byteSha256\n'+pin.byteSha256+'\n\nstateRoot\n'+pin.stateRoot));
      link(box,'audit.json',tx('Verify and cite output','검증·인용 결과'));
      link(box,'README.md',tx('Reproduce locally','기기에서 재현'));
    }
    $('drawer').showModal();
  }
  plates.forEach((p,i)=>$('choose').add(new Option(num(i+1)+'  '+p.plate[0].toUpperCase()+p.plate.slice(1),String(i))));
  $('language').onclick=()=>{ko=!ko;language();update();};
  $('back').onclick=()=>loadPlate(index-1);
  $('next').onclick=()=>loadPlate(index+1);
  $('choose').onchange=e=>loadPlate(Number(e.target.value));
  $('nextFrame').onclick=()=>{frame=(frame+1)%rows.length;showSky();};
  $('backFrame').onclick=()=>{frame=(frame+rows.length-1)%rows.length;showSky();};
  $('reset').onclick=()=>{rows=current.frames.slice();frame=index===0?1:0;update();$('grid').querySelector('button').focus({preventScroll:true});};
  for(const k of ['decide','reserve']) $(k).onclick=()=>{goal=k;update();};
  $('guide').onclick=()=>open('guide');
  $('records').onclick=$('records2').onclick=()=>open('sources');
  $('close').onclick=()=>$('drawer').close();
  $('drawer').onclick=e=>{
    const r=$('drawer').getBoundingClientRect();
    if(e.target===$('drawer')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))
      $('drawer').close();
  };
  scenery();language();loadPlate(0);
})();
