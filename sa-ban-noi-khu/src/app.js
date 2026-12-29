{
  const $ = i => document.getElementById(i);
  const boot = () => {
    const touch = matchMedia('(pointer:coarse)').matches, low = touch || (navigator.hardwareConcurrency || 8) < 5;
    const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
    let pr = Math.min(devicePixelRatio || 1, low ? 1.6 : 2); R.setPixelRatio(pr); $('v').appendChild(R.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 1, 3400), ctl = new THREE.OrbitControls(cam, R.domElement);
    Object.assign(ctl, { enableDamping: true, dampingFactor: .07, maxPolarAngle: 1.52, minDistance: 6, maxDistance: 1700, autoRotateSpeed: .45, screenSpacePanning: false });

    // bầu trời: vòm chuyển sắc, dùng luôn làm ảnh phản chiếu mặt nước
    const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, s: { value: new THREE.Vector3() }, k: { value: 1 } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 d;uniform vec3 a,b,c,s;uniform float k;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 q=mix(b,a,pow(h,.55));q=mix(q,c,smoothstep(0.,-.12,n.y));float g=max(dot(n,normalize(s)),0.);q+=k*(vec3(1.,.86,.66)*pow(g,9.)*.18+vec3(1.,.93,.8)*pow(g,420.)*5.);gl_FragColor=vec4(q,1.);\n#include <encodings_fragment>\n}' });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1900, 40, 24), skyMat); scene.add(sky);
    const sun = new THREE.DirectionalLight('#fff0d8', 2.5), hemi = new THREE.HemisphereLight('#dcebf2', '#6d7350', .55); scene.add(sun, sun.target, hemi);
    const SUN = new THREE.Vector3(.42, .78, .46).normalize(); sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; sun.shadow.radius = 2.2; sun.shadow.mapSize.set(low ? 4096 : 6144, low ? 2560 : 4096);
    if (R.capabilities.maxTextureSize < 6144) sun.shadow.mapSize.set(4096, 2560);

    const site = new THREE.Group(); site.name = 'siteGroup'; scene.add(site);
    const L = createInteriorLandscape(THREE, { quality: low ? 'low' : 'high' }); site.add(L.group);
    // Khớp ảnh vệ tinh: lô Masteri dài bằng công viên sóng, hai đầu chung một trục đường ngang.
    const MS = 1.088, MZ = -3.4, toSite = (x, y, z) => new THREE.Vector3(x * MS, y * MS, z * MS + MZ); L.group.scale.setScalar(MS); L.group.position.z = MZ;
    const WP = createWavePark(THREE, L.kit), PR = { ...L.kit.protos, ...WP.protos }; site.add(WP.group);
    const ST = createStreet(THREE, L.kit); site.add(ST.group);
    const MW = createMegaGrandWorld(THREE, L.kit, { ST, PR }); site.add(MW.group);
    const SH = createSanHo(THREE, L.kit, { ST, PR, MW }); site.add(SH.sanHo, SH.hongKong);
    const LF = createLife(THREE, L.kit, { L, WP, ST, MW, SH, toSite }); site.add(LF.group);

    { // three r128: InstancedMesh dùng chung vật liệu phải cùng có hoặc cùng không có instanceColor, nếu không sẽ lỗi tùy thứ tự vẽ
      const by = new Map(), white = new THREE.Color(1, 1, 1); site.traverse(o => { if (o.isInstancedMesh) by.has(o.material) ? by.get(o.material).push(o) : by.set(o.material, [o]); });
      by.forEach(l => { if (l.some(o => o.instanceColor)) l.forEach(o => { if (!o.instanceColor) for (let i = 0; i < o.count; i++) o.setColorAt(i, white); }); }); }

    // Bóng đổ tĩnh: chỉ vẽ lại khi vùng đang xem đổi. Nhìn xa phủ cả khu, nhìn gần thu khung lại cho nét.
    const zones = [L.group, WP.group, MW.venice, MW.bridge, MW.kTown, ST.group, SH.sanHo, SH.hongKong].map((g, i) => ({ g, on: true, box: new THREE.Box3(...[[[-310, -2, -66], [310, 26, 58]], [[-310, -4, 74], [310, 32, 369]], [[-862, -2, -200], [-660, 42, 820]], [[-725, -1, 520], [-590, 28, 592]], [[-720, -1, -200], [-350, 34, 1140]], [[-460, -1, -110], [420, 24, 845]], [[-450, -1, 378], [490, 24, 850]], [[-160, -1, 384], [12, 22, 555]]][i].map(p => new THREE.Vector3(...p))) }));
    const zone = (g, v) => { const z = zones.find(e => e.g === g); if (z) z.on = v; else g.visible = v; }, frus = new THREE.Frustum(), fm = new THREE.Matrix4(); let shKey = '', shT = 0;
    const shadowFit = (T, force) => { const d = cam.position.distanceTo(ctl.target), far = d > 520; let key = 'all', x0 = -850, x1 = 495, z0 = -165, z1 = 1080; if (!far) { const h = d > 230 ? 330 : 215, dx = ctl.target.x - cam.position.x, dz = ctl.target.z - cam.position.z, l = Math.hypot(dx, dz) || 1, G = h * .42, cx = Math.round((ctl.target.x + dx / l * h * .4) / G) * G, cz = Math.round((ctl.target.z + dz / l * h * .4) / G) * G; key = [h, cx, cz].join(); x0 = cx - h; x1 = cx + h; z0 = cz - h; z1 = cz + h; } if (key === shKey && !force || !force && T - shT < .6) return false; shKey = key; shT = T;
      const c = sun.shadow.camera, t = sun.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); sun.position.copy(SUN).multiplyScalar(900).add(t); sun.target.updateMatrixWorld(); const m = new THREE.Matrix4().lookAt(sun.position, t, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert(), b = new THREE.Box3(); for (const x of [x0, x1]) for (const y of [0, 36]) for (const z of [z0, z1]) b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(m)); c.left = b.min.x; c.right = b.max.x; c.bottom = b.min.y; c.top = b.max.y; c.near = Math.max(1, -b.max.z - 60); c.far = -b.min.z + 60; c.updateProjectionMatrix(); sun.shadow.normalBias = far ? .16 : .07; return true; };

    // nền xung quanh: vỉa hè, đường, tan dần vào nền trời
    const baseMat = new THREE.ShaderMaterial({ uniforms: { f: { value: new THREE.Color() }, n: { value: 0 }, w: { value: 1 }, uS: { value: ST.sdf } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 f;uniform float n,w;uniform sampler2D uS;
        float rb(vec2 q,vec2 h,float r){q=abs(q)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
        float hs(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}float ns(vec2 v){vec2 i=floor(v),u=fract(v);u=u*u*(3.-2.*u);return mix(mix(hs(i),hs(i+vec2(1.,0.)),u.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),u.x),u.y);}
        void main(){vec2 q=p.xz;if(w>.5&&rb(q-vec2(0.,221.5),vec2(309.,146.),11.3)<-.2)discard;
        vec2 dd=texture2D(uS,(q-vec2(${ST.box[0]}.,${ST.box[2]}.))/vec2(${ST.box[1] - ST.box[0]}.,${ST.box[3] - ST.box[2]}.)).rg;if(texture2D(uS,(q-vec2(${ST.box[0]}.,${ST.box[2]}.))/vec2(${ST.box[1] - ST.box[0]}.,${ST.box[3] - ST.box[2]}.)).b<-.35)discard;float d=dd.x,aa=fwidth(d)+.02;vec3 walk=vec3(.40,.38,.35),road=vec3(.055,.058,.063);
        vec2 tl=abs(fract(q/1.2)-.5);float ta=fwidth(q.x+q.y)/1.2;walk*=1.-.13*smoothstep(.46,.5,max(tl.x,tl.y))*(1.-smoothstep(.1,.5,ta));
        vec3 land=mix(vec3(.20,.25,.125),vec3(.29,.33,.18),ns(q*.05)*.6+ns(q*.31)*.4);
        float pave=max(1.-smoothstep(7.-aa,7.+aa,d),smoothstep(.4,.6,dd.y));
        vec3 c=mix(land,walk,pave);c=mix(c,road,1.-smoothstep(-aa,aa,d));c=mix(c,vec3(.6,.58,.54),1.-smoothstep(.16,.16+aa,abs(d-.18)));
        c*=1.-n*.9;float o=${ST.FB.map(b => `length(max(max(vec2(${b[0]}.,${b[1]}.)-q,q-vec2(${b[2]}.,${b[3]}.)),0.))`).reduce((a, b) => `min(${a},${b})`)};c=mix(c,f,smoothstep(2.,78.,o));gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}`, extensions: { derivatives: true } });
    const pg = new THREE.PlaneGeometry(3600, 3600); pg.rotateX(-Math.PI / 2); pg.translate(-250, -.12, 250); scene.add(new THREE.Mesh(pg, baseMat));

    { // mặt nhận bóng đổ cho đường, vỉa hè, nền cỏ (chừa sông Venice và công viên sóng)
      const g = L.kit.flat([[-880, -205], [560, -205], [560, 1150], [-880, 1150]], -.11, 1, [ST.canal, L.kit.rrect(-309, 75.5, 309, 367.5, 11)]), m = new THREE.Mesh(g, new THREE.ShadowMaterial({ color: '#0c1420', opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.receiveShadow = true; m.name = 'nenNhanBong'; site.add(m); }

    // 7 toà: khối kính mờ, tan dần lên cao (chiều cao chỉ minh hoạ)
    const ghost = new THREE.Group(); ghost.name = 'toaNhaMo'; site.add(ghost); ghost.scale.setScalar(MS); ghost.position.z = MZ; const H = 46;
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { n: { value: 0 } }, vertexShader: 'varying float h;varying vec3 N,E;void main(){h=position.y;N=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);E=-q.xyz;gl_Position=projectionMatrix*q;}',
      fragmentShader: `varying float h;varying vec3 N,E;uniform float n;void main(){float fl=fract((h-5.)/3.6);float a=.24+.22*pow(1.-abs(dot(normalize(N),normalize(E))),2.);float w=fwidth(h/3.6)*1.2;a+=.16*(1.-smoothstep(.05,.05+w,min(fl,1.-fl)))*step(1.,h);a*=pow(1.-h/${H}.,.8);gl_FragColor=vec4(mix(vec3(.46,.57,.66),vec3(.30,.40,.52),n),a);\n#include <encodings_fragment>\n}`, extensions: { derivatives: true } });
    const slab = new THREE.MeshStandardMaterial({ color: '#9c9a96', roughness: .85 });
    L.towers.forEach(t => { const s = new THREE.Shape(t.pts.map(p => new THREE.Vector2(p[0], -p[1]))), mkE = (h, m) => { const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return new THREE.Mesh(g, m); }; const base = mkE(.3, slab); base.receiveShadow = true; const g = mkE(H, gm); g.renderOrder = 8; ghost.add(base, g); });

    // nhãn
    const box = $('l'), pins = [...L.towers.map(t => ({ text: 'Tòa ' + t.id, pos: toSite(t.center[0], 9, t.center[1]), t: 1 })), ...L.labels.map(l => ({ ...l, pos: toSite(l.pos.x, l.pos.y, l.pos.z) })), ...WP.labels.map(l => ({ ...l, w3: 1 })), ...ST.labels.map(l => ({ ...l, w4: 1 })), ...MW.labels.map(l => ({ ...l, w5: 1 })), ...SH.labels.map(l => l.g === 1 ? { ...l, w5: 1 } : { ...l, w6: l.g === 2 ? SH.hongKong : SH.sanHo })].map(p => { const e = document.createElement('span'); e.textContent = p.text; if (p.t) e.className = 't'; box.appendChild(e); return { ...p, e, w: 0 }; });
    let showLab = false; const pv = new THREE.Vector3();
    const drawPins = () => { const used = []; pins.map(p => { pv.copy(p.pos).project(cam); return { p, x: (pv.x * .5 + .5) * innerWidth, y: (-pv.y * .5 + .5) * innerHeight, z: pv.z }; }).sort((a, b) => (b.p.t || 0) - (a.p.t || 0) || a.z - b.z).forEach(q => { const p = q.p; let on = q.z < 1 && q.x > 20 && q.x < innerWidth - 20 && q.y > 64 && q.y < innerHeight - 130 && (p.t ? ghost.visible && ctl.target.x > -430 : showLab && (p.w5 ? MW.group.visible : zones.find(e => e.g === (p.w6 || (p.w3 ? WP : p.w4 ? ST : L).group)).on) && q.z < 1 && p.pos.distanceTo(cam.position) < 900); if (on) { p.w = p.w || p.e.offsetWidth || 90; const b = [q.x - p.w / 2 - 3, q.y - 30, q.x + p.w / 2 + 3, q.y]; on = !used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]); if (on) { used.push(b); p.e.style.transform = `translate(${q.x - p.w / 2}px,${q.y - 28}px)`; } } p.e.style.visibility = on ? 'visible' : 'hidden'; }); };

    // ngày / đêm
    const pm = new THREE.PMREMGenerator(R), envs = {}; let night = false;
    const setNight = on => {
      night = on; const u = skyMat.uniforms; u.a.value.set(on ? '#0a1730' : '#4c8fc6').convertSRGBToLinear(); u.b.value.set(on ? '#1d2942' : '#d3e4ec').convertSRGBToLinear(); u.c.value.copy(u.b.value); u.s.value.copy(SUN); u.k.value = on ? 0 : 1;
      if (!envs[on]) { const s = new THREE.Scene(), m = sky.clone(); m.scale.setScalar(.05); s.add(m); const tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; envs[on] = pm.fromScene(s, 0, .1, 100).texture; R.toneMapping = tm; }
      scene.environment = envs[on]; baseMat.uniforms.f.value.copy(u.c.value); baseMat.uniforms.n.value = on ? 1 : 0; gm.uniforms.n.value = on ? 1 : 0;
      sun.color.set(on ? '#8fa9d6' : '#fff0d8'); sun.intensity = on ? .34 : 1.75; hemi.intensity = on ? .16 : .22; R.toneMappingExposure = on ? 1.05 : .74; L.setNight(on); WP.setNight(on); ST.setNight(on); MW.setNight(on); SH.setNight(on); LF.setNight(on); document.body.classList.toggle('dem', on); document.body.style.background = on ? '#1a2333' : '#cfdde2'; R.shadowMap.needsUpdate = true;
    };
    setNight(false);

    // góc nhìn: [tâm, vị trí] theo toạ độ mặt bằng
    const W = (q, x, y, h) => { const p = L.P(q, x, y); return toSite(p[0], h || 0, p[1]); };
    const Q = (q, x, y, h) => { const p = WP.P(q, x, y); return new THREE.Vector3(p[0], h || 0, p[1]); };
    const VIEWS = [['Toàn khu', new THREE.Vector3(-42, 0, 172), new THREE.Vector3(-300, 372, 625), 1], ['Toàn cảnh Mega Grand World', new THREE.Vector3(-650, 0, 420), new THREE.Vector3(-330, 300, 860)], ['Sông Venice', new THREE.Vector3(-778, 3, 470), new THREE.Vector3(-777, 15, 604)], ['Tàu Grand Voyage', new THREE.Vector3(-757, 7, 366), new THREE.Vector3(-757, 9, 321)], ['Tháp Đồng Hồ', new THREE.Vector3(-794, 13, -100), new THREE.Vector3(-772, 8, -52)], ['Vòng quay, nàng tiên cá', new THREE.Vector3(-761.5, 5.2, 566), new THREE.Vector3(-767.6, 5.6, 589)], ['Cầu Đông Tây', new THREE.Vector3(-650, 8, 554), new THREE.Vector3(-622, 24, 468)], ['Quảng trường K-Town', new THREE.Vector3(-572, 4, 572), new THREE.Vector3(-498, 46, 560)], ['Phố K-Street', new THREE.Vector3(-580, 5, 650), new THREE.Vector3(-588, 11, 757)], ['Trục đèn lồng K-Town', new THREE.Vector3(-500, 1, 560.9), new THREE.Vector3(-450, 20, 560.9)], ['Cầu Sóng', new THREE.Vector3(-592, 6.5, 806), new THREE.Vector3(-640, 9, 829)], ['Cổng Grand World', new THREE.Vector3(-779.5, 6.5, 752), new THREE.Vector3(-792, 6.5, 787)], ['Phố Biển 22', new THREE.Vector3(-800, 9, -130), new THREE.Vector3(-803, 6.5, -184)], ['Đài phun Amore', new THREE.Vector3(-770, 6, 290), new THREE.Vector3(-744, 12, 264)], ['Toàn cảnh San Hô', new THREE.Vector3(-10, 0, 585), new THREE.Vector3(-230, 330, 1040)], ['Đại lộ San Hô', new THREE.Vector3(-168, 7, 790), new THREE.Vector3(-222, 15, 836)], ['Góc phố San Hô 21', new THREE.Vector3(391, 7.5, 574), new THREE.Vector3(397.6, 5.5, 553)], ['Góc shophouse Đại lộ San Hô', new THREE.Vector3(-312, 7.5, 790), new THREE.Vector3(-332, 9, 828)], ['Mái và lưng nhà San Hô', new THREE.Vector3(383, 8, 640), new THREE.Vector3(402, 52, 598)], ['Công viên San Hô phía Tây', new THREE.Vector3(-396, 1, 606), new THREE.Vector3(-372, 34, 662)], ['Công viên San Hô phía Đông', new THREE.Vector3(259, 2, 604), new THREE.Vector3(240, 26, 656)], ['Cổng Little Hongkong', new THREE.Vector3(-104.2, 7.5, 402), new THREE.Vector3(-99, 8, 358)], ['Phố ô Lan Quế Phường', new THREE.Vector3(-104.4, 6.5, 448), new THREE.Vector3(-104, 10.5, 404)], ['Quảng trường Little Hong Kong', new THREE.Vector3(-76, 3, 471), new THREE.Vector3(-108, 34, 436)], ['Vincom Mega Mall', new THREE.Vector3(-648, 10.5, 882), new THREE.Vector3(-704, 8, 818)], ['Toàn cảnh Vincom', new THREE.Vector3(-590, 0, 945), new THREE.Vector3(-770, 125, 765)], ['Từ căn hộ nhìn hồ', new THREE.Vector3(20, 0, 215), new THREE.Vector3(-70, 88, -14)], ['Núi Hoàng Gia', Q(2, 600, 730, 9), Q(1, 1450, 900, 20)], ['Bể tạo sóng', Q(2, 420, 760, 0), Q(1, 1500, 1330, 62)], ['Cầu Atlantis', Q(1, 835, 440, 4), Q(1, 480, 560, 15)], ['Sandy Park', Q(1, 640, 900, 0), Q(1, 180, 1250, 26)], ['Vịnh trượt nước', Q(1, 1350, 460, 4), Q(1, 1230, 215, 13)], ['Cầu Waverly', Q(1, 985, 1260, 3), Q(1, 720, 1330, 11)], ['Cầu Coastal', Q(2, 1310, 725, 3), Q(2, 1350, 960, 13)], ['Đường L1, liền kề', new THREE.Vector3(-338, 0, 4), new THREE.Vector3(-450, 78, 118)], ['Ngã tư, xe cộ', new THREE.Vector3(308, 0, 66), new THREE.Vector3(345, 20, 28)], ['Bể bơi The Wave', W(1, 600, 830, 1), W(1, 250, 1330, 27)], ['Cabana, sàn gỗ', W(1, 520, 790, 1), W(1, 760, 905, 5.2)], ['Sân chơi nước', W(1, 262, 590, 1), W(1, 395, 745, 10)], ['Bể vô cực The Sand', W(2, 930, 850, 1), W(2, 700, 1250, 23)], ['Công viên nước', W(2, 550, 740, 1), W(2, 600, 1010, 16)], ['Pickleball', W(0, 1209, 325, 0), W(0, 1010, 500, 17)], ['Thảm cỏ đón khách', W(0, 600, 780, 0), W(0, 260, 1330, 34)], ['Bóng rổ, Futsal', W(3, 400, 305, 0), W(3, 300, 560, 17)], ['Hồ cảnh quan L4', W(3, 960, 800, 0), W(3, 1190, 1330, 34)]];
    let fly = null; const go = (i, now) => { const v = VIEWS[i].slice(), to = v[2].clone(); if (v[3] && cam.aspect < 1) { v[1] = new THREE.Vector3(-70, 0, 122); to.set(-890, 900, 262); v[3] = 0; to.sub(v[1]).multiplyScalar(1 / 1.32).add(v[1]); } if (v[3]) { const asp = cam.aspect, k = Math.max(1, Math.min(1.72, 1.5 / asp)); to.sub(v[1]).multiplyScalar(k).add(v[1]); } else if (cam.aspect < 1) to.sub(v[1]).multiplyScalar(1.32).add(v[1]); [...$('views').children].forEach((b, j) => b.setAttribute('aria-pressed', i === j)); if (now) { cam.position.copy(to); ctl.target.copy(v[1]); ctl.update(); } else fly = { a: cam.position.clone(), b: to, c: ctl.target.clone(), d: v[1], t: 0 }; };
    VIEWS.forEach((v, i) => { const b = document.createElement('button'); b.textContent = v[0]; b.onclick = () => go(i, matchMedia('(prefers-reduced-motion:reduce)').matches); $('views').appendChild(b); });
    ctl.addEventListener('start', () => { fly = null; });
    const tog = (id, f, v) => { const b = $(id); b.onclick = () => { v = !v; b.setAttribute('aria-pressed', v); f(v); }; };
    tog('bDem', setNight, false); tog('bNoi', v => { zone(L.group, v); LF.sub.noi.visible = v; R.shadowMap.needsUpdate = true; }, true); tog('bSong', v => { zone(WP.group, v); LF.sub.song.visible = v; baseMat.uniforms.w.value = v ? 1 : 0; R.shadowMap.needsUpdate = true; }, true); tog('bMgw', v => { MW.group.visible = LF.sub.mgw.visible = v; R.shadowMap.needsUpdate = true; }, true); tog('bSan', v => { zone(SH.sanHo, v); LF.sub.sanho.visible = v; R.shadowMap.needsUpdate = true; }, true); tog('bHk', v => { zone(SH.hongKong, v); LF.sub.hk.visible = v; R.shadowMap.needsUpdate = true; }, true); tog('bDoi', v => { LF.group.visible = v; }, true); tog('bToa', v => { ghost.visible = v; }, true); tog('bNhan', v => { showLab = v; }, false); tog('bXoay', v => { ctl.autoRotate = v; }, false);
    const size = () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); R.setSize(innerWidth, innerHeight); }; addEventListener('resize', size); size(); go(0, true);

    const clock = new THREE.Clock(); let T = 0, acc = 0, n = 0, slow = 0;
    const frame = dt => {
      T += dt; if (fly) { fly.t = Math.min(1, fly.t + dt / 1.7); const e = fly.t * fly.t * (3 - 2 * fly.t); cam.position.lerpVectors(fly.a, fly.b, e); cam.position.y += Math.sin(e * Math.PI) * Math.min(40, fly.a.distanceTo(fly.b) * .16); ctl.target.lerpVectors(fly.c, fly.d, e); if (fly.t === 1) fly = null; }
      ctl.target.x = Math.max(-850, Math.min(490, ctl.target.x)); ctl.target.z = Math.max(-150, Math.min(930, ctl.target.z)); ctl.target.y = Math.max(0, Math.min(20, ctl.target.y)); ctl.update(); if (cam.position.y < 1.5) cam.position.y = 1.5;
      cam.near = Math.max(.3, cam.position.y * .06); sky.position.copy(cam.position); cam.updateProjectionMatrix(); L.update(T); WP.update(T); if (MW.group.visible) { MW.update(T); MW.lod(cam.position); } SH.lod(cam.position); if (LF.group.visible) LF.update(T); L.lod(cam.position); WP.lod(cam.position); const full = shadowFit(T, R.shadowMap.needsUpdate); if (full) R.shadowMap.needsUpdate = true; cam.updateMatrixWorld(); frus.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const far2 = cam.position.x < -480 && cam.position.y < 26; /* đứng dưới phố Mega Grand World thì nhà che hết nội khu và hồ sóng */ zones.forEach(z => { z.g.visible = z.on && (full || frus.intersectsBox(z.box) && !(far2 && (z.g === L.group || z.g === WP.group))); }); R.render(scene, cam); drawPins();
    };
    R.setAnimationLoop(() => {
      const dt = Math.min(.1, clock.getDelta()); if (document.hidden) return; frame(dt); acc += dt; n++;
      if (acc > 2) { const fps = n / acc; acc = n = 0; slow = fps < 34 ? slow + 1 : 0; if (slow > 1 && pr > 1) { pr = Math.max(1, pr * .82); R.setPixelRatio(pr); size(); slow = 0; } } // tự hạ độ nét khi máy yếu
    });
    window.__saBan = { R, scene, cam, ctl, L, WP, ST, MW, SH, LF, zones, VIEWS, go, setNight, frame };
    $('w').style.opacity = 0; setTimeout(() => $('w').remove(), 600);
  };
  requestAnimationFrame(() => setTimeout(() => { try { boot(); } catch (e) { console.error(e); $('w').textContent = 'Không dựng được cảnh 3D trên trình duyệt này (cần WebGL).'; } }, 30));
}
