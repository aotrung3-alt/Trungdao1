// ===== Nền chung =====
let bgCache;
function bg(t){if(!bgCache){bgCache=document.createElement('canvas');bgCache.width=W;bgCache.height=H;const m=ctx;ctx=bgCache.getContext('2d');let g=ctx.createRadialGradient(CX,760,60,CX,860,1250);g.addColorStop(0,'#1E2C4C');g.addColorStop(.5,'#121B31');g.addColorStop(1,'#0A101E');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx=m}
 ctx.drawImage(bgCache,0,0);ctx.save();ctx.strokeStyle='rgba(120,150,210,.055)';ctx.lineWidth=2;const o=(t*14)%120;ctx.beginPath();for(let i=-14;i<26;i++){const x=i*120+o;ctx.moveTo(x,0);ctx.lineTo(x+H*1.73*.6,H);ctx.moveTo(x,0);ctx.lineTo(x-H*1.73*.6,H)}ctx.stroke();
 for(let i=0;i<16;i++){const y=H-((t*(14+rnd(i)*20)+rnd(i+5)*H)%H);circ(rnd(i+2)*W+Math.sin(t*.5+i)*20,y,2+rnd(i+7)*3,alpha(C.gold,.10+.14*rnd(i+3)))}ctx.restore()}
function title(s,t){const S=SC[s-1],ls=S.title.split('\n');const k0=S.start+(s==1?-1:.05);let hl=false;
 const L=ls.map(l=>{const ps=[];l.split('*').forEach((x,i)=>{if(i)hl=!hl;if(x)ps.push({s:x,hl})});return ps});
 let size=76;for(const l of ls)size=Math.min(size,Math.floor(76*830/tw(l.replace(/\*/g,''),76,900)));const lh=size*1.2,y0=186;
 L.forEach((ps,i)=>{const k=P(t,k0+i*.1,.45,'back');if(k<=0)return;G(()=>richLine(ps,0,0,size,900,C.w,C.gold,'#0A101E',12),{x:CX,y:y0+i*lh+(1-k)*-40,a:clamp(k)})});
 const ku=P(t,k0+.25,.5);rr(CX-70*ku,y0+lh*1.72,140*ku,6,3,C.gold)}
function subs(t){let c=null;for(const s of SC)for(let i=0;i<s.cues.length;i++){const u=s.cues[i],nx=s.cues[i+1];const e=nx?Math.min(nx.t-.03,u.e+.5):Math.min(u.e+.22,s.end-.05);if(t>=u.t-.05&&t<e)c=u}
 if(!c)return;const size=54,ws=[];let hl=false;for(const w of c.d.split(' ')){let z=w,start=hl;if(z.startsWith('*')){hl=true;start=true}const n=(w.match(/\*/g)||[]).length;const ends=(n&&!z.startsWith('*'))||n==2;ws.push({s:z.replace(/\*/g,''),hl:start});if(ends)hl=false}
 ctx.font=font(size,800);const sp=ctx.measureText(' ').width+7;ws.forEach(w=>w.m=ctx.measureText(w.s).width);const tot=ws.reduce((a,w)=>a+w.m+sp,-sp);const lines=[];
 if(tot<=780)lines.push(ws);else{let b=1,bd=1e9;for(let i=1;i<ws.length;i++){const A=ws.slice(0,i).reduce((a,w)=>a+w.m+sp,-sp),d=Math.abs(A-(tot-A));if(d<bd){bd=d;b=i}}lines.push(ws.slice(0,b),ws.slice(b))}
 const lw=lines.map(l=>l.reduce((a,w)=>a+w.m+sp,-sp)),mw=Math.min(Math.max(...lw)+64,862),z=Math.min(1,798/Math.max(...lw)),h=lines.length*70+34,cy=1410,k=P(t,c.t-.05,.16,'out');
 G(()=>{shadow(()=>rr(-mw/2,-h/2,mw,h,22,'rgba(8,13,26,.9)','rgba(212,175,55,.5)',2.5),24,8);let n=0;lines.forEach((l,i)=>{let x=-lw[i]/2*z;for(const w of l){const tt=c.w[n++],on=t>=tt-.03,p=on?1+.08*Math.exp(-(t-tt)*9):1;G(()=>T(w.s,0,0,{size,c:on?(w.hl?C.gold:C.w):w.hl?alpha(C.gold,.6):'rgba(255,255,255,.6)'}),{x:x+w.m/2*z,y:(i-(lines.length-1)/2)*70+3,s:p*z});x+=(w.m+sp)*z}})},{x:CX,y:cy,s:.94+.06*k,a:clamp(.3+k)})}
const count=(t,a,d,v0,v1,dec)=>vn(lerp(v0,v1,P(t,a,d,'out')),dec);
const card=(x,y,w,h,bd,f=C.card)=>shadow(()=>rr(x,y,w,h,26,f,bd,4),34,16);
const note=(s,y=1296)=>T(s,900,y,{size:24,w:500,c:'#A9B6CC',al:'right',st:'rgba(10,16,30,.7)',sw:5});
const P1=C.red,P2=C.em;
// ----- Cảnh 1 -----
function s1(t){const sh=Math.exp(-t*7)*22+(t>E.s1b?Math.exp(-(t-E.s1b)*8)*16:0);const z=1.02+.05*Math.min(t/6,1);
 G(()=>{const rays=18;for(let i=0;i<rays;i++){const a=i/rays*6.283+t*.12;poly([[CX,800],[CX+Math.cos(a)*1500,800+Math.sin(a)*1500],[CX+Math.cos(a+.17)*1500,800+Math.sin(a+.17)*1500]],i%2?'rgba(239,68,68,.10)':'rgba(212,175,55,.09)')}
  for(const b of[0,E.s1b]){const k=P(t,b,.7);if(t>=b&&k<1)circ(CX,800,120+k*800,null,`rgba(255,255,255,${.5*(1-k)})`,26*(1-k)+1)}
  MC(t,CX,1040,1.55,[[-1,'shock','rest'],[E.s1b-.05,'sneer','rest'],[q(1,2),'shock','rest'],[E.s1q-.05,'sneer','shrug'],[q(1,4),'doubt','open']]);
  const pc=(x,y,r,t0,p,u,f,b,c,c2)=>{const k=t0<=.1?lerp(.82,1,P(t,0,.4,'back')):P(t,t0,.38,'back');G(()=>{card(-155,-165,310,330,b,f);rr(-155,-165,310,86,[26,26,0,0],b);T(u,0,-120,{size:50,w:900,c:c2});T(p,0,-6,{size:128,w:900,c});T('TỶ',0,98,{size:62,w:900,c})},{x,y:y+Math.sin(t*2.4+x)*6,r,s:k*.92})};
  pc(208,590,-.08,E.s1a,'5,9','2PN','#FFFFFF',C.red,C.red,'#fff');pc(762,590,.08,E.s1b,'6,1','1PN',C.red,'#FFFFFF','#fff',C.red);
  const k=P(t,E.s1b+.25,.3,'back');if(k>0)G(()=>{circ(0,0,62,C.gold);T('VS',0,3,{size:54,w:900,c:C.ink})},{x:CX,y:468,s:k});
  if(t>E.s1q)for(let i=0;i<5;i++){const u=(t-E.s1q)*.9-i*.12;if(u>0&&i!=2)T('?',CX+(i-2)*200,1130-u*200-(i%2)*60,{size:110,w:900,c:alpha(i%2?C.gold:C.red,clamp(1.3-u*.8)*.9)})}
  const m=q(1,2,2);if(t>m)pill('BÉ HƠN ~5 MÉT',CX,1212,{size:44,bg:C.w,c:C.red,k:P(t,m,.3,'back')});
 },{x:CX+Math.sin(t*95)*sh-CX*z,y:800+Math.cos(t*83)*sh-800*z,s:z});
 if(t<.12){ctx.fillStyle=`rgba(255,255,255,${.55*(1-t/.12)})`;ctx.fillRect(0,0,W,H)}}
