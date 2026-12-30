// ===== Tiện ích vẽ: easing, chữ, thẻ, khối isometric =====
const W=1080,H=1920,SAFE={l:56,r:918,t:120,b:1498},CX=487;
const C={bg:'#0F172A',gold:'#D4AF37',gold2:'#F3DE93',em:'#10B981',em2:'#6EE7B7',red:'#EF4444',red2:'#FCA5A5',w:'#FFFFFF',mut:'#A9B6CC',card:'#1B2741',card2:'#243352',line:'#3A4B70',ink:'#0B1120',blue:'#5B8DEF'};
let ctx;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, lerp=(a,b,k)=>a+(b-a)*k;
const Ez={lin:k=>k,out:k=>1-Math.pow(1-k,3),in:k=>k*k*k,io:k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,
 back:k=>{const c=1.9;return 1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)},expo:k=>k>=1?1:1-Math.pow(2,-10*k)};
const P=(t,a,d=.45,e='out')=>Ez[e](clamp((t-a)/d));
const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const _m={};
function mix(a,b,k){const q=a+b+(k*50|0);if(_m[q])return _m[q];const x=hex(a),y=hex(b);k=(k*50|0)/50;return _m[q]='#'+x.map((v,i)=>Math.round(v+(y[i]-v)*k).toString(16).padStart(2,'0')).join('')}
const alpha=(h,a)=>{const x=hex(h);return `rgba(${x[0]},${x[1]},${x[2]},${a})`};
const vn=(v,d)=>v.toFixed(d).replace('.',',');
function G(fn,{x=0,y=0,s=1,sx,sy,r=0,a=1}={}){if(a<=.003||s===0)return;ctx.save();ctx.globalAlpha*=clamp(a);ctx.translate(x,y);if(r)ctx.rotate(r);ctx.scale(sx??s,sy??s);fn();ctx.restore()}
function rr(x,y,w,h,r,fill,stroke,lw=2){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function shadow(fn,b=30,y=14,c='rgba(0,0,0,.45)'){ctx.save();ctx.shadowColor=c;ctx.shadowBlur=b;ctx.shadowOffsetY=y;fn();ctx.restore()}
function glow(fn,c,b=30){shadow(fn,b,0,c)}
const font=(s,w=800)=>`${w} ${s}px "BVP"`;
function tw(s,size,w=800){ctx.font=font(size,w);return ctx.measureText(s).width}
function T(s,x,y,o={}){let {size=40,w=800,c=C.w,al='center',max,st,sw=8,base='middle'}=o;ctx.font=font(size,w);
 if(max){const m=ctx.measureText(s).width;if(m>max){size*=max/m;ctx.font=font(size,w)}}
 ctx.textAlign=al;ctx.textBaseline=base;if(st){ctx.lineJoin='round';ctx.strokeStyle=st;ctx.lineWidth=sw;ctx.strokeText(s,x,y)}ctx.fillStyle=c;ctx.fillText(s,x,y);return size}
// chữ có *từ khoá* : trả về [{s,hl}]
function rich(s){return s.split('*').map((q,i)=>({s:q,hl:i%2==1})).filter(q=>q.s)}
function richLine(parts,x,y,size,w,c,hc,st,sw){ctx.font=font(size,w);ctx.textBaseline='middle';ctx.textAlign='left';const ar=parts[0].s.startsWith('→');if(ar){parts=[{...parts[0],s:parts[0].s.slice(1)},...parts.slice(1)]}const aw=ar?size*.95:0;const tot=parts.reduce((a,p)=>a+ctx.measureText(p.s).width,0)+aw;let cx=x-tot/2+aw;if(ar)arrow([cx-aw+4,y],[cx-size*.06,y],hc,size*.15,size*.46);
 for(const pass of st?[0,1]:[1]){let q=cx;for(const p of parts){if(!pass){ctx.lineJoin='round';ctx.strokeStyle=st;ctx.lineWidth=sw;ctx.strokeText(p.s,q,y)}else{ctx.fillStyle=p.hl?hc:c;ctx.fillText(p.s,q,y)}q+=ctx.measureText(p.s).width}}return tot}
function line(pts,c,w=4,dash,close){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(close)ctx.closePath();ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';if(dash)ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
function poly(pts,fill,stroke,lw=2){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.lineJoin='round';ctx.stroke()}}
function circ(x,y,r,f,s,lw=3){ctx.beginPath();ctx.arc(x,y,Math.max(r,0),0,7);if(f){ctx.fillStyle=f;ctx.fill()}if(s){ctx.strokeStyle=s;ctx.lineWidth=lw;ctx.stroke()}}
function arrow(a,b,c,w=8,h=26){const an=Math.atan2(b[1]-a[1],b[0]-a[0]);line([a,[b[0]-Math.cos(an)*h*.7,b[1]-Math.sin(an)*h*.7]],c,w);poly([b,[b[0]-Math.cos(an-.5)*h,b[1]-Math.sin(an-.5)*h],[b[0]-Math.cos(an+.5)*h,b[1]-Math.sin(an+.5)*h]],c)}
function pill(s,x,y,{size=34,bg=C.gold,c=C.ink,px=24,py=14,w=800,r=14,bd,k=1,al='center'}={}){if(k<=0)return;const m=tw(s,size,w)+px*2,h=size*1.05+py*2;const ox=al=='left'?m/2:al=='right'?-m/2:0;
 G(()=>{shadow(()=>rr(-m/2,-h/2,m,h,r,bg,bd,3),18,8);T(s,0,size*.04,{size,w,c})},{x:x+ox,y,s:k,a:clamp(k*2)});return m}
function stamp(s,x,y,t,t0,{size=64,c=C.red,r=-.1,sub,bg='rgba(15,23,42,.86)'}={}){if(t<t0)return;const k=P(t,t0,.2,'in'),z=lerp(3,1,k),m=Math.max(tw(s,size,900),sub?tw(sub,size*.5,800):0)+60,h=size*1.5+(sub?size*.62:0);
 const j=t>t0+.2?Math.exp(-(t-t0-.2)*14)*10*Math.sin((t-t0)*90):0;
 G(()=>{rr(-m/2,-h/2,m,h,14,bg,c,8);rr(-m/2+13,-h/2+13,m-26,h-26,7,null,c,3);T(s,0,sub?-size*.26:3,{size,w:900,c});if(sub)T(sub,0,size*.58,{size:size*.48,c:C.w})},{x:x+j,y,s:z,r,a:clamp(k*1.6)});
 if(t>t0+.18&&t<t0+.6){const q=(t-t0-.18)/.42;for(let i=0;i<14;i++){const a=i/14*6.283+rnd(i);const d=m*.42+q*170*(.5+rnd(i+9));circ(x+Math.cos(a)*d,y+Math.sin(a)*d*.55,9*(1-q),c)}}}
function cross(x,y,r,k,c=C.red,w=16){if(k<=0)return;const a=clamp(k*2),b=clamp(k*2-1);line([[x-r,y-r],[x-r+2*r*a,y-r+2*r*a]],c,w);if(b>0)line([[x+r,y-r],[x+r-2*r*b,y-r+2*r*b]],c,w)}
function check(x,y,s,c=C.em){line([[x-s,y],[x-s*.25,y+s*.7],[x+s,y-s*.75]],c,s*.42)}
// ===== Isometric =====
class Cam{constructor(cx,cy,s,th=-.6,ph=.55){Object.assign(this,{cx,cy,s});this.ct=Math.cos(th);this.st=Math.sin(th);this.sp=Math.sin(ph);this.cp=Math.cos(ph)}
 p(x,y,z=0){return[this.cx+(x*this.ct-y*this.st)*this.s,this.cy+((x*this.st+y*this.ct)*this.sp-z*this.cp)*this.s]}
 d(x,y){return x*this.st+y*this.ct}
 focus(x,y,z,sx,sy){const q=this.p(x,y,z);this.cx+=sx-q[0];this.cy+=sy-q[1];return this}}
const rect=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
function flat(cam,pts,z,f,s,lw){poly(pts.map(p=>cam.p(p[0],p[1],z)),f,s,lw)}
function prism(cam,pts,z0,z1,col,o={}){const n=pts.length,F=[];
 for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n],nx=b[1]-a[1],ny=-(b[0]-a[0]),L=Math.hypot(nx,ny)||1;const dy=(nx*cam.st+ny*cam.ct)/L,dx=(nx*cam.ct-ny*cam.st)/L;if(dy>1e-3)F.push({a,b,L,dx,dy})}
 F.sort((p,q)=>cam.d((p.a[0]+p.b[0])/2,(p.a[1]+p.b[1])/2)-cam.d((q.a[0]+q.b[0])/2,(q.a[1]+q.b[1])/2));
 for(const f of F){const sh=.34+.34*f.dx;const c=mix(col,'#050914',clamp(sh,0,.75));poly([cam.p(...f.a,z0),cam.p(...f.b,z0),cam.p(...f.b,z1),cam.p(...f.a,z1)],c,o.edge?mix(c,'#ffffff',.18):c,o.edge?1.5:1);
  if(o.win)wins(cam,f,z0,z1,o.win,sh)}
 poly(pts.map(p=>cam.p(p[0],p[1],z1)),o.top||mix(col,'#ffffff',.14),o.edge?mix(col,'#ffffff',.4):null,1.5)}
