{
const $=(q,r=document)=>r.querySelector(q),main=$('#main');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const today=()=>{const d=new Date();return[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');};
const DAY=864e5,KEY='piano-claude-v1';

// ---------- 进度：先存本机，登录 claude.ai 时再同步到账号 ----------
let store={};try{store=JSON.parse(localStorage.getItem(KEY))||{};}catch{}
let col=null;const queue=new Set();let pushing=false;
const local=()=>{try{localStorage.setItem(KEY,JSON.stringify(store));}catch{}};
async function push(){if(!col||pushing)return;pushing=true;
  try{while(queue.size){const id=[...queue][0];queue.delete(id);await col.doc(id).set(store[id]);}}catch(e){console.warn('同步失败',e);}
  pushing=false;}
const rec=id=>store[id]||{t:0,steps:{},weak:[]};
function put(id,patch){store[id]={...rec(id),...patch,t:Date.now()};local();queue.add(id);push();}
// 合并另一份进度：每首歌取较新的一份，练琴时间按天取较长的
function merge(far){for(const k in far){const a=store[k],b=far[k];
  if(k==='days'){const d={...(b.d||{})};for(const x in a?.d||{})d[x]=Math.max(d[x]||0,a.d[x]);store[k]={t:Date.now(),d};}
  else if(!a||b.t>a.t)store[k]=JSON.parse(JSON.stringify(b));}}
// 备份文本来自外部，只收认得的字段
function readBackup(text){
  const raw=JSON.parse(text).piano,num=x=>Number.isFinite(x)?x:0,out={};if(!raw||typeof raw!=='object')throw Error();
  for(const k of Object.keys(raw)){const x=raw[k];if(!x||typeof x!=='object')continue;
    if(k==='days'){const d={};for(const y in x.d||{})if(/^\d{4}-\d\d-\d\d$/.test(y))d[y]=num(x.d[y]);out.days={t:num(x.t),d};continue;}
    if(!/^my-[a-z0-9]+$/.test(k)&&![...SONGS,...DRILLS].some(s=>s.id===k))continue;
    const steps={};for(const y in x.steps||{})if(Object.hasOwn(LAYERS,y))steps[y]=num(x.steps[y]);
    const o=out[k]={t:num(x.t),steps,weak:(Array.isArray(x.weak)?x.weak:[]).filter(w=>/^[a-z]+\d+$/.test(w)),rev:num(x.rev),n:num(x.n)};
    if(x.speed>=30&&x.speed<=110)o.speed=num(x.speed);
    if(x.jp&&typeof x.jp.text==='string'){const jp={title:String(x.jp.title).slice(0,60),text:x.jp.text.slice(0,20000),beats:[2,3,4].includes(x.jp.beats)?x.jp.beats:4,bpm:Math.max(30,Math.min(200,num(x.jp.bpm)||76))};try{readJianpu(jp.text,jp.beats);o.jp=jp;}catch{}}}
  return out;}
async function sync(){
  try{const c=window.claude;if(!c?.use)return;const[db,user]=await Promise.all([c.use('db'),c.use('user')]);if(!db||!user)return;
    const id=await user.id();if(!id)return;const cl=db.collection('data/users/'+id),snap=await cl.get();
    if(snap.metadata?.fromCache)return;
    const far={};snap.docs.forEach(d=>far[d.id]=d.data());
    merge(far);
    col=cl;for(const k in store)if(!far[k]||store[k].t>far[k].t)queue.add(k);
    local();push();if(!P&&!$('#title'))route();
  }catch(e){console.warn('进度只保存在本机',e);}
}
function addTime(sec){if(sec<5)return;const d={...(store.days?.d||{})};d[today()]=(d[today()]||0)+Math.round(sec);store.days={t:Date.now(),d};local();queue.add('days');push();}

// ---------- 曲目 ----------
const mine=()=>Object.keys(store).filter(k=>k.startsWith('my-')&&store[k].jp).flatMap(k=>{const x=store[k].jp;try{const j=readJianpu(x.text,x.beats);return[{id:k,title:x.title,by:'我写入的谱',beats:x.beats,bpm:x.bpm,own:1,...j,tip:j.auto?'左手和弦是自动配的，听着不合适就在谱里自己标，例如 [F]。':''}];}catch{return[];}});
const all=()=>[...DRILLS,...SONGS,...mine()],find=id=>all().find(x=>x.id===id);
const mainSteps=s=>Object.keys(arrange(s).layers).filter(k=>k!=='acc');
const done=(s,k)=>!!rec(s.id).steps?.[k],finished=s=>mainSteps(s).every(k=>done(s,k)),ordered=()=>PATH.flatMap(p=>p[2]).map(find);
function nextUp(){ // 接着上次没练完的歌，没有就按路线往下，第一次从《送别》开始
  const open=SONGS.filter(s=>!finished(s)),used=open.filter(s=>rec(s.id).t).sort((a,b)=>rec(b.id).t-rec(a.id).t),any=SONGS.some(s=>rec(s.id).t);
  const s=used[0]||(any&&ordered().find(x=>open.includes(x)))||(any?SONGS.at(-1):find('songbie'));return{s,k:mainSteps(s).find(k=>!done(s,k))||'full'};}
const GAPS=[1,3,7,14,30,60,90];
const dueIn=s=>{const r=rec(s.id),ts=Object.values(r.steps||{});if(!ts.length)return null;return Math.max(...ts,r.rev||0)+GAPS[Math.min(6,r.n||0)]*DAY*.8-Date.now();};
const reviewDue=()=>all().filter(s=>{const d=dueIn(s);return d!==null&&d<0;}).sort((a,b)=>dueIn(a)-dueIn(b))[0];

// ---------- 声音 ----------
let ac,master;const bufs={},live=new Set(),held={};
async function audio(){if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();
    const comp=ac.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=3;
    const ir=ac.createBuffer(2,ac.sampleRate*1.6,ac.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<d.length;i++){lp+=.35*(Math.random()*2-1-lp);d[i]=lp*Math.exp(-i/ac.sampleRate*4);}}
    const rv=ac.createConvolver();rv.buffer=ir;const wet=ac.createGain();wet.gain.value=.3;
    master=ac.createGain();master.gain.value=.8;master.connect(comp).connect(ac.destination);master.connect(rv).connect(wet).connect(comp);}
  if(ac.state!=='running')await ac.resume();return ac;}
const buf=m=>bufs[m]??=(()=>{const x=synth(m,ac.sampleRate),b=ac.createBuffer(1,x.length,ac.sampleRate);b.copyToChannel(x,0);return b;})();
function strike(m,at,vol=.4,dur=3){const n=ac.createBufferSource(),g=ac.createGain();n.buffer=buf(m);g.gain.setValueAtTime(vol,at);g.gain.setTargetAtTime(0,at+dur,.09);n.connect(g).connect(master);n.start(at);n.stop(at+dur+.8);const v={n,g};live.add(v);n.onended=()=>live.delete(v);return v;}
function tick(at,hi){const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=hi?2300:1700;g.gain.setValueAtTime(.13,at);g.gain.exponentialRampToValueAtTime(.001,at+.04);o.connect(g).connect(ac.destination);o.start(at);o.stop(at+.05);}
function hush(){for(const v of live){try{v.g.gain.cancelScheduledValues(0);v.g.gain.setTargetAtTime(0,ac.currentTime,.03);v.n.stop(ac.currentTime+.2);}catch{}}live.clear();}

// ---------- 麦克风 ----------
let mic=null;
async function openMic(cb){
  await audio();if(!navigator.mediaDevices?.getUserMedia)throw Object.assign(Error(),{name:'NotFoundError'});
  const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  closeMic();const src=ac.createMediaStreamSource(st),an=ac.createAnalyser();an.fftSize=FN;src.connect(an);const x=new Float32Array(FN);
  mic={st,src,id:setInterval(()=>{an.getFloatTimeDomainData(x);cb(x,ac.sampleRate,performance.now());},45)};}
function closeMic(){if(!mic)return;clearInterval(mic.id);mic.src.disconnect();mic.st.getTracks().forEach(t=>t.stop());mic=null;}
const micErr=e=>e.name==='NotAllowedError'?'麦克风没有打开。请在电脑或手机的浏览器里打开本页并点允许，Claude 手机 App 内暂不支持。其他功能照常可用。':e.name==='NotFoundError'?'没有找到麦克风。':'麦克风打不开：'+e.message;

// ---------- 电子琴（MIDI）、屏幕琴键、电脑键盘 ----------
let midi=null,onKey=null;const down=new Set();
const hook=()=>{const ins=[...midi.inputs.values()];ins.forEach(i=>i.onmidimessage=e=>{const[c,n,v]=e.data;if((c&240)===144&&v)key(n,true,false);else if((c&240)===128||(c&240)===144)key(n,false,false);});return ins.map(i=>i.name||'电子琴');};
async function openMidi(){if(!navigator.requestMIDIAccess)throw Error('no');midi=await navigator.requestMIDIAccess({sysex:false});midi.onstatechange=()=>{hook();if($('#ms'))showMidi();};try{localStorage.setItem('piano-midi','1');}catch{}return hook();}
const hasMidi=()=>midi&&[...midi.inputs.values()].some(i=>i.state!=='disconnected');
async function key(m,on,snd=true){ // snd：屏幕琴键自己发声，电子琴由琴发声
  if(on){down.add(m);onKey?.(m);if(snd){await audio();held[m]?.g.gain.setTargetAtTime(0,ac.currentTime,.05);held[m]=strike(m,ac.currentTime,.45,4);}}
  else{down.delete(m);const v=held[m];if(v&&ac){v.g.gain.cancelScheduledValues(ac.currentTime);v.g.gain.setTargetAtTime(0,ac.currentTime+.05,.12);delete held[m];}}
  redraw();}
const QW={a:0,w:1,s:2,e:3,d:4,f:5,t:6,g:7,y:8,h:9,u:10,j:11,k:12,o:13,l:14};
addEventListener('keydown',e=>{if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key===' '&&P&&e.target===document.body){e.preventDefault();P.play?stop():P.wait?0:play();return;}
  const k=QW[e.key.toLowerCase()];if(k!==undefined&&board)key((P?tonicOf(P.s):60)+k,true);});