// ----- Cảnh 2 -----
function s2(t){const kc=P(t,q(2,1),.35,'back');pill('TẦNG 10  •  HƯỚNG ĐÔNG BẮC  •  ESSENCE PEAK',CX,392,{size:29,bg:C.card2,c:C.gold2,bd:C.gold,k:kc});
 const col=(x,t0,acc,nm,code,ty,ar,ny,tn,fin,m2,kind)=>{const k=P(t,st(2)+.1+(kind==1?.12:0),.5,'back');G(()=>{const w=404,h=672;card(-w/2,0,w,h,t>t0?acc:C.line);rr(-w/2,0,w,78,[26,26,0,0],acc);T(nm,0,41,{size:46,w:900});
   const c=new Cam(0,212,33,-.62+Math.sin(t*.55)*.12,.72);flatModel(c,kind,acc,P(t,st(2)+.4,.8));
   const a=P(t,t0,.3);T(code,0,346,{size:38,w:900,c:C.gold2,max:360});T(`${ty}  •  ${ar} m²`,0,392,{size:34,w:700,c:C.w});rr(-160,424,320,2,1,C.line);
   T('NIÊM YẾT',0,447,{size:25,w:700,c:C.mut});const cut=P(t,E.s2cut,.35);if(t>tn-.4){T(count(t,tn-.4,.8,0,ny,2)+' TỶ',0,502,{size:56,w:900,c:cut>0?'#8A97AF':C.w});if(cut>0)line([[-125,506],[-125+250*cut,500]],C.red,7)}else T('— TỶ',0,502,{size:56,w:900,c:C.line});
   const kf=P(t,E.s2fin-.55,.35,'back');if(kf>0)G(()=>{rr(-184,-60,368,124,18,acc);T('CÒN ~'+count(t,E.s2fin-.5,.9,ny,fin,1)+' TỶ',0,-18,{size:52,w:900,max:345});T(`~${count(t,E.s2fin-.4,.9,160,m2,0)} tr/m²`,0,38,{size:36,w:800})},{x:0,y:598,s:kf})},{x,y:440,a:clamp(k*1.5),s:.9+.1*k})};
 col(272,E.s2a,P1,'PEAK 1','Y2-10-06','2PN','57,7',8.99,E.s2ny1,5.9,103,2);col(702,E.s2b,'#0E9F6E','PEAK 2','Y3-10-02','1PN','53',9.21,E.s2ny2,6.1,115,1);
 const ck=P(t,st(2)+.12,.45,'back'),co=P(t,E.s2a-.3,.35,'io');if(co<1){ctx.fillStyle=`rgba(12,18,34,${.95*(1-co)})`;ctx.fillRect(0,430,W,800)}if(co<1)G(()=>{const z=P(t,q(2,1),.7,'io'),L=(a,b)=>lerp(a,b,z);const h=L(585,430);clip('tb',(t-st(2))*3.2,-425,-h/2,850,h,[L(0,5),L(0,118),L(770,565),L(530,286)],C.gold);
  const k=P(t,E.s2a-1.1,.3,'back');if(k>0){const u=850/565,yy=-215+(330-118)*u;for(const X of[241,436])G(()=>rr(-100,-27,200,54,14,null,C.red,6),{x:-425+(X-5)*u+10,y:yy,s:k});pill('GIÁ NIÊM YẾT',0,-h/2-6,{size:36,bg:C.red,c:C.w,k})}SRC_(408,h/2+26)},{x:CX-co*1000,y:770,s:ck});
 MC(t,196,1345,.68,[[0,'up','upR'],[E.s2a,'upL','upL'],[E.s2b,'up','upR'],[E.s2cut,'sneer','sideR'],[E.s2fin-.3,'shock','open']]);
 const a=P(t,E.s2cut,.35,'back');if(a>0&&t<E.s2fin+9){pill('– CHIẾT KHẤU TT SỚM',632,1172,{size:35,bg:C.w,c:C.ink,k:a});pill('– ƯU ĐÃI ĐẶC QUYỀN 20%',632,1252,{size:35,bg:C.gold,k:P(t,E.s2pct,.35,'back')})}}
// ----- Cảnh 3 -----
function s3(t){const sw=1;
 // so sánh nhỏ hơn/mất/đắt hơn
 if(sw>0)G(()=>{const it=(x,kind,acc,n,ar)=>{G(()=>{card(-200,-176,400,372,acc);const c=new Cam(0,-24,42,-.62+Math.sin(t*.6)*.14,.7);flatModel(c,kind,acc);T(n,0,124,{size:38,w:900});T(ar,0,166,{size:32,w:700,c:C.mut})},{x})};G(()=>{it(272,2,P1,'PEAK 1 • 2PN','57,7 m²');it(702,1,'#0E9F6E','PEAK 2 • 1PN','53 m²')},{y:560});
  const sp=(s,x,y,w,t0,c,sz)=>{if(t<t0)return;const z=lerp(2.6,1,P(t,t0,.18,'in'));G(()=>{rr(-w/2,-62,w,124,16,'#130D18',c,7);rr(-w/2+11,-51,w-22,102,8,null,c,2.5);T(s,0,4,{size:sz,w:900,c,max:w-40})},{x,y,s:z,r:-.035,a:clamp(z<2.5?1:.4)})};
  sp('-4,7m²',210,850,300,E.s3st1,C.red2,66);sp('-1PN',480,850,210,E.s3st2,C.red2,66);sp('+150–200 TRIỆU',CX,1000,800,E.s3st3,C.gold,82);sp('',0,0,0,1e9);
  const km=P(t,E.s3m2-.2,.35,'back');if(km>0&&t<E.s3q)G(()=>{rr(-262,-62,524,124,20,C.red);T('ĐẮT HƠN ~'+count(t,E.s3m2-.2,.7,0,12,0)+' TR/m²',0,3,{size:47,w:900})},{x:640,y:1160,s:km});
  if(t>=E.s3q)pill('MUA CÁI GÌ?',650,1160,{size:64,bg:C.gold,k:P(t,E.s3q,.3,'back')});
 },{x:(1-sw)*1100});
 if(t>=E.s3st1&&sw>0){const x=762,y=842,a=P(t,E.s3st2+.2,.3,'back');if(a>0)G(()=>{T('MÀ VẪN',0,-22,{size:36,w:800,c:C.mut});T('ĐẮT HƠN',0,24,{size:46,w:900,c:C.gold})},{x,y,s:a})}
 MC(t,196,1330,.72,[[0,'doubt','one'],[E.s3st1,'shock','upR'],[E.s3st3,'shock','shrug'],[E.s3m2,'frown','open'],[E.s3q,'sneer','chin']])}
// ----- Mô hình tổng thể -----
function siteGround(cam,t,o={}){flat(cam,rect(-19,-12,38,26),-1.0,'#070C18');prism(cam,rect(-18,-12,36,24),-.9,0,'#2A3A5C',{top:'#26365A'});
 // đường Trường Sa (phía Đông Bắc = xa)
 flat(cam,rect(-18,-9.4,36,3.1),.01,'#3B4660');for(let i=0;i<18;i++)flat(cam,rect(-17.7+i*2,-7.95,1.1,.16),.02,'#E8ECF5');flat(cam,rect(-18,-9.55,36,.15),.02,C.gold);flat(cam,rect(-18,-6.3,36,.15),.02,C.gold);
 for(let i=0;i<6;i++){const s=i%2?1:-1,x=((i*7.3+t*3.4*s)%36+36)%36-18;if(Math.abs(x)<17)prism(cam,rect(x,s>0?-7.5:-8.9,1.1,.55),.05,.55,['#EF4444','#F8FAFC','#5B8DEF'][i%3])}
 // hồ Thiên Nga
 const L=[[9.4,-5.6],[17.6,-5.6],[17.6,11.6],[7.4,11.6],[6.7,8.6],[8.3,5.6],[8.6,2],[8.9,-2]];const hl=o.lake||0;flat(cam,L.map(p=>[p[0]-.35,p[1]]),.01,'#C9B98A');flat(cam,L,.02,mix('#1B7FA8','#22C3C9',.3+.5*hl),hl>.1?'#A5F3FC':'#3FB6D3',2+hl*3);
 ctx.save();ctx.beginPath();L.forEach((p,i)=>{const z=cam.p(p[0],p[1]);i?ctx.lineTo(...z):ctx.moveTo(...z)});ctx.clip();for(let i=0;i<22;i++){const x=9+rnd(i)*8,y=-5+rnd(i+40)*16,u=.6+rnd(i+3)*.9,s=Math.sin(t*1.6+i)*.3;line([cam.p(x+s,y),cam.p(x+u+s,y)],'rgba(255,255,255,.38)',cam.s*.06)}ctx.restore();
 for(const[a,b,d]of[[12.5,2.5,1],[14.2,4.6,-1]]){const z=cam.p(a+Math.sin(t*.4)*.5,b);swan(z[0],z[1],cam.s*.021,d)}
 for(let i=0;i<10;i++){const y=-4.6+i*1.65;tree(cam,8-(i>5?(i-5)*.28:0)-(i%2)*.4,y,.85)}
 for(let i=0;i<15;i++)tree(cam,-17+i*1.75,-5.7,.62,'#3C8F6A')}