function wins(cam,f,z0,z1,w,sh){const nc=Math.max(1,Math.round(f.L/w.cw)),nr=Math.max(1,Math.round((z1-z0)/w.ch));const B={};const px=.2,pz=.24;
 const A=cam.p(...f.a,z0),X=cam.p(...f.b,z0),Z=cam.p(...f.a,z1);const ux=(X[0]-A[0])/nc,uy=(X[1]-A[1])/nc,vx=(Z[0]-A[0])/nr,vy=(Z[1]-A[1])/nr;
 for(let r=0;r<nr;r++)for(let c=0;c<nc;c++){const h=rnd(r*31+c*7+(w.seed||0)+f.L);const k=h>.74?0:h>.4?1:2;(B[k]??=[]).push(c,r)}
 const cols=[mix(w.lit||'#FFE3A1','#0B1120',sh*.45),mix(w.glass||'#6E8FC9','#0B1120',.15+sh*.6),mix(w.glass||'#6E8FC9','#0B1120',.42+sh*.5)];
 for(const k in B){ctx.beginPath();const q=B[k];for(let i=0;i<q.length;i+=2){const c0=q[i]+px,c1=q[i]+1-px,r0=q[i+1]+pz,r1=q[i+1]+1-pz;ctx.moveTo(A[0]+ux*c0+vx*r0,A[1]+uy*c0+vy*r0);ctx.lineTo(A[0]+ux*c1+vx*r0,A[1]+uy*c1+vy*r0);ctx.lineTo(A[0]+ux*c1+vx*r1,A[1]+uy*c1+vy*r1);ctx.lineTo(A[0]+ux*c0+vx*r1,A[1]+uy*c0+vy*r1);ctx.closePath()}ctx.fillStyle=cols[k];ctx.fill()}}
