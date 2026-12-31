import * as THREE from 'three';

const MORNING_SUN = new THREE.Color(0xFFF3D4);
const MIDDAY_SUN = new THREE.Color(0xFFF6E2);
const GOLDEN_SUN = new THREE.Color(0xFFB067);
const DUSK_SUN = new THREE.Color(0x52669E);

const MORNING_SKY = new THREE.Color(0xCCE6F2);
const MIDDAY_SKY = new THREE.Color(0xA8D5E5);
const GOLDEN_SKY = new THREE.Color(0xF5B97F);
const DUSK_SKY = new THREE.Color(0x3D4C78);

const MORNING_GROUND = new THREE.Color(0x7A8B50);
const MIDDAY_GROUND = new THREE.Color(0x76894E);
const GOLDEN_GROUND = new THREE.Color(0x8F7245);
const DUSK_GROUND = new THREE.Color(0x2E344D);

const MORNING_FOG = new THREE.Color(0xEFE5D0);
const MIDDAY_FOG = new THREE.Color(0xEFE4CC);
const GOLDEN_FOG = new THREE.Color(0xE9BE96);
const DUSK_FOG = new THREE.Color(0x475680);

export class DayNightCycle {
  constructor(gameRenderer, meta) {
    this.gameRenderer = gameRenderer;
    this.dayLengthSeconds = meta.dayLengthSeconds || 270;
    this.startHour = meta.startHour || 7.0;
    this.endHour = meta.endHour || 21.0;
    this.totalMinutes = (this.endHour - this.startHour) * 60;

    this.lanternLights = [];
    this.sunDir = new THREE.Vector3(0.42, 0.74, 0.58).normalize();
    this.weather = 'sunny';
    this._rainGroup = null;
    this._time = 0;

    this._initAmbientLife(gameRenderer.scene);
  }

