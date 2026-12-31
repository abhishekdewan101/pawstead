import * as THREE from 'three';

/**
 * Lightweight 3D floating particle bursts & text popups (hearts, bubbles, sparkles,
 * floating "+45c" / "+28% Calm" badges) for crisp cozy tactile feedback.
 */
export class FeedbackFX {
  constructor(scene) {
    this.scene = scene;
    this.popups = [];
    this.particles = [];
    this._pGeo = new THREE.OctahedronGeometry(0.11, 0);
  }

  spawnPopup(worldPos, text, color = '#382414', bg = 'rgba(250, 246, 236, 0.95)') {
    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#5E3B1E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 10, canvas.width - 16, canvas.height - 20, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.3, 0.72, 1);
    sprite.position.set(worldPos.x, (worldPos.y || 0) + 2.1, worldPos.z);
    sprite.renderOrder = 30;
    this.scene.add(sprite);

    this.popups.push({ sprite, tex, mat, age: 0, maxAge: 1.35 });
  }

  spawnBurst(worldPos, hexColor = 0xFFCF70, count = 8, spread = 2.2) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: hexColor,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(this._pGeo, mat);
      mesh.position.set(worldPos.x, (worldPos.y || 0) + 0.9, worldPos.z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * spread;
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.4 + Math.random() * 2.2,
        Math.sin(angle) * spd
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, mat, vel, age: 0, maxAge: 0.65 + Math.random() * 0.25 });
    }
  }

  update(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.scene.remove(p.sprite);
        p.tex.dispose();
        p.mat.dispose();
        this.popups.splice(i, 1);
      } else {
        p.sprite.position.y += dt * 1.15;
        p.mat.opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const t = pt.age / pt.maxAge;
      if (t >= 1) {
        this.scene.remove(pt.mesh);
        pt.mat.dispose();
        this.particles.splice(i, 1);
      } else {
        pt.vel.y -= 7.5 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.mesh.rotation.x += dt * 6;
        pt.mesh.rotation.y += dt * 5;
        pt.mesh.scale.setScalar(1 - t * 0.7);
        pt.mat.opacity = 1 - t;
      }
    }
  }
}