// toà tháp: thân giữa cao + 2 cánh + đế + vương miện
function tower(cam,x,y,w,d,h,acc,o={}){const base=o.col||'#4A6399',win={cw:o.cw||.62,ch:o.ch||.5,seed:o.seed||1,lit:o.lit};
 flat(cam,rect(x-w*.62+.5,y-d*.6+.8,w*1.24,d*1.3),0.01,'rgba(3,7,18,.5)');
 prism(cam,rect(x-w*.58,y-d*.62,w*1.16,d*1.24),0,Math.min(.9,h),mix(base,'#ffffff',.12),{top:'#5F77A8'});
 if(h<1)return;
 const parts=[[x-w/2,y-d*.42,w*.32,d*.84,h*.93],[x-w*.18,y-d/2,w*.36,d,h],[x+w*.18,y-d*.42,w*.32,d*.84,h*.93]].sort((a,b)=>cam.d(a[0]+a[2]/2,a[1]+a[3]/2)-cam.d(b[0]+b[2]/2,b[1]+b[3]/2));
 for(const q of parts){const r=rect(q[0],q[1],q[2],q[3]);prism(cam,r,.9,q[4],base,{win});prism(cam,r,q[4],q[4]+.35,acc)}}
function tree(cam,x,y,s=1,c='#2FA36B'){const b=cam.p(x,y,0),r=cam.s*.34*s;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(b[0]+r*.5,b[1]+r*.1,r*1.1,r*.5,0,0,7);ctx.fill();line([b,[b[0],b[1]-r*1.2]],'#6B4F35',r*.28);circ(b[0],b[1]-r*1.9,r,mix(c,'#0B1120',.25));circ(b[0]-r*.2,b[1]-r*2.1,r*.72,c)}
function swan(x,y,s,dir=1){G(()=>{ctx.fillStyle='#F8FAFC';ctx.beginPath();ctx.ellipse(0,0,26,12,0,0,7);ctx.fill();line([[18,-4],[24,-22],[17,-30],[24,-34]],'#F8FAFC',6);circ(25,-33,5,'#F8FAFC');poly([[29,-34],[38,-31],[29,-30]],'#F59E0B');ctx.fillStyle='#D5DEEC';ctx.beginPath();ctx.ellipse(-6,-6,17,8,-.25,0,7);ctx.fill()},{x,y,sx:s*dir,sy:s})}
// căn hộ mini 2.5D: phòng ngủ là khối cao, màu nhấn
function flatModel(cam,kind,acc,k=1){const wall='#D9E1F0',R=kind==2?[['LIV',0,0,3.6,3],['BED1',0,-3,2.6,3],['BED2',2.6,-3,2.6,3],['KIT',3.6,0,1.6,3]]:[['LIV',0,0,3.4,2.6],['BED1',0,-3,2.9,3],['KIT',3.4,0,1.4,2.6],['WC',2.9,-3,1.9,3]];
 const tw_=kind==2?5.2:4.8,y0=-3,y1=kind==2?3:2.6;const ox=-tw_/2,oy=-(y0+y1)/2;const pr=(x,y,w,d,z0,z1,c,o)=>prism(cam,rect(x+ox,y+oy,w,d),z0,z1,c,o);
 flat(cam,rect(ox-.2,y0+oy+.4,tw_+.7,y1-y0+.2),-.35,'rgba(0,0,0,.4)');pr(-.12,y0-.12,tw_+.24,y1-y0+.24,-.3,0,'#8FA0C2');
 for(const[r,x,y,w,d]of R)flat(cam,rect(x+ox,y+oy,w,d),0.01,r[0]=='B'?mix(acc,'#0F172A',.25):r=='WC'?'#7C93BD':'#C9A77A','#ffffff55',1.5);
 const it=[];const ht=1.25*k;it.push([0,y0,tw_,.12,ht],[0,y0,.12,y1-y0,ht],[0,-.06,tw_*.72,.12,ht*.8],[R[1][3]-.06,y0,.12,3,ht*.8]);
 const bed=(x,y)=>it.push([x,y,1.5,1.7,.42*k,'#F1F5F9'],[x,y,1.5,.45,.6*k,acc]);bed(.5,-2.7);if(kind==2)bed(3.2,-2.7);
 it.push([.4,1.3,.7,1.2,.5*k,'#5B77B5'],[1.8,1.5,.8,.8,.3*k,'#A87B4B'],[tw_-.7,.3,.6,1.9,.6*k,'#E5E7EB']);if(kind==1)it.push([3.4,-2.6,.9,1.2,.4*k,'#F8FAFC']);
 it.sort((a,b)=>cam.d(a[0]+a[2]/2,a[1]+a[3]/2)-cam.d(b[0]+b[2]/2,b[1]+b[3]/2));for(const q of it)pr(q[0],q[1],q[2],q[3],0,q[4],q[5]||wall)}
