(()=>{
const SHOW=new URLSearchParams(location.search).get('show');       // hero | grass (the shapes) | mirror: live demos on the home page
if(SHOW)document.documentElement.classList.add('demo');
const $=id=>document.getElementById(id),cv=$('stage'),c=cv.getContext('2d');
const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,R=Math.random;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICE='#9be8ee',VIOLET='#a88cff',GROUND='#0a252e';

/* ---- Timing you may want to tune (seconds) ---- */
const T={mirror:5,       // you and your reflection
  record:5,              // length of the wave it learns
  learned:7,             // the shapes show you your wave
  again:8,               // you and the shapes wave together
  hush:1.8,              // everything is still
  broke:12,              // the reflection moves without you
  look:30,               // how long it waits for an answer
  idle:60};              // back to the start when nobody is there
const MOVE=.007,CALM=.004;   // share of the picture that counts as moving / as still

let W=1,H=1,DPR=1,portrait=false;
function size(){DPR=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;portrait=H>W||W<=640}
addEventListener('resize',()=>{size();if(S.phase==='intro')S.split=S.target=portrait?.38:.5});size();

/* ---- The picture: a camera frame, or a drawn figure whose hand is your cursor ---- */
const PW=144,PH=108,src=document.createElement('canvas');src.width=PW;src.height=PH;
const sg=src.getContext('2d',{willReadFrequently:true});
const cam={on:false,v:null};
async function startCam(){
  const md=navigator.mediaDevices;if(!md||!md.getUserMedia)throw new Error('none');
  const st=await md.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
  cam.v=document.createElement('video');cam.v.muted=true;cam.v.playsInline=true;cam.v.srcObject=st;await cam.v.play();cam.on=true}
function stopCam(){if(cam.v&&cam.v.srcObject)cam.v.srcObject.getTracks().forEach(t=>t.stop());cam.on=false;cam.v=null}
const hand={x:.5,y:.5};                       // where the figure's hand is, 0..1 of the screen
function drawFigure(h){
  const hx=PW*clamp(.5+(h.x-.5)*.62,.12,.88),hy=PH*clamp(.1+h.y*.62,.08,.8),lean=(h.x-.5)*3,side=1;
  sg.fillStyle='#161616';sg.fillRect(0,0,PW,PH);
  const body=sg.createLinearGradient(0,20,0,PH);body.addColorStop(0,'#e8e8e8');body.addColorStop(1,'#8a8a8a');
  sg.fillStyle=sg.strokeStyle=body;sg.lineCap=sg.lineJoin='round';
  sg.beginPath();sg.ellipse(72+lean,40,12,15.5,0,0,TAU);sg.fill();
  sg.fillRect(67+lean*.8,50,10,14);
  sg.beginPath();sg.moveTo(44,PH);sg.bezierCurveTo(42,72,50,64,66+lean*.6,62);sg.lineTo(78+lean*.6,62);sg.bezierCurveTo(94,64,102,72,100,PH);sg.closePath();sg.fill();
  // the waving arm: shoulder, elbow, hand
  const s=hx>=72?1:-1,sx=72+s*22,sy=72,dx=hx-sx,dy=hy-sy,d=Math.max(1,Math.hypot(dx,dy)),L=24,q=Math.sqrt(Math.max(0,L*L-d*d/4));
  const ex=(sx+hx)/2+s*Math.abs(dy)/d*q,ey=(sy+hy)/2+Math.abs(dx)/d*q*.7;
  sg.strokeStyle='#cfcfcf';sg.lineWidth=9;sg.beginPath();sg.moveTo(sx,sy);sg.quadraticCurveTo(ex,ey,hx,hy);sg.stroke();
  sg.fillStyle='#fff';sg.beginPath();sg.ellipse(hx,hy-2,6,7.5,0,0,TAU);sg.fill()}
function readPicture(h){
  if(cam.on&&!SHOW){if(cam.v.readyState>=2){const vw=cam.v.videoWidth||640,vh=cam.v.videoHeight||480,k=Math.max(PW/vw,PH/vh);
      sg.save();sg.translate(PW,0);sg.scale(-1,1);sg.drawImage(cam.v,(PW-vw*k)/2,(PH-vh*k)/2,vw*k,vh*k);sg.restore()}}
  else drawFigure(h);
  const d=sg.getImageData(0,0,PW,PH).data,f=new Uint8Array(PW*PH);
  for(let i=0;i<f.length;i++)f[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;return f}

/* ---- What moved, how much, and which way ---- */
const GW=48,GH=36,COLS=12;
function Watcher(){return{g:null,x:.5,y:.5,s:0,v:new Float32Array(COLS),m:0,see(f){
  const g=new Float32Array(GW*GH);
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){let s=0;for(let j=0;j<3;j++)for(let i=0;i<3;i++)s+=f[(y*3+j)*PW+x*3+i];g[y*GW+x]=s/9}
  const p=this.g;this.g=g;const out={m:0,s:0,x:this.x,y:this.y,v:new Float32Array(COLS)};if(!p)return out;
  let mean=0;for(let i=0;i<g.length;i++)mean+=g[i]-p[i];mean/=g.length;                     // ignore the camera changing exposure
  let n=0,cx=0,cy=0,A=0,B=0;const a=new Float32Array(COLS),b=new Float32Array(COLS);
  for(let y=1;y<GH-1;y++)for(let x=1;x<GW-1;x++){const i=y*GW+x,t=g[i]-p[i]-mean;if(Math.abs(t)<8)continue;
    const ix=(g[i+1]-g[i-1]+p[i+1]-p[i-1])/4,k=Math.floor(x/GW*COLS);n++;cx+=x;cy+=y;a[k]-=t*ix;b[k]+=ix*ix;A-=t*ix;B+=ix*ix}
  out.m=n/(GW*GH);
  if(n>4){this.x=lerp(this.x,cx/n/GW,.45);this.y=lerp(this.y,cy/n/GH,.45)}
  this.s=lerp(this.s,n>4?clamp(A/(B+300),-2,2):0,.55);
  for(let k=0;k<COLS;k++){this.v[k]=lerp(this.v[k],n>4?clamp(a[k]/(b[k]+300),-2,2):0,.5);out.v[k]=this.v[k]}
  out.s=this.s;out.x=this.x;out.y=this.y;return out}}}
/* Even out a big wave and a small one, so each person's wave is equally strong in the shapes */
function normalise(sig){const a=sig.map(q=>Math.abs(q.s)).sort((x,y)=>x-y),k=1/Math.max(.08,a[Math.floor(a.length*.85)]||1);
  return sig.map(q=>({m:q.m,s:clamp(q.s*k,-1.6,1.6),x:q.x,y:q.y,v:Array.from(q.v,z=>clamp(z*k,-1.6,1.6))}))}
function trim(sig){let a=0,b=sig.length;while(a<b-20&&sig[a].m<CALM)a++;while(b>a+20&&sig[b-1].m<CALM)b--;return sig.slice(a,b)}

/* ---- Three shapes: different outsides, one remembered wave ---- */
const forms=[{kind:'circle',u:.22,k:1},{kind:'square',u:.5,k:.92},{kind:'triangle',u:.78,k:1.08}].map(f=>({...f,p:0,v:0,trail:[]}));
const wind={s:0,v:new Float32Array(COLS)};
function blow(q){wind.s=q?q.s:0;for(let k=0;k<COLS;k++)wind.v[k]=q?q.v[k]:0}
function growStep(){for(const f of forms){const to=wind.s*1.15*f.k;f.v+=(to-f.v)*.18;f.p+=f.v/60;f.p-=f.p*1.5/60;
  f.trail.unshift(f.p);if(f.trail.length>13)f.trail.pop()}}
function outline(kind,r){c.beginPath();
  if(kind==='circle')c.arc(0,0,r,0,TAU);
  else if(kind==='square')c.rect(-r*.88,-r*.88,r*1.76,r*1.76);
  else{c.moveTo(0,-r*1.08);c.lineTo(r*1.02,r*.72);c.lineTo(-r*1.02,r*.72);c.closePath()}}
function drawGrass(x,y,w,h,tall=1e9){
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  const g=c.createRadialGradient(x+w*.5,y+h*.6,0,x+w*.5,y+h*.6,Math.hypot(w,h)*.72);g.addColorStop(0,'#1d2352');g.addColorStop(1,'#070a18');c.globalAlpha=1;c.fillStyle=g;c.fillRect(x,y,w,h);
  const room=Math.min(h,Math.max(h*.3,tall)),cy=y+h-room*.48,r=Math.min(w*.085,room*.2);
  c.lineJoin='round';
  for(const f of forms){
    const draw1=(p,alpha,lit)=>{c.save();const q=Math.tanh(p/.12)*.12;c.translate(x+w*f.u+q*w,cy-Math.abs(p)*r*1.1);c.rotate(p*1.6);
      const gr=c.createLinearGradient(-r,-r,r,r);gr.addColorStop(0,ICE);gr.addColorStop(1,VIOLET);
      c.globalAlpha=alpha;c.strokeStyle=gr;c.lineWidth=Math.max(2,r*.06);outline(f.kind,r);
      if(lit){c.fillStyle='rgba(155,232,238,.09)';c.fill();c.shadowColor='rgba(155,232,238,.6)';c.shadowBlur=r*.35*DPR}
      c.stroke();c.restore()};
    [12,8,4].forEach((i,n)=>{if(f.trail[i]!=null&&Math.abs(f.trail[i]-f.p)>.004)draw1(f.trail[i],.1+.08*n,false)});
    draw1(f.p,1,true)}
  c.restore()}

/* ---- The reflection, drawn as lines of light ---- */
const expo={lo:20,hi:220};
function meter(f){let lo=255,hi=0;for(let i=0;i<f.length;i+=7){if(f[i]<lo)lo=f[i];if(f[i]>hi)hi=f[i]}expo.lo=lerp(expo.lo,lo,.06);expo.hi=lerp(expo.hi,hi,.06)}
function drawWater(x,y,w,h){const g=c.createRadialGradient(x+w*.5,y+h*.4,0,x+w*.5,y+h*.4,Math.hypot(w,h)*.72);g.addColorStop(0,'#12505a');g.addColorStop(1,'#03141a');c.globalAlpha=1;c.fillStyle=g;c.fillRect(x,y,w,h)}
let focus=.5,aim=.5;                       // slides the crop so your waving hand stays in the mirror
function drawPicture(f,x,y,w,h,alpha=1){
  if(!f)return;const s=Math.max(w/PW,h/PH),ox=x+clamp(w/2-PW*s*focus,w-PW*s,0),oy=y+(h-PH*s)*.35,rg=Math.max(40,expo.hi-expo.lo);
  const k=i=>{const v=clamp((f[i]-expo.lo)/rg);return v*v*(1.6-.6*v)*s*.45};
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#eefcff');g.addColorStop(.55,'#b9e6ee');g.addColorStop(1,'#a3a0ee');c.fillStyle=g;c.globalAlpha=alpha;c.beginPath();
  const a=Math.max(0,Math.floor((x-ox)/s)-1),b=Math.min(PW,Math.ceil((x+w-ox)/s)+1);
  for(let j=0;j<PH;j++){const py=oy+(j+.5)*s;if(py<y-s||py>y+h+s)continue;c.moveTo(ox+(a+.5)*s,py);
    for(let i=a;i<b;i++)c.lineTo(ox+(i+.5)*s,py-k(j*PW+i));for(let i=b-1;i>=a;i--)c.lineTo(ox+(i+.5)*s,py+k(j*PW+i))}
  c.fill();c.restore()}

/* Plays your own recorded picture back, joining wherever it looks most like you do now */
function Replay(frames){return{i:0,from:null,fade:0,join(now){
    let best=1e12;for(let k=0;k<frames.length-20;k+=3){let e=0;const f=frames[k];for(let i=0;i<f.length;i+=37)e+=Math.abs(f[i]-now[i]);if(e<best){best=e;this.i=k}}this.from=now;this.fade=0},
  next(){this.i++;if(this.i>=frames.length)this.join(frames[frames.length-1]);const f=frames[this.i];if(this.fade>=1||!this.from)return f;
    this.fade+=1/20;const t=clamp(this.fade),o=new Uint8Array(f.length);for(let i=0;i<o.length;i++)o[i]=lerp(this.from[i],f[i],t);return o}}}

/* ---- The last person's wave stays in the shapes (movement only, in this browser) ---- */
const KEY='what-carries-you.wave';
function loadWave(){try{const w=JSON.parse(localStorage.getItem(KEY));return Array.isArray(w)&&w.length>20?w.map(([s,x,y,...v])=>({m:1,s,x,y,v})):null}catch(e){return null}}
function saveWave(sig){const r=z=>+z.toFixed(2);try{localStorage.setItem(KEY,JSON.stringify(sig.map(q=>[r(q.s),r(q.x),r(q.y),...q.v.map(r)])))}catch(e){}}

/* a stand-in wave, so the page is alive before anyone moves */
const standIn=t=>{const k=t%5,on=clamp(k/.7)*clamp((4.1-k)/.7);return{x:.8+.13*Math.sin(t*6.2)*on,y:lerp(.85,.2,on*on*(3-2*on))}};
const demo={frames:[],sig:[]};
{const w=Watcher();for(let i=0;i<150;i++){const f=readPicture(standIn(i/30));demo.frames.push(f);demo.sig.push(w.see(f))}demo.sig=normalise(demo.sig);for(const f of demo.frames.slice(0,60))meter(f)}

/* ---- State ---- */
const S={phase:'intro',t:0,clock:0,tick:0,mode:'cursor',split:portrait?.38:.5,target:portrait?.38:.5,idle:0,calm:0,moved:0,choice:null};
let watch=Watcher(),live=null,shown=demo.frames[40],now=demo.frames[40],hist=[],rec=null,play=null,gi=0,old=loadWave(),touched=false,still=99;
const pointer={x:.5,y:.6};
function show(id,on){$(id).hidden=!on}
function say(s,side){const p=$('prompt');if(!s){p.hidden=true;return}p.hidden=false;p.className=side||'';if(p.textContent!==s){p.textContent=s;p.style.animation='none';void p.offsetWidth;p.style.animation=''}}
const isCam=()=>S.mode==='camera';
function go(ph){S.phase=ph;S.t=0;S.moved=0;S.calm=0;
  document.body.classList.toggle('live',!['intro','ask','end'].includes(ph));
  show('intro',ph==='intro');show('ask',ph==='ask');show('result',ph==='end');
  if(ph==='intro'){stopCam();S.mode='cursor';S.target=portrait?.38:.5;say('');watch=Watcher();hist=[];rec=play=null;gi=0;old=loadWave();expo.lo=20;expo.hi=220;whose()}
  if(ph==='mirror'||ph==='intro')aim=.5;
  if(ph==='mirror'){S.target=0;watch=Watcher();hist=[];rec=play=null;blow(null);say(isCam()?'This is your reflection.':TOUCH?'This is you. Your finger moves its hand.':'This is you. The cursor is your hand.')}
  if(ph==='wave'){rec={frames:[],sig:[],on:false};say(isCam()?'Wave at yourself.':'Move your hand. Wave.')}
  if(ph==='learned'){S.target=.5;gi=0;say('These shapes learned your wave.','left')}
  if(ph==='again'){say('Now wave together.')}
  if(ph==='still'){say('Hold still.')}
  if(ph==='hush'){say('')}
  if(ph==='broke'){play=Replay(rec.frames);play.join(shown)}
  if(ph==='ask'){say('')}
}
function whose(){$('whose').textContent=old?'The shapes are moving the way the last person waved.':'The shapes are waiting for a wave to remember.'}
async function begin(mode){
  if(mode==='camera'){$('note').textContent='Waiting for the camera…';try{await startCam()}catch(e){
    $('note').textContent=e&&e.name==='NotFoundError'?'No camera was found. You can still play without one.':'The camera is blocked. Allow it in your browser’s site settings and try again, or play without it.';return}
    $('note').textContent=NOTE}
  S.mode=mode;go('mirror')}
const NOTE=$('note').textContent,TOUCH=matchMedia('(pointer: coarse)').matches;if(TOUCH)$('goCursor').textContent='Use touch instead';
function choose(k){if(S.phase!=='ask')return;S.choice=k;S.target=k==='pattern'?1:k==='surface'?0:.5;
  $('rTitle').textContent=k==='pattern'?'You chose the one that moves like you.':k==='surface'?'You chose the one that looks like you.':'You didn’t choose.';
  $('rText').textContent=k==='pattern'?'They have never had your face. When you stop, they stop.':k==='surface'?'It stopped following you. It is still waving.':'One has your movement. One has your face. You kept looking for yourself in both.';
  saveWave(rec.sig);$('rNote').textContent='The shapes will remember your wave for the next person.';
  $('result').className=k==='surface'?'b':'a';go('end')}

/* Recall: the shapes never copies you live. While you move, it goes through the wave it remembers. */
function recall(sig,moving){if(!moving){blow(null);return}
  blow(sig[gi++%sig.length])}

/* ---- 30 pictures a second ---- */
function look(){
  let h;
  if(SHOW){still+=1/30;h=touched?pointer:standIn(S.clock)}
  else h=S.phase==='intro'?standIn(S.clock):pointer;
  hand.x=lerp(hand.x,h.x,.5);hand.y=lerp(hand.y,h.y,.5);
  now=readPicture(hand);meter(now);const q=watch.see(now);live=q;
  hist.push(now);if(hist.length>30)hist.shift();
  const moving=q.m>MOVE;S.idle=moving?0:S.idle+1/30;S.calm=q.m<CALM?S.calm+1/30:0;if(moving)S.moved+=1/30;
  if(SHOW==='mirror'){
    if(!rec)rec={frames:demo.frames.slice(),sig:[]};
    if(touched&&moving){rec.frames.push(now);if(rec.frames.length>150)rec.frames.shift()}
    if(touched&&still>1.4){if(!play){play=Replay(rec.frames);play.join(shown)}shown=play.next()}else{play=null;shown=now}return}
  if(SHOW==='grass'){const g=q.s*demo.k;touched?blow({s:clamp(g,-1.5,1.5),v:Array.from(q.v,z=>clamp(z*demo.k,-1.5,1.5))}):recall(demo.sig,true);return}
  switch(S.phase){
    case'intro':shown=now;recall(old||demo.sig,true);break;
    case'mirror':shown=now;if(S.t>T.mirror)go('wave');break;
    case'wave':shown=now;
      if(!rec.on){if(S.moved>.15){rec.on=true;S.t=0;S.moved=0;say('Keep waving.')}else if(S.idle>T.idle)go('intro');break}
      rec.frames.push(now);rec.sig.push(q);
      if(S.t>T.record){if(S.moved<1.5){rec={frames:[],sig:[],on:false};S.moved=0;say('A bigger wave.')}
        else{const on=rec.sig.filter(z=>z.m>MOVE),gx=on.reduce((a,z)=>a+z.x,0)/on.length;aim=.5+(gx-.5)*.72;rec.sig=normalise(trim(rec.sig));go('learned')}}break;
    case'learned':shown=now;recall(rec.sig,S.t>1.6);if(S.t>T.learned)go('again');break;
    case'again':{const lag=Math.floor(clamp(S.t/T.again)*7);shown=hist[Math.max(0,hist.length-1-lag)];recall(rec.sig,S.idle<.35);
      if(S.t>T.again&&(S.moved>1.5||S.t>T.again*2))go('still');break}
    case'still':shown=hist[Math.max(0,hist.length-8)];recall(rec.sig,S.idle<.35);if(S.calm>.9||S.t>9)go('hush');break;
    case'hush':shown=now;recall(rec.sig,S.idle<.35);if(S.t>T.hush)go('broke');break;
    case'broke':shown=play.next();recall(rec.sig,S.idle<.35);
      if(S.t>3.5&&S.t<T.broke)say(S.idle>1?'You are still. Your reflection isn’t.':'Your reflection isn’t following you.','right');if(S.t>T.broke)go('ask');break;
    case'ask':shown=play.next();recall(rec.sig,S.idle<.35);if(S.t>T.look)choose('none');break;
    case'end':shown=play.next();recall(rec.sig,S.idle<.35);if(S.idle>T.idle||S.t>T.idle*3)go('intro')}}
{const raw=Watcher();let p=.08;for(const f of demo.frames)p=Math.max(p,Math.abs(raw.see(f).s));demo.k=1.3/p}
function step(){S.clock+=1/60;S.t+=1/60;focus=lerp(focus,aim,.04);if(++S.tick%2===0)look();growStep()}

/* ---- Draw ---- */
function shade(x,y,w,h,col,amt){const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,col);g.addColorStop(.55,col);g.addColorStop(1,col.replace(/[\d.]+\)$/,'0)'));c.globalAlpha=amt;c.fillStyle=g;c.fillRect(x,y,w,h);c.globalAlpha=1}
function draw(){
  c.setTransform(DPR,0,0,DPR,0,0);c.globalAlpha=1;
  if(SHOW==='grass'){drawGrass(0,0,W,H);return}
  if(SHOW==='mirror'){drawWater(0,0,W,H);drawPicture(shown,0,0,W,H);return}
  const s=S.split,A=portrait?{x:0,y:0,w:W,h:H*s}:{x:0,y:0,w:W*s,h:H},B=portrait?{x:0,y:H*s,w:W,h:H*(1-s)}:{x:W*s,y:0,w:W*(1-s),h:H};
  const top=S.phase==='intro'?(portrait?.63:.42):S.phase==='ask'?(portrait?.36:.3):0;
  if(B.w>2&&B.h>2){drawWater(B.x,B.y,B.w,B.h);
    if(S.phase==='intro')drawPicture(shown,B.x,B.y+B.h*top,B.w,B.h*(1-top));
    else if(S.phase==='ask')drawPicture(shown,B.x,B.y+B.h*top,B.w,B.h*(1-top));
    else if(S.phase==='end'&&S.choice==='surface')portrait?drawPicture(shown,0,H*.42,W,H*.58):drawPicture(shown,W*.42,0,W*.58,H);
    else drawPicture(shown,B.x,B.y,B.w,B.h)}
  if(A.w>2&&A.h>2){drawGrass(A.x,A.y,A.w,A.h,S.phase==='end'?A.h-$('result').offsetHeight:1e9)}}
