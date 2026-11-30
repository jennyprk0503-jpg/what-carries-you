(()=>{
const SHOW=new URLSearchParams(location.search).get('show');
if(SHOW)document.documentElement.classList.add('demo');
const $=id=>document.getElementById(id), cv=$('stage'), c=cv.getContext('2d');
const INK='#d8e6f0', SKIN='#0a252e', TAU=Math.PI*2;
/* Grounds: midnight with a faint indigo core; deep water with a faint light in it */
const wash=(x,y,w,h,cx,cy,A,B)=>{const g=c.createRadialGradient(x+w*cx,y+h*cy,0,x+w*cx,y+h*cy,Math.hypot(w,h)*.72);g.addColorStop(0,A);g.addColorStop(1,B);c.globalAlpha=1;c.fillStyle=g;c.fillRect(x,y,w,h)};
const midnight=(x,y,w,h)=>wash(x,y,w,h,.5,.45,'#1d2352','#070a18'),mist=(x,y,w,h)=>wash(x,y,w,h,.5,.35,'#12505a','#03141a');
const ICE='#9be8ee',VIOLET='#a88cff';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t, R=Math.random;
const ease=t=>t*t*(3-2*t);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- Timing you may want to tune (seconds) ---- */
const LEARN=20, LEARN_MOVING=7, SPLIT=55, LOOK=25, MORPH=13, STILL=.04, IDLE_RESET=60;

let W=1,H=1,DPR=1,portrait=false;
function size(){DPR=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;portrait=H>W||W<=640}
addEventListener('resize',size);size();

/* ---- A mover: turns positions into the hidden signal (speed, turn) ---- */
function Mover(){return{x:null,y:null,h:0,log:[],feed(x,y){
  const ax=W/Math.min(W,H), ay=H/Math.min(W,H);
  if(this.x===null){this.x=x;this.y=y}
  const dx=(x-this.x)*ax,dy=(y-this.y)*ay,s=Math.hypot(dx,dy)*60;let w=0;
  if(s>STILL){const a=Math.atan2(dy,dx);let d=a-this.h;d=Math.atan2(Math.sin(d),Math.cos(d));w=clamp(d*60,-14,14);this.h=a}
  this.x=x;this.y=y;const q={s:Math.min(s,6),w};this.log.push(q);if(this.log.length>7200)this.log.shift();return q}}}

function signature(log){
  if(log.length<30)return null;
  let still=0,beats=0,turn=0,sum=0,moving=0,was=false;
  for(const q of log){const m=q.s>STILL;if(m){moving++;sum+=q.s;turn+=q.w;if(!was)beats++}else still++;was=m}
  const sec=log.length/60;
  return{pace:moving?sum/moving:0,hesitation:still/log.length,rhythm:beats/sec,turn:moving?turn/moving:0,moving:moving/60};
}
/* Overlap of two movers' habits: speed, turning and stillness distributions. 1 = same habits. */
function habits(log){
  const S=new Array(12).fill(0),T=new Array(9).fill(0);let ts=0;
  for(const q of log){const b=q.s<=STILL?0:1+clamp(Math.floor((Math.log(q.s)+3.2)/5*11),0,10);S[b]++;
    if(q.s>STILL){T[clamp(Math.floor((q.w+14)/28*9),0,8)]++;ts++}}
  return{S:S.map(v=>v/log.length),T:T.map(v=>v/Math.max(1,ts))};
}
function match(a,b){if(a.length<60||b.length<60)return null;const p=habits(a),q=habits(b);
  const o=(u,v)=>u.reduce((s,x,i)=>s+Math.min(x,v[i]),0);return .65*o(p.S,q.S)+.35*o(p.T,q.T)}

/* ---- The field: past movers on this device ---- */
const KEY='what-carries-you.field';
function loadField(){try{const f=JSON.parse(localStorage.getItem(KEY)||'[]');return f.map(l=>l.map(([s,w])=>({s,w})))}catch(e){return[]}}
function saveField(log){try{const f=JSON.parse(localStorage.getItem(KEY)||'[]');
  f.push(log.slice(-1200).map(q=>[+q.s.toFixed(2),+q.w.toFixed(1)]));localStorage.setItem(KEY,JSON.stringify(f.slice(-8)))}catch(e){}}
let field=loadField();

/* ---- Recall: the form answers you with an earlier moment when you moved like this ---- */
function Recall(){return{src:null,i:0,left:0,next(mem,recent){
  if(!this.src||this.left<=0||this.i>=this.src.length){
    let best=null,bs=1e9;
    for(let k=0;k<9;k++){
      const src=(field.length&&R()<.12)?field[Math.floor(R()*field.length)]:mem;
      const max=src===mem?src.length-120:src.length-60;if(max<1)continue;
      const i=Math.floor(R()*max);let m=0;for(let j=0;j<24;j++)m+=src[Math.min(src.length-1,i+j)].s;
      const d=Math.abs(m/24-recent);if(d<bs){bs=d;best={src,i}}}
    if(!best)return{s:0,w:0};this.src=best.src;this.i=best.i;this.left=40+R()*60}
  this.left--;return this.src[this.i++]||{s:0,w:0}}}}

/* ---- Left: one memory, many bodies ---- */
const NU=40,NV=72;
/* Smooth line fields: dunes, ripples, curtain, globe, ring, hourglass. Each returns a point and the direction movement pushes it. */
const ring=(x,y,nx,ny)=>[x,y,nx,ny];
const SHAPES=[
 (u,v)=>ring((v-.5)*1.02*Math.sqrt(1-Math.pow((u-.5)*1.5,2)),(u-.5)*.62,0,-1),
 (u,v)=>{const a=v*TAU,r=.03+u*.4;return ring(Math.cos(a)*r,Math.sin(a)*r,Math.cos(a)*Math.min(1,u*1.8),Math.sin(a)*Math.min(1,u*1.8))},
 (u,v)=>ring((u-.5)*.86,(v-.5)*.8,1,.15),
 (u,v)=>{const y=(u-.5)*.8,r=Math.sqrt(Math.max(0,.168-y*y)),a=v*TAU;return ring(Math.cos(a)*r,y+Math.sin(a)*r*.28,Math.cos(a),.5*Math.sin(a))},
 (u,v)=>{const a=v*TAU,b=u*Math.PI,x=Math.cos(a)*.42,y=Math.sin(a)*.17,co=Math.cos(b),si=Math.sin(b);return ring(x*co-y*si,x*si+y*co,Math.cos(a+b),Math.sin(a+b))},
 (u,v)=>{const a=u*TAU+(v-.5)*2.1,y=(v-.5)*.8;return ring(Math.cos(a)*.33,y+Math.sin(a)*.09*(v<.5?1:1),Math.cos(a),0)},
];
function Form(){return{hist:[],e:0,tw:0,ph:0,t:0,log:[],feed(q){
  this.e=lerp(this.e,q.s,.1);this.tw=lerp(this.tw,q.s>STILL?q.w:0,.08);this.ph+=(this.tw*.5+this.e*1.6)/60;
  this.hist.unshift({e:this.e,p:this.ph});if(this.hist.length>110)this.hist.pop();this.log.push(q);if(this.log.length>7200)this.log.shift();this.t+=1/60},
 draw(cx,cy,r,col,alpha){
  const n=SHAPES.length,f=this.t/MORPH,a=Math.floor(f)%n,b=(a+1)%n,m=ease(clamp((f%1-.62)/.38));
  c.save();c.translate(cx,cy);const lg=c.createLinearGradient(-r*.4,-r*.4,r*.4,r*.4);lg.addColorStop(0,ICE);lg.addColorStop(.55,'#8ea6f5');lg.addColorStop(1,VIOLET);c.strokeStyle=lg;c.lineJoin=c.lineCap='round';c.lineWidth=Math.max(1,r*.0026);
  for(let i=0;i<NU;i++){
    const u=(i+.5)/NU,h=this.hist[Math.min(this.hist.length-1,Math.floor(u*90))]||{e:0,p:0},amp=.062*Math.tanh(h.e*.9);
    c.beginPath();
    for(let j=0;j<=NV;j++){
      const v=j/NV,A=SHAPES[a](u,v),B=SHAPES[b](u,v);
      const w=amp*(Math.sin(v*TAU*2+u*4+h.p)+.45*Math.sin(v*TAU*3-u*6-h.p*.7));
      const x=(lerp(A[0],B[0],m)+lerp(A[2],B[2],m)*w)*r,y=(lerp(A[1],B[1],m)+lerp(A[3],B[3],m)*w)*r;
      j?c.lineTo(x,y):c.moveTo(x,y)}
    c.globalAlpha=alpha*(.4+.6*Math.sin(Math.PI*u));c.stroke()}
  c.restore()}}}

/* ---- Right: a smooth stone of nested contours, shaped by your first movements. You and the double share this drawing exactly. ---- */
const NB=36,NR=15,STONE=.19;
function Body(){return{p:null,draw(hx,hy,r,genome,col){
  const Rr=r*STONE;
  if(!this.p)this.p=Array.from({length:NR},()=>({x:hx,y:hy}));
  const p=this.p;p[0].x=hx;p[0].y=hy;
  for(let k=1;k<NR;k++){p[k].x=lerp(p[k].x,p[k-1].x,.5);p[k].y=lerp(p[k].y,p[k-1].y,.5);
    const dx=p[k].x-hx,dy=p[k].y-hy,d=Math.hypot(dx,dy),mx=Rr*.62*k/NR;if(d>mx){p[k].x=hx+dx/d*mx;p[k].y=hy+dy/d*mx}}
  const H=[2,3,4].map((h,i)=>{let x=0,y=0;for(let j=0;j<NB;j++){const t=j/NB*TAU*(i+1);x+=genome[j]*Math.cos(t);y+=genome[j]*Math.sin(t)}
    return{h,a:Math.min(.13,Math.hypot(x,y)/NB*[.9,.6,.4][i]),f:Math.atan2(y,x)}});
  const contour=(x,y,q)=>{c.beginPath();for(let i=0;i<=96;i++){const t=i/96*TAU;let k=1;for(const o of H)k+=o.a*Math.cos(o.h*t+o.f);c.lineTo(x+Math.cos(t)*q*k,y+Math.sin(t)*q*k)}c.closePath()};
  c.globalAlpha=1;const sg=c.createRadialGradient(p[NR-1].x,p[NR-1].y,0,hx,hy,Rr*1.15);sg.addColorStop(0,'#f4fcff');sg.addColorStop(.5,'#a5dbe6');sg.addColorStop(1,'#7a78cf');c.fillStyle=sg;contour(hx,hy,Rr);c.shadowColor='rgba(150,225,235,.55)';c.shadowBlur=Rr*.55*DPR;c.fill();c.shadowBlur=0;
  const rg=c.createLinearGradient(hx-Rr,hy-Rr,hx+Rr,hy+Rr);rg.addColorStop(0,'#0d4450');rg.addColorStop(1,'#2a2470');c.strokeStyle=rg;c.lineWidth=Math.max(1,r*.0026);
  for(let k=1;k<NR;k++){c.globalAlpha=.3+.6*k/NR;contour(p[k].x,p[k].y,Rr*(1-k/NR));c.stroke()}
  c.globalAlpha=1}}}
function genomeFrom(log){const g=[],n=Math.floor(log.length/NB)||1;let m=0;
  for(let j=0;j<NB;j++){let s=0;for(let k=0;k<n;k++)s+=(log[j*n+k]||{s:0}).s;g.push(s/n);m=Math.max(m,s/n)}
  return g.map((v,j)=>{const a=g[Math.max(0,j-1)],b=g[Math.min(NB-1,j+1)];return .4+.9*((a+2*v+b)/4)/(m||1)})}

/* ---- The double: starts as you, then keeps your outline and loses your timing ---- */
function Double(){return{x:.5,y:.5,h:R()*TAU,freeze:0,rot:0,drift:0,reset(x,y){this.x=x;this.y=y;this.freeze=0;this.drift=0;this.rot=0},
 step(hist,drift,still,t){
  this.drift=drift;const d=drift,lag=Math.min(hist.length-2,Math.floor(d*46));if(lag<0)return;
  const u=hist[hist.length-1-lag],v=hist[hist.length-2-lag];
  if(this.freeze>0)this.freeze-=1/60;else if(R()<d*d*.55/60)this.freeze=.3+R()*1.1;
  this.rot=d*(1.1*Math.sin(t*.23)+.5*Math.sin(t*.61));
  let dx=u.x-v.x,dy=u.y-v.y;const co=Math.cos(this.rot),si=Math.sin(this.rot);[dx,dy]=[dx*co-dy*si,dx*si+dy*co];
  const own=clamp(d*1.15-.15),keep=1-own*.85;
  this.h+=(.55*Math.sin(t*.4)+.5)/60*1.6;
  const sp=.0032*own*(still?1.5:1);
  const tx=Math.cos(this.h)*sp+(.5-this.x)*.006*own,ty=Math.sin(this.h)*sp+(.5-this.y)*.006*own;
  if(this.freeze>0)return;
  this.x+=dx*keep+tx;this.y+=dy*keep+ty;
  const pull=d<.001?1:Math.pow(1-d,3)*.5;this.x=lerp(this.x,u.x,pull);this.y=lerp(this.y,u.y,pull);
  this.x=clamp(this.x,.04,.96);this.y=clamp(this.y,.04,.96)}}}

/* ---- Camera: motion centroid for the signature, time-displaced halftone for the double ---- */
const CW=84,CH=63,cam={on:false,v:null,frames:[],shown:null,can:document.createElement('canvas'),lo:30,hi:200,x:.5,y:.5,dx:.5,dy:.5,hold:0,last:-1};
cam.can.width=CW;cam.can.height=CH;const cg=cam.can.getContext('2d',{willReadFrequently:true});
async function startCam(){
  const md=navigator.mediaDevices;if(!md||!md.getUserMedia)throw new Error('none');
  const st=await md.getUserMedia({video:{width:640,height:480,facingMode:'user'},audio:false});
  cam.v=document.createElement('video');cam.v.muted=true;cam.v.playsInline=true;cam.v.srcObject=st;await cam.v.play();cam.on=true;cam.frames=[]}
function stopCam(){if(cam.v&&cam.v.srcObject)cam.v.srcObject.getTracks().forEach(t=>t.stop());cam.on=false;cam.frames=[];cam.shown=null}
function centroid(a,b,px,py){let m=0,sx=0,sy=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>16){m+=d;sx+=d*(i%CW);sy+=d*Math.floor(i/CW)}}
  if(m<1400)return[px,py];return[lerp(px,sx/m/CW,.22),lerp(py,sy/m/CH,.22)]}
