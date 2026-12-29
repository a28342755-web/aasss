// drives the page's own drStep / paceStep with a modelled phone: node pacetest.mjs "../../계곡 트레일 4×4 - 하이퍼카 서킷.html"
import fs from 'fs';const s=fs.readFileSync(process.argv[2],'utf8');
const cutf=(a,b)=>{const i=s.indexOf(a);return s.slice(i,s.indexOf(b,i));};
const src='const PHONE=true;'+cutf('function drStep(','// The frame rate is held near 60.')+cutf('const PACE=','const QUAL=')+'return{drStep,paceStep,pace,PACE,rate};';
function run(hz,cost,secs){const HZ=typeof hz==='function'?hz:()=>hz;  // cost(t, s) -> ms of the slower of GPU and CPU for a frame at scale s
  const M=new Function(src)(),P=M.PACE,D={s:1,lo:0.6,t:-1e9,prev:0,last:1,hold:0,holdD:0,up:0,dn:0,rose:false,bad:9,badT:0,badD:0};
  let T,now=0,fa=0,fn=0,last=0,busy=0,log=[],ch=0,k=0;
  while(now<secs*1000){T=1000/HZ(now/1000);now+=T;
    // (a frame still being drawn: the browser skips the callback)
    if(busy>now+T)continue;
    const dt=now-last;if(!M.pace(P,now))continue;
    const raw=(now-last)/1000;last=now;busy=Math.max(busy,now)+cost(now/1000,D.s)*(0.96+0.08*((k++*7919%100)/100));
    fa+=raw;fn++;if(fa>=0.5){const fps=Math.round(fn/fa);fa=fn=0;const a=M.paceStep(P,D,fps,now)||M.drStep(D,fps,now,M.rate(P,P.slow));if(a)ch++;
      log.push([now/1000,fps,D.s,P.n,P.slow]);}}
  return{log,ch};}
const at=(L,t)=>L.find(r=>r[0]>=t)||L[L.length-1],gpu=(a,b)=>(t,s)=>a+b*s*s,show=(n,R,ts)=>console.log(n.padEnd(46),ts.map(t=>{const r=at(R.log,t);return `${t}s:${r[1]}fps s${r[2]} slow${r[4]}`}).join('  '),' changes',R.ch);
const ts=[5,20,60,120,300,600];let R;
const cases={
 'fast enough, 120 Hz':[120,gpu(3,9)],'fast enough, 60 Hz':[60,gpu(3,9)],
 'needs scale 0.8, 120 Hz':[120,gpu(4,18)],
 'too slow for 60 at 0.6, 120 Hz':[120,gpu(8,30)],'too slow for 60 at 0.6, 60 Hz':[60,gpu(8,30)],
 'far too slow, 120 Hz':[120,gpu(12,60)],'far too slow, 60 Hz':[60,gpu(12,60)],
 'processor-bound 21 ms, 120 Hz':[120,()=>21],'processor-bound 21 ms, 60 Hz':[60,()=>21],
 'the screen goes to 60 Hz every other 10 s':[t=>t%20<10?120:60,gpu(3,9)],'the same, too slow':[t=>t%20<10?120:60,gpu(8,30)],'warm from 60 s to 200 s, 120 Hz':[120,(t,s)=>(4+12*s*s)*(t>60&&t<200?1.9:1)]};
for(const[n,[hz,c]]of Object.entries(cases)){R=run(hz,c,601);show(n,R,ts);cases[n]=R;}
const A=(c,m)=>{if(!c){console.error('FAIL',m);process.exitCode=1;}};
const avg=(R,a,b)=>{const q=R.log.filter(r=>r[0]>=a&&r[0]<b);return q.reduce((x,r)=>x+r[1],0)/q.length;};
A(avg(cases['fast enough, 120 Hz'],10,600)>58,'fast stays 60');A(cases['fast enough, 120 Hz'].log.every(r=>r[4]===0),'fast never slows');
A(cases['needs scale 0.8, 120 Hz'].log.every(r=>r[4]===0),'a smaller scale is tried first');
A(avg(cases['far too slow, 120 Hz'],30,600)>28,'far too slow: 30');A(at(cases['far too slow, 60 Hz'].log,100)[4]>0,'30 on 60 Hz');
A(avg(cases['the screen goes to 60 Hz every other 10 s'],5,600)>58,'a screen that changes its rate');
A(at(cases['warm from 60 s to 200 s, 120 Hz'].log,599)[4]===0,'back to the fast rate once cool');