function expo(cam,t,hl=0){ // Trung tâm Triển lãm Quốc gia: mái vòm lớn màu vàng, sảnh kính, quảng trường cờ
 flat(cam,rect(-19,-29,38,17.5),-1.0,'#070C18');prism(cam,rect(-18,-28,36,16.2),-.9,0,'#2A3A5C',{top:'#2B3D63'});
 const cx=-1,cy=-19.6,rx=10,ry=5.6,hz=5.2,n=40,m=9;flat(cam,rect(cx-13,cy-7,26,14),.01,'#5B6C93',C.gold,2);
 const el=(k,z,N=n)=>[...Array(N)].map((_,i)=>[cx+Math.cos(i/N*6.2832)*rx*k,cy+Math.sin(i/N*6.2832)*ry*k]);
 flat(cam,el(1.12,0).map(p=>[p[0]+.6,p[1]+.5]),.02,'rgba(3,7,18,.45)');
 prism(cam,el(1.05,0),0,.35,'#DDE5F3');prism(cam,el(.97,0),.35,1.5,'#7FC4E8');
 const pt=(i,r)=>{const a=i/n*6.2832,f=r/m*Math.PI/2;return[cx+Math.cos(a)*rx*Math.cos(f),cy+Math.sin(a)*ry*Math.cos(f),1.5+hz*Math.sin(f)]};
 const Q=[];for(let r=0;r<m;r++)for(let i=0;i<n;i++){const v=[pt(i,r),pt(i+1,r),pt(i+1,r+1),pt(i,r+1)],a=(i+.5)/n*6.2832,f=(r+.5)/m*1.5708;const nx=Math.cos(a)*Math.cos(f)/rx,ny=Math.sin(a)*Math.cos(f)/ry,nz=Math.sin(f)/hz,L=Math.hypot(nx,ny,nz);const sx=(nx*cam.ct-ny*cam.st)/L,sy=(nx*cam.st+ny*cam.ct)/L,z=nz/L;if(sy*cam.cp+z*cam.sp<-.12)continue;const li=clamp(.25+.55*z-.4*sx+.18*sy);Q.push([cam.d(cx+Math.cos(a)*rx,cy+Math.sin(a)*ry)*(1-r/m),v,li,(i+r)%2])}
 Q.sort((a,b)=>a[0]-b[0]);for(const[,v,li,o]of Q)poly(v.map(p=>cam.p(...p)),mix(o?'#8A5A12':'#A06C18','#FFE59A',li),alpha('#6B430C',.55),1.2);
 line([...Array(n+1)].map((_,i)=>{const p=pt(i,0);return cam.p(...p)}),C.gold2,3);
 for(const k of[-1,1])for(let i=0;i<4;i++){const x=cx+k*(4+i*2.3),y=-12.9,a=cam.p(x,y,0),b=cam.p(x,y,1.9);line([a,b],'#E2E8F0',2.5);const w=Math.sin(t*5+i)*2;poly([b,[b[0]+cam.s*.75,b[1]+cam.s*.12+w],[b[0]+cam.s*.75,b[1]+cam.s*.52+w],[b[0],b[1]+cam.s*.42]],'#DA251D')}
 if(hl>0){line(el(1.16+.05*Math.sin(t*6),0).map(p=>cam.p(p[0],p[1],.05)),alpha(C.gold2,.9*hl),6,null,true)}}
function plate(cam,x,y,n,acc,o={}){const w=o.w||12,cw=w/n,dp=1.9,h=o.h||1.1;flat(cam,rect(x-w/2-.3,y-dp-.9,w+.9,dp*2+2.2),.02,'rgba(3,7,18,.5)');prism(cam,rect(x-w/2-.15,y-dp-.75,w+.3,dp*2+1.5),0,.3,'#90A1C4');
 const it=[];for(let i=0;i<n;i++){it.push([x-w/2+i*cw,y-dp-.6,i,0]);it.push([x-w/2+i*cw,y+.6,i,1])}it.sort((a,b)=>cam.d(a[0]+cw/2,a[1]+dp/2)-cam.d(b[0]+cw/2,b[1]+dp/2));
 for(const[a,b,i,r]of it){const f=o.style?o.style(i,r,n):null;const hh=h+(f?.lift||0);prism(cam,rect(a+.05,b,cw-.1,dp),.3,.3+hh,f?.c||mix(acc,'#33466F',.72),{edge:1,top:f?.top})}}
function tag(s,p,q,c,o={}){const k=o.k??1;if(k<=0)return;line([p,[lerp(p[0],q[0],k),lerp(p[1],q[1],k)]],c,4);circ(p[0],p[1],9,c);pill(s,q[0],q[1],{size:o.size||32,bg:o.bg||C.ink,c:o.c||C.w,bd:c,k:clamp(k*1.2-.2),px:20,py:11})}
// ----- Cảnh 4 -----
function s4(t){const u=P(t,E.s4cut,.9,'io'),b=P(t,E.s4p1,.7,'io'),l=P(t,E.s4lake,.5);const th=-.36+Math.sin((t-st(4))*.32)*.14+u*.18;const xp=P(t,q(4,3)-.15,.8,'io');
 const cam=new Cam(0,0,lerp(lerp(24,38,xp),lerp(54,30,b),u),th,lerp(.72,.92,u));cam.focus(lerp(lerp(0,-1,xp),lerp(5.4,0,b),u),lerp(lerp(-7,-18,xp),lerp(.8,1.2,b),u),lerp(2,.5,u),lerp(CX+15,CX,u),lerp(lerp(790,800,xp),lerp(800,790,b),u));
 ctx.save();ctx.beginPath();ctx.rect(0,300,W,1300);ctx.clip();
 if(!(u>.98&&b<.02))expo(cam,t,xp*(1-u));siteGround(cam,t,{lake:l});
 const hh=lerp(10.5,1.1,u);
 if(u<.94){const a=1-P(u,.55,.39);G(()=>{tower(cam,-9.6,4.2,8,3.2,hh,P1,{seed:3});tower(cam,2.6,.4,8,3.2,hh*.98,P2,{seed:9})},{a})}
 if(u>.5){G(()=>{const on=Math.sin(t*7)*.5+.5;plate(cam,-10.6,5.6,10,P1,{w:11.5});plate(cam,1.6,.2,8,P2,{w:12,style:(i,r,n)=>r==0&&i==n-2?{c:C.gold,lift:.5+.35*on,top:C.gold2}:r==0&&i==n-1&&t>E.s4cell?{c:'#7DD3FC',top:'#BAE6FD'}:null});
   for(let i=0;i<4;i++)tree(cam,-3.6+i*.3,3.6+i*1.5,.9)},{a:P(u,.5,.4)})}
 ctx.restore();
 // nhãn
 if(u<.3){const a=1-u/.3;G(()=>{const n=cam.p(-1,-19.6,6.6),r=cam.p(13.5,-7.9),lo=1-P(t,q(4,3)-.1,.3);
   G(()=>{const k=P(t,q(4,1),.7);if(k>0){const A=cam.p(-3.6,9,.1),B=cam.p(-3.6,-11,.1);arrow(A,[lerp(A[0],B[0],k),lerp(A[1],B[1],k)],C.gold,14,48);pill('HƯỚNG ĐÔNG BẮC',A[0]+90,A[1]+34,{size:34,bg:C.gold,k:P(t,q(4,1,3),.3,'back')})}
    tag('ĐƯỜNG TRƯỜNG SA 68M',r,[690,r[1]+150],'#CBD5E1',{k:P(t,q(4,2),.4),size:34});
    const p1=cam.p(-9.6,4.2,11.6),p2=cam.p(2.6,.4,11.2);pill('PEAK 1',p1[0]-10,p1[1]-10,{size:34,bg:P1,c:C.w,k:P(t,st(4)+.4,.3,'back')});pill('PEAK 2',p2[0]+10,p2[1]-10,{size:34,bg:P2,c:C.ink,k:P(t,st(4)+.6,.3,'back')})},{a:lo});
   const e=P(t,q(4,3)+.15,.35,'back');if(e>0)G(()=>{shadow(()=>rr(-330,-66,660,132,22,C.gold),36,8,alpha(C.gold,.5));T('TRUNG TÂM TRIỂN LÃM',0,-22,{size:50,w:900,c:C.ink});T('QUỐC GIA',0,32,{size:46,w:900,c:'#4A3A08'})},{x:CX,y:Math.max(n[1]-110,440),s:e})},{a})}
 if(u>.9){const cw=1.5,c02=cam.p(1.6+6-cw*1.5,-1.6,2.6),lk=cam.p(12.2,1.5);const f=1-b;
  tag('TRỤC 02',c02,[Math.min(c02[0]-70,640),c02[1]-150],C.gold,{k:P(t,E.s4cut+.95,.35),size:42,bg:C.gold,c:C.ink});
  if(b<.05){const cg=cam.p(1.6+6-cw*.5,-1.6,1.6);tag('1 CĂN GÓC',cg,[Math.min(cg[0]+70,770),cg[1]-84],'#7DD3FC',{k:P(t,E.s4cell,.35),size:32})}
  pill('HỒ THIÊN NGA 32HA',Math.min(lk[0],b>.5?760:735),lk[1]+(b>.5?150:210),{size:b>.5?28:34,bg:'#0E7490',c:C.w,bd:'#67E8F9',k:P(t,E.s4lake,.35,'back')});
  if(t>q(4,8)&&b<.5){const w=cam.p(9.6,-1);for(let i=0;i<3;i++){const v=((t-q(4,8))*.8+i/3)%1;ctx.beginPath();ctx.ellipse(w[0]+30,w[1],20+v*130,(20+v*130)*.6,0,0,7);ctx.strokeStyle=`rgba(224,250,255,${(1-v)*.8*f})`;ctx.lineWidth=5;ctx.stroke()}}
  if(b>.3){const p1=cam.p(-10.6,5.6,1.6),p2=cam.p(0,0,1.6);pill('PEAK 1',p1[0]+10,p1[1]+62,{size:36,bg:P1,c:C.w,k:P(b,.3,.5)});pill('PEAK 2',p2[0]-10,p2[1]+50,{size:36,bg:P2,c:C.ink,k:P(b,.3,.5)});
   const k=P(t,E.s4p1+.5,.6);if(k>0){const A=cam.p(8.2,9.6,.2),B=cam.p(-4.2,9.6,.2);line([A,[lerp(A[0],B[0],k),lerp(A[1],B[1],k)]],C.red2,7,[18,14]);pill('PEAK 1 LÙI SÂU VÀO TRONG',CX+110,cam.p(2,9.6)[1]+84,{size:34,bg:C.red,c:C.w,k:P(t,E.s4p1+.7,.3,'back')})}}}
 const va=P(t,q(4,1)-.15,.45,'back'),vb=P(t,q(4,3)-.4,.35,'io');if(t<q(4,1)||vb>.3)note('Mô hình minh hoạ, không theo tỷ lệ',1300);
 if(va>0&&vb<1){ctx.fillStyle=`rgba(12,18,34,${.93*clamp(va)*(1-vb)})`;ctx.fillRect(0,300,W,1300);const s0=t-q(4,1)+.15;G(()=>{clip('v1',s0*1.3,-425,-190,850,380,VIEW,P1);pill('BAN CÔNG CĂN 06 • PEAK 1',-405,-148,{size:32,bg:P1,c:C.w,al:'left'})},{x:CX-(1-va)*900-vb*1100,y:560});G(()=>{clip('v2',s0*1.3,-425,-190,850,380,VIEW,P2);pill('BAN CÔNG CĂN 02 • PEAK 2',-405,-148,{size:32,bg:P2,c:C.ink,al:'left'});SRC_(408,166)},{x:CX+(1-va)*900+vb*1100,y:964});
  pill('CÙNG HƯỚNG ĐÔNG BẮC',620,1204,{size:36,bg:C.gold,k:P(t,q(4,1,3),.3,'back')*(1-vb)});pill('ĐƯỜNG TRƯỜNG SA 68M',620,1274,{size:32,bg:C.w,k:P(t,q(4,2,1),.3,'back')*(1-vb)})}
 MC(t,150,1352,.52,[[0,'idle','one'],[q(4,1),'up','upR'],[E.s4cut,'sneer','upR'],[E.s4lake,'shock','upR'],[q(4,9),'happy','open'],[E.s4p1,'doubt','shrug']])}
