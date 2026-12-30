// ===== Mốc thời gian: mọi hoạt cảnh + SFX bám theo từng cụm lời thoại thực tế =====
const TL=window.TIMELINE,DUR=TL.duration,SC=TL.scenes;
const q=(s,c,w)=>{const u=SC[s-1].cues[c];return w==null?u.t:u.w[Math.min(w,u.w.length-1)]};
const st=s=>SC[s-1].start,en=s=>SC[s-1].end;
const E={
 s1a:0.06,s1b:q(1,1),s1q:q(1,3),
 s2a:q(2,3),s2ny1:q(2,4,2),s2b:q(2,5),s2ny2:q(2,6,2),s2cut:q(2,7),s2pct:q(2,8,4),s2fin:q(2,9,4),
 s3st1:q(3,1,5),s3st2:q(3,2),s3st3:q(3,3,1),s3m2:q(3,5),s3q:q(3,6),
 s4cut:q(4,3)-.1,s4lake:q(4,5),s4cell:q(4,6),s4p1:q(4,9),
 s5a:q(5,2),s5fl:q(5,3),s5stu:q(5,4),s5b:q(5,6),s5dif:q(5,7),s5third:q(5,8),
 s6x:q(6,1),s6up:q(6,2),s6fl:q(6,2,3),s6pn:q(6,3),s6live:q(6,4),
 s7br:q(7,2),s7nine:q(7,3),s7same:q(7,4),s7zoom:q(7,5),s7two:q(7,7,2),s7vip:q(7,8),
 s8card:q(8,3),s8up:q(8,3,2),s8crowd:q(8,4),s8lock:q(8,7,1),s8no:q(8,8),
 s9sub:q(9,0,1),s9seven:q(9,2),s9a:q(9,3),s9a2:q(9,4,1),s9b:q(9,5),s9b2:q(9,6,1),s9gap:q(9,8),s9st:q(9,9,2),
 s10a:q(10,2),s10b:q(10,4),s10no:q(10,1),s10l:q(10,7),
 s11q:q(11,1),s11sb:q(11,5),s11cta:q(11,7,3)
};
// [thời điểm, loại, âm lượng]
const SFX=[[q(2,2)-.12,'whoosh',.45],[q(8,3,2)-.1,'ding',.5],[q(11,6)-.1,'pop',.45],[q(4,1)-.15,'whoosh',.5],[q(4,3)-.4,'whoosh',.45],[E.s2a-.3,'whoosh',.4],[E.s10a+.9,'pop',.4],[E.s10b+.9,'pop',.4],[0,'boom',1],[E.s1b,'boom',.6],[E.s1q,'pop',.7],
 ...SC.slice(1).map(s=>[s.start-.22,'whoosh',.8]),
 [E.s2a,'pop',.7],[E.s2ny1,'count',.5],[E.s2b,'pop',.7],[E.s2ny2,'count',.5],[E.s2cut,'whoosh',.35],[E.s2pct,'stamp',.55],[E.s2fin-.5,'count',.6],[E.s2fin+.2,'ding',.6],
 [E.s3st1,'stamp',.8],[E.s3st2,'stamp',.8],[E.s3st3,'stamp',1],[E.s3m2,'ding',.6],[E.s3q,'pop',.6],
 [q(4,2),'pop',.5],[E.s4cut,'whoosh',.5],[E.s4lake,'splash',.6],[E.s4cell,'ding',.6],[E.s4p1,'thud',.6],
 [E.s5a,'count',.6],[E.s5fl,'pop',.6],[E.s5stu,'pop',.6],[E.s5b,'count',.6],[E.s5dif,'stamp',.8],[E.s5third,'pop',.6],
 [E.s6up-.2,'rise',.5],[E.s6fl,'stamp',.7],[E.s6x,'stamp',.8],[E.s6pn,'pop',.7],[E.s6live,'ding',.5],[q(6,5),'pop',.5],[q(6,6),'pop',.5],
 [E.s7br,'pop',.5],[E.s7nine,'pop',.7],[E.s7same,'pop',.6],[E.s7zoom,'whoosh',.6],[E.s7two,'boom',.5],[E.s7two+.25,'ding',.7],[E.s7vip,'pop',.6],
 [E.s8card,'beep',.7],[E.s8up,'rise',.4],[E.s8crowd,'pop',.5],[E.s8lock,'buzz',.55],[E.s8no-.12,'stamp',.4],
 [E.s9sub,'thud',.6],[E.s9seven,'ding',.6],[E.s9a,'count',.5],[E.s9a2,'pop',.8],[E.s9b,'count',.5],[E.s9b2,'pop',.8],[E.s9gap,'pop',.6],[E.s9st,'stamp',1],
 [E.s10no,'stamp',.7],[E.s10a,'pop',.7],[E.s10b,'pop',.7],[q(10,5),'pop',.45],[q(10,6),'pop',.45],[E.s10l,'ding',.5],
 [E.s11q,'pop',.7],[E.s11sb,'rise',.4],[E.s11cta,'ding',.9],[E.s11cta+.1,'boom',.5]].map(e=>[Math.max(0,+e[0].toFixed(3)),e[1],e[2]]).sort((a,b)=>a[0]-b[0]);
