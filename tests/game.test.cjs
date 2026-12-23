const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const code = fs.readFileSync(path.join(__dirname, '../dist/game.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const nodes = Object.fromEntries(ids.map(id=>[id,{id, style:{}, classList:{toggle(){},remove(){},add(){}},addEventListener(){},setAttribute(){},getContext(type){return type==='webgl'?null:{}},hidden:false,clientWidth:1024,clientHeight:768}]));
const ctx = vm.createContext({document:{getElementById:id=>nodes[id]??null,documentElement:{}, addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem(){return '0'},setItem(){}},performance:{now:()=>0},requestAnimationFrame(){},setTimeout(fn){fn()},devicePixelRatio:1,console});
vm.runInContext(code,ctx);
const results = vm.runInContext(`(()=>{const results=[];for(let i=0;i<10;i++){level=i;build(i);go();let jumps=0;while(mode==='play'&&jumps<20){const before=player.ground;jump();let frames=0;while(mode==='play'&&player.ground===null&&frames++<180)update(1/60);jumps++;if(mode==='play'&&player.ground===before)throw Error('Jump made no progress, level '+i)}results.push({level:i+1,name:names[i],jumps,time:Math.round(time*100)/100,mode,platforms:platforms.length})}return results})()`,ctx);
for (const r of results) { assert.equal(r.mode,r.level===10?'won':'clear'); assert.equal(r.jumps,r.platforms-1); console.log(`Level ${r.level}: ${r.name}, ${r.jumps} jumps, ${r.time}s, PASS`); }
assert.equal(vm.runInContext(`level=0;build(0);go();pause();mode`,ctx),'pause');
assert.equal(vm.runInContext(`go();player.y=-1;update(.016);mode`,ctx),'dead');
console.log('Pause, lava collision, all ten level transitions: PASS');
const layouts=vm.runInContext(`names.map((name,n)=>{
 level=n; build(n);
 return {name,types:platforms.slice(0,-1).map(p=>p.type).join(' '),
  valid:platforms.every(p=>{
   const a=landingPoint(p);
   return within(p,a.x,a.z,0)&&(p.type!=='donut'||!within(p,p.x,p.z));
  }),
  bounds:boxes.every(b=>[b.x,b.y,b.z,b.h,b.w,b.d,...b.c].every(Number.isFinite)&&!!meshes[b.shape])}
})`,ctx);
assert.equal(new Set(layouts.map(l=>l.types)).size,10);
for(const l of layouts){assert.ok(l.valid&&l.bounds,l.name)}
for(const type of ['table','chair','toast','donut']) assert.ok(layouts[1].types.split(' ').includes(type));
assert.match(layouts[2].types,/bed cabinet bed/);
console.log('Distinct courses, mesh data, landing points and doughnut holes: PASS');
const mockCanvas = new Proxy({
 createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
 createLinearGradient(){return {addColorStop(){}}},
 createRadialGradient(){return {addColorStop(){}}}
},{get(target,key){return target[key]??(()=>{})}});
ctx.document.createElement=()=>({getContext:()=>mockCanvas});
ctx.mockCanvas=mockCanvas;
vm.runInContext(`ctx=mockCanvas;canvas.width=640;canvas.height=360;
 for(let i=0;i<10;i++){level=i;build(i);renderCanvas()}`,ctx);
console.log('Canvas fallback rendering for all ten rooms: PASS');