// ----- Cảnh 5 -----
function dots(x,y,w,h,n,c,k,cols){const rows=Math.ceil(n/cols),px=w/cols,py=h/rows,m=Math.floor(n*k);ctx.fillStyle=c;ctx.beginPath();for(let i=0;i<m;i++){const a=i%cols,b=Math.floor(i/cols);const X=x+a*px,Y=y+h-(b+1)*py;ctx.rect(X+px*.16,Y+py*.18,px*.68,py*.64)}ctx.fill()}
function man(x,y,s,c){circ(x,y-s*1.05,s*.42,c);rr(x-s*.5,y-s*.55,s,s*1.15,[s*.45,s*.45,s*.12,s*.12],c)}
function s5(t){const side=(x0,w,acc,nm,n,cols,t0,fl,flT,dc)=>{ctx.save();ctx.beginPath();ctx.rect(x0,300,w,1250);ctx.clip();ctx.fillStyle=alpha(acc,.13);ctx.fillRect(x0,300,w,1250);ctx.restore();};
 const e=P(t,st(5)+.05,.5);side(0,CX,P1);side(CX,W-CX,P2);line([[CX,350],[CX,350+1000*e]],C.gold,5);
 const T1=(cx,acc,nm,n,cols,t0,fl,flS,flT,dc,seed)=>{const x=cx-135,y=520,w=250,h=490;const k=P(t,t0-.1,1.5,'io');pill(nm,cx,398,{size:42,bg:acc,c:acc==P1?C.w:C.ink,k:P(t,st(5)+.2,.35,'back')});
  // thân 2.5D
  poly([[x+w,y],[x+w+34,y-30],[x+w+34,y+h-20],[x+w,y+h]],mix(acc,'#0B1120',.72));poly([[x,y],[x+34,y-30],[x+w+34,y-30],[x+w,y]],mix(acc,'#0B1120',.35));shadow(()=>rr(x,y,w,h,2,'#0D1527',mix(acc,'#0B1120',.3),3),30,18);rr(x-22,y+h,w+80,16,4,mix(acc,'#0B1120',.5));
  dots(x+8,y+8,w-16,h-16,n,alpha(dc,.2),P(t,st(5)+.3,1.8,'io'),cols);dots(x+8,y+8,w-16,h-16,n,dc,k,cols);
  if(k>0)G(()=>{shadow(()=>rr(-150,-52,300,104,18,'rgba(9,14,28,.93)',acc,4),20,8);T('~'+Math.round(n*k)+' CĂN',0,3,{size:58,w:900,c:acc==P1?C.red2:C.em2,max:276})},{x:cx,y:y+h*.42,s:P(t,t0-.05,.3,'back')});
  const a=P(t,flT,.35);if(a>0)G(()=>{T(fl+' CĂN/SÀN',0,0,{size:42,w:900});if(flS)T(flS,0,40,{size:26,w:700,c:C.mut})},{x:cx,y:1068,a});
  const m=parseInt(fl),r=m>18?11:8,sz=m>18?14:17,gp=m>18?33:44;for(let i=0;i<m;i++){const z=P(t,flT+i*.025,.25,'back');if(z>0){const R=Math.floor(i/r),N=Math.min(r,m-R*r);man(cx+(i%r-(N-1)/2)*gp,1156+R*50+Math.abs(Math.sin(t*(acc==P1?7:1.6)+i))*-(acc==P1?6:2),sz*z,acc==P1?C.red:C.em)}}};
 T1(268,P1,'PEAK 1',860,20,E.s5a,'21','',E.s5fl,'#F87171');T1(706,P2,'PEAK 2',580,14,E.s5b,'16','T3–12  •  14 căn/sàn T14+',E.s5b+.5,'#34D399');
 pill('CÓ STUDIO 34,4m²',268,1264,{size:33,bg:C.red,c:C.w,k:P(t,E.s5stu,.3,'back')});pill('0 STUDIO',706,1264,{size:35,bg:C.em,c:C.ink,k:P(t,E.s5b+.9,.3,'back')});
 stamp('ÍT HƠN ~280 CĂN',CX,930,t,E.s5dif,{size:62,c:C.gold,r:-.06,sub:t>E.s5third?'GIẢM GẦN 1/3 TỔNG SỐ HỘ':''})
 }
