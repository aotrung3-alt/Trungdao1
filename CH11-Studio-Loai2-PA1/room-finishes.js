// Shared finishes for the Grand Coast interior tours.
const roomFinishes = (() => {
  function tile(base, vein, joint, rough = .54) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = vein;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 2) {
        const y = i * 43 - 110 + x * .42 + 7 * Math.sin(x * .045 + i) + 2 * Math.sin(x * .16 + i);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineWidth = i % 3 === 0 ? 1.2 : .6;
      ctx.stroke();
    }
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, 1, 256);
    ctx.fillRect(0, 0, 256, 1);
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    // glazed porcelain: grout lines give a little relief through the bump map
    return new THREE.MeshStandardMaterial({map, bumpMap: map, bumpScale: .0015, roughness: rough, envMapIntensity: .9});
  }
  const wood = new THREE.MeshStandardMaterial({color: 0x584538, roughness: .5});
  const floor = tile('#958a80', 'rgba(236,228,216,.45)', '#b7aca0', .42);   // matt-glazed floor tile (anti-slip)
  const wall = tile('#e1d9ce', 'rgba(145,135,126,.26)', '#c3b9ad', .22);    // glossy wall tile
  // Tile only overlaps between the bathroom perimeter and solid wall faces.
  function clad(group, rooms, walls, height) {
    for (const room of rooms) {
      const area = room.reduce((sum, a, i) => {
        const b = room[(i+1)%room.length];
        return sum + a[0]*b[1] - b[0]*a[1];
      }, 0);
      room.forEach(([x,z], i) => {
        const b = room[(i+1)%room.length], length = Math.hypot(b[0]-x,b[1]-z);
        if (!length) return;
        const dx=(b[0]-x)/length, dz=(b[1]-z)/length;
        for (const poly of walls) poly.forEach((p,j) => {
          const q = poly[(j+1)%poly.length];
          if ([p,q].some(([px,pz]) => Math.abs((px-x)*dz-(pz-z)*dx)>.025)) return;
          const t = [p,q].map(([px,pz])=>(px-x)*dx+(pz-z)*dz).sort((a,b)=>a-b);
          const lo=Math.max(0,t[0]), hi=Math.min(length,t[1]);
          if (hi-lo<.025) return;
          const mesh=new THREE.Mesh(new THREE.BoxGeometry(hi-lo,height,.012),wall);
          const mid=(lo+hi)/2, inset=.008*Math.sign(area);
          mesh.rotation.y=-Math.atan2(dz,dx);
          mesh.position.set(x+mid*dx-dz*inset,height/2,z+mid*dz+dx*inset);
          group.add(mesh);
        });
      });
    }
  }
  // Continuous book-matched vertical veneer, with no plank seams on cabinetry.
  const veneerCanvas = document.createElement('canvas');
  veneerCanvas.width = 256;
  veneerCanvas.height = 512;
  const ctx = veneerCanvas.getContext('2d');
  const grain = ctx.createImageData(256, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x + 1.8 * Math.sin(y / 82 + x / 31);
      const v = 4 * Math.sin(u * .28) + 2.8 * Math.sin(u * 1.72) + 4 * Math.cos(u * .078 + Math.sin(y / 154));
      const offset = 4 * (256 * y + x);
      grain.data.set([77 + v, 59 + v, 48 + v, 255], offset);
    }
  }
  ctx.putImageData(grain, 0, 0);
  const veneerMap = new THREE.CanvasTexture(veneerCanvas);
  veneerMap.encoding = THREE.sRGBEncoding;
  const walnutCabinet = new THREE.MeshStandardMaterial({map: veneerMap, roughness: .48});
  const kitchenStone = tile('#34302f', 'rgba(183,163,142,.36)', 'transparent');
  kitchenStone.roughness = .32;
  const upholstery = new THREE.MeshStandardMaterial({color: 0x645c55, roughness: .92});
  const bedding = new THREE.MeshStandardMaterial({color: 0x907766, roughness: .89});
  return {wood, floor, wall, clad, walnutCabinet, kitchenStone, upholstery, bedding};
})();

// Preserve texture detail at grazing angles and limit studio reflections indoors.
function finishInteriorLighting(renderer, groups) {
  const detail = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const group of groups) {
    group.traverse(object => {
      if (!object.material) return;
      for (const material of [].concat(object.material)) {
        if (material.map) material.map.anisotropy = detail;
        if (material.bumpMap) material.bumpMap.anisotropy = detail;
        if (material.isMeshStandardMaterial) {
          material.envMapIntensity = material.metalness > 0.5 ? 0.78 : 0.44;
        }
      }
    });
  }
}