addEventListener('keyup',e=>{const k=QW[e.key.toLowerCase()];if(k!==undefined&&board)key((P?tonicOf(P.s):60)+k,false);});

// ---------- 琴键与下落的音符（同一张画布） ----------
let board=null;const redraw=()=>{if(board&&!board.raf)board.raf=requestAnimationFrame(()=>{if(!board)return;board.raf=0;paintBoard();});};
function mount(cv,lo,hi,fall){
  const W=cv.clientWidth,want=Math.max(8,Math.round(W/44));while(isBlack(lo))lo--;while(isBlack(hi))hi++;
  const count=()=>{let c=0;for(let m=lo;m<=hi;m++)if(!isBlack(m))c++;return c;};
  for(let t=0;count()<want&&t<60;t++){if(t%2&&lo>21){lo--;while(isBlack(lo))lo--;}else if(hi<108){hi++;while(isBlack(hi))hi++;}}
  board={cv,lo,hi,n:count(),fall,raf:0};
  const ptr={};const at=e=>{const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;return hit(x,y);};
  cv.onpointerdown=e=>{const m=at(e);if(m===null)return;e.preventDefault();cv.setPointerCapture(e.pointerId);ptr[e.pointerId]=m;key(m,true);};
  cv.onpointermove=e=>{if(!(e.pointerId in ptr))return;const m=at(e);if(m!==null&&m!==ptr[e.pointerId]){key(ptr[e.pointerId],false);ptr[e.pointerId]=m;key(m,true);}};
  cv.onpointerup=cv.onpointercancel=e=>{if(e.pointerId in ptr){key(ptr[e.pointerId],false);delete ptr[e.pointerId];}};
  redraw();}
function geom(){const{cv,lo,hi,n,fall}=board,W=cv.clientWidth,H=cv.clientHeight,ww=W/n,kh=fall?Math.min(110,H*.48):H,top=H-kh,g={};let i=0;
  for(let m=lo;m<=hi;m++){if(isBlack(m))g[m]={x:i*ww-ww*.31,w:ww*.62,b:1};else{g[m]={x:i*ww,w:ww,b:0};i++;}}return{W,H,ww,kh,top,g};}