// ----- Cảnh 6 -----
function s6(t){const u=P(t,st(6)+.1,E.s6fl-st(6)+.1,'io'),v=P(t,E.s6x-.25,.6,'io');const cam=new Cam(lerp(CX,290,v),0,lerp(74,50,v),-.62+(t-st(6))*.022,.42);const fz=lerp(2.5,lerp(16.2,15.2,v),u);cam.cy=820+fz*cam.s*cam.cp;
 ctx.save();ctx.beginPath();ctx.rect(0,300,W,1300);ctx.clip();
 const F=1.05,w=6,d=4.2;for(let i=0;i<22;i++){const z=i*F,y=cam.p(0,0,z)[1];if(y<150||y>1650)continue;const fl=i+1,hi=fl>=14,g=hi?P(t,E.s6fl-.2+(fl-14)*.06,.3):0;const c=hi?mix('#3C5486',P2,g*.8):'#3C5486';prism(cam,rect(-w/2,-d/2,w,d),z+.1,z+F,c,{win:{cw:hi?1.5:.85,ch:.95,seed:i,lit:hi&&g>.5?'#FFF1C2':'#D9B96C'}});prism(cam,rect(-w/2-.14,-d/2-.14,w+.28,d+.28),z+F-.04,z+F+.08,hi&&g>.5?C.gold:'#8294BC');
  }
 for(let i=0;i<22;i++){const p=cam.p(-w/2-.14,-d/2-.14,i*F+F*.45);if(p[1]>380&&p[1]<1290){const hi=i+1>=14;T('T'+(i+1),p[0]-16,p[1],{size:hi?34:28,w:hi?900:700,c:hi?C.gold:C.mut,al:'right'})}}
 ctx.restore();
 const a=P(t,E.s6fl,.35,'back');if(a>0&&v<1)G(()=>{shadow(()=>rr(-250,-80,500,160,24,C.gold),30,12,'rgba(0,0,0,.6)');T('CHỈ 14 CĂN/SÀN',0,-14,{size:58,w:900,c:C.ink});T('TỪ TẦNG 14 TRỞ LÊN',0,42,{size:32,w:800,c:'#4A3A08'})},{x:CX,y:640,s:a,a:1-v});
 if(v>0)G(()=>{const X=676;pill('T14+ : 14 CĂN/SÀN',X,424,{size:38,bg:C.gold,k:1});
   card(X-214,478,428,262,t>E.s6x?C.red:C.line);const c=new Cam(X-70,606,40,-.6,.7);prism(c,rect(-1.5,-1.5,3,3),-.2,0,'#90A1C4');prism(c,rect(-1.5,-1.5,3,.15),0,1,'#D9E1F0');prism(c,rect(-1.5,-1.5,.15,3),0,1,'#D9E1F0');prism(c,rect(-1,-1.1,1.2,1.5),0,.35,'#94A3B8');T('STUDIO',X+92,590,{size:42,w:900,c:C.mut});T('34,4m²',X+92,636,{size:32,w:700,c:C.mut});cross(X,610,96,P(t,E.s6x,.35),C.red,20);
   const k=P(t,E.s6pn,.45,'back');if(k>0)G(()=>{card(-214,0,428,330,C.gold,'#20304F');const c=new Cam(0,112,30,-.62+Math.sin(t*.7)*.1,.72);prism(c,rect(-4.6,-2.6,9.2,5.2),-.25,0,'#90A1C4');for(const[x,y,w,d,z]of[[-4.5,-2.5,2.1,2.1,1],[-2.3,-2.5,2.1,2.1,1],[0,-2.5,2.1,2.1,1],[2.2,-2.5,2.2,2.1,1],[-4.5,0,5.4,2.4,0],[1.1,0,3.3,2.4,0]]){flat(c,rect(x,y,w,d),.01,z?mix(C.em,'#0F172A',.25):'#C9A77A','#ffffff66',2);if(z){prism(c,rect(x,y,w,.12),0,1,'#D9E1F0');prism(c,rect(x,y,.12,d),0,1,'#D9E1F0');prism(c,rect(x+.5,y+.4,1.1,1.2),0,.35,'#F1F5F9')}}prism(c,rect(-3.8,.8,1.8,.7),0,.45,'#5B77B5');T('4PN • '+count(t,E.s6pn,.9,34.4,182.7,1)+'m²',0,240,{size:46,w:900,c:C.gold2,max:400});T('THANG RIÊNG',0,290,{size:32,w:800})},{x:X,y:768,s:k});
   if(t>E.s6live){pill('TÒA CHO NGƯỜI Ở THỰC',X-20,1150,{size:32,bg:C.em,k:P(t,E.s6live,.3,'back')});pill('YÊN TĨNH',X-150,1226,{size:29,bg:C.w,k:P(t,q(6,5,4),.3,'back')});pill('CHỌN LỌC HƠN',X+72,1226,{size:29,bg:C.gold,k:P(t,q(6,6,2),.3,'back')})}
  },{x:(1-v)*700});
 MC(t,170,1342,.62,[[0,'up','upR'],[E.s6fl,'shock','upR'],[E.s6x,'sneer','sideR'],[E.s6pn,'shock','upR'],[E.s6live,'happy','one'],[q(6,6),'happy','open']],{nod:t>E.s6live?1.2:0})}
// ----- Cảnh 7 -----
function liftIcon(x,y,w,h,c,t,o={}){rr(x-w/2,y-h/2,w,h,8,mix(c,'#0B1120',.55),c,4);const g=(Math.sin(t*1.6+x)*.5+.5)*w*.12;rr(x-w/2+7,y-h/2+18,w/2-9-g,h-24,3,c);rr(x+2+g,y-h/2+18,w/2-9-g,h-24,3,c);poly([[x-6,y-h/2+13],[x,y-h/2+5],[x+6,y-h/2+13]],'#fff');if(o.s)T(o.s,x,y+8,{size:w*.42,w:900,c:C.ink})}
function s7(t){const z=P(t,E.s7zoom,.8,'io'),sep=P(t,E.s7two-.1,.7,'back');
 if(z<1)G(()=>{const pan=(y,acc,nm)=>{const k=P(t,E.s7nine-.35+(y>700?.12:0),.45,'back');G(()=>{card(-425,-155,850,310,acc);T(nm,-392,-108,{size:46,w:900,al:'left',c:acc==P1?C.red2:C.em2});T('9 THANG KHÁCH + 1 THANG HÀNG',392,-108,{size:30,w:800,al:'right',c:C.w});for(let i=0;i<10;i++){const a=P(t,E.s7nine+i*.05,.25,'back');if(a>0)G(()=>liftIcon(0,0,68,150,i<9?'#7FA3E8':'#64748B',t+i,{}),{x:-370+i*82+(i==9?8:0),y:24,s:a});}T('KHÁCH',-42,126,{size:22,w:700,c:C.mut});T('HÀNG',376,126,{size:22,w:700,c:C.mut})},{x:CX,y,s:k})};
   const br=P(t,st(7)+.2,.5,'back'),bo=P(t,E.s7nine-.45,.4,'io');if(bo<1)G(()=>{const a=Math.sin(t*2)*.02;G(()=>{card(-300,-210,600,440,C.gold,'#F5F1E4');rr(-300,-210,600,120,[26,26,0,0],'#17233F');T('ESSENCE PEAK',0,-150,{size:52,w:900,c:C.gold});const c=new Cam(-140,150,9,-.6,.45);tower(c,-5,0,8,4,17,C.gold,{seed:2});tower(c,9,0,8,4,16,C.gold,{seed:5});T('9 THANG',130,-20,{size:58,w:900,c:'#17233F'});T('KHÁCH',130,38,{size:44,w:900,c:'#17233F'});T('+ 1 HÀNG',130,96,{size:40,w:800,c:'#64748B'});if(t<E.s7br+.2){const g=P(t,q(7,1),.35);}},{r:a-.03})},{x:CX,y:690,s:br,a:1-bo});
   if(bo>.5){pan(560,P1,'PEAK 1');pan(910,P2,'PEAK 2');const e=P(t,E.s7same,.3,'back');if(e>0)G(()=>{circ(0,0,66,C.gold);T('=',0,-2,{size:96,w:900,c:C.ink})},{x:CX,y:735,s:e});}
  },{x:CX-CX*(1+z*1.6),y:735-735*(1+z*1.6),s:1+z*1.6,a:1-P(z,.45,.5)});
 if(z>.3)G(()=>{const s=lerp(.6,1,P(z,.3,.7)),cam=new Cam(CX-10,960,56*s,-.5+Math.sin((t-E.s7zoom)*.5)*.1,.62);
   const H0=4.6;flat(cam,rect(-6.4,-3.8,12.8,8.2),-.35,'rgba(0,0,0,.4)');prism(cam,rect(-6,-3.6,12,7.2),-.3,0,'#4A5F8F',{edge:1});
   const sh=[];for(let i=0;i<4;i++)sh.push([-3.2+i*1.6,-3,'c']);for(let i=0;i<3;i++)sh.push([-3.2+i*1.6,.9,'c']);sh.push([1.6,.9,'h']);sh.push([-5.2-sep*.9,-3-sep*.2,'v',0]);sh.push([3.4+sep*.7,.9+sep*1.2,'v',1]);
   flat(cam,rect(-3.4,-1.25,6.8,1.9),.02,'#2B3B60');flat(cam,rect(-5.7,-3.3,2,6.4),.015,'#33456E');
   sh.sort((a,b)=>cam.d(a[0],a[1])-cam.d(b[0],b[1]));for(const[x,y,k,j]of sh){const c=k=='v'?C.gold:k=='h'?'#64748B':'#7FA3E8',w=1.45,l=k=='v'?sep*.5:0;const r=rect(x,y,w,w);
    prism(cam,r,l,l+.15,c);const cz=.3+l+(Math.sin(t*1.1+x*2+y)*.5+.5)*(H0-2.0);
    // khung giếng + cabin
    ctx.save();if(k=='v'){ctx.shadowColor=C.gold;ctx.shadowBlur=30*sep}prism(cam,rect(x+.12,y+.12,w-.24,w-.24),cz,cz+1.5,k=='v'?'#F2CB57':c,{edge:1});ctx.restore();
    G(()=>prism(cam,r,l,l+H0,c,{edge:1}),{a:k=='v'?.34:.2});const R=r.map(p=>[cam.p(p[0],p[1],l),cam.p(p[0],p[1],l+H0)]);for(const e of R)line(e,mix(c,'#ffffff',.25),k=='v'?5:2.5);line(R.map(e=>e[1]),mix(c,'#ffffff',.35),k=='v'?5:2.5,null,true)}
   const A=cam.p(-5.2-sep*.9+.7,-3-sep*.2+.7,H0+sep*.5),B=cam.p(3.4+sep*.7+.7,.9+sep*1.2+.7,H0+sep*.5);const k=P(t,E.s7two+.2,.35);
   if(k>0){for(const p of[A,B])line([p,[CX+20,500]],C.gold,5);G(()=>{shadow(()=>rr(-330,-72,660,144,22,C.gold),40,0,alpha(C.gold,.6));T('2 THANG MÁY RIÊNG',0,-20,{size:56,w:900,c:C.ink});T('(PRIVATE LIFT)',0,36,{size:36,w:800,c:'#4A3A08'})},{x:CX+20,y:440,s:P(t,E.s7two+.1,.35,'back')})}
   else pill('LÕI THANG MÁY',CX,470,{size:44,bg:C.card2,c:C.w,bd:C.gold,k:P(z,.5,.5)});
   if(t>E.s7vip)pill('PHỤC VỤ RIÊNG 2 CĂN VIP/SÀN',CX+20,552,{size:34,bg:C.ink,c:C.gold2,bd:C.gold,k:P(t,E.s7vip,.3,'back')});
   const m=P(t,E.s7two+.5,.4);if(m>0){const g=cam.p(-1.6,3.4,0);pill('7 THANG CHUNG',Math.max(g[0]+40,470),1212,{size:36,bg:'#7FA3E8',c:C.ink,k:m});}
   note('Mô phỏng lõi thang, không theo tỷ lệ',1296)
  },{a:P(z,.35,.5)});
 MC(t,t<E.s7zoom?210:150,t<E.s7zoom?1330:1352,t<E.s7zoom?.66:.52,[[0,'sneer','one'],[q(7,1),'shock','open'],[E.s7br,'doubt','upR'],[E.s7same,'doubt','shrug'],[E.s7zoom,'sneer','stop'],[q(7,6),'idle','upR'],[E.s7two,'shock','upR'],[E.s7vip,'sneer','upR']])}