let last=0,acc=0,seen=true;
if(SHOW)new IntersectionObserver(a=>{seen=a[a.length-1].isIntersecting}).observe(cv);
function frame(n){requestAnimationFrame(frame);const dt=Math.min(.1,(n-last)/1000||0);last=n;if(!seen||(SHOW&&reduced&&!touched&&n>1500))return;
  acc+=dt;while(acc>=1/60){step();acc-=1/60}
  S.split=reduced?S.target:lerp(S.split,S.target,1-Math.pow(.12,dt));if(Math.abs(S.split-S.target)<.002)S.split=S.target;draw()}
whose();requestAnimationFrame(frame);

/* ---- Input ---- */
const point=e=>{pointer.x=e.clientX/W;pointer.y=e.clientY/H;touched=true;still=0};
addEventListener('pointermove',point);cv.addEventListener('pointerdown',point);
$('goCam').onclick=()=>begin('camera');$('goCursor').onclick=()=>begin('cursor');
$('pickA').onclick=()=>choose('pattern');$('pickB').onclick=()=>choose('surface');$('again').onclick=()=>go('intro');
$('forget').onclick=()=>{try{localStorage.removeItem(KEY)}catch(e){}$('rNote').textContent='Your wave has been forgotten.'};
addEventListener('keydown',e=>{if(SHOW)return;if(e.key==='Escape')go('intro');if(e.key==='1')choose('pattern');if(e.key==='2')choose('surface')});
/* for rehearsal and testing: piece.step() advances one 60th of a second */
window.piece={S,step,draw,go,choose,pointer,forms,get live(){return live},get rec(){return rec},get frames(){return{shown,now}}};
})();