function hit(x,y){const{top,kh,g}=geom();if(y<top)return null;if(y<top+kh*.62)for(const m in g)if(g[m].b&&x>=g[m].x&&x<g[m].x+g[m].w)return+m;for(const m in g)if(!g[m].b&&x>=g[m].x&&x<g[m].x+g[m].w)return+m;return null;}
function paintBoard(){
  const{cv,fall}=board,dpr=Math.min(2,devicePixelRatio||1),{W,H,ww,kh,top,g}=geom();if(!W)return;if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);}
  const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';
  const RC='#e8485f',LC='#4f8df0',lit={};
  const box=(x,y,w,h,r,f)=>{c.fillStyle=f;c.beginPath();c.roundRect?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h);c.fill();};
  if(fall&&P){const pos=P.pos,px=Math.max(26,top/4),B=P.s.beats;
    c.strokeStyle='#ffffff22';c.lineWidth=1;for(let b=Math.ceil(pos/B)*B;(b-pos)*px<top;b+=B){const y=top-(b-pos)*px;c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
    const L=evs();for(const e of L){if(e.t>pos+top/px)break;for(const n of e.notes){if(e.t+n.dur<=pos+.02||!inSel(e))continue;const k=g[n.midi+P.shift];if(!k)continue;
      const y2=Math.min(top,top-(e.t-pos)*px),y1=top-(e.t+n.dur-pos)*px;if(P.mem&&!P.play&&e.t>pos+.01)continue;
      c.save();c.beginPath();c.rect(0,0,W,top);c.clip();const w=Math.max(12,k.w-3);box(k.x+(k.w-w)/2,y1+1,w,Math.max(8,y2-y1-2),5,n.h==='r'?RC:LC);
      if(y2-y1>13){c.fillStyle='#fff';c.font='700 14px system-ui';c.fillText(n.g,k.x+k.w/2,y2-10);}c.restore();
      if(e.t<=pos+.03)lit[n.midi+P.shift]=n;}}}
  for(const bl of[0,1])for(const m in g){const k=g[m];if(k.b!==bl)continue;const L=!P?.mem||P?.play?lit[m]:null,dn=down.has(+m),h=bl?kh*.62:kh;
    box(k.x+(bl?0:.7),top,k.w-(bl?0:1.4),h-(bl?0:2),bl?3:4,L?(L.h==='r'?RC:LC):dn?'#f3b63f':bl?'#1d1412':'#fffdf9');
    if(bl&&!L&&!dn)box(k.x+2,top,k.w-4,h-7,2,'#3a2c28');
    if(L){c.fillStyle='#fff';c.font='800 '+Math.min(20,Math.max(13,k.w*.6))+'px system-ui';c.fillText(L.g,k.x+k.w/2,top+h-(bl?14:40));}
    if(!bl&&k.w>13){const d=[1,0,2,0,3,4,0,5,0,6,0,7][m%12];c.fillStyle=L?'#fff':'#6b5a56';c.font='600 '+Math.min(15,k.w*.62)+'px system-ui';c.fillText(d,k.x+k.w/2,top+h-16);if(+m===60&&!L&&k.w>12){c.fillStyle='#a3182c';c.font='700 13px system-ui';c.fillText('中',k.x+k.w/2,top+h-38);}
      const o=Math.floor(m/12)-(P?tonicOf(P.s)/12:5);for(let i=0;i<Math.min(3,Math.abs(o));i++)c.fillRect(k.x+k.w/2-1.2,top+h+(o>0?-26-i*4:-8+i*3.4),2.4,2.4);}}
}

// ---------- 首页与曲目 ----------
const row=(s,t)=>{const m=mainSteps(s);return `<a class="item" href="#song-${s.id}"><b>${esc(s.title)}<small>${esc(t)}</small></b><span class="pips" aria-label="已过 ${m.filter(k=>done(s,k)).length} 步，共 ${m.length} 步">${m.map(k=>`<i class="${done(s,k)?'ok':''}"></i>`).join('')}</span></a>`;};
function home(){
  const n=nextUp(),r=reviewDue(),days=store.days?.d||{},wk=Object.keys(days).filter(d=>Date.now()-new Date(d+'T12:00')<7*DAY),min=Math.round(wk.reduce((a,d)=>a+days[d],0)/60);
  const st=Object.keys(store).some(k=>Object.keys(store[k].steps||{}).length),stage=PATH.find(p=>p[2].includes(n.s.id)),ds=(stage?.[2]||[]).map(find).filter(x=>DRILLS.includes(x)),drill=ds.find(d=>!finished(d))||ds[0]||DRILLS[0];
  main.innerHTML=`<section class="hero"><div class="w"><h1>${esc(n.s.title)}</h1><p>${st?'接着练':'从这里开始'}：${LAYERS[n.k]}。${esc(LAYER_TIP[n.k])}</p><div class="row"><a class="btn go" href="#song-${n.s.id}">开始练</a><a class="btn" href="#link">接上我的琴</a></div></div><canvas id="hk" aria-label="可以弹响的琴键"></canvas></section>
  <div class="w"><h2>今天十五分钟</h2><div style="margin-top:10px">${[[drill,'热身 3 分钟'],[r&&r!==n.s?r:SONGS.find(s=>finished(s)&&s!==n.s)||SONGS[n.s===SONGS[1]?0:1],r&&r!==n.s?'复习 5 分钟，到了该温习的日子':'随便弹 2 分钟，弹给自己听'],[n.s,'主攻，只练'+LAYERS[n.k]]].map(([s,t])=>row(s,t)).join('')}</div>
  <p class="soft" style="margin-top:14px">${min?`最近七天练了 ${wk.length} 天，共 ${min} 分钟。`:'练琴时间会自动记在这里。'}上面的琴键可以直接点着玩，1 就是 Do。</p></div>`;
  mount($('#hk'),60,76,false);}
function path(){const my=mine();
  main.innerHTML=`<div class="w"><h1>从一根手指到两只手</h1><p class="soft" style="margin:10px 0 24px;max-width:46em">每首歌拆成四步：右手旋律、左手、双手简易、双手完整。琴键涂满就是会了，之后会按 1、3、7、14、30、60、90 天提醒您温习。每首歌另有弹唱伴奏。</p>
  ${PATH.map(p=>`<section class="stage"><div><h2>${p[0]}</h2><p>${p[1]}</p></div><div>${p[2].map(id=>{const s=find(id);return row(s,s.by);}).join('')}</div></section>`).join('')}
  <section class="stage"><div><h2>我写入的谱</h2><p>想弹的流行歌和诗歌放在这里</p></div><div>${my.map(s=>row(s,s.by)).join('')||'<p>还没有。有简谱的歌，照着打进来就能分手练、慢放和跟弹。</p>'}<a class="btn" style="margin-top:14px" href="#import">写入一份简谱</a></div></section></div>`;}