function camGrab(){
  if(!cam.on||cam.v.readyState<2)return;
  cg.save();cg.translate(CW,0);cg.scale(-1,1);cg.drawImage(cam.v,0,0,CW,CH);cg.restore();
  const d=cg.getImageData(0,0,CW,CH).data,f=new Uint8Array(CW*CH);let lo=255,hi=0;
  for(let i=0;i<f.length;i++){const l=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;f[i]=l;if(l<lo)lo=l;if(l>hi)hi=l}
  cam.lo=lerp(cam.lo,lo,.05);cam.hi=lerp(cam.hi,hi,.05);
  const pv=cam.frames[cam.frames.length-1];if(pv)[cam.x,cam.y]=centroid(f,pv,cam.x,cam.y);
  cam.frames.push(f);if(cam.frames.length>170)cam.frames.shift()}
function camDouble(d,t){
  const n=cam.frames.length;if(!n)return;
  if(cam.hold>0)cam.hold--;else if(R()<d*d*.5/30)cam.hold=10+Math.floor(R()*30);
  if(cam.hold>0&&d>.1&&cam.shown)return;
  const out=new Uint8Array(CW*CH);
  for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){
    const wob=.5+.5*Math.sin(y*.11+x*.05*Math.sin(t*.2)+t*.5),lag=Math.floor(d*d*(40+80*(.5+.5*Math.sin(t*.35))+6*wob));
    out[y*CW+x]=cam.frames[Math.max(0,n-1-lag)][y*CW+x]}
  if(cam.shown)[cam.dx,cam.dy]=centroid(out,cam.shown,cam.dx,cam.dy);
  cam.shown=out}
