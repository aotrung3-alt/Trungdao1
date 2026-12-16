function makeWalnutTextures() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        const b = document.createElement('canvas');
        b.width = 512; b.height = 512;
        const bctx = b.getContext('2d');

        ctx.fillStyle = '#4c3221';
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, 512, 512);

        const planks = 8;
        const pw = 512 / planks;
        for (let i = 0; i < planks; i++) {
          const x = i * pw;
          const shade = (i % 3 === 0) ? -10 : (i % 3 === 1 ? 8 : 0);
          ctx.fillStyle = `rgb(${84 + shade}, ${55 + Math.floor(shade * 0.7)}, ${36 + Math.floor(shade * 0.5)})`;
          ctx.fillRect(x + 1, 0, pw - 2, 512);

          // Wood grain lines
          for (let g = 0; g < 22; g++) {
            const gx = x + 2 + Math.random() * (pw - 4);
            ctx.strokeStyle = g % 2 === 0 ? 'rgba(34, 19, 10, 0.28)' : 'rgba(130, 88, 56, 0.18)';
            ctx.lineWidth = 1 + Math.random() * 1.4;
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.bezierCurveTo(gx + (Math.random() - 0.5) * 6, 170, gx + (Math.random() - 0.5) * 6, 340, gx, 512);
            ctx.stroke();

            bctx.strokeStyle = 'rgba(155,155,155,0.22)';
            bctx.beginPath();
            bctx.moveTo(gx, 0); bctx.lineTo(gx, 512);
            bctx.stroke();
          }

          // Plank bevel seams
          ctx.fillStyle = 'rgba(22, 12, 6, 0.75)';
          ctx.fillRect(x, 0, 1.5, 512);
          bctx.fillStyle = '#222222';
          bctx.fillRect(x, 0, 2, 512);

          // Horizontal plank joint staggered
          const jy = ((i * 173 + 90) % 460) + 25;
          ctx.fillRect(x, jy, pw, 1.5);
          bctx.fillRect(x, jy, pw, 2);
        }

        const map = new THREE.CanvasTexture(c);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.encoding = THREE.sRGBEncoding;
        map.repeat.set(1.25, 0.55);

        const bump = new THREE.CanvasTexture(b);
        bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
        bump.repeat.set(1.25, 0.55);
        return { map, bump };
      }