// ---------- 接琴 ----------
function showMidi(){const ns=midi?[...midi.inputs.values()].filter(i=>i.state!=='disconnected').map(i=>i.name||'电子琴'):[];$('#ms').textContent=!midi?'':ns.length?'已接上：'+ns.join('、')+'。按几个键，下面的琴键会亮。':'还没发现琴。请检查数据线和琴的电源，插好后会自动出现。';}
function link(){
  main.innerHTML=`<div class="w"><h1>接上我的琴</h1><section class="stage" style="margin-top:20px"><div><h2>普通钢琴</h2><p>用麦克风听</p></div><div><p style="color:inherit">把手机或电脑放在谱架上，环境安静些。先试一下能不能听准：弹一个音，看这里显示什么。</p><div class="row" style="margin-top:12px"><button class="go" id="mic">打开麦克风试音</button><span id="msg" aria-live="polite"></span></div><p class="heard" id="hd" style="color:inherit">–</p></div></section>
  <section class="stage"><div><h2>电子琴、电钢琴</h2><p>用数据线，最准</p></div><div><p style="color:inherit">琴上有 USB 口的话，用数据线接电脑，或用转接头接安卓手机，再用 Chrome 打开本页。这种方式能认准每一个键，双手和弦也不会听错。</p><div class="row" style="margin-top:12px"><button id="mb">连接电子琴</button><span id="ms" aria-live="polite"></span></div></div></section>
  <section class="stage"><div><h2>身边没有琴</h2><p>先用屏幕练</p></div><div><p style="color:inherit">直接点下面的琴键。电脑上也可以按键盘 A S D F G H J，对应 1 到 7。</p></div></section></div><canvas id="hk" aria-label="琴键"></canvas>`;
  mount($('#hk'),53,79,false);if(midi)showMidi();
  $('#mb').onclick=async()=>{try{await openMidi();showMidi();}catch{$('#ms').textContent=inClaude?'这个页面在 Claude 里打开，这里没连上电子琴。请用 Chrome 打开“安装与更新”里的独立网址，或先用麦克风。':'这个浏览器连不了电子琴，请用 Chrome 打开，并允许使用 MIDI 设备。';}};
  let last=null,n=0,show=null;
  $('#mic').onclick=async()=>{if(mic){closeMic();$('#mic').textContent='打开麦克风试音';$('#msg').textContent='';return;}
    try{await openMic((x,r)=>{const hz=pitch(x.subarray(FN-4096),r);if(!$('#hd'))return;if(!hz){n=0;return;}const f=69+12*Math.log2(hz/440),m=Math.round(f);n=m===last?n+1:1;last=m;if(n<3)return;
        const o=Math.floor(m/12)-5,d=[1,'#1',2,'b3',3,4,'#4',5,'b6',6,'b7',7][m%12],c=Math.round((f-m)*100);$('#hd').textContent=d+(o>0?' 高'+(o>1?o+'个':'')+'八度':o<0?' 低'+(o<-1?-o+'个':'')+'八度':'');
        $('#msg').textContent=`${noteName(m)}${Math.abs(c)>25?'，琴比标准音'+(c>0?'高':'低')+' '+Math.abs(c)+' 音分，该请调律师了':''}`;if(show!==m){down.delete(show);down.add(show=m);redraw();}});$('#mic').textContent='关闭麦克风';$('#msg').textContent='正在听';}
    catch(e){if($('#msg'))$('#msg').textContent=micErr(e);}};}

// ---------- 写入简谱 ----------
function importer(){
  main.innerHTML=`<div class="w"><h1>写入我的谱</h1><p class="soft" style="margin-top:8px;max-width:46em">《月亮代表我的心》《童年》这类歌仍受版权保护，本页不自带。您手上有简谱的话，照着打进来，左手和指法会自动配好。</p>
  <form class="form" id="f"><label>歌名<input type="text" id="title" required maxlength="60"></label><div class="row"><label>每小节几拍<select id="beats"><option>4</option><option>3</option><option>2</option></select></label><label>速度（每分钟拍数）<input type="text" inputmode="numeric" id="bpm" value="76" size="5"></label></div>
  <label>简谱<textarea id="jp" spellcheck="false" placeholder="[C] 5 3_ 5_ 1' - | [F] 6 1' [C] 5 - |"></textarea></label>
  <p class="soft">数字之间空一格，小节用竖线隔开。<b>5_</b> 是半拍，<b>5__</b> 是四分之一拍，<b>5.</b> 是附点，<b>-</b> 延长一拍，<b>0</b> 休止，<b>1'</b> 高音，<b>5,</b> 低音，<b>#4</b> 升半音。和弦写在方括号里，例如 [Am]，不写就自动配。</p>
  <p id="msg" aria-live="polite"></p><div class="row"><button class="go">存下来开始练</button><button type="button" id="ex">放一个例子</button></div></form></div>`;
  $('#ex').onclick=()=>{$('#title').value||='送别第一句';$('#jp').value="5 3_ 5_ 1' - | 6 1' 5 - |\n5 1_ 2_ 3 2_ 1_ | 2 - - - |";};
  $('#f').onsubmit=e=>{e.preventDefault();const text=$('#jp').value.slice(0,20000),beats=+$('#beats').value;
    try{const s={id:'x',title:'',beats,...readJianpu(text,beats)};if(!arrange(s).mel.length)throw Error('还没有写音符');}catch(err){$('#msg').textContent=err.message;return;}
    const id='my-'+Date.now().toString(36);put(id,{jp:{title:$('#title').value.trim(),text,beats,bpm:Math.max(30,Math.min(200,parseInt($('#bpm').value)||76))}});location.hash='song-'+id;};}

// ---------- 安装、更新、备份 ----------
const inClaude=self!==top||/(^|\.)claude\.(ai|com)$/.test(location.hostname)||/claudeusercontent/.test(location.hostname);
const installed=matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
let ask=null,swr=null,updating=false;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;if($('#inst'))$('#inst').hidden=false;});
addEventListener('appinstalled',()=>{ask=null;if($('#inst'))$('#inst').hidden=true;if($('#im'))$('#im').textContent='装好了，以后从桌面图标打开。';});
function offer(){if(swr?.waiting&&navigator.serviceWorker.controller)$('#upd').hidden=false;}
$('#doupd').onclick=()=>{stop();updating=true;swr?.waiting?.postMessage('update');};$('#later').onclick=()=>{$('#upd').hidden=true;};
async function setupApp(){
  if(inClaude||!('serviceWorker' in navigator)||!isSecureContext)return;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload();});
  try{swr=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});offer();
    swr.addEventListener('updatefound',()=>{const w=swr.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')offer();});});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)swr.update().catch(()=>{});});navigator.storage?.persist?.();
  }catch(e){console.warn('离线功能不可用',e);}}