function halftone(f,x,y,w,h,col){
  if(!f)return;const s=Math.max(w/CW,h/CH),ox=x+(w-CW*s)/2,oy=y+(h-CH*s)/2;c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.fillStyle=col;c.globalAlpha=1;c.beginPath();
  const rg=Math.max(30,cam.hi-cam.lo),k=(i,j)=>clamp((f[j*CW+i]-cam.lo)/rg)*s*.44;
  for(let j=0;j<CH;j++){const py=oy+(j+.5)*s;c.moveTo(ox,py);
    for(let i=0;i<CW;i++)c.lineTo(ox+(i+.5)*s,py-k(i,j));
    for(let i=CW-1;i>=0;i--)c.lineTo(ox+(i+.5)*s,py+k(i,j))}
  c.fill();c.restore()}

/* ---- State ---- */
const S={phase:'intro',t:0,clock:0,mode:'cursor',split:.5,target:.5,idle:0,choice:null,asked:0,wait:0};
let me,form,recall,dbl,dblM,body,genome,hist,mem,raw={x:.5,y:.5},sm={x:.5,y:.5},recent=0,marks={};
function fresh(){me=Mover();form=Form();recall=Recall();dbl=Double();dblM=Mover();body=Body();genome=Array(NB).fill(.6);hist=[];mem=me.log;recent=0;sm={...raw}}
function auto(t){t*=.6;const b=Math.floor(t/1.7)+ease(clamp((t/1.7%1)*1.45));return{x:.5+.27*Math.sin(b*1.9)+.06*Math.sin(b*5),y:.42+.2*Math.cos(b*2.6)}}
fresh();
/* placeholder movement so the opening frame is alive */
for(let i=0;i<700;i++){const p=auto(i/60);me.feed(p.x,p.y)}
const demoMem=me.log.slice();genome=genomeFrom(demoMem);for(let i=0;i<110;i++)form.feed(recall.next(demoMem,.4));
form.t=0;
function show(id,on){$(id).hidden=!on}
function say(s){const p=$('prompt');if(s){p.textContent=s;p.hidden=false;p.style.opacity=1}else p.style.opacity=0}
function go(ph){S.phase=ph;S.t=0;document.body.classList.toggle('live',ph==='learn'||ph==='split');
  show('intro',ph==='intro');show('ask',ph==='ask');show('result',ph==='end');
  if(ph==='learn'){S.target=0;fresh();say(S.mode==='camera'?'Move in front of the camera. Stop when you want to stop.':'Move. Stop when you want to stop.');$('prompt').style.color=INK}
  if(ph==='split'){S.target=.5;say('');dbl.reset(sm.x,sm.y);mem=me.log.slice();marks.user=me.log.length;form.t=0}
  if(ph==='ask'){say('');S.asked=S.clock}
  if(ph==='intro'){say('');S.target=.5;stopCam();S.mode='cursor';fresh();genome=genomeFrom(demoMem)}
}
async function begin(mode){
  if(mode==='camera'){try{await startCam()}catch(e){
    $('note').textContent=e&&e.message!=='none'&&e.name==='NotFoundError'?'No camera was found. Connect one, or begin with the cursor.'
      :'The camera is blocked. Allow it in your browser’s site settings and try again, or begin with the cursor.';return}}
  S.mode=mode;go('learn')}
