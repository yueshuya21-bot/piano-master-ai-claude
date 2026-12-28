// 琴声合成与听音。听音用 FFT 对照目标音。
const hzOf=m=>440*2**((m-69)/12);
// 钢琴音色：每个泛音单独衰减，略带不谐和，三根弦轻微失谐，再加一点琴槌声
function synth(midi,rate,secs=4){
  const f0=hzOf(midi),N=Math.floor(rate*secs),out=new Float32Array(N),B=.00018*2**((midi-60)/14);
  const parts=Math.min(midi<50?18:midi<66?13:8,Math.floor(rate*.42/f0)),base=Math.min(3.2,1.9*2**((60-midi)/22));
  for(let n=1;n<=parts;n++){
    const f=f0*n*Math.sqrt((1+B*n*n)/(1+B)),strike=Math.abs(Math.sin(Math.PI*n/8.3))+.12;
    const amp=strike*n**-1.05*Math.exp(-n*(midi-36)/150)/(midi<48&&n===1?1.6:1),tau=base/(1+.32*(n-1));
    for(const[det,g]of[[0,.62],[.00032,.38]]){
      const w=2*Math.PI*f*(1+det)/rate,k=2*Math.cos(w);let y1=Math.sin(-w+n),y2=Math.sin(-2*w+n);
      const d1=Math.exp(-1/(rate*tau*.32)),d2=Math.exp(-1/(rate*tau*1.7));let e1=amp*g*.65,e2=amp*g*.35;
      for(let i=0;i<N;i++){const y=k*y1-y2;y2=y1;y1=y;out[i]+=y*(e1+e2);e1*=d1;e2*=d2;}
    }}
  let seed=midi*7919+17,lp=0;for(let i=0;i<rate*.03;i++){seed=(seed*16807)%2147483647;lp+=.12*(seed/1073741823-1-lp);out[i]+=lp*.5*Math.exp(-i/(rate*.006));}
  let pk=0;for(let i=0;i<N;i++)pk=Math.max(pk,Math.abs(out[i]));
  for(let i=0;i<N;i++)out[i]*=.9/pk*Math.min(1,i/90)*Math.min(1,(N-i)/6000);
  return out;
}
const FN=8192;
const Fft=(()=>{const cos=new Float32Array(FN/2),sin=new Float32Array(FN/2),win=new Float32Array(FN),rev=new Uint16Array(FN);
  for(let i=0;i<FN/2;i++){cos[i]=Math.cos(2*Math.PI*i/FN);sin[i]=Math.sin(2*Math.PI*i/FN);}
  for(let i=0;i<FN;i++){win[i]=.5-.5*Math.cos(2*Math.PI*i/FN);let r=0;for(let b=0;b<13;b++)if(i>>b&1)r|=1<<(12-b);rev[i]=r;}
  return x=>{const re=new Float32Array(FN),im=new Float32Array(FN),mag=new Float32Array(FN/2);
    for(let i=0;i<FN;i++)re[rev[i]]=x[i]*win[i];
    for(let sz=2;sz<=FN;sz*=2){const h=sz/2,st=FN/sz;for(let i=0;i<FN;i+=sz)for(let j=0,k=0;j<h;j++,k+=st){
      const a=i+j,b=a+h,tr=re[b]*cos[k]+im[b]*sin[k],ti=im[b]*cos[k]-re[b]*sin[k];
      re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;}}
    for(let i=0;i<FN/2;i++)mag[i]=Math.hypot(re[i],im[i])*4/FN;
    return mag;};})();
const peakAt=(mag,rate,hz)=>{const w=rate/FN,a=Math.max(1,Math.round(hz*.983/w)),b=Math.max(a,Math.round(hz*1.017/w));let m=0;for(let i=a;i<=b;i++)m=Math.max(m,mag[i]||0);return m;};
// 目标音是否在响：基音或三次泛音必须成峰，返回强度，0 表示没听到
function presence(mag,rate,midi){
  const f=hzOf(midi);let sum=0,odd=false;
  for(const h of[1,2,3,4]){
    const p=peakAt(mag,rate,f*h),side=Math.max(peakAt(mag,rate,f*h*.944),peakAt(mag,rate,f*h*1.059));
    if(p>side*1.25&&p>.0004){sum+=p;if(h%2)odd=true;}
  }
  return odd&&sum>.0012?sum:0;
}
// 单音音高（YIN），用于调音和提示弹错的音
function pitch(x,rate){
  let e=0;const W=2048;for(let i=0;i<W;i++)e+=x[i]*x[i];if(Math.sqrt(e/W)<.004)return null;
  const max=Math.min(Math.ceil(rate/70),x.length-W-1),min=Math.floor(rate/1100),d=new Float32Array(max+2);let cum=0;
  for(let l=1;l<=max+1;l++){let s=0;for(let i=0;i<W;i++){const v=x[i]-x[i+l];s+=v*v;}cum+=s;d[l]=cum?s*l/cum:1;}
  for(let l=min+1;l<=max;l++)if(d[l]<.14){while(l<max&&d[l+1]<d[l])l++;
    const a=d[l-1],b=d[l],c=d[l+1],q=(a-c)/(2*(a-2*b+c));return rate/(l+(isFinite(q)?q:0));}
  return null;
}
// 高频能量：按键瞬间会突然变大，用来分辨同一个音是余音还是重新弹的
function bright(mag,rate){const w=rate/FN;let s=0;for(let i=Math.round(1200/w);i<5000/w;i++)s+=mag[i]*mag[i];return Math.sqrt(s);}
// 等待模式的判定：目标音都在响，而且是新弹出来的
class Follower{
  constructor(){this.reset();}
  reset(){this.base=new Map();this.target=[];this.t0=0;}
  aim(midis,mag,rate,now){
    const old=new Set(this.target);this.prev=this.target;this.target=midis;this.t0=now;this.hb=null;this.base.clear();this.hits=0;
    for(const m of midis)this.base.set(m,(()=>{const v=mag?[1,2,3,4].reduce((a,h)=>a+peakAt(mag,rate,hzOf(m)*h),0):0,
      same=v>.0025||old.has(m)||[...old].some(o=>[12,19,24,28,31].includes(m-o));return{v,wait:same,same};})());
  }
  feed(mag,rate,now){
    let all=true,fresh=false;
    if(now-this.t0>=230){const h=bright(mag,rate);
      if(this.hb!==null&&h>this.hb*1.5&&h>.0008&&this.target.some(m=>this.base.get(m).same))fresh=true;
      this.hb=this.hb===null?h:Math.min(this.hb,h);}
    for(const m of this.target){
      const p=presence(mag,rate,m),b=this.base.get(m);
      if(b.wait){if(now-this.t0<230){all=false;continue;}b.wait=false;b.v=p;}
      if(p>b.v*1.25&&p>.0012)fresh=true;else if(p<b.v)b.v=p;
      if(!p)all=false;
    }
    this.hits=all&&(fresh||this.hits)?this.hits+1:0;
    return this.hits>=3;
  }
}
if(typeof module!=='undefined')module.exports={bright,peakAt,synth,Fft,FN,presence,pitch,Follower,hzOf};