function appPage(){
  const how=inClaude?'<p>您现在用的是 Claude 里的页面，改动会自动更新。它需要登录和网络，也不能当成独立应用装到桌面。要装到手机桌面，请用手机的 Chrome 打开 <a href="https://yueshuya21-bot.github.io/piano-master-ai-claude/" target="_blank" rel="noopener">yueshuya21-bot.github.io/piano-master-ai-claude/</a></p>'
    :installed?'<p>已经装在这台设备上了，没有网络也能练。</p>'
    :`<button class="go" id="inst" ${ask?'':'hidden'}>安装到这台设备</button><p id="im" aria-live="polite"></p><h3>荣耀等安卓手机</h3><ol><li>用 Chrome 打开本页，没有 Chrome 就用 Edge</li><li>点上面的安装按钮，没有按钮就打开浏览器菜单，选“安装应用”或“添加到主屏幕”</li><li>桌面上没出现图标时，到手机设置的应用权限里，允许这个浏览器创建桌面快捷方式，再装一次</li></ol><h3>苹果手机</h3><ol><li>用 Safari 打开本页</li><li>点分享按钮</li><li>选“添加到主屏幕”，再点“添加”</li></ol>`;
  main.innerHTML=`<div class="w"><h1>安装与更新</h1>
  <section class="stage" style="margin-top:20px"><div><h2>装到手机</h2></div><div>${how}</div></section>
  <section class="stage"><div><h2>更新</h2><p>现在是第 ${VERSION} 版</p></div><div>${inClaude?'':'<button id="chk">检查更新</button> <span id="cm" aria-live="polite"></span>'}${CHANGES.map(c=>`<h3 style="margin-top:10px">第 ${c.v} 版，${c.date}</h3><ul style="margin:4px 0;padding-left:1.2em">${c.list.map(x=>`<li>${x}</li>`).join('')}</ul>`).join('')}</div></section>
  <section class="stage"><div><h2>搬走进度</h2><p>换设备时把这段文字带过去</p></div><div><div class="row"><button id="cp">复制我的进度</button></div><label for="bk" style="display:block;margin:12px 0 4px;font-weight:600">在另一台设备上粘贴</label><textarea id="bk" style="min-height:110px;white-space:pre-wrap" spellcheck="false"></textarea><div class="row" style="margin-top:8px"><button id="rs">合并进来</button><span id="bm" aria-live="polite"></span></div></div></section></div>`;
  if($('#inst'))$('#inst').onclick=async()=>{const a=ask;if(!a)return;ask=null;$('#inst').hidden=true;await a.prompt();};
  if($('#chk'))$('#chk').onclick=async()=>{const m=$('#cm');if(!swr){m.textContent='这个浏览器不支持离线更新，刷新页面就是最新版。';return;}m.textContent='正在检查';
    try{await swr.update();const w=swr.installing;if(w)await new Promise(r=>w.addEventListener('statechange',r,{once:true}));offer();m.textContent=swr.waiting?'有新版本，点页面上方的“现在更新”。':'已经是最新版。';}catch{m.textContent='现在连不上网络，等有网时再试。';}};
  $('#cp').onclick=async()=>{const t=JSON.stringify({piano:store});try{await navigator.clipboard.writeText(t);$('#bm').textContent='已复制，可以用备忘录或微信发给自己。';}catch{$('#bk').value=t;$('#bk').select();$('#bm').textContent='请复制上面框里的文字。';}};
  $('#rs').onclick=()=>{try{const f=readBackup($('#bk').value);merge(f);local();for(const k in f)queue.add(k);push();$('#bk').value='';$('#bm').textContent=`合并好了，共 ${Object.keys(f).filter(k=>k!=='days').length} 首。`;}catch{$('#bm').textContent='这段文字不完整，请重新复制一次。';}};
}

// ---------- 练习页 ----------
let P=null;
const KEYS=['C','升C','D','降E','E','F','升F','G','降A','A','降B','B'];
function song(id){
  const s=find(id);if(!s){location.hash='path';return;}
  const a=arrange(s),ks=Object.keys(a.layers);
  P={s,a,k:mainSteps(s).find(k=>!done(s,k))||mainSteps(s).at(-1),from:0,to:a.bars,speed:rec(id).speed||60,shift:0,met:true,ramp:false,demo:true,mem:false,i:0,pos:0,play:0,wait:null};
  main.innerHTML=`<div class="w" style="padding-bottom:8px"><div class="row" style="justify-content:space-between"><h1>${esc(s.title)}</h1><span class="soft">${esc(s.by)}${s.own?' <button id="del">删除这份谱</button>':''}</span></div>
  <div class="tabs" role="group" aria-label="练习步骤">${ks.map(k=>`<button data-k="${k}"></button>`).join('')}</div>
  <p class="tip" id="tip"></p><div id="rep"></div><div id="score"></div><p class="soft" style="margin:8px 0 14px">红色右手，蓝色左手。数字旁的小字是手指，1 是拇指，5 是小指。</p></div>
  <div class="dock"><canvas id="cv" aria-label="下落的音符和琴键"></canvas><div class="in"><p id="msg" aria-live="polite"></p><div class="row"><button class="go" id="play">播放示范</button><button id="wait">等我弹</button><button id="skip" hidden>跳过这个音</button><button id="ok">这步过关</button><button id="whole">练全曲</button></div>
  <div class="row more"><label>速度<input type="range" id="sp" min="30" max="110" step="5"><output id="spv"></output></label><button id="met">节拍器</button><button id="demo">示范音</button><button id="ramp">每三遍加速</button><button id="mem">藏谱背奏</button><label>调<select id="key">${[0,1,2,3,4,5,-6,-5,-4,-3,-2,-1].map(x=>`<option value="${x}">${KEYS[(x+12)%12]}</option>`).join('')}</select></label></div></div></div>`;
  main.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{stop();P.k=b.dataset.k;$('#rep').innerHTML='';paint();});
  $('#play').onclick=()=>P.play?stop():play();$('#wait').onclick=()=>P.wait?stop():waitMode();$('#skip').onclick=()=>P.wait?.next?.(true);
  $('#ok').onclick=pass;$('#whole').onclick=()=>{stop();sel(0,a.bars);};
  $('#sp').oninput=e=>{P.speed=+e.target.value;ui();};$('#sp').onchange=()=>put(id,{speed:P.speed});
  for(const x of['met','demo','ramp','mem'])$('#'+x).onclick=()=>{P[x]=!P[x];$('#score').classList.toggle('mem',P.mem);ui();redraw();};
  $('#key').onchange=e=>{stop();P.shift=+e.target.value;setBoard();ui();};
  if(s.own){let sure=0;$('#del').onclick=e=>{if(!sure++){e.target.textContent='再点一次确认删除';return;}put(id,{jp:null,steps:{},weak:[]});location.hash='path';};}
  paint();}
