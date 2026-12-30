// SPDX-License-Identifier: Apache-2.0
// No imports, system clock, random choices, or model calls. Same code in Node and in the exhibit.
(function (target) {
  'use strict';
  const name = i => String.fromCharCode(65 + i);
  const at = (r, i) => name(i) + (r + 1);
  const pairs = rows => Array.from(rows[0], (_, i) => rows.map(row => row[i]).join(''));
  const conflict = (x, y) => [...x].some((a, i) => a !== '?' && y[i] !== '?' && a !== y[i]);
  const complete = col => col.includes('?') ?
    complete(col.replace('?', '0')).concat(complete(col.replace('?', '1'))) : [col];

  function check(rows, k) {
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 6 ||
        !Array.from(rows).every(r => typeof r === 'string' && /^[01?]{1,7}$/.test(r) && r.length === rows[0].length) ||
        !Number.isInteger(k) || k < 1 || k > rows[0].length)
      throw new Error('Expected 1–6 equal frames of 1–7 stars, and a valid channel budget.');
  }
  function put(rows, cell, bit) {
    if (typeof cell !== 'string' || !/^[A-G][1-6]$/.test(cell) || !['0','1','?'].includes(bit))
      throw Error('Bad spot read');
    const i = cell.charCodeAt(0) - 65, r = Number(cell[1]) - 1;
    if (rows[r]?.[i] === undefined) throw Error('Unknown coordinate');
    return rows.map((row,j) => j !== r ? row : row.slice(0,i) + bit + row.slice(i+1));
  }
  function holes(rows) {
    return rows.flatMap((row,r) => Array.from(row, (v,i) => v === '?' ? at(r,i) : '').filter(Boolean));
  }

  // A paper star is a vertex. A pair with opposite known states at any beat needs two colors.
  // Enumerating set partitions in first-use order avoids all permutations of the color names.
  function cheapest(cols) {
    const groups = [], partial = [], clashes = [];
    for (let i=0; i<cols.length; i++) for (let j=0; j<i; j++)
      if (conflict(cols[j], cols[i])) clashes.push(name(j)+name(i));
    let minimum = cols.length + 1, witness;
    function extend(i) {
      if (groups.length >= minimum) return;
      if (i === cols.length) {
        minimum = groups.length;
        witness = groups.map((g,j) => ({stars:g, history:partial[j].replaceAll('?', '0')}));
        return;
      }
      for (let a=0; a<groups.length; a++) {
        const old = partial[a];
        if (conflict(old, cols[i])) continue;
        partial[a] = [...old].map((v,j) => v === '?' ? cols[i][j] : v).join('');
        groups[a] += name(i);
        extend(i+1);
        groups[a] = groups[a].slice(0,-1);
        partial[a] = old;
      }
      groups.push(name(i)); partial.push(cols[i]);
      extend(i+1);
      partial.pop(); groups.pop();
    }
    extend(0);
    return {minimum, witness, clashes};
  }

  // Distinct histories are a bipartite matching. A maximum matching supplies a costly
  // completion, and an alternating-path vertex cover proves no completion costs more.
  function mostExpensive(cols) {
    const options = cols.map(complete);
    const owner = new Map();
    function claim(i, used) {
      for (const h of options[i]) {
        if (used.has(h)) continue;
        used.add(h);
        if (!owner.has(h) || claim(owner.get(h), used)) { owner.set(h,i); return true; }
      }
      return false;
    }
    options.forEach((_,i) => claim(i, new Set()));
    const matched = new Map([...owner].map(([h,i])=>[i,h]));
    const reachable = new Set(), patterns = new Set();
    function visit(i) {
      if (reachable.has(i)) return;
      reachable.add(i);
      for (const h of options[i]) {
        patterns.add(h);
        if (owner.has(h)) visit(owner.get(h));
      }
    }
    options.forEach((_,i) => { if (!matched.has(i)) visit(i); });
    const cover = {
      stars: cols.map((_,i)=>i).filter(i=>!reachable.has(i)).map(name),
      histories:[...patterns].sort()
    };
    const groups = new Map();
    options.forEach((opts,i)=>{
      const h = matched.get(i) || opts[0];
      groups.set(h,(groups.get(h)||'')+name(i));
    });
    const witness = [...groups].map(([history,stars])=>({stars,history}));
    if (groups.size !== matched.size || cover.stars.length + cover.histories.length !== matched.size)
      throw Error('Missing matching certificate');
    return {maximum:matched.size,witness,cover};
  }

  // With independent unknowns a partially read star can always diverge from any other.
  function permanent(cols) {
    const blocks = new Map();
    cols.forEach((h,i)=>{
      const key = h.includes('?') ? name(i) : h;
      blocks.set(key,(blocks.get(key)||'')+name(i));
    });
    return [...blocks.values()].map(stars=>({stars,history:cols[stars.charCodeAt(0)-65]}));
  }

  function bounds(rows,k) {
    check(rows,k);
    const cols=pairs(rows), lo=cheapest(cols), hi=mostExpensive(cols), fixed=permanent(cols);
    return {
      best:lo.minimum, adapt:hi.maximum, lock:fixed.length,
      some:lo.minimum<=k, every:hi.maximum<=k, fixed:fixed.length<=k,
      examples:{best:lo.witness, adapt:hi.witness, lock:fixed},
      conflicts:lo.clashes, cover:hi.cover,
    };
  }

  // The two games use different stop rules. Decisions stop once feasibility is constant.
  // Reservations stop only with a common grouping, or if no completion can fit.
  function assess(rows,k) {
    const initial=bounds(rows,k);
    const memo=new Map();
    function solve(board, known) {
      const key=board.join('/');
      if (memo.has(key)) return memo.get(key);
      const b=known||bounds(board,k);
      const data={decide:{reads:0,first:[]},reserve:{reads:0,first:[]}};
      if (!b.fixed && b.some) {
        const todo=holes(board);
        if (todo.length>9) throw Error('Up to nine undecided cells for the adaptive planner');
        const goals=b.every ? ['reserve'] : ['decide','reserve'];
        for (const g of goals) data[g].reads=Infinity;
        for (const c of todo) {
          const a=solve(put(board,c,'0')), z=solve(put(board,c,'1'));
          for (const g of goals) {
            const d=1+Math.max(a[g].reads,z[g].reads);
            if (d<data[g].reads) data[g]={reads:d,first:[c]};
            else if(d===data[g].reads) data[g].first.push(c);
          }
        }
      }
      memo.set(key,data);
      return data;
    }
    return {...initial,...solve(rows,initial)};
  }

  const api=Object.freeze({assess,bounds,put,holes});
  if (typeof module==='object' && module.exports) module.exports=api;
  else target.PaperSky=api;
})(globalThis);