// ----- Cảnh 8 -----
const VIP={jac:'#2A2F3E',jac2:'#181B26',jac3:'#454C61',shirt:'#F3E3B0',pants:'#181B26',hair:'#0F0E14'},RES={jac:'#6B8E9E',jac2:'#4A6B7A',jac3:'#8FB3C2',hair:'#4A2C1D',hair2:'#6B4430',shirt:'#fff',pants:'#334155'},RES2={jac:'#B4654A',jac2:'#8E4B36',jac3:'#D08A70',hair:'#231F20',pants:'#3F3F46'},RES3={jac:'#7C6BB0',jac2:'#5B4C8C',jac3:'#9F8FD0',hair:'#1D1A22',pants:'#27364F'};
function door(x,y,w,h,c,open){rr(x-w/2-12,y-h-12,w+24,h+12,6,mix(c,'#0B1120',.45),c,4);rr(x-w/2,y-h,w,h,2,'#0B1120');ctx.save();ctx.beginPath();ctx.rect(x-w/2,y-h,w,h);ctx.clip();if(open>0){const g=ctx.createLinearGradient(0,y-h,0,y);g.addColorStop(0,'#FFF4CF');g.addColorStop(1,'#C79E4A');ctx.fillStyle=g;ctx.fillRect(x-w/2,y-h,w,h)}rr(x-w/2-open*w*.46,y-h,w/2-1,h,0,c);rr(x+1+open*w*.46,y-h,w/2,h,0,mix(c,'#0B1120',.12));ctx.restore()}
function lock(x,y,s,c){line([[x-s*.42,y],[x-s*.42,y-s*.45]],c,s*.2);line([[x+s*.42,y],[x+s*.42,y-s*.45]],c,s*.2);ctx.beginPath();ctx.arc(x,y-s*.45,s*.42,Math.PI,0);ctx.strokeStyle=c;ctx.lineWidth=s*.2;ctx.stroke();rr(x-s*.72,y-s*.12,s*1.44,s*1.15,s*.2,c);circ(x,y+s*.36,s*.17,'#fff');rr(x-s*.06,y+s*.36,s*.12,s*.36,2,'#fff')}
function s8(t){const y0=360,y1=1310;ctx.fillStyle='rgba(212,175,55,.10)';ctx.fillRect(0,y0,CX,y1-y0);ctx.fillStyle='rgba(91,141,239,.10)';ctx.fillRect(CX,y0,W-CX,y1-y0);line([[CX,y0],[CX,y1]],C.gold,5);
 pill('LUỒNG VIP',262,406,{size:38,bg:C.gold,k:P(t,st(8)+.2,.3,'back')});pill('CƯ DÂN THƯỜNG',700,406,{size:38,bg:'#7FA3E8',c:C.ink,k:P(t,st(8)+.3,.3,'back')});
 // trái: giếng thang + nhà
 const gy=1244,ty=726,x=330;rr(40,gy,CX-58,26,4,'#8294BC');rr(40,ty,CX-58,20,4,'#8294BC');rr(x-78,ty-248,156,gy-ty+248,8,'rgba(212,175,55,.12)',C.gold,4);
 T('SẢNH RIÊNG TẦNG 1',150,gy+48-2,{size:25,w:800,c:C.gold2,max:230});T('CĂN HỘ VIP',150,476,{size:30,w:900,c:C.gold2});rr(62,512,166,214,8,'#E9D9AE',C.gold,4);rr(84,546,122,180,5,'#6B4423');circ(188,640,7,C.gold);rr(100,566,90,60,4,'#855832');
 const op=P(t,E.s8card+.35,.3)-P(t,E.s8up+.35,.25),ride=P(t,E.s8up+.6,1.4,'io'),op2=P(t,E.s8up+2.05,.3),out=P(t,E.s8up+2.3,.6,'io');const cy=lerp(gy,ty,ride);
 line([[x,ty-245],[x,cy-205]],'#CBD5E1',4);
 const inn=P(t,E.s8up,.35,'io'),ent=P(t,st(8)+.3,Math.max(E.s8card-st(8)-.6,.5),'out'),px=lerp(lerp(-90,150,ent),x,inn);door(x,cy,122,196,C.gold,Math.max(op,op2));
 const wk=(ent<1&&ent>0)||(inn>0&&inn<1)||(out>0&&out<1)?t*11:0;const vp=()=>person(ride>=1?lerp(x,186,out):px,cy-162,.215,{pal:VIP,glasses:1,f:FX.happy,h:t>E.s8card-.25&&t<E.s8up?HD.sideR:HD.rest,t,walk:wk});
 if(ride>0&&ride<1){G(vp,{a:.45});door(x,cy,122,196,'rgba(212,175,55,.55)'&&C.gold,0)}else vp();
 rr(228,gy-134,24,40,5,'#0B1120',C.gold,3);if(t>E.s8card&&t<E.s8up+.5){circ(240,gy-114,7,C.em);for(let i=0;i<2;i++){const v=((t-E.s8card)*2+i/2)%1;circ(240,gy-114,10+v*46,null,`rgba(16,185,129,${1-v})`,5)}pill('QUẸT THẺ',150,980,{size:32,bg:C.em,k:P(t,E.s8card,.25,'back')})}
 if(ride>0&&ride<1)for(let i=0;i<3;i++){const v=(t*1.6+i/3)%1;poly([[x-20,cy+70+i*30-v*30],[x,cy+48+i*30-v*30],[x+20,cy+70+i*30-v*30]].map(p=>[p[0]+110,p[1]-120]),alpha(C.gold,.9-i*.25))}
 {const k=P(t,q(8,3,2)+.5,.3,'back');pill('LÊN THẲNG',148,846,{size:32,bg:C.w,k,px:18});pill('CỬA NHÀ',148,912,{size:32,bg:C.w,k,px:18})};
 // phải
 rr(CX+18,gy,W-CX-18,26,4,'#8294BC');const cr=P(t,E.s8crowd,.5,'io'),lk=P(t,q(8,6)-.1,.4,'io');
 // thang chung với đám đông
 G(()=>{T('THANG CHUNG',700,500,{size:34,w:900,c:'#BFD2F7'});door(620,760,120,200,'#7FA3E8',0);door(780,760,120,200,'#7FA3E8',(Math.sin(t*1.2)*.5+.5)*.8);rr(CX+18,760,W-CX-18,18,4,'#8294BC');const N=[RES,RES2,RES3,RES,RES3];for(let i=0;i<5;i++)person(550+i*78,620+(i%2)*18,.19,{pal:N[i],hair:i%2?'long':'short',f:i%2?FX.frown:FX.doubt,h:i==2?HD.chin:HD.rest,t:t+i*2})},{a:cr});
 G(()=>{T('THANG RIÊNG',790,900,{size:32,w:900,c:C.gold2});door(800,gy,130,212,C.gold,0);rr(706,gy-136,26,44,5,'#0B1120',t>E.s8lock&&Math.sin(t*22)>0?C.red:C.gold,4);const tap=t>E.s8lock?Math.abs(Math.sin((t-E.s8lock)*8))*12*(t<E.s8no?1:0):0;person(610,gy-172,.228,{pal:RES,hair:'long',f:t>E.s8lock?FX.shock:FX.idle,h:t>q(8,6,3)?[[-150,300,'fist',1.6],[265+tap,150,'point',.1]]:HD.rest,t,walk:lk<1?t*10:0});
  const k=P(t,E.s8lock,.3,'back');if(k>0){const s=t<E.s8no+.6?Math.sin(t*40)*4*Math.exp(-(t-E.s8lock)*1.2):0;G(()=>{glow(()=>circ(0,0,74,'#fff'),C.red,40);lock(0,-4,50,C.red)},{x:800+s,y:gy-108,s:k})}},{a:lk,x:(1-lk)*200});
 stamp('TUYỆT ĐỐI KHÔNG!',CX,846,t,E.s8no,{size:78,r:-.09});
 if(t<E.s8crowd+.2)G(()=>MC(t,720,1010,.74,[[0,'sneer','one'],[q(8,1),'idle','open'],[E.s8card,'upL','upL']],{legs:0}),{a:1-P(t,E.s8crowd-.25,.3)})}