const evs=()=>P.a.layers[P.k];
const inSel=e=>e.t>=P.from*P.s.beats-1e-6&&e.t<P.to*P.s.beats-1e-6;
function setBoard(){const ms=evs().flatMap(e=>e.notes.map(n=>n.midi+P.shift));mount($('#cv'),Math.min(...ms),Math.max(...ms),true);}
function paint(){draw();setBoard();P.i=Math.max(0,evs().findIndex(inSel));ui();mark(P.i);}
function sel(a,b){P.from=a;P.to=b;$('#score').querySelectorAll('.bar').forEach(r=>r.classList.toggle('sel',b-a<P.a.bars&&+r.dataset.b>=a&&+r.dataset.b<b));mark(Math.max(0,evs().findIndex(inSel)));ui();}
function ui(){if(!P||!$('#play'))return;const s=P.s;
  main.querySelectorAll('[data-k]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.k===P.k);b.textContent=(s.only?'练习':LAYERS[b.dataset.k])+(done(s,b.dataset.k)?' ✓':'');});
  $('#tip').textContent=((s.only?'':LAYER_TIP[P.k]+' ')+(s.oct?'这首右手的 1 在中央 C（琴键上标着“中”）往右一个八度。':'右手的 1 就是中央 C，琴键上标着“中”。')+' '+(s.tip||'')).trim();$('#sp').value=P.speed;$('#spv').textContent=`${P.speed}%`;
  $('#play').textContent=P.play?'停止':'播放示范';$('#wait').textContent=P.wait?'结束跟弹':'等我弹';$('#wait').disabled=!!P.play;$('#play').disabled=!!P.wait;$('#skip').hidden=!P.wait;
  for(const x of['met','demo','ramp','mem'])$('#'+x).setAttribute('aria-pressed',P[x]);$('#whole').hidden=P.to-P.from===P.a.bars;
  if(!P.play&&!P.wait){const n=P.to-P.from;$('#msg').textContent=n<P.a.bars?`循环第 ${P.from+1}${n>1?' 至 '+P.to:''} 小节`:'点谱上任意小节，就只循环那一小节';}}
let lastW=0;
function draw(){
  const box=$('#score');if(!box||!P)return;const s=P.s,W=Math.max(300,box.clientWidth),B=s.beats,ev=evs(),T=tonicOf(s),acc=P.k==='acc';
  const R=ev.some(e=>e.notes.some(n=>n.h==='r')),L=ev.some(e=>e.notes.some(n=>n.h==='l')),stk=h=>Math.max(1,...ev.map(e=>e.notes.filter(n=>n.h===h).length));
  const sing=acc||P.k==='bass'||s.lhOnly&&!s.only,ys=sing?48:0,y0=sing?62:26,dr=R?stk('r'):0,dl=L?stk('l'):0,yR=y0+22,yL=(R?yR+(dr-1)*26+44:y0+22),H=(L?yL+(dl-1)*26+26:yR+(dr-1)*26+16)+20;
  const per=Math.max(1,Math.min(4,Math.floor(W/(B*44+14)))),bw=W/per,X=t=>{const b=Math.floor(t/B+1e-6);return(b%per)*bw+24+(t-b*B)/B*(bw-30);},Y=t=>Math.floor(Math.floor(t/B+1e-6)/per)*H;
  const rows=Math.ceil(P.a.bars/per);let o='';
  const dig=(x,y,m,dur,col,cls='d')=>{const r=m-T,oct=Math.floor(r/12),d=[1,'♯1',2,'♭3',3,4,'♯4',5,'♯5',6,'♭7',7][(r%12+12)%12];let z=`<text class="${cls}" x="${x}" y="${y}" style="fill:${col}">${d}${dur%1===.5&&dur>1?'·':''}</text>`;
    const u=dur<.5?2:dur<1?1:0;for(let i=0;i<u;i++)z+=`<line class="${cls}" x1="${x-6}" x2="${x+6}" y1="${y+3+i*3}" y2="${y+3+i*3}" stroke="${col}" stroke-width="1.5"/>`;
    for(let i=0;i<Math.abs(oct);i++)z+=`<circle class="${cls}" cx="${x+(oct<0&&Math.abs(oct)>1?(i-.5*(Math.abs(oct)-1))*5:0)}" cy="${oct>0?y-18-i*4:y+6+u*3}" r="1.8" fill="${col}"/>`;return z;};
  for(let b=0;b<P.a.bars;b++){const x=(b%per)*bw,y=Math.floor(b/per)*H;
    o+=`<rect class="bar ${P.to-P.from<P.a.bars&&b>=P.from&&b<P.to?'sel':''} ${rec(s.id).weak?.includes(P.k+b)?'weak':''}" data-b="${b}" x="${x+1}" y="${y+1}" width="${bw-2}" height="${H-8}" rx="6" tabindex="0" role="button" aria-label="第 ${b+1} 小节"/><text class="sm" x="${x+9}" y="${y+16}" pointer-events="none">${b+1}</text><line x1="${x+bw}" x2="${x+bw}" y1="${y+y0}" y2="${y+H-22}" stroke="var(--line)" stroke-width="1.5"/>`;}
  o+='<g pointer-events="none">';
  for(const c of P.a.chords)o+=`<text class="cn" x="${X(c.t)}" y="${Y(c.t)+17}">${transposed(c.c)}</text>`;
  if(sing)for(const n of P.a.jp)if(n.midi!==null)o+=dig(X(n.t),Y(n.t)+ys,n.midi,n.dur,'var(--soft)','s');
  ev.forEach((e,i)=>{const x=X(e.t),y=Y(e.t);o+=`<g data-e="${i}">`;
    for(const h of['r','l']){const ns=e.notes.filter(n=>n.h===h).reverse(),yb=h==='r'?yR:yL,col=h==='r'?'var(--r)':'var(--l)';if(!ns.length)continue;
      o+=`<rect class="hl" x="${x-13}" y="${y+yb-22}" width="${26+8}" height="${ns.length*26+4}" rx="6"/>`;
      ns.forEach((n,j)=>{const yy=y+yb+j*26;o+=dig(x,yy,n.midi,n.dur,col)+`<text class="f" x="${x+14}" y="${yy-8}" style="fill:${col}">${n.g}</text><text class="q" x="${x}" y="${yy}">·</text>`;});
      if(ns[0].dur>=2)for(let k=1;k<Math.floor(ns[0].dur);k++)o+=`<text class="d" x="${X(e.t+k-1e-5)}" y="${y+yb}" style="fill:${col}">-</text>`;}
    o+='</g>';});
  box.innerHTML=`<svg viewBox="0 0 ${W} ${rows*H}" height="${rows*H}" aria-label="简谱">${o}</g></svg>`;P.H=H;P.Yof=Y;box.classList.toggle('mem',P.mem);
  const click=t=>{const b=+t.dataset.b;stop();if(P.to-P.from===1&&P.from!==b)sel(Math.min(P.from,b),Math.max(P.from,b)+1);else if(P.to-P.from===1&&P.a.bars>1)sel(0,P.a.bars);else sel(b,b+1);
    const e=evs()[P.i];if(e)audio().then(()=>sound(e,ac.currentTime+.02,.6));};
  box.onclick=e=>{const t=e.target.closest('.bar');if(t)click(t);};box.onkeydown=e=>{const t=e.target.closest('.bar');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();click(t);}};}
