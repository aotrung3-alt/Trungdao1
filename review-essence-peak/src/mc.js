// ===== Nhân vật 2D (rig tham số: nét mặt, khẩu hình, tay IK) =====
// bL/bR: nâng mày; aL/aR: xoay mày (+ = đầu trong hạ); eye: độ mở; pu: đồng tử; cur: cong miệng; sk: nhếch; mw: rộng miệng; lx,ly: hướng nhìn; tilt
const FX={
 idle:{bL:0,bR:0,aL:0,aR:0,eye:1,pu:1,cur:.35,sk:.1,mw:1,lx:0,ly:0,tilt:0},
 shock:{bL:20,bR:20,aL:-.12,aR:-.12,eye:1.42,pu:.72,cur:.05,sk:.1,mw:1,lx:0,ly:0,tilt:.02},
 sneer:{bL:-5,bR:17,aL:.2,aR:-.15,eye:.74,pu:1,cur:.55,sk:1,mw:1.05,lx:.5,ly:0,tilt:-.07},
 frown:{bL:-7,bR:-7,aL:.34,aR:.34,eye:.8,pu:.95,cur:-.45,sk:0,mw:.85,lx:0,ly:.1,tilt:.03},
 doubt:{bL:15,bR:-6,aL:-.1,aR:.25,eye:.85,pu:1,cur:-.15,sk:.7,mw:.8,lx:.5,ly:-.4,tilt:.08},
 happy:{bL:8,bR:8,aL:-.08,aR:-.08,eye:.95,pu:1.05,cur:1,sk:0,mw:1.15,lx:0,ly:0,tilt:-.02},
 up:{bL:9,bR:9,aL:-.05,aR:-.05,eye:1.08,pu:1,cur:.4,sk:.2,mw:1,lx:.5,ly:-.8,tilt:-.05},
 upL:{bL:9,bR:9,aL:-.05,aR:-.05,eye:1.08,pu:1,cur:.3,sk:.2,mw:1,lx:-.5,ly:-.8,tilt:.05}};
// tay: [x,y] bàn tay so với tâm vai, pose, góc
const HD={rest:[[-172,345,'fist',1.6],[172,345,'fist',1.55]],upR:[[-172,342,'fist',1.6],[235,-120,'point',-1.1]],upL:[[-235,-120,'point',-2.05],[172,342,'fist',1.55]],
 open:[[-240,110,'open',-2.3],[240,110,'open',-.85]],shrug:[[-255,40,'open',-2.5],[255,40,'open',-.6]],chin:[[-120,250,'fist',.2],[48,-42,'fist',-1.9]],sideR:[[-172,342,'fist',1.6],[285,40,'point',-.12]],
 down:[[-172,342,'fist',1.6],[190,235,'point',1.5]],one:[[-172,342,'fist',1.6],[205,-70,'point',-1.57]],stop:[[-172,342,'fist',1.6],[215,-60,'open',-1.5]],both:[[-190,235,'point',1.6],[190,235,'point',1.55]]};
const MCPAL={skin:'#F0BE94',skin2:'#D99C70',hair:'#1D1A22',hair2:'#3A3442',jac:'#3E63B8',jac2:'#2B4786',jac3:'#5B82DA',shirt:'#F8FAFC',pants:'#222C46',acc:'#D4AF37'};
function face(track,t){let i=0;while(i<track.length-1&&track[i+1][0]<=t)i++;const cur=track[i],pr=track[Math.max(i-1,0)],k=i?P(t,cur[0],.22,'io'):1;const a=FX[pr[1]],b=FX[cur[1]],f={};for(const q in b)f[q]=lerp(a[q],b[q],k);const ha=HD[pr[2]||'rest'],hb=HD[cur[2]||'rest'];
 const kk=i?P(t,cur[0],.34,'back'):1;const h=hb.map((v,j)=>[lerp(ha[j][0],v[0],kk),lerp(ha[j][1],v[1],kk),k>.4?v[2]:ha[j][2],lerp(ha[j][3],v[3],clamp(kk))]);return{f,h}}
