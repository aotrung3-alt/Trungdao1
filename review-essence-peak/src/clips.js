// ===== Cảnh quay sa bàn 3D thật (tách khung trong assets/f) =====
const CLIP={tb:{n:90,fps:15},v1:{n:180,fps:20},v2:{n:181,fps:20},
 // từ video quay màn hình sa bàn + căn mẫu: toàn cảnh ngày, hoàng hôn→đêm, pháo hoa, bảng quỹ căn, thang máy riêng mở vào nhà
 dy:{n:37,fps:20},dn:{n:85,fps:12},fw:{n:165,fps:15},bd:{n:101,fps:10},lf:{n:209,fps:12}};
const loadClips=()=>Promise.all(Object.entries(CLIP).flatMap(([k,c])=>(c.im=[...Array(c.n)].map((_,i)=>{const m=new Image();m.src=`assets/f/${k}/${String(i+1).padStart(3,'0')}.jpg`;return m})).map(m=>m.decode())));
// vẽ clip k tại giây s, vùng nguồn src=[x,y,w,h] vào khung bo góc
function clip(k,s,x,y,w,h,src,bd,r=22){const c=CLIP[k],m=c.im[clamp(Math.floor(s*c.fps),0,c.n-1)];const sc=Math.max(w/src[2],h/src[3]),sw=w/sc,sh=h/sc;shadow(()=>rr(x,y,w,h,r,C.ink),34,16);ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.clip();ctx.imageSmoothingQuality='high';if(k=='tb'||k=='bd')ctx.filter='brightness(1.35) contrast(1.2)';ctx.drawImage(m,src[0]+(src[2]-sw)/2,src[1]+(src[3]-sh)/2,sw,sh,x,y,w,h);ctx.restore();rr(x,y,w,h,r,null,bd,5)}
const VIEW=[0,106,694,388],SRC_=(x,y,al='right')=>T('Sa bàn 3D trungdaoproperty.com',x,y,{size:23,w:700,al,c:'#fff',st:'rgba(10,16,30,.75)',sw:6});