function choose(k){
  if(S.phase!=='ask')return;S.choice=k;S.wait=S.clock-S.asked;
  const mine=me.log.slice(-1500),f=form.log.slice(-1500),d=dblM.log.slice(-1500);
  const mf=match(mine,f),md=match(mine,d),pct=v=>v==null?'too little movement':Math.round(v*100)+'% of your habits';
  S.target=k==='pattern'?1:k==='surface'?0:.5;
  $('rTitle').textContent=k==='pattern'?'You chose the pattern':k==='surface'?'You chose the surface':'You kept looking';
  $('rText').textContent=k==='pattern'?'This form never had your outline. Nearly everything it did was recalled from moments when you moved the way you were moving then.'
    :k==='surface'?'It kept your outline the whole time. Its pauses, turns and timing had been leaving you since the screen divided.'
    :'You gave neither one the name. For '+Math.round(S.wait)+' seconds the only thing joining you to them was your looking.';
  const rows=[['You',mine,'currentColor',''],['The form',f,'currentColor',pct(mf)],['The double',d,'#d6a2ff',pct(md)]];
  const box=$('traces');box.textContent='';
  for(const[n,l,col,p]of rows){
    const lab=document.createElement('div');lab.textContent=n+(p?' ':'');if(p){lab.appendChild(document.createElement('br'));lab.append(p)}
    const v=l.slice(-720),pts=v.filter((_,i)=>i%3===0).map((q,i)=>(i*300/240).toFixed(1)+','+(37-Math.tanh(q.s*.9)*34).toFixed(1)).join(' ');
    const ns='http://www.w3.org/2000/svg',sv=document.createElementNS(ns,'svg'),pl=document.createElementNS(ns,'polyline');
    sv.setAttribute('viewBox','0 0 300 38');sv.setAttribute('preserveAspectRatio','none');sv.setAttribute('role','img');sv.setAttribute('aria-label',n+', speed over the last 12 seconds');
    pl.setAttribute('points',pts);pl.setAttribute('fill','none');pl.setAttribute('stroke',col);pl.setAttribute('stroke-width','1.5');pl.setAttribute('vector-effect','non-scaling-stroke');
    sv.appendChild(pl);box.append(lab,sv)}
  saveField(me.log);field=loadField();
  $('rNote').textContent='Speed over the last 12 seconds. '+(k==='none'?'':'You took '+S.wait.toFixed(1)+' seconds to answer. ')+(field.length===1?'One mover is':field.length+' movers are')+' now held here for the next form to remember.';
  $('result').className=k==='pattern'||(k==='none'&&!portrait)?'light':'dark';
  go('end')}