function hand(x,y,pose,an,p,sd){G(()=>{ctx.fillStyle=p.skin;
 if(pose=='point'){rr(8,-25,86,21,10,p.skin);rr(-26,-27,56,54,22,p.skin);for(let i=0;i<3;i++)line([[20,-1+i*11],[29,-1+i*11]],p.skin2,3);G(()=>rr(-6,-9,40,17,9,mix(p.skin,p.skin2,.35)),{y:sd>0?-22:-22,r:.35})}
 else if(pose=='open'){for(let i=0;i<4;i++)G(()=>rr(14,-8.5,56-(i==0||i==3?10:0),17,8.5,p.skin),{y:-20+i*13.5,r:-.24+i*.16});G(()=>rr(0,-9,50,18,9,p.skin),{x:-8,y:(sd>0?-1:1)*20,r:(sd>0?-1:1)*1.0});rr(-26,-28,54,56,24,p.skin);line([[4,-12],[14,8]],p.skin2,3)}
 else{rr(-26,-27,58,54,22,p.skin);for(let i=0;i<3;i++)line([[20,-12+i*12],[31,-12+i*12]],p.skin2,3)}},{x,y,r:an})}
function arm(sx,sy,h,p,sd){const U=165,F=158;let dx=h[0]-sx,dy=h[1]-sy,D=Math.min(Math.hypot(dx,dy),U+F-3);const a0=Math.atan2(dy,dx),c=Math.acos(clamp((U*U+D*D-F*F)/(2*U*D),-1,1));
 const e1=[sx+U*Math.cos(a0+c),sy+U*Math.sin(a0+c)],e2=[sx+U*Math.cos(a0-c),sy+U*Math.sin(a0-c)];const e=(sd>0?(e1[0]+e1[1]*.45>e2[0]+e2[1]*.45):(-e1[0]+e1[1]*.45>-e2[0]+e2[1]*.45))?e1:e2;
 const hx=sx+D*Math.cos(a0),hy=sy+D*Math.sin(a0),fa=Math.atan2(hy-e[1],hx-e[0]);const w=[hx-Math.cos(fa)*32,hy-Math.sin(fa)*32];
 line([[sx+2,sy+9],e],p.jac2,68);line([e,w],p.jac2,60);line([[sx-2,sy-2],[e[0]-3,e[1]-4]],p.jac,64);line([[e[0]-3,e[1]-4],[w[0]-2,w[1]-3]],p.jac,53);
 const q=[hx-Math.cos(fa)*22,hy-Math.sin(fa)*22];ctx.lineCap='butt';ctx.strokeStyle=p.shirt;ctx.lineWidth=50;ctx.beginPath();ctx.moveTo(w[0]+Math.cos(fa)*18,w[1]+Math.sin(fa)*18);ctx.lineTo(q[0]+Math.cos(fa)*14,q[1]+Math.sin(fa)*14);ctx.stroke();
 hand(hx,hy,h[2],h[3],p,sd)}