const transposed=c=>{if(!P.shift)return c;const m=/^([A-G])(.*)$/.exec(c),b={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]];return NAMES[(b+P.shift+12)%12]+m[2];};
const ro=new ResizeObserver(()=>{const w=main.clientWidth;if(w===lastW)return;lastW=w;if(P){draw();setBoard();mark(P.i,true);}else if(board){const b=board;mount(b.cv,b.lo,b.hi,b.fall);}});ro.observe(main);
new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
function mark(i,quiet){if(!P)return;P.i=i;const box=$('#score'),e=evs()[i];box.querySelectorAll('.on').forEach(x=>x.classList.remove('on'));const g=box.querySelector(`[data-e="${i}"]`);if(!g)return;g.classList.add('on');if(!P.play){P.pos=e.t;redraw();}
  if(quiet||!(P.play||P.wait))return;const y=P.Yof(e.t);if(P.row!==y){P.row=y;const top=box.getBoundingClientRect().top+y,dock=$('.dock').getBoundingClientRect().top;if(top<0||top+P.H>dock)scrollTo({top:scrollY+top-8,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});}}
function sound(e,at,q){const two=e.notes.some(n=>n.h==='r');e.notes.forEach(n=>strike(n.midi+P.shift,at,n.h==='r'?(P.k==='acc'?.2:.42):(two||P.k==='full'?.22:.32),Math.max(.25,n.dur*q*(n.h==='l'&&P.k==='full'?2:1))));}

let lock=null;const awake=async()=>{try{lock=await navigator.wakeLock?.request('screen');}catch{}};
async function play(){
  const me=P;stop();await audio();if(P!==me)return;awake();const token=P.play=Date.now()+Math.random(),B=P.s.beats,guide=P.k==='bass'||P.k==='acc'?P.a.mel:[];
  $('#msg').textContent='准备琴声';ui();for(const m of new Set([...evs().filter(inSel).flatMap(e=>e.notes.map(n=>n.midi)),...guide.map(n=>n.midi)])){buf(m+P.shift);if(!(m%6)){await new Promise(r=>setTimeout(r));if(P!==me||P.play!==token)return;}}
  const vis=[],runs=[];let list,gl,ends,cycle=0,ei,gi,beat,start,q=60/(P.s.bpm*P.speed/100);const off=P.from*B;
  const begin=at=>{q=60/(P.s.bpm*P.speed/100);start=at;list=evs().map((e,i)=>({e,i})).filter(x=>inSel(x.e));gl=guide.filter(inSel);ei=gi=beat=0;ends=(P.to-P.from)*B;runs.push({at,q});};
  const c0=ac.currentTime+.12;for(let i=0;i<B;i++){tick(c0+i*q,!i);vis.push({at:c0+i*q,msg:'预备 '+(i+1)});}
  vis.push({at:c0+B*q,msg:'跟着弹'});begin(c0+B*q);P.clock=Date.now();
  const pump=()=>{if(P!==me||P.play!==token)return;const lim=ac.currentTime+.18;
    while(true){
      while(beat<ends&&start+beat*q<lim){if(P.met)tick(start+beat*q,beat%B===0);beat++;}
      while(ei<list.length&&start+(list[ei].e.t-off)*q<lim){const x=list[ei++],at=start+(x.e.t-off)*q;if(P.demo)sound(x.e,at,q);vis.push({at,i:x.i});}
      while(gi<gl.length&&start+(gl[gi].t-off)*q<lim){const g=gl[gi++];if(P.demo)strike(g.midi+P.shift,start+(g.t-off)*q,.13,g.dur*q);}
      if(start+ends*q<lim){cycle++;const at=start+ends*q;
        if(P.to-P.from===P.a.bars&&!P.ramp){vis.push({at:at+.3,end:1});return;}
        if(P.ramp&&cycle%3===0&&P.speed<100){P.speed+=5;vis.push({at,msg:`加速到 ${P.speed}%`,u:1});}else vis.push({at,msg:`第 ${cycle+1} 遍`});begin(at);}else break;}};
  P.pump=setInterval(pump,40);pump();
  const see=()=>{if(P!==me||P.play!==token)return;const now=ac.currentTime;while(runs.length>1&&runs[1].at<=now)runs.shift();P.pos=off+(now-runs[0].at)/runs[0].q;
    while(vis.length&&vis[0].at<=now+.01){const v=vis.shift();if(v.end){stop();return;}if(v.msg)$('#msg').textContent=v.msg;if(v.u)ui();if(v.i!==undefined)mark(v.i);}redraw();P.raf=setTimeout(see,16);};see();}
function stop(){if(!P)return;const was=P.play||P.wait;if(was&&P.clock)addTime((Date.now()-P.clock)/1000);P.clock=0;clearInterval(P.pump);clearTimeout(P.raf);P.play=0;P.wait=null;P.row=null;onKey=null;hush();closeMic();lock?.release().catch(()=>{});lock=null;if(was&&$('#score')?.firstChild)mark(P.i,true);ui();}