/* ---- One 60 Hz step ---- */
function step(){
  S.clock+=1/60;S.t+=1/60;
  if(SHOW&&SHOW!=='hero'){still+=1/60;const p=still<3?raw:auto(S.clock);sm={x:lerp(sm.x,p.x,still<3?.6:.06),y:lerp(sm.y,p.y,still<3?.6:.06)}}
  else if(S.phase==='intro'){const p=auto(S.clock);sm=p}
  else if(S.mode==='camera'){if(Math.floor(S.clock*30)!==cam.last){cam.last=Math.floor(S.clock*30);camGrab();if(S.phase!=='learn')camDouble(drift(),S.clock)}sm={x:lerp(sm.x,cam.x,.4),y:lerp(sm.y,cam.y,.4)}}
  else sm={x:lerp(sm.x,raw.x,.6),y:lerp(sm.y,raw.y,.6)};
  const q=me.feed(sm.x,sm.y);hist.push({...sm});if(hist.length>120)hist.shift();
  recent=lerp(recent,q.s,.06);S.idle=q.s>STILL?0:S.idle+1/60;
  if(S.phase==='learn'){if(me.log.length%12===0){const g=genomeFrom(me.log);genome=genome.map((v,i)=>lerp(v,g[i],.25))}
    const s=signature(me.log);
    if(S.t>9&&s&&s.moving<1.5&&S.t%9<.02)say('It needs something to remember.');else if(S.t>7&&s&&s.moving>1.5)say('');
    if(S.t>LEARN&&s&&s.moving>LEARN_MOVING)go('split');else if(S.idle>90)go('intro');return}
  const m=S.phase==='intro'?demoMem:mem;
  if(S.phase==='split'&&S.t%2<1/60)mem=me.log.slice();
  form.feed(recall.next(m,recent));
  if(SHOW==='double')dbl.step(hist,level,S.idle>.3,S.clock);else if(S.phase==='intro'){dbl.x=sm.x;dbl.y=sm.y}else if(S.mode==='cursor'){dbl.step(hist,drift(),S.idle>.3,S.clock);dblM.feed(dbl.x,dbl.y)}else{marks.sx=lerp(marks.sx??.5,cam.dx,.4);marks.sy=lerp(marks.sy??.5,cam.dy,.4);dblM.feed(marks.sx,marks.sy)}
  if(S.phase==='split'&&S.t>SPLIT)go('ask');
  if(S.phase==='ask'&&S.t>LOOK)choose('none');
  if(S.phase==='end'&&S.idle>IDLE_RESET)go('intro')}
