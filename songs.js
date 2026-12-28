// 钢琴曲目与编配。简谱：音级[,低八度|'高八度][:拍数]，# 升半音，0 休止。1 总是 C，方便认键。
const NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const noteName=m=>NAMES[(m%12+12)%12]+(Math.floor(m/12)-1);
const isBlack=m=>[1,3,6,8,10].includes((m%12+12)%12);
// close 左手原位三音（手不用挪），root 开放式根音，rh 弹唱伴奏时右手和弦与指法
const CH={
 C:{close:[48,52,55],root:48,rh:[60,64,67],rf:[1,3,5],pc:[0,4,7]},
 G:{close:[47,50,55],root:43,rh:[59,62,67],rf:[1,2,5],pc:[7,11,2]},
 G7:{close:[47,53,55],cf:[5,2,1],root:43,rh:[59,65,67],rf:[1,4,5],pc:[7,11,2,5]},
 F:{close:[48,53,57],cf:[5,2,1],root:41,rh:[60,65,69],rf:[1,3,5],pc:[5,9,0]},
 Am:{close:[45,48,52],root:45,rh:[60,64,69],rf:[1,2,5],pc:[9,0,4]},
 Em:{close:[47,52,55],cf:[5,2,1],root:40,rh:[59,64,67],rf:[1,3,5],pc:[4,7,11]},
 E:{close:[47,52,56],cf:[5,2,1],root:40,rh:[59,64,68],rf:[1,3,5],pc:[4,8,11]},
 Dm:{close:[50,53,57],root:50,rh:[62,65,69],rf:[1,3,5],pc:[2,5,9]},
 D7:{close:[48,50,54],cf:[5,4,2],root:50,rh:[60,62,66],rf:[1,2,4],pc:[2,6,9,0]}
};
const SONGS=[
 {id:'twinkle',title:'小星星',by:'法国民歌',beats:4,bpm:92,lh:'close',tip:'先唱再弹。手腕放松，像把手搭在球上。',
  m:`1 1 5 5|6 6 5:2|4 4 3 3|2 2 1:2|5 5 4 4|3 3 2:2|5 5 4 4|3 3 2:2|1 1 5 5|6 6 5:2|4 4 3 3|2 2 1:2`,
  c:`C|F C|F C|G C|C F|C G|C F|C G|C|F C|F C|G C`},
 {id:'joy',title:'欢乐颂',by:'贝多芬',beats:4,bpm:100,lh:'close',tip:'五根手指放在 1 到 5 上，几乎不用挪手。',
  m:`3 3 4 5|5 4 3 2|1 1 2 3|3:1.5 2:.5 2:2|3 3 4 5|5 4 3 2|1 1 2 3|2:1.5 1:.5 1:2|2 2 3 1|2 3:.5 4:.5 3 1|2 3:.5 4:.5 3 2|1 2 5,:2|3 3 4 5|5 4 3 2|1 1 2 3|2:1.5 1:.5 1:2`,
  c:`C|C G|C|C G|C|C G|C|G C|G C|G C|G Am|D7 G|C|C G|C|G C`},
 {id:'songbie',title:'送别',by:'奥德威曲，李叔同填词',beats:4,bpm:76,lh:'close',tip:'长音按住，数满两拍再走。第一、二、四句几乎一样，先学会第一句就省了一大半。',
  m:`5 3:.5 5:.5 1':2|6 1' 5:2|5 1:.5 2:.5 3 2:.5 1:.5|2:4|5 3:.5 5:.5 1':1.5 7:.5|6 1' 5:2|5 2:.5 3:.5 4:1.5 7,:.5|1:4|6 1' 1':2|7 6:.5 7:.5 1':2|6:.5 7:.5 1':.5 6:.5 6:.5 5:.5 3:.5 1:.5|2:4|5 3:.5 5:.5 1':1.5 7:.5|6 1' 5:2|5 2:.5 3:.5 4:1.5 7,:.5|1:4`,
  c:`C|F C|C Am|G|C|F C|G7|C|F|G C|F C|G|C|F C|G7|C`},
 {id:'jesus',title:'耶稣爱我',by:'布拉德伯里，传统圣诗',beats:4,bpm:96,lh:'close',tip:'副歌的长音留给会众换气，手指按住别提前松。',
  m:`5 3 3 2|3 5 5:2|6 6 1' 6|6 5 5:2|5 3 3 2|3 5 5:2|6 6 5 1|3 2 1:2|5:2 3 5|6 1':3|5:2 3 1|3 2:3|5:2 3 5|6 1':2 6|5 1 3:1.5 2:.5|1:4`,
  c:`C|C|F|F C|C|C|F C|G C|C|F|C|G|C|F|C G|C`},
 {id:'jasmine',title:'茉莉花',by:'江苏民歌',beats:4,bpm:80,lh:'open',oct:1,tip:'八分音符要连起来，像说话一样有起伏。最后一句往低处走，提前准备好拇指。',
  m:`3 3:.5 5:.5 6:.5 1':.5 1':.5 6:.5|5 5:.5 6:.5 5:2|3 3:.5 5:.5 6:.5 1':.5 1':.5 6:.5|5 5:.5 6:.5 5:2|5 5 5 3:.5 5:.5|6 6 5:2|3 2:.5 3:.5 5 3:.5 2:.5|1 1:.5 2:.5 1:2|3:.5 2:.5 1:.5 3:.5 2:1.5 3:.5|5 6:.5 1':.5 5:2|2 3:.5 5:.5 2:.5 3:.5 1:.5 6,:.5|5,:2 6, 1|2:1.5 3:.5 1:.5 2:.5 1:.5 6,:.5|5,:4`,
  c:`C|C|C|C|C|F C|C|C|C G|C|G Am|C F|G F|C`},
 {id:'grace',title:'奇异恩典',by:'传统圣诗，New Britain 曲调',beats:3,bpm:76,lh:'open',oct:1,tip:'三拍子，第一拍最重，后两拍轻轻带过。句尾留一口气给唱的人。',
  m:`0:2 5,|1:2 3:.5 1:.5|3:2 2|1:2 6,|5,:2 5,|1:2 3:.5 1:.5|3:2 2|5:3|5:2 3|5:1.5 3:.5 5:.5 3:.5|1:2 5,|6,:1.5 1:.5 1:.5 6,:.5|5,:2 5,|1:2 3:.5 1:.5|3:2 2|1:3|1:3`,
  c:`C|C|C|F|C|C|C|G|G|C|C|F|C|C|G|C|C`},
 {id:'friend',title:'恩友歌',by:'康弗斯，传统圣诗',beats:4,bpm:72,lh:'open',oct:1,tip:'前两句和最后两句几乎一样，学会一半就会了大半首。',
  m:`5:1.5 5:.5 6:.5 5:.5 3:.5 1:.5|1:2 6,:2|5,:1.5 1:.5 3:.5 1:.5 5:.5 3:.5|2:4|5:1.5 5:.5 6:.5 5:.5 3:.5 1:.5|1:2 6,:2|5,:1.5 1:.5 3:.5 2:.5 1:.5 7,:.5|1:4|2:1.5 #1:.5 2:.5 3:.5 4:.5 2:.5|3:2 5:2|6:1.5 6:.5 5:.5 3:.5 4:.5 3:.5|2:4|5:1.5 5:.5 6:.5 5:.5 3:.5 1:.5|1:2 6,:2|5,:1.5 1:.5 3:.5 2:.5 1:.5 7,:.5|1:4`,
  c:`C|F|C|G|C|F|C G|C|G|C|F C|G|C|F|C G|C`},
 {id:'silent',title:'平安夜',by:'格鲁伯，传统圣诗',beats:3,bpm:80,lh:'close',tip:'像摇篮一样晃。高音那一句手臂先过去，手指再落下。',
  m:`5:1.5 6:.5 5|3:3|5:1.5 6:.5 5|3:3|2':2 2'|7:3|1':2 1'|5:3|6:2 6|1':1.5 7:.5 6|5:1.5 6:.5 5|3:3|6:2 6|1':1.5 7:.5 6|5:1.5 6:.5 5|3:3|2':2 2'|4':1.5 2':.5 7|1':3|3':3|1' 5 3|5:1.5 4:.5 2|1:3|1:3`,
  c:`C|C|C|C|G7|G7|C|C|F|F|C|C|F|F|C|C|G7|G7|C|C|C|G7|C|C`},
 {id:'well',title:'我心灵得安宁',by:'布利斯，传统圣诗',beats:4,bpm:80,lh:'close',tip:'第六小节的黑键是升 4，是这首歌最动人的地方，慢一点弹过去。',
  m:`0:3 5|5:2 4 3|3:2 2 3|4 6 5 4|3:3 5|1':2 7 6|6:2 5 #4|5:3 5|1':2 1' 7|6:2 6 6|2':2 2' 1'|7:2 6 5|1':2 1' 1'|1':2 7:1.5 1':.5|1':2 5 5|5:4|5:2 5 5|5:4|5:2 3 5|6:2 6 1'|1':2 7:1.5 1':.5|1':4`,
  c:`C|C|C|F G|C|Am|D7|G|C|F|Dm|G|F|C G|C|C|G|G|C|F|C G|C`},
 {id:'canon',title:'卡农',by:'帕赫贝尔主题，变奏为本应用编写',beats:4,bpm:66,lh:'open',oct:1,tip:'左手八个和弦来回走，先把左手练到不用想，右手自然就轻松了。',
  m:`3:2 2:2|1:2 7,:2|6,:2 5,:2|6,:2 7,:2|3 5 4 2|3 1 2 7,|1 6, 3 1|4 6 5 4|3:.5 4:.5 5:.5 3:.5 2:.5 3:.5 4:.5 2:.5|1:.5 2:.5 3:.5 1:.5 7,:.5 1:.5 2:.5 7,:.5|6,:.5 7,:.5 1:.5 6,:.5 5,:.5 1:.5 3:.5 1:.5|4:.5 3:.5 2:.5 1:.5 7,:.5 1:.5 2:.5 7,:.5|3:2 2:2|1:2 7,:2|6,:2 5,:2|6,:2 7,:2|1:4`,
  c:`C G|Am Em|F C|F G|C G|Am Em|F C|F G|C G|Am Em|F C|F G|C G|Am Em|F C|F G|C`},
 {id:'minuet',title:'小步舞曲',by:'佩措尔德，左手简化',beats:3,bpm:108,lh:'open',oct:1,tip:'轻快的舞步。四分音符弹得短一点，八分音符连起来。',
  m:`5 1:.5 2:.5 3:.5 4:.5|5 1 1|6 4:.5 5:.5 6:.5 7:.5|1' 1 1|4 5:.5 4:.5 3:.5 2:.5|3 4:.5 3:.5 2:.5 1:.5|7, 1:.5 2:.5 3:.5 1:.5|2:3|5 1:.5 2:.5 3:.5 4:.5|5 1 1|6 4:.5 5:.5 6:.5 7:.5|1' 1 1|4 5:.5 4:.5 3:.5 2:.5|3 4:.5 3:.5 2:.5 1:.5|2 3:.5 2:.5 1:.5 7,:.5|1:3`,
  c:`C|C|F|C|Dm|C|G|G|C|C|F|C|Dm|C|G|C`},
 {id:'greensleeves',title:'绿袖子',by:'英国民谣',beats:3,bpm:96,lh:'open',oct:1,tip:'忧伤来自升 5 那个黑键，弹到时稍微停留。',
  m:`0:2 6,|1:2 2|3:1.5 4:.5 3|2:2 7,|5,:1.5 6,:.5 7,|1:2 6,|6,:1.5 #5,:.5 6,|7,:2 #5,|3,:2 6,|1:2 2|3:1.5 4:.5 3|2:2 7,|5,:1.5 6,:.5 7,|1:1.5 7,:.5 6,|#5,:1.5 #4,:.5 #5,|6,:3|6,:3|5:3|5:1.5 #4:.5 3|2:2 7,|5,:1.5 6,:.5 7,|1:2 6,|6,:1.5 #5,:.5 6,|7,:2 #5,|3,:3|5:3|5:1.5 #4:.5 3|2:2 7,|5,:1.5 6,:.5 7,|1:1.5 7,:.5 6,|#5,:1.5 #4,:.5 #5,|6,:3|6,:3`,
  c:`Am|Am|Am|G|G|Am|Am|E|E|Am|Am|G|G|Am|E|Am|Am|C|C|G|G|Am|Am|E|E|C|C|G|G|Am|E|Am|Am`},
 {id:'elise',title:'致爱丽丝',by:'贝多芬，开头主题，过渡句简化',beats:3,bpm:120,lh:'elise',tip:'两只手像接力：左手三个音弹完，右手接上。先练交接的那一下。',
  m:`0:2 3':.5 #2':.5|3':.5 #2':.5 3':.5 7:.5 2':.5 1':.5|6:1 0:.5 1:.5 3:.5 6:.5|7:1 0:.5 3:.5 #5:.5 7:.5|1':1 0:.5 3:.5 3':.5 #2':.5|3':.5 #2':.5 3':.5 7:.5 2':.5 1':.5|6:1 0:.5 1:.5 3:.5 6:.5|7:1 0:.5 3:.5 1':.5 7:.5|6:1 0:.5 7:.5 1':.5 2':.5|3':1.5 5:.5 4':.5 3':.5|2':1.5 4:.5 3':.5 2':.5|1':1.5 3:.5 2':.5 1':.5|7:1 0:.5 3:.5 3':.5 #2':.5|3':.5 #2':.5 3':.5 7:.5 2':.5 1':.5|6:1 0:.5 1:.5 3:.5 6:.5|7:1 0:.5 3:.5 #5:.5 7:.5|1':1 0:.5 3:.5 3':.5 #2':.5|3':.5 #2':.5 3':.5 7:.5 2':.5 1':.5|6:1 0:.5 1:.5 3:.5 6:.5|7:1 0:.5 3:.5 1':.5 7:.5|6:3`,
  c:`-|-|Am|E|Am|-|Am|E|Am|C|G|Am|E|-|Am|E|Am|-|Am|E|Am`}
];
const DRILLS=[
 {id:'p-five',title:'五根手指站好位',by:'右手基础',beats:4,bpm:80,lh:'close',only:'mel',tip:'每根手指管一个键。手指自己落下，不靠手臂压。',
  m:`1 2 3 4|5 4 3 2|1 3 2 4|3 5 4 2|1:.5 2:.5 3:.5 4:.5 5 3|4:.5 3:.5 2:.5 1:.5 2 5|3 1 2 3|1:4`,c:`C|G|C|G|C|G|C|C`},
 {id:'p-left',title:'左手三个和弦，手不挪窝',by:'左手基础',beats:4,bpm:72,lh:'close',only:'full',lhOnly:1,tip:'小指、中指、拇指管住三个键。换和弦时只有一两根手指动，其他手指留在原地。',
  m:`1:4|4:4|1:4|7,:4|1:4|6:4|7:4|1':4`,c:`C|F|C|G|C|F|G|C`},
 {id:'p-hands',title:'左右手第一次合作',by:'双手配合',beats:4,bpm:66,lh:'close',only:'duo',tip:'只有每小节第一拍两手一起落。卡住很正常，把速度降到 40% 再试。',
  m:`3 2 1 2|3 3 3:2|4 3 2 3|4 4 4:2|5 4 3 4|5 5 5:2|2 3 4 2|1:4`,c:`C|C|F|F|C|C|G|C`},
 {id:'p-flow',title:'流动的左手：根音、五度、八度',by:'抒情伴奏的秘诀',beats:4,bpm:66,lh:'open',oct:1,only:'full',lhOnly:1,tip:'小指、食指、拇指依次落下，手腕跟着往右送。这个动作能伴奏一半的抒情歌和诗歌。',
  m:`5:4|1':4|6:4|7:4|5:4|1':4|4:4|1:4`,c:`C|Am|F|G|C|Am|G|C`},
 {id:'p-worship',title:'敬拜前奏与祷告背景',by:'原创，可反复循环',beats:4,bpm:60,lh:'open',oct:1,only:'full',tip:'会众坐下祷告时就弹这个，越轻越好。想结束时停在第 8 小节。',
  m:`5:2 3:2|5 6 5:2|1':2 6:2|6 5 2:2|3:2 5:2|1:2 3:2|4 3 2:2|1:4`,c:`C|Am|F|G|C|Am|F G|C`}
];
const PATH=[
 ['右手先唱起来','认得琴键，能弹出一句完整的旋律',['p-five','twinkle','joy']],
 ['两只手合到一起','左手不挪位置，只换和弦',['p-left','p-hands','songbie','jesus']],
 ['让左手流动起来','旋律下面有分解和弦托着',['p-flow','jasmine','grace','friend','silent']],
 ['弹给别人听','完整的曲子和敬拜伴奏',['p-worship','well','canon','minuet','greensleeves','elise']]
];
const LAYERS={mel:'右手旋律',bass:'左手',duo:'双手简易',full:'双手完整',acc:'弹唱伴奏'};
const LAYER_TIP={mel:'只用右手。数字上面的小字是手指：1 拇指，5 小指。',bass:'只用左手，旋律会轻轻陪着您。练到不看手也能换和弦。',
 duo:'左手每个和弦只按一个音，按住不放。先慢，慢到不会错。',full:'左手分解和弦要比右手轻一半，让旋律浮在上面。',acc:'右手弹和弦，左手弹低音，旋律留给您唱。示范里会轻轻带唱。'};