  _initAmbientLife(scene) {
    // 1. Warm Dusk Fireflies (1 draw call)
    const ffCount = 36;
    const ffPos = new Float32Array(ffCount * 3);
    this._fireflySeeds = [];
    for (let i = 0; i < ffCount; i++) {
      const bx = (Math.random() - 0.5) * 44;
      const by = 0.8 + Math.random() * 2.8;
      const bz = (Math.random() - 0.5) * 44;
      ffPos[i * 3] = bx;
      ffPos[i * 3 + 1] = by;
      ffPos[i * 3 + 2] = bz;
      this._fireflySeeds.push({ bx, by, bz, phase: Math.random() * 6.28 });
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this._fireflyMat = new THREE.PointsMaterial({
      color: 0xFFD966,
      size: 0.34,
      transparent: true,
      opacity: 0
    });
    this._fireflies = new THREE.Points(ffGeo, this._fireflyMat);
    scene.add(this._fireflies);

    // 2. Sunbeam Pollen Motes (1 draw call)
    const pmCount = 40;
    const pmPos = new Float32Array(pmCount * 3);
    for (let i = 0; i < pmCount; i++) {
      pmPos[i * 3] = (Math.random() - 0.5) * 38;
      pmPos[i * 3 + 1] = 0.6 + Math.random() * 7.5;
      pmPos[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    const pmGeo = new THREE.BufferGeometry();
    pmGeo.setAttribute('position', new THREE.BufferAttribute(pmPos, 3));
    this._pollenMat = new THREE.PointsMaterial({
      color: 0xFFF7D6,
      size: 0.16,
      transparent: true,
      opacity: 0.38
    });
    this._pollen = new THREE.Points(pmGeo, this._pollenMat);
    scene.add(this._pollen);

    // 3. Daytime Butterflies (1 draw call — InstancedMesh)
    const bfCount = 12;
    const bfGeo = new THREE.OctahedronGeometry(0.16, 0);
    bfGeo.scale(1.6, 0.25, 1.0);
    const bfMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
    this._butterflies = new THREE.InstancedMesh(bfGeo, bfMat, bfCount);
    const bfColors = [0xFFF4C2, 0x9AD9F5, 0xF7B07C, 0xF9D5E5];
    const col = new THREE.Color();
    this._bfData = [];
    for (let i = 0; i < bfCount; i++) {
      col.setHex(bfColors[i % bfColors.length]);
      this._butterflies.setColorAt(i, col);
      this._bfData.push({
        cx: -14 + Math.random() * 34,
        cz: 24 + Math.random() * 40,
        r: 2.2 + Math.random() * 4.0,
        spd: 0.6 + Math.random() * 0.7,
        phase: Math.random() * 6.28
      });
    }
    this._bfDummy = new THREE.Object3D();
    this._butterflies.frustumCulled = false;
    scene.add(this._butterflies);

    // 4. Stylized Drifting Low-Poly Puffy Clouds (1 InstancedMesh!)
    const cloudCount = 16;
    const cloudGeo = new THREE.IcosahedronGeometry(3.2, 1);
    cloudGeo.scale(1.6, 0.55, 1.0);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xFFFDF8,
      flatShading: true,
      roughness: 0.95,
      transparent: true,
      opacity: 0.88
    });
    this._clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    this._cloudData = [];
    for (let i = 0; i < cloudCount; i++) {
      this._cloudData.push({
        x: -110 + (i / cloudCount) * 220,
        y: 34 + (i % 4) * 4.5,
        z: -95 + ((i * 37) % 180),
        s: 0.85 + (i % 3) * 0.45,
        spd: 0.65 + (i % 4) * 0.22
      });
    }
    this._cloudDummy = new THREE.Object3D();
    this._clouds.frustumCulled = false;
    scene.add(this._clouds);
  }

  registerLantern(pointLight, maxIntensity = 1.8) {
    this.lanternLights.push({ light: pointLight, maxIntensity });
  }

  setWeather(weather, scene) {
    this.weather = weather;
    if (weather === 'sunshower' && !this._rainGroup && scene) {
      const geo = new THREE.BufferGeometry();
      const count = 220;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 44;
        pos[i * 3 + 1] = Math.random() * 18 + 1;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xCBE8F6,
        size: 0.22,
        transparent: true,
        opacity: 0.55
      });
      this._rainGroup = new THREE.Points(geo, mat);
      scene.add(this._rainGroup);
    }
    if (this._rainGroup) {
      this._rainGroup.visible = weather === 'sunshower';
    }
  }

  update(dt, timeOfDayMinutes, paused, playerPos) {
    this._time += dt;
    let nextTime = timeOfDayMinutes;
    if (!paused) {
      const minsPerSec = this.totalMinutes / this.dayLengthSeconds;
      nextTime = Math.min(this.endHour * 60, timeOfDayMinutes + dt * minsPerSec);
    }

    const hour = nextTime / 60;
    const sunColor = new THREE.Color();
    const skyColor = new THREE.Color();
    const groundColor = new THREE.Color();
    const fogColor = new THREE.Color();
    let sunIntensity = 1.38;
    let hemiIntensity = 0.84;

    if (hour < 11.0) {
      const t = Math.max(0, (hour - 7.0) / 4.0);
      sunColor.copy(MORNING_SUN).lerp(MIDDAY_SUN, t);
      skyColor.copy(MORNING_SKY).lerp(MIDDAY_SKY, t);
      groundColor.copy(MORNING_GROUND).lerp(MIDDAY_GROUND, t);
      fogColor.copy(MORNING_FOG).lerp(MIDDAY_FOG, t);
      sunIntensity = 1.28 + 0.12 * t;
      hemiIntensity = 0.8 + 0.06 * t;
    } else if (hour < 16.0) {
      const t = (hour - 11.0) / 5.0;
      sunColor.copy(MIDDAY_SUN).lerp(GOLDEN_SUN, t * 0.45);
      skyColor.copy(MIDDAY_SKY).lerp(GOLDEN_SKY, t * 0.35);
      groundColor.copy(MIDDAY_GROUND).lerp(GOLDEN_GROUND, t * 0.4);
      fogColor.copy(MIDDAY_FOG).lerp(GOLDEN_FOG, t * 0.35);
      sunIntensity = 1.4 - 0.08 * t;
      hemiIntensity = 0.86 - 0.04 * t;
    } else if (hour < 18.6) {
      const t = (hour - 16.0) / 2.6;
      sunColor.copy(MIDDAY_SUN).lerp(GOLDEN_SUN, 0.45 + 0.55 * t);
      skyColor.copy(MIDDAY_SKY).lerp(GOLDEN_SKY, 0.35 + 0.65 * t);
      groundColor.copy(MIDDAY_GROUND).lerp(GOLDEN_GROUND, 0.4 + 0.6 * t);
      fogColor.copy(MIDDAY_FOG).lerp(GOLDEN_FOG, 0.35 + 0.65 * t);
      sunIntensity = 1.32 - 0.3 * t;
      hemiIntensity = 0.82 - 0.14 * t;
    } else {
      const t = Math.min(1, (hour - 18.6) / 2.4);
      sunColor.copy(GOLDEN_SUN).lerp(DUSK_SUN, t);
      skyColor.copy(GOLDEN_SKY).lerp(DUSK_SKY, t);
      groundColor.copy(GOLDEN_GROUND).lerp(DUSK_GROUND, t);
      fogColor.copy(GOLDEN_FOG).lerp(DUSK_FOG, t);
      sunIntensity = 1.02 - 0.52 * t;
      hemiIntensity = 0.68 - 0.22 * t;
    }

    if (this.weather === 'sunshower') {
      sunIntensity *= 0.88;
      skyColor.lerp(new THREE.Color(0x9FC2D4), 0.25);
    }

    this.gameRenderer.sunLight.color.copy(sunColor);
    this.gameRenderer.sunLight.intensity = sunIntensity;
    this.gameRenderer.hemiLight.color.copy(skyColor);
    this.gameRenderer.hemiLight.groundColor.copy(groundColor);
    this.gameRenderer.hemiLight.intensity = hemiIntensity;
    this.gameRenderer.scene.background.copy(skyColor);
    this.gameRenderer.scene.fog.color.copy(fogColor);

    // Rich diagonal diorama shadow angle
    const dayProgress = Math.max(0, Math.min(1, (hour - 7.0) / 14.0));
    const angle = (dayProgress - 0.5) * Math.PI * 0.78;
    const elev = 0.44 + Math.cos(angle) * 0.46;
    this.sunDir.set(-Math.sin(angle) * 0.82, elev, 0.58).normalize();

    // Fade lanterns & fireflies on from 17:45 to 19:00
    const lanternFactor = Math.max(0, Math.min(1, (hour - 17.75) / 1.25));
    for (let i = 0; i < this.lanternLights.length; i++) {
      this.lanternLights[i].light.intensity = this.lanternLights[i].maxIntensity * lanternFactor;
    }

    // Update ambient life particles
    if (this._fireflies && playerPos) {
      this._fireflyMat.opacity = lanternFactor * 0.88;
      this._fireflies.visible = lanternFactor > 0.02;
      if (this._fireflies.visible) {
        this._fireflies.position.set(playerPos.x, 0, playerPos.z);
        const pos = this._fireflies.geometry.attributes.position;
        for (let i = 0; i < this._fireflySeeds.length; i++) {
          const s = this._fireflySeeds[i];
          pos.setXYZ(
            i,
            s.bx + Math.sin(this._time * 0.9 + s.phase) * 0.9,
            s.by + Math.sin(this._time * 1.7 + s.phase) * 0.45,
            s.bz + Math.cos(this._time * 0.8 + s.phase) * 0.9
          );
        }
        pos.needsUpdate = true;
      }
    }

    if (this._pollen && playerPos) {
      const sunnyDay = this.weather !== 'sunshower' && hour < 18.2;
      this._pollen.visible = sunnyDay;
      if (sunnyDay) {
        this._pollen.position.set(playerPos.x, 0, playerPos.z);
        this._pollen.rotation.y = this._time * 0.04;
      }
    }

    if (this._butterflies) {
      const showBf = hour < 17.5 && this.weather !== 'sunshower';
      this._butterflies.visible = showBf;
      if (showBf) {
        for (let i = 0; i < this._bfData.length; i++) {
          const b = this._bfData[i];
          const a = this._time * b.spd + b.phase;
          const x = b.cx + Math.cos(a) * b.r;
          const z = b.cz + Math.sin(a * 1.3) * b.r * 0.8;
          const y = 1.15 + Math.sin(this._time * 4.5 + b.phase) * 0.45;
          this._bfDummy.position.set(x, y, z);
          this._bfDummy.rotation.set(
            Math.sin(this._time * 16 + b.phase) * 0.4,
            -a,
            Math.sin(this._time * 16 + b.phase) * 0.5
          );
          this._bfDummy.scale.setScalar(1);
          this._bfDummy.updateMatrix();
          this._butterflies.setMatrixAt(i, this._bfDummy.matrix);
        }
        this._butterflies.instanceMatrix.needsUpdate = true;
      }
    }

    if (this._clouds) {
      for (let i = 0; i < this._cloudData.length; i++) {
        const c = this._cloudData[i];
        c.x += c.spd * dt;
        if (c.x > 115) c.x = -115;
        this._cloudDummy.position.set(c.x, c.y, c.z);
        this._cloudDummy.rotation.set(0, 0.2 * (i % 3), 0);
        this._cloudDummy.scale.setScalar(c.s);
        this._cloudDummy.updateMatrix();
        this._clouds.setMatrixAt(i, this._cloudDummy.matrix);
      }
      this._clouds.instanceMatrix.needsUpdate = true;
    }

    if (this._rainGroup && this._rainGroup.visible && playerPos) {
      this._rainGroup.position.set(playerPos.x, 0, playerPos.z);
      const attr = this._rainGroup.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 16;
        if (y < 0.2) y = 18 + Math.random() * 2;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    return {
      timeOfDay: nextTime,
      reachedCurfew: nextTime >= this.endHour * 60
    };
  }
}