// 等我弹：电子琴、屏幕琴键、麦克风都可以。弹对了才前进，并记录哪里卡住
async function waitMode(){
  const me=P;stop();const list=evs().map((e,i)=>({e,i})).filter(x=>inSel(x.e));if(!list.length)return;
  const F=new Follower();let j=0,mag=null,rate=48000,last=null,wrong=0,skipped=0,left=new Set(),st=0,sm=null,seen=performance.now();const bars={},w=P.wait={};
  const want=()=>list[j].e.notes.map(n=>n.midi+me.shift),T=tonicOf(P.s)+P.shift,barOf=()=>Math.floor(list[j].e.t/me.s.beats+1e-6);
  const nm=m=>{const r=m-T,o=Math.floor(r/12);return(o>0?'高音':o<-1?'倍低音':o<0?'低音':'')+[1,'#1',2,'b3',3,4,'#4',5,'#5',6,'b7',7][(r%12+12)%12];};
  const say=()=>['l','r'].map(h=>{const ns=list[j].e.notes.filter(n=>n.h===h);return ns.length?(h==='r'?'右手 ':'左手 ')+ns.map(n=>nm(n.midi+me.shift)).join('、'):'';}).filter(Boolean).join('，');
  const bad=m=>{wrong++;(bars[barOf()]??={ms:0,n:0,bad:0}).bad++;$('#msg').textContent=`听到 ${nm(m)}，要的是：${say()}`;};
  const aim=now=>{left=new Set(want());seen=now;st=0;sm=null;F.aim([...left],mag,rate,now);mark(list[j].i);$('#msg').textContent=(me.mem?'凭记忆弹下一个音':'请弹 '+say());};
  w.next=skip=>{const now=performance.now(),v=bars[barOf()]??={ms:0,n:0,bad:0};if(skip){skipped++;v.bad+=2;}if(last!==null){v.ms+=now-last;v.n+=j?Math.max(.5,list[j].e.t-list[j-1].e.t):1;}last=now;
    if(++j>=list.length){report(bars,wrong,skipped,list.length);return;}aim(now);};
  $('#rep').innerHTML='';P.clock=Date.now();ui();
  onKey=m=>{if(P!==me||P.wait!==w)return;if(left.has(m)){left.delete(m);if(!left.size)w.next();}else if(!want().includes(m))bad(m);};
  aim(performance.now());awake();
  if(hasMidi())return;
  try{await openMic((x,r,now)=>{if(P!==me||P.wait!==w)return closeMic();rate=r;mag=Fft(x);if(!w.on){w.on=1;F.aim(want(),mag,r,now);return;}
      if(down.size)return; // 正在点屏幕琴键时不听麦克风，免得把应用自己的声音当成琴声
      if(F.feed(mag,r,now)){w.next();return;}
      if(want().length===1&&now-F.t0>350){const hz=pitch(x.subarray(FN-4096),r),m=hz&&Math.round(69+12*Math.log2(hz/440));
        if(m&&m!==want()[0]&&(m-want()[0])%12&&!F.prev?.includes(m)){st=m===sm?st+1:1;sm=m;if(st===5)bad(m);}else st=0;}});
    if(P!==me||P.wait!==w)closeMic();}
  catch(e){if(P===me&&P.wait===w)$('#msg').textContent='请点屏幕上的琴键：'+say()+'。'+micErr(e);}}
function report(bars,wrong,skipped,n){
  const s=P.s,ks=Object.keys(bars).filter(b=>bars[b].n).map(Number),avg=b=>bars[b].ms/bars[b].n,so=ks.map(avg).sort((a,b)=>a-b),med=so[(so.length-1)>>1]||1;
  const weak=ks.filter(b=>avg(b)>med*1.5||bars[b].bad>1).sort((a,b)=>avg(b)-avg(a)).slice(0,3),whole=P.to-P.from===P.a.bars;
  const old=(rec(s.id).weak||[]).filter(x=>{const m=/^([a-z]+)(\d+)$/.exec(x);return m&&!(m[1]===P.k&&+m[2]>=P.from&&+m[2]<P.to);});
  put(s.id,{weak:[...old,...weak.map(b=>P.k+b)]});stop();draw();mark(P.i);
  $('#rep').innerHTML=`<div class="rep"><h2>${weak.length?`第 ${weak.map(b=>b+1).join('、')} 小节卡住了`:'整段很匀，没有明显卡住的地方'}</h2><p>共 ${n} 步${wrong?`，弹错 ${wrong} 次`:'，没有弹错'}${skipped?`，跳过 ${skipped} 个`:''}。${weak.length?'只练这一小节，慢速连对三遍，再回到全曲。':whole?(P.mem?'背下来了。':'可以过关，或打开“藏谱背奏”再来一遍。'):'可以回到全曲了。'}</p><div class="row">${weak.map(b=>`<button data-w="${b}">练第 ${b+1} 小节</button>`).join('')}<button id="again">再来一遍</button></div></div>`;
  $('#rep').querySelectorAll('[data-w]').forEach(x=>x.onclick=()=>{sel(+x.dataset.w,+x.dataset.w+1);P.speed=Math.min(P.speed,50);play();});$('#again').onclick=waitMode;$('#rep').scrollIntoView({block:'start'});}
function pass(){stop();const s=P.s,r=rec(s.id),was=r.steps[P.k];put(s.id,{steps:{...r.steps,[P.k]:was||Date.now()},rev:Date.now(),n:was?(r.n||0)+1:r.n||0});
  const ms=mainSteps(s),nk=ms.slice(ms.indexOf(P.k)+1).find(k=>!done(s,k))||ms.find(k=>!done(s,k)),i=ordered().findIndex(x=>x.id===s.id),nx=ordered().slice(i+1).find(x=>!finished(x)),d=GAPS[Math.min(6,rec(s.id).n)];
  $('#rep').innerHTML=`<div class="rep"><h2>${nk?`${LAYERS[P.k]}过关，下一步${LAYERS[nk]}`:`《${esc(s.title)}》全部过关`}</h2><p>${nk?LAYER_TIP[nk]:`大约 ${d} 天后首页会提醒您再弹一遍。现在打开“藏谱背奏”，从头弹给家人听。`}</p><div class="row">${nk?'<button class="go" id="nk">开始下一步</button>':nx?`<a class="btn" href="#song-${nx.id}">接着学${esc(nx.title)}</a>`:''}</div></div>`;
  if(nk)$('#nk').onclick=()=>{P.k=nk;$('#rep').innerHTML='';sel(0,P.a.bars);paint();};ui();$('#rep').scrollIntoView({block:'start'});}

function route(){
  stop();P=null;board=null;down.clear();closeMic();const h=location.hash.slice(1)||'home';
  if(h.startsWith('song-'))song(h.slice(5));else({path,link,import:importer,app:appPage}[h]||home)();
  document.querySelectorAll('nav a').forEach(a=>a.getAttribute('href')==='#'+(h.startsWith('song-')?'path':h)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));scrollTo(0,0);}
addEventListener('hashchange',route);
route();sync();setupApp();try{if(localStorage.getItem('piano-midi'))openMidi().catch(()=>{});}catch{}
}