let level=0,still=99;function drift(){return SHOW?level:S.phase==='split'?Math.pow(clamp((S.t-8)/(SPLIT-8)),1.3):S.phase==='ask'||S.phase==='end'?1:0}

/* ---- Draw ---- */
const ghost=Body();
function drawDemo(){
  if(SHOW==='shapes'){midnight(0,0,W,H);const cols=W<640?2:3,rows=6/cols,w=W/cols,h=H/rows,t=form.t;
    for(let k=0;k<6;k++){form.t=k*MORPH;form.draw((k%cols+.5)*w,(Math.floor(k/cols)+.5)*h,Math.min(w,h)*.92,SKIN,1)}form.t=t;return}
  const r=Math.min(W*.5,H*.62)*(W<640?1.15:1),g=r*STONE*1.2,w=W/2-2*g;mist(0,0,W,H);
  c.fillStyle=INK;c.globalAlpha=.2;c.fillRect(W/2,0,1,H);c.globalAlpha=1;
  ghost.draw(g+sm.x*w,g+sm.y*(H-2*g),r,genome,INK);body.draw(W/2+g+dbl.x*w,g+dbl.y*(H-2*g),r,genome,INK)}
function draw(){
  c.setTransform(DPR,0,0,DPR,0,0);c.globalAlpha=1;mist(0,0,W,H);
  if(SHOW==='shapes'||SHOW==='double')return drawDemo();
  const s=S.split,A=portrait?{x:0,y:0,w:W,h:H*s}:{x:0,y:0,w:W*s,h:H},B=portrait?{x:0,y:H*s,w:W,h:H*(1-s)}:{x:W*s,y:0,w:W*(1-s),h:H};
  const r=Math.min(portrait?W*.95:W*.5,portrait?H*.5:H)*.9,end=S.phase==='end';
  if(B.w>2&&B.h>2){c.save();c.beginPath();c.rect(B.x,B.y,B.w,B.h);c.clip();
    if(S.mode==='camera'&&S.phase!=='intro')halftone(S.phase==='learn'?cam.frames[cam.frames.length-1]:cam.shown,B.x,B.y,B.w,B.h,INK);
    else{const p=S.phase==='learn'?sm:dbl;let R0=B;if(S.phase==='intro')R0={...B,h:B.h*(portrait?.2:.5)};
      if(end&&S.choice==='surface'&&!portrait)R0={x:W*.56,y:0,w:W*.44,h:H};if(end&&portrait)R0={...B,h:B.h*.22};
      if(S.phase==='ask')R0={...B,h:B.h*(portrait?.6:.78)};
      c.save();const br=(S.phase==='intro'?r*(portrait?.4:.8):end&&portrait?r*.6:r)*(portrait?1.1:1),g=S.phase==='learn'?0:Math.min(br*STONE*1.2,R0.w/2,R0.h/2);body.draw(R0.x+g+p.x*(R0.w-2*g),R0.y+g+p.y*(R0.h-2*g),br,genome,INK);c.restore()}
    if(end&&S.choice==='none'&&portrait||end&&S.mode==='camera'&&S.choice==='surface'){c.globalAlpha=.82;c.fillStyle=SKIN;c.fillRect(B.x,B.y,S.mode==='camera'&&!portrait?W*.56:B.w,B.h)}
    c.restore()}
  if(A.w>2&&A.h>2){c.save();c.beginPath();c.rect(A.x,A.y,A.w,A.h);c.clip();midnight(A.x,A.y,A.w,A.h);
    let cx=A.x+A.w/2,cy=A.y+A.h/2,al=1;
    if(S.phase==='intro'||S.phase==='ask')cy-=A.h*.1;
    if(end&&S.choice==='pattern'){if(portrait)cy=H*.27;else cx=W*.75}
    if(end&&S.choice==='none'&&!portrait)al=.16;
    form.draw(cx,cy,r*1.02,SKIN,al);c.restore()}
  if(!$('inside').hidden){const g=signature(me.log.slice(-900));const l=dblM.log.slice(-900),f=form.log.slice(-900),u=me.log.slice(-900),o=v=>v==null?'–':Math.round(v*100)+'%';
    $('inside').textContent=g?`pace         ${g.pace.toFixed(2)} screen/s\nhesitation   ${Math.round(g.hesitation*100)}% still\nrhythm       ${g.rhythm.toFixed(2)} starts/s\nturn         ${g.turn.toFixed(2)} rad/s\ndouble drift ${Math.round(drift()*100)}%\nform match   ${o(match(u,f))}\ndouble match ${o(match(u,l))}`:'waiting for movement'}}
