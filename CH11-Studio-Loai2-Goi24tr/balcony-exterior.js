function createTourExterior(scene, fallback, outwardYaw = 0) {
    const exterior = new THREE.Group();
    exterior.rotation.y = outwardYaw;
    scene.add(exterior);
    let exteriorLight = 'day';
    function shadeExterior() {
      const tint = {day:0xffffff, sunset:0xffbe96, night:0x4c5b80}[exteriorLight];
      for (const face of exterior.children) face.material.color.setHex(tint);
    }
    window.setBalconyExterior = ({faces, size}) => {
      for (const face of [...exterior.children]) {
        exterior.remove(face);
        face.material.map.dispose();
        face.material.dispose();
        face.geometry.dispose();
      }
      const radius = 54;
      for (const {dir, up, pixels} of faces) {
        const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
        texture.encoding = THREE.sRGBEncoding;
        texture.minFilter = texture.magFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        const material = new THREE.MeshBasicMaterial({map:texture, toneMapped:false, depthWrite:false});
        const face = new THREE.Mesh(new THREE.PlaneGeometry(radius*2, radius*2), material);
        face.position.set(...dir).multiplyScalar(radius);
        face.up.set(...up);
        face.lookAt(0,0,0);
        face.renderOrder = -100;
        exterior.add(face);
      }
      fallback.visible = false;
      shadeExterior();
    };


    return {
      setLight(mode) { exteriorLight = mode; shadeExterior(); },
      follow(camera) { exterior.position.copy(camera.position); }
    };
}