const DEG={1:0,2:2,3:4,4:5,5:7,6:9,7:11};
const tonicOf=s=>60+(s.oct?12:0);
function parseMelody(s){
  const out=[];
  s.m.split('|').forEach((bar,i)=>{let t=0;
    for(const tok of bar.trim().split(/\s+/)){
      const x=/^([#b]?)([0-7])([,']*)(?::([\d.]+))?$/.exec(tok);if(!x)throw Error(s.id+' '+tok);
      const dur=+(x[4]||1),oct=(x[3].match(/'/g)||[]).length-(x[3].match(/,/g)||[]).length;
      if(x[2]!=='0')out.push({t:i*s.beats+t,dur,midi:tonicOf(s)+DEG[x[2]]+(x[1]==='#'?1:x[1]==='b'?-1:0)+12*oct});
      else out.push({t:i*s.beats+t,dur,midi:null});
      t+=dur;}
    if(Math.abs(t-s.beats)>1e-6)throw Error(`${s.title} 第 ${i+1} 小节有 ${t} 拍，应为 ${s.beats} 拍`);});
  return out;
}
function chordSpans(s){
  return s.c.split('|').flatMap((bar,i)=>{const cs=bar.trim().split(/\s+/),h=Math.ceil(s.beats/2);
    return cs.map((c,k)=>{if(c!=='-'&&!CH[c])throw Error('不认识的和弦 '+c);return{c,t:i*s.beats+(k?h:0),dur:cs.length===1?s.beats:k?s.beats-h:h};});}).filter(x=>x.c!=='-');
}
// 右手指法：用动态规划找最顺手的走法。代价取自手指自然张开的距离和拇指穿越。
function fingering(ns){
  const cost=(a,f,b,g,gap)=>{const d=b-a;
    if(d===0)return f===g?0:3;
    const up=d>0,D=Math.abs(d),[lo,hi]=up?[f,g]:[g,f]; // lo 弹低音
    let c;
    if(lo<hi){const n=hi-lo,ideal=lo===1?[0,2,4,5.5,7.5][n]:[0,1.8,3.6,5.2][n],mx=lo===1?[0,5,8,10,13][n]:[0,3,5,8][n];
      c=Math.abs(D-ideal)*.7+(D>mx?6+(D-mx)*2:0);}
    else if(lo===hi)c=7+D*.3;
    else if(hi===1&&lo<=4&&D<=3)c=2+D*.3+(isBlack(up?b:a)?3:0)+(lo===4?.6:0); // 拇指穿到低音手指下面
    else c=14+D*.5;
    return gap>=1.9?c*.45:c;};
  const own=(m,f)=>(isBlack(m)?(f===1?2.5:f===5?1.5:0):0)+(f===4?.08:0)+(f===5?.1:0);
  if(!ns.length)return;
  let D=[1,2,3,4,5].map(f=>({c:own(ns[0].midi,f),p:null,f}));const hist=[D];
  for(let i=1;i<ns.length;i++){const gap=ns[i].t-ns[i-1].t;
    D=[1,2,3,4,5].map(g=>{let best=null;for(const x of hist[i-1]){const c=x.c+cost(ns[i-1].midi,x.f,ns[i].midi,g,gap);if(!best||c<best.c)best={c,p:x,f:g};}best.c+=own(ns[i].midi,g);return best;});hist.push(D);}
  let x=D.reduce((a,b)=>b.c<a.c?b:a);for(let i=ns.length-1;i>=0;i--){ns[i].g=x.f;x=x.p;}
}
function arrange(s){
  if(s.cache)return s.cache;
  const jp=parseMelody(s),bars=s.m.split('|').length,chords=chordSpans(s);
  const mel=jp.filter(n=>n.midi!==null).map(n=>({...n,h:'r'}));fingering(mel);
  const shape=c=>s.lh==='open'?{n:[CH[c].root,CH[c].root+7,CH[c].root+12],f:[5,2,1]}:{n:CH[c].close,f:CH[c].cf||[5,3,1]};
  const free=(m,t,d)=>mel.every(x=>x.t>=t+d-1e-6||x.t+x.dur<=t+1e-6||x.midi>m+1); // 不和右手抢键
  const bass=[],lh=[],acc=[];
  for(const ch of chords){
    const sh=shape(ch.c),low=s.lh==='close'?BASS[ch.c]:null;
    const r=s.lh==='elise'?ELISE[ch.c]:null,k0=r?{midi:r[0],g:5}:!low?{midi:sh.n[0],g:sh.f[0]}:free(low[0],ch.t,ch.dur)?{midi:low[0],g:low[1]}:{midi:low[0]-12,g:5};
    bass.push({...k0,t:ch.t,dur:ch.dur,h:'l'});
    const add=(i,t,d)=>{const m=(r||sh.n)[i];if(free(m,ch.t+t,d))lh.push({midi:m,g:(r?[5,2,1]:sh.f)[i],t:ch.t+t,dur:d,h:'l'});};
    if(r){add(0,0,.5);add(1,.5,.5);add(2,1,.5);}
    else if(s.beats===3){if(s.lh==='open'){add(0,0,1);if(ch.dur>1)add(1,1,1);if(ch.dur>2)add(2,2,1);}
      else{add(0,0,1);for(let t=1;t<ch.dur;t++){add(1,t,1);add(2,t,1);}}}
    else{const seq=s.lh==='open'?[0,1,2,1]:[0,2,1,2];for(let i=0;i<ch.dur*2;i++)add(seq[i%4],i*.5,.5);}
    // 弹唱伴奏
    const root=CH[ch.c].root;acc.push({midi:root,g:5,t:ch.t,dur:ch.dur,h:'l'},{midi:root+12,g:1,t:ch.t,dur:ch.dur,h:'l'});
    for(let t=s.beats===3?1:0;t<ch.dur;t++)CH[ch.c].rh.forEach((m,i)=>{if(m>root+12)acc.push({midi:m,g:CH[ch.c].rf[i],t:ch.t+t,dur:1,h:'r'});});
  }
  let layers={mel,bass,duo:[...mel,...bass],full:[...mel,...lh],acc};
  if(s.lhOnly)layers={full:lh};else if(s.only)layers={[s.only]:layers[s.only]};
  if(s.lh==='elise'){delete layers.acc;layers.bass=lh;delete layers.duo;}
  const out={bars,jp,mel,chords,layers:{}};
  for(const k in layers)out.layers[k]=group(layers[k]);
  return s.cache=out;
}
// 单音低音：左手五指放在 C3 到 G3，不用挪手
const BASS={C:[48,5],Dm:[50,4],D7:[50,4],Em:[52,3],E:[52,3],F:[53,2],G:[55,1],G7:[55,1],Am:[57,1]};
const ELISE={Am:[45,52,57],E:[40,52,56],C:[48,55,60],G:[43,55,59]};
function group(ns){const map=new Map();
  for(const n of ns){const k=Math.round(n.t*48);if(!map.has(k))map.set(k,{t:n.t,notes:[]});map.get(k).notes.push({...n});}
  return[...map.values()].sort((a,b)=>a.t-b.t).map(e=>{e.notes.sort((a,b)=>a.midi-b.midi);return e;});}
// 读用户写的简谱：5 一拍，5_ 半拍，5__ 四分之一拍，5. 附点，- 延长一拍，| 小节线，[C] 和弦
function readJianpu(text,beats){
  const t=text.replace(/[｜∣‖]/g,'|').replace(/[－—–]/g,'-').replace(/[’‘´`]/g,"'").replace(/，/g,',').replace(/[［【]/g,'[').replace(/[］】]/g,']');
  const bars=t.split(/[|\n]+/).map(x=>x.trim()).filter(Boolean),m=[],c=[];let have=false,tail=0;
  bars.forEach((bar,i)=>{
    const out=[],cs=[];let sum=0;
    for(const tok of bar.replace(/\[/g,' [').replace(/\]/g,'] ').replace(/-/g,' - ').trim().split(/\s+/)){
      let x;
      if((x=/^\[(.+)\]$/.exec(tok))){if(!CH[x[1]])throw Error(`第 ${i+1} 小节的和弦 ${x[1]} 还不支持，可用：${Object.keys(CH).join(' ')}`);cs.push({c:x[1],at:sum});have=true;}
      else if(tok==='-'){sum++;if(out.length)out.at(-1).d++;else if(m.length)out.push({n:'0',d:1});}
      else if((x=/^([#b]?[0-7][,']{0,2})(_{0,2})(\.?)(_{0,2})$/.exec(tok))){const u=(x[2]+x[4]).length,d=[1,.5,.25][Math.min(2,u)]*(x[3]?1.5:1);out.push({n:x[1],d});sum+=d;}
      else throw Error(`第 ${i+1} 小节看不懂“${tok.slice(0,12)}”`);}
    if(sum>beats+1e-6||(sum<beats-1e-6&&i>0&&i<bars.length-1))throw Error(`第 ${i+1} 小节有 ${sum} 拍，应该是 ${beats} 拍`);
    if(sum<beats-1e-6){const pad={n:'0',d:beats-sum};i===0&&bars.length>1?out.unshift(pad):out.push(pad);}
    m.push(out.map(o=>o.n+':'+o.d).join(' '));c.push(cs);});
  if(!m.length)throw Error('还没有写音符');
  let last='C';
  const auto=bar=>{const w={};let at=0;for(const tok of bar.split(' ')){const[x,d]=tok.split(':'),y=/^([#b]?)([0-7])/.exec(x);if(y[2]!=='0'){const p=(DEG[y[2]]+(y[1]==='#'?1:y[1]==='b'?11:0))%12;w[p]=(w[p]||0)+ +d+(at===0?.6:0);}at+=+d;}
    const prior={C:.35,G:.2,F:.2,Am:.1,Dm:0,Em:-.2};return Object.keys(prior).map(k=>[k,prior[k]+Object.keys(w).reduce((a,p)=>a+(CH[k].pc.includes(+p)?w[p]:-w[p]*.5),0)]).sort((a,b)=>b[1]-a[1])[0][0];};
  const ch=m.map((bar,i)=>{const cs=c[i];if(!have)return last=(i===m.length-1&&/^1/.test(bar)?'C':auto(bar));
    if(!cs.length)return last;const a=cs[0].at>0?last:cs[0].c,b=cs.find(x=>x.at>0);last=(b||cs[0]).c;return b&&b.c!==a?a+' '+b.c:a;});
  const lows=m.join(' ').match(/[1-7],/g)?.length||0,low2=/[1-7],,/.test(m.join(' '));
  return{m:m.join('|'),c:ch.join('|'),oct:lows>0||low2?1:0,lh:lows?'open':'close',auto:!have};
}
if(typeof module!=='undefined')module.exports={SONGS,DRILLS,PATH,CH,arrange,noteName,readJianpu,isBlack};