function person(x,y,s,{f=FX.idle,h=HD.rest,open=0,t=0,pal=MCPAL,hair='quiff',glasses=0,legs=1,a=1,walk=0,flip=1}={}){const p={...MCPAL,...pal};
 const br=Math.sin(t*2.1)*3,blink=(()=>{const q=(t+.7)%3.3;return q<.14?Math.abs(q-.07)/.07:1})();
 G(()=>{
  if(legs){const sw=Math.sin(walk)*46;for(const d of[-1,1]){const k=d*sw;line([[d*48,380],[d*50+k*.6,560],[d*52+k,720]],mix(p.pants,'#000000',d<0?.25:.05),80);rr(d*52+k-(d<0?72:36),718,108,48,22,'#E9EDF5')}}
  // thân
  const body=()=>{ctx.beginPath();ctx.moveTo(-58,-14+br);ctx.bezierCurveTo(-120,0+br,-158,6+br,-166,64);ctx.bezierCurveTo(-164,180,-130,250,-132,410);ctx.lineTo(132,410);ctx.bezierCurveTo(130,250,164,180,166,64);ctx.bezierCurveTo(158,6+br,120,0+br,58,-14+br);ctx.closePath()};
  body();ctx.fillStyle=p.jac;ctx.fill();ctx.save();body();ctx.clip();
  poly([[-58,-20],[58,-20],[30,250],[0,300],[-30,250]],p.shirt);poly([[0,20],[8,300],[-60,300],[-34,20]],'#DDE5F2');line([[0,60],[0,290]],'#B9C5DA',3);for(let i=0;i<3;i++)circ(0,110+i*56,5,'#94A3B8');
  poly([[-200,0],[-90,20],[-104,420],[-200,420]],p.jac2);poly([[128,60],[200,40],[200,420],[108,420]],alpha('#000000',.14));
  poly([[-62,-22],[-108,58],[-78,96],[-94,112],[-8,300],[-22,200],[-34,60]],p.jac3);poly([[62,-22],[108,58],[78,96],[94,112],[8,300],[22,200],[34,60]],p.jac3);line([[-8,300],[-14,420]],p.jac2,5);circ(14,338,8,p.acc);
  poly([[84,150],[128,142],[130,154],[86,162]],p.jac2);poly([[90,150],[97,122],[109,136],[122,126],[121,146]],p.acc);ctx.restore();
  // cổ
  ctx.beginPath();ctx.moveTo(-38,-70);ctx.lineTo(-40,-6+br);ctx.quadraticCurveTo(0,46+br,40,-6+br);ctx.lineTo(38,-70);ctx.fillStyle=p.skin2;ctx.fill();
  poly([[-44,-22+br],[-66,2+br],[-34,56+br],[-2,26+br]],'#FFFFFF');poly([[44,-22+br],[66,2+br],[34,56+br],[2,26+br]],'#EEF2F9');
  // đầu
  G(()=>{
   if(hair=='long'){ctx.beginPath();ctx.moveTo(-96,-120);ctx.bezierCurveTo(-130,60,-110,90,-80,100);ctx.lineTo(80,100);ctx.bezierCurveTo(110,90,130,60,96,-120);ctx.fillStyle=mix(p.hair,'#000000',.2);ctx.fill()}
   for(const d of[-1,1]){ctx.beginPath();ctx.ellipse(d*93,-52,17,27,d*.12,0,7);ctx.fillStyle=d<0?p.skin2:p.skin;ctx.fill()}
   const hd=()=>{ctx.beginPath();ctx.moveTo(-90,-110);ctx.bezierCurveTo(-94,-30,-84,14,-52,42);ctx.quadraticCurveTo(0,76,52,42);ctx.bezierCurveTo(84,14,94,-30,90,-110);ctx.bezierCurveTo(84,-186,-84,-186,-90,-110);ctx.closePath()};
   hd();ctx.fillStyle=p.skin;ctx.fill();ctx.save();hd();ctx.clip();ctx.beginPath();ctx.moveTo(-100,-140);ctx.lineTo(-62,-120);ctx.bezierCurveTo(-72,-20,-58,30,-10,62);ctx.lineTo(-100,90);ctx.fillStyle=alpha(p.skin2,.75);ctx.fill();
   for(const d of[-1,1]){ctx.beginPath();ctx.ellipse(d*56,2,20,12,0,0,7);ctx.fillStyle='rgba(239,100,80,.18)';ctx.fill()}ctx.restore();
   const lx=f.lx*9,ly=f.ly*7;
   for(const d of[-1,1]){const eo=Math.max(f.eye*blink,.06),ex=d*39+lx*.35,ey=-52+ly*.3;ctx.save();ctx.beginPath();ctx.ellipse(ex,ey,22,21*eo,0,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.clip();circ(ex+lx,ey+ly,12.5*f.pu,'#3B2416');circ(ex+lx,ey+ly,7*f.pu,'#0B0710');circ(ex+lx+4,ey+ly-5,3.6,'#fff');ctx.restore();
    ctx.beginPath();ctx.ellipse(ex,ey,23,21*eo,0,Math.PI*1.04,Math.PI*1.96);ctx.strokeStyle=p.hair;ctx.lineWidth=6;ctx.lineCap='round';ctx.stroke();
    const by=ey-34-(d<0?f.bL:f.bR)-(f.eye-1)*8,an=(d<0?f.aL:f.aR)*(d<0?1:-1);G(()=>{ctx.beginPath();ctx.moveTo(-28,5);ctx.quadraticCurveTo(-4,-13,28,2);ctx.quadraticCurveTo(0,-1,-28,5);ctx.closePath();ctx.fillStyle=p.hair;ctx.strokeStyle=p.hair;ctx.lineWidth=hair=='long'?3:7;ctx.lineJoin='round';ctx.fill();ctx.stroke()},{x:ex+d*3,y:by,sx:d<0?-1:1,sy:1,r:an})}
   if(glasses){for(const d of[-1,1])rr(d*39-30,-74,60,44,16,'#0B1120',C.gold,4);line([[-9,-58],[9,-58]],C.gold,5)}
   ctx.beginPath();ctx.moveTo(lx*.5-2,-40);ctx.quadraticCurveTo(15+lx*.5,-12,2+lx*.5,-10);ctx.quadraticCurveTo(-8,-9,-10+lx*.5,-13);ctx.strokeStyle=p.skin2;ctx.lineWidth=6;ctx.stroke();
   // miệng
   const mw=33*f.mw,o=open*27,cy=24,L=[-mw+lx*.3,cy-f.cur*7+f.sk*5],Rr=[mw+lx*.3,cy-f.cur*7-f.sk*12],mid=cy+f.cur*8;
   const lip=()=>{ctx.beginPath();ctx.moveTo(...L);ctx.quadraticCurveTo(lx*.3,mid-o*.12,...Rr);ctx.quadraticCurveTo(lx*.3+4,mid+o*1.9+3,...L);ctx.closePath()};lip();if(o>2){ctx.fillStyle='#6B1720';ctx.fill();ctx.save();ctx.clip();rr(-mw,cy-20,mw*2,21+f.cur*5,3,'#fff');ctx.beginPath();ctx.ellipse(2,mid+o*1.05+8,20,10,0,0,7);ctx.fillStyle='#E2606B';ctx.fill();ctx.restore()}
   lip();ctx.strokeStyle='#8A3B32';ctx.lineWidth=5;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
   if(f.sk>.5)line([[Rr[0]+8,Rr[1]-12],[Rr[0]+13,Rr[1]+2],[Rr[0]+9,Rr[1]+10]],p.skin2,4*f.sk);
   // tóc
   ctx.fillStyle=p.hair;ctx.beginPath();
   if(hair=='quiff'){ctx.moveTo(-96,-66);ctx.bezierCurveTo(-112,-140,-100,-196,-34,-206);ctx.bezierCurveTo(10,-232,92,-214,100,-150);ctx.bezierCurveTo(108,-120,100,-90,95,-66);ctx.lineTo(84,-70);ctx.bezierCurveTo(86,-104,80,-122,62,-134);ctx.bezierCurveTo(20,-120,-30,-128,-56,-146);ctx.bezierCurveTo(-78,-126,-84,-104,-84,-70);ctx.closePath();ctx.fill();
    ctx.strokeStyle=p.hair2;ctx.lineWidth=7;ctx.lineCap='round';for(const q of[[-40,-160,-10,-196,46,-196],[-8,-150,24,-178,74,-172],[-66,-150,-60,-180,-30,-190]]){ctx.beginPath();ctx.moveTo(q[0],q[1]);ctx.quadraticCurveTo(q[2],q[3],q[4],q[5]);ctx.stroke()}}
   else if(hair=='long'){ctx.moveTo(-98,-30);ctx.bezierCurveTo(-116,-200,-30,-206,0,-200);ctx.bezierCurveTo(60,-206,116,-180,98,-30);ctx.bezierCurveTo(92,-90,70,-130,20,-148);ctx.bezierCurveTo(-20,-120,-80,-110,-98,-30);ctx.fill()}
   else{ctx.moveTo(-94,-80);ctx.bezierCurveTo(-104,-190,-30,-192,0,-190);ctx.bezierCurveTo(50,-192,104,-180,94,-80);ctx.bezierCurveTo(80,-130,50,-140,0,-138);ctx.bezierCurveTo(-50,-140,-80,-130,-94,-80);ctx.fill()}
  },{x:f.lx*4,y:-62+br*.6-open*3,r:f.tilt+Math.sin(t*1.3)*.012,s:1.12});
  arm(-140,52+br,h[0],p,-1);arm(140,52+br,h[1],p,1);
 },{x,y,sx:s*flip,sy:s,a})}
function MC(t,x,y,s,track,o={}){const{f,h}=face(track,t);const i=Math.floor(t*30);const env=(window.VOICE_ENV||[]);const nod=o.nod?Math.sin(t*9)*o.nod:0;const f2={...f,ly:f.ly,tilt:f.tilt+nod*.02};
 const hh=h.map((v,j)=>[v[0]+Math.sin(t*3+j)*3,v[1]+Math.sin(t*4.1+j*2)*4-(env[i]||0)*7,v[2],v[3]]);person(x,y+nod*3,s,{f:f2,h:hh,open:env[i]||0,t,...o})}