let last=0,acc=0;
let seen=true;if(SHOW)new IntersectionObserver(a=>{seen=a[a.length-1].isIntersecting}).observe(cv);
function frame(n){if(!seen||(SHOW&&reduced&&n>1500&&still>3)){last=n;requestAnimationFrame(frame);return}const dt=Math.min(.1,(n-last)/1000||0);last=n;acc+=dt;while(acc>=1/60){step();acc-=1/60}
  S.split=reduced?S.target:lerp(S.split,S.target,1-Math.pow(.15,dt));if(Math.abs(S.split-S.target)<.002)S.split=S.target;draw();requestAnimationFrame(frame)}
requestAnimationFrame(frame);

/* ---- Input ---- */
addEventListener('message',e=>{if(e.origin===location.origin||location.protocol==='file:')if(e.data&&typeof e.data.drift==='number')level=clamp(e.data.drift)});
addEventListener('pointermove',e=>{still=0;raw.x=e.clientX/W;raw.y=e.clientY/H;});
cv.addEventListener('pointerdown',e=>{raw.x=e.clientX/W;raw.y=e.clientY/H});
$('goCursor').onclick=()=>begin('cursor');$('goCam').onclick=()=>begin('camera');
$('pickA').onclick=()=>choose('pattern');$('pickB').onclick=()=>choose('surface');
$('again').onclick=()=>go('intro');
$('forget').onclick=()=>{try{localStorage.removeItem(KEY)}catch(e){}field=[];$('rNote').textContent='Every past mover has been forgotten.'};
addEventListener('keydown',e=>{if(SHOW)return;if(e.key==='i'||e.key==='I')$('inside').hidden=!$('inside').hidden;
  if(e.key==='Escape')go('intro');if(e.key==='1')choose('pattern');if(e.key==='2')choose('surface')});
/* for rehearsal: piece.step() advances one 60 Hz tick */
window.piece={S,step,raw,draw,go,choose,match,get logs(){return{me:me.log,form:form.log,dbl:dblM.log}},get drift(){return drift()}};
})();