// ----- Cảnh 9 -----
function s9(t){const M=E.s9a-.35,m=P(t,M,.5,'io');
 if(m<1)G(()=>{card(CX-420,410,840,560,C.line);T('MỖI TÒA',CX,470,{size:44,w:900,c:C.mut});const cut=P(t,E.s9sub,.4,'io');for(let i=0;i<9;i++){const v=i>6,k=P(t,st(9)+.15+i*.04,.3,'back');const g=v?P(t,E.s9sub+.7,.5,'in'):0;G(()=>{liftIcon(0,0,76,176,v?C.gold:'#7FA3E8',t+i);if(v&&cut>0)cross(0,0,46,cut,C.red,13)},{x:CX-352+i*88,y:612+g*300,s:k,a:1-g*.0-(g>.6?(g-.6)*2.5:0)})}
  T('7 THANG CHUNG',CX-88,742,{size:32,w:800,c:'#BFD2F7'});T('2 RIÊNG',CX+308,742,{size:32,w:800,c:C.gold,max:170});
  const k=P(t,q(9,1),.35,'back');G(()=>{const p=E.s9seven;T('9',-300,0,{size:120,w:900});T('–',-190,0,{size:90,w:900,c:C.mut});T('2',-90,0,{size:120,w:900,c:C.gold});T('=',20,0,{size:90,w:900,c:C.mut});G(()=>{rr(-85,-80,170,160,24,'#7FA3E8');T('7',0,4,{size:140,w:900,c:C.ink})},{x:170,s:P(t,p,.35,'back')})},{x:CX+30,y:868,s:k})},{x:-m*1100});
 if(m>0)G(()=>{const cam=new Cam(CX+25,1095,60,-.5+Math.sin((t-M)*.4)*.05,.42);prism(cam,rect(-6,-2.6,12,5.2),-.3,0,'#2B3B60',{edge:1});for(let i=1;i<=5;i++){const a=cam.p(-6,-2.6,i*1.9),b=cam.p(6,-2.6,i*1.9);line([a,b],'rgba(160,180,220,.16)',2)}
   const sc=8.4/111,bar=(x,v,acc,t0,t1,n,nm)=>{const k=P(t,t0,Math.max(t1-t0+.25,.6),'io'),h=v*sc*k;prism(cam,rect(x-1.35,-1.35,2.7,2.7),0,Math.max(h,.05),acc,{edge:1,win:null});for(let i=1;i<h/.75;i++){const a=cam.p(x-1.35,1.35,i*.75),b=cam.p(x+1.35,1.35,i*.75);line([a,b],'rgba(0,0,0,.16)',3)}
     const tp=cam.p(x,0,h);if(k>.12){G(()=>{T("~"+Math.round(v*k),0,-8,{size:104,w:900,c:acc==P1?C.red2:C.em2,st:C.ink,sw:14});T('CĂN/THANG',0,56,{size:32,w:900,st:C.ink,sw:8})},{x:tp[0],y:tp[1]-112})}
     const b=cam.p(x,1.35,0);G(()=>{T(nm,0,0,{size:42,w:900,c:C.w});T(n,0,44,{size:29,w:700,c:'#D3DCEC'})},{x:b[0],y:b[1]+68,a:P(t,t0,.3)});return cam.p(x+(x<0?1.35:-1.35),0,h)};
   const a=bar(-2.9,111,P1,E.s9a,E.s9a2,'~780 căn ÷ 7 thang','PEAK 1'),b=bar(2.9,71,P2,E.s9b,E.s9b2,'~500 căn ÷ 7 thang','PEAK 2');
   const g=P(t,E.s9gap-.1,.5);if(g>0){const X=cam.p(2.9,0,0)[0],Y=cam.p(2.9,0,111*sc)[1],Y2=cam.p(2.9,0,71*sc)[1]-190;line([[a[0],Y+6],[lerp(a[0],X+80,g),Y+6]],C.gold,5,[16,12]);if(g>.8){arrow([X,Y2],[X,Y+14],C.gold,7,24);}pill('+40 CĂN/THANG',X+62,Y-44,{size:33,bg:C.gold,k:P(t,E.s9gap+.1,.3,'back')})}
   stamp('ĐÔNG GẤP 1,56 LẦN',CX+20,850,t,E.s9st,{size:74,r:-.09})},{x:(1-m)*1100});
 if(t<M+.3)MC(t,220,1300,.8,[[0,'sneer','one'],[E.s9sub,'idle','upR'],[E.s9seven,'happy','upR']],{y:0})
 else G(()=>MC(t,120,1362,.46,[[0,'shock','upR'],[E.s9b,'idle','sideR'],[E.s9gap,'frown','upR'],[E.s9st,'shock','open']]),{a:P(t,M+.3,.3)})}
// ----- Cảnh 10 -----
function s10(t){const e=P(t,st(10)+.05,.5);ctx.fillStyle=alpha(P1,.13);ctx.fillRect(0,300,CX,1250);ctx.fillStyle=alpha(P2,.13);ctx.fillRect(CX,300,W-CX,1250);line([[CX,350],[CX,350+960*e]],C.gold,5);
 const col=(x,acc,nm,pr,kind,t0,rows)=>{const on=t>t0-.05;G(()=>{pill(nm,0,402,{size:42,bg:acc,c:acc==P1?C.w:C.ink,k:P(t,st(10)+.2,.3,'back')});const c=new Cam(0,604,43,-.62+(t-st(10))*.05*(kind==2?1:-1),.7);
   if(kind==1){const s=P(t,q(10,4,4),.4);if(s>0&&t<t0+.95)flat(c,[[2.6,-3.2],[4.6,-3.2],[4.4,3],[2.6,3]],-.3,`rgba(34,195,201,${.8*s})`,'#A5F3FC',3)}const vw=P(t,t0+.9,.45,'io');if(vw<1)G(()=>flatModel(c,kind,acc,P(t,st(10)+.3,.8)),{a:1-vw});if(vw>0)G(()=>{clip(kind==2?'v1':'v2',(t-t0-.9)*(kind==2?.8:1.1),-190,-120,380,240,VIEW,acc,18);T('View ban công T10',-176,98,{size:24,w:800,al:'left',st:'rgba(10,16,30,.8)',sw:6})},{y:584,s:.8+.2*vw,a:vw});
   const k=P(t,t0,.35,'back');T(pr+' TỶ',0,772,{size:lerp(70,84,clamp(k)),w:900,c:acc==P1?C.red2:C.em2});
   rows.forEach(([s,t1],i)=>{const a=P(t,t1,.35);G(()=>{if(s[0]!='.'){circ(-168,0,21,acc);check(-168,0,10,'#fff')}T(s.replace('.',''),-134,s[0]=='.'?-16:1,{size:33,w:800,al:'left',max:300})},{y:858+i*62,x:(1-a)*40,a})})},{x,a:t<E.s10a?.8+.2:on?1:.45})};
 col(272,P1,'PEAK 1','~5,9',2,E.s10a,[['ĐỦ 2 PHÒNG NGỦ',q(10,3)],['THỰC DỤNG CHO',q(10,3,3)],['.GIA ĐÌNH',q(10,3,3)+.1]]);
 col(706,'#10B981','PEAK 2','~6,1',1,E.s10b,[['1PN SÁT HỒ',q(10,4,5)],['THANG NHÀN',q(10,5)],['0 STUDIO',q(10,6)]]);
 stamp('KHÔNG NGÁO GIÁ!',CX,620,t<E.s10a-.1?t:-1,E.s10no,{size:66,c:C.gold,r:-.07});
 const k=P(t,E.s10l,.4,'back');if(k>0)G(()=>{shadow(()=>rr(-262,-74,524,148,20,'#2A2110',C.gold,4),26,10);poly([[-222,28],[-190,-32],[-158,28]],C.gold);T('!',-190,8,{size:42,w:900,c:C.ink});T('Gói 20% hạn chế chuyển nhượng',-134,-22,{size:28,w:800,al:'left',max:376});T('tới khi bàn giao',-134,24,{size:32,w:900,c:C.gold2,al:'left'})},{x:622,y:1176,s:k});
 MC(t,180,1325,.68,[[0,'sneer','open'],[E.s10no,'sneer','stop'],[E.s10a,'upL','upL'],[E.s10b,'up','upR'],[q(10,5),'happy','upR'],[E.s10l,'frown','one']],{nod:t>E.s10a&&t<E.s10l?1:0})}
// ----- Cảnh 11 -----
function s11(t){const cam=new Cam(0,0,25,-.5+(t-st(11))*.13,.6);cam.focus(0,0,5,CX,690);G(()=>{expo(cam,t);siteGround(cam,t,{lake:.6});const A=[[-9.6,4.2,P1,3],[2.6,.4,P2,9]].sort((a,b)=>cam.d(a[0],a[1])-cam.d(b[0],b[1]));for(const[x,y,c,s]of A)tower(cam,x,y,8,3.2,15,c,{seed:s})},{a:.95});
 const g=ctx.createLinearGradient(0,820,0,1180);g.addColorStop(0,'rgba(10,16,30,0)');g.addColorStop(1,'rgba(10,16,30,.95)');ctx.fillStyle=g;ctx.fillRect(0,820,W,1100);
 const p1=cam.p(-9.6,4.2,17),p2=cam.p(2.6,.4,17);pill('PEAK 1',clamp(p1[0],140,800),p1[1]-14,{size:34,bg:P1,c:C.w,k:P(t,st(11)+.3,.3,'back')});pill('PEAK 2',clamp(p2[0],200,830),p2[1]-14,{size:34,bg:P2,k:P(t,st(11)+.4,.3,'back')});
 const vc=P(t,E.s11sb-.1,.5,'back');if(vc>0)ctx.fillStyle=`rgba(12,18,34,${.85*clamp(vc)})`,ctx.fillRect(0,300,W,1300);if(vc>0)G(()=>{const f=t>q(11,4)?'tb':'v2';if(f=='tb')clip('tb',9,-420,-230,840,460,[5,108,565,300],C.gold);else clip('v2',(t-E.s11sb)*2.2,-420,-230,840,460,[0,40,808,440],C.gold)},{x:CX,y:622,s:vc,a:clamp(vc*2)});
 MC(t,205,1110,.88,[[0,'happy','one'],[E.s11q,'doubt','shrug'],[q(11,2),'happy','down'],[E.s11sb,'up','upR'],[E.s11cta-.5,'happy','down']]);
 const k=P(t,E.s11q-.35,.4,'back');G(()=>{card(-270,-116,540,232,C.gold,'#17233F');T('CHỌN',0,-74,{size:38,w:800,c:C.mut});ctx.font=font(54,900);richLine([{s:'2PN PEAK 1',hl:true}],0,-20,56,900,C.w,C.red2);T('HAY',-190,32+16,{size:32,w:800,c:C.mut});T('1PN PEAK 2?',34,48,{size:56,w:900,c:C.em2,max:370})},{x:640,y:1000,s:k});
 const c=P(t,q(11,3)-.1,.4,'back');if(c>0){const pu=t>E.s11cta?1+.035*Math.sin((t-E.s11cta)*7):1;G(()=>{glow(()=>rr(-420,-64,840,128,30,C.gold),alpha(C.gold,.75),t>E.s11cta?60:20);T('trungdaoproperty.com',-36,2,{size:62,w:900,c:C.ink,max:670});circ(368,0,32,C.ink);poly([[358,-15],[358,15],[384,0]],C.gold)},{x:CX,y:1232,s:c*pu});
  const cl=P(t,E.s11cta-.2,.5,'io');if(cl>0)G(()=>{poly([[0,0],[0,54],[14,42],[24,66],[36,60],[26,38],[44,36]],'#fff',C.ink,4)},{x:lerp(980,700,cl),y:lerp(1500,1250,cl),s:1.25-(t>E.s11cta+.3&&t<E.s11cta+.45?.25:0)})}}
// ===== Khung hình tổng =====
const SCN=[s1,s2,s3,s4,s5,s6,s7,s8,s9,s10,s11],LAY={4:'LỚP 1',5:'LỚP 2',7:'LỚP 3',9:'LỚP 4'};
function frame(c,t){ctx=c;t=clamp(t,0,DUR-.001);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;let s=1;for(const x of SC)if(t>=x.start)s=x.id;
 const a=st(s),b=en(s);let zin=s>1?1.07-.07*P(t,a,.5,'out'):1;const D=.24;
 bg(t);ctx.save();ctx.translate(CX,830);ctx.scale(zin,zin);ctx.translate(-CX,-830);SCN[s-1](t);ctx.restore();
 // dải tối dưới (vùng UI TikTok)
 const g=ctx.createLinearGradient(0,1440,0,H);g.addColorStop(0,'rgba(10,16,30,0)');g.addColorStop(.35,'rgba(10,16,30,.75)');g.addColorStop(1,'rgba(10,16,30,.98)');ctx.fillStyle=g;ctx.fillRect(0,1440,W,480);
 const tg=ctx.createLinearGradient(0,0,0,360);tg.addColorStop(0,'rgba(10,16,30,.95)');tg.addColorStop(.8,'rgba(10,16,30,.8)');tg.addColorStop(1,'rgba(10,16,30,0)');ctx.fillStyle=tg;ctx.fillRect(0,0,W,360);
 title(s,t);subs(t);
 // chuyển cảnh: dải chéo quét qua
 for(const x of SC.slice(1)){const d=(t-x.start)/D;if(d>-1&&d<1){const L=LAY[x.id],o=d*1.0;const band=(off,w,col)=>{const p=lerp(-W*1.0,W*2.0,(o+1)/2)+off;poly([[p-w/2+220,0],[p+w/2+220,0],[p+w/2-220,H],[p-w/2-220,H]],col)};const w=W*1.62;
   band(-90,w+260,C.gold);band(0,w+60,L?'#17233F':'#0B1120');if(L){const k=1-Math.abs(d);G(()=>{T(L,0,0,{size:210,w:900,c:C.gold})},{x:CX+d*420,y:860,a:clamp(k*2.2)})}}}
 if(t>DUR-.35){ctx.fillStyle=`rgba(10,16,30,${(t-DUR+.35)/.35})`;ctx.fillRect(0,0,W,H)}}
async function loadFonts(){const R={latin:'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD','latin-ext':'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+2C60-2C7F',vietnamese:'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB'};
 await Promise.all([500,700,800,900].flatMap(w=>Object.entries(R).map(async([k,u])=>{const f=new FontFace('BVP',`url(fonts/be-vietnam-pro-${k}-${w}-normal.woff2)`,{weight:w,unicodeRange:u});document.fonts.add(await f.load())})))}
