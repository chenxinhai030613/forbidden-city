/* =========================================================================
   紫禁城 · 三维复原  —  env.js
   环境：天空（ShaderMaterial：日轮/霞光/云/星）、日光与阴影、雾、
        护城河水面、内金水河、金砖地面、城外大地、云影。
   由 main.js 调用 FC.env.create(renderer, scene) 生成，返回 env 控制器。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, FC = window.FC, M = FC.math, L = FC.L;
  const ENV = (FC.env = {});

  /* ------------------------- 时辰关键帧 ------------------------- */
  // t: 0 深夜 → 0.22 破晓 → 0.32 日出 → 0.5 正午 → 0.72 午后 → 0.78 黄昏 → 0.86 日落 → 1 深夜
  const KEYS = [
    { t: 0.00, top: '#04060c', hor: '#0a111c', sun: '#1b2638', sunI: 0.0, hs: '#161e2c', hg: '#080808', hi: 0.30, exp: 1.00, fog: '#080d15', star: 1.0, amb: 0.05 },
    { t: 0.20, top: '#16233a', hor: '#4a3c46', sun: '#3a4058', sunI: 0.05, hs: '#2a3245', hg: '#0c0c10', hi: 0.35, exp: 1.02, fog: '#2a2a36', star: 0.55, amb: 0.07 },
    { t: 0.255, top: '#33476b', hor: '#d08a63', sun: '#ff9a5c', sunI: 1.10, hs: '#5a6a86', hg: '#2a2018', hi: 0.55, exp: 1.05, fog: '#a07a6a', star: 0.12, amb: 0.10 },
    { t: 0.32, top: '#4c7099', hor: '#f2c08c', sun: '#ffcf95', sunI: 2.05, hs: '#93b0cc', hg: '#3a2e22', hi: 0.70, exp: 0.96, fog: '#d3c3ae', star: 0.0, amb: 0.11 },
    { t: 0.50, top: '#3a72b4', hor: '#c9dcec', sun: '#fff6e8', sunI: 2.10, hs: '#c2d8ee', hg: '#4a3e30', hi: 0.86, exp: 0.83, fog: '#ccd9e6', star: 0.0, amb: 0.10 },
    { t: 0.66, top: '#3f74ad', hor: '#e6dcc6', sun: '#ffedcd', sunI: 2.05, hs: '#b6cde2', hg: '#463a2a', hi: 0.82, exp: 0.88, fog: '#dcd4c2', star: 0.0, amb: 0.10 },
    { t: 0.745, top: '#2b4a80', hor: '#f2b878', sun: '#ffc894', sunI: 1.90, hs: '#a6bedb', hg: '#3b2f24', hi: 0.74, exp: 0.98, fog: '#d9b79a', star: 0.0, amb: 0.09 },
    { t: 0.80, top: '#243a5c', hor: '#dc7a4e', sun: '#ff8c48', sunI: 1.20, hs: '#6a7c98', hg: '#2c2014', hi: 0.50, exp: 1.06, fog: '#b07a5c', star: 0.05, amb: 0.10 },
    { t: 0.85, top: '#15233a', hor: '#8a4e46', sun: '#6a3a3a', sunI: 0.25, hs: '#3a4a64', hg: '#16110e', hi: 0.38, exp: 1.05, fog: '#5a4148', star: 0.35, amb: 0.08 },
    { t: 0.92, top: '#080c16', hor: '#1c2434', sun: '#202c40', sunI: 0.0, hs: '#1c2636', hg: '#0a0a0c', hi: 0.30, exp: 1.02, fog: '#131a26', star: 0.85, amb: 0.06 },
    { t: 1.00, top: '#04060c', hor: '#0a111c', sun: '#1b2638', sunI: 0.0, hs: '#161e2c', hg: '#080808', hi: 0.30, exp: 1.00, fog: '#080d15', star: 1.0, amb: 0.05 },
  ];
  const C = (s) => new T.Color(s);
  for (const k of KEYS) { k.cTop = C(k.top); k.cHor = C(k.hor); k.cSun = C(k.sun); k.cHs = C(k.hs); k.cHg = C(k.hg); k.cFog = C(k.fog); }
  function sampleKeys(t) {
    t = (t % 1 + 1) % 1;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const f = M.clamp((t - a.t) / Math.max(1e-5, b.t - a.t), 0, 1);
    const s = f * f * (3 - 2 * f);
    const mix = (ca, cb) => ca.clone().lerp(cb, s);
    return {
      top: mix(a.cTop, b.cTop), hor: mix(a.cHor, b.cHor), sun: mix(a.cSun, b.cSun),
      sunI: M.lerp(a.sunI, b.sunI, s), hs: mix(a.cHs, b.cHs), hg: mix(a.cHg, b.cHg),
      hi: M.lerp(a.hi, b.hi, s), exp: M.lerp(a.exp, b.exp, s), fog: mix(a.cFog, b.cFog),
      star: M.lerp(a.star, b.star, s), amb: M.lerp(a.amb, b.amb, s),
    };
  }

  /* ------------------------- 天空 Shader ------------------------- */
  const SKY_VERT = `
    varying vec3 vDir;
    void main(){
      vDir = position;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
    }`;
  const SKY_FRAG = `
    precision highp float;
    varying vec3 vDir;
    uniform vec3 uTop, uHor, uSunColor, uSunDir;
    uniform float uSunI, uStars, uCloud, uTime;
    float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    float vnoise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.0-2.0*f);
      float a = hash21(i), b = hash21(i+vec2(1.0,0.0)), c = hash21(i+vec2(0.0,1.0)), d = hash21(i+vec2(1.0,1.0));
      return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
    }
    float fbm(vec2 p){
      float v = 0.0, a = 0.5;
      for(int i=0;i<5;i++){ v += a*vnoise(p); p *= 2.03; a *= 0.5; }
      return v;
    }
    void main(){
      vec3 d = normalize(vDir);
      float h = clamp(d.y, -0.12, 1.0);
      float tt = clamp(h, 0.0, 1.0);
      // 天顶到地平线：地平线暖带宽而薄，上方迅速转为天顶色
      vec3 col = mix(uHor, uTop, smoothstep(0.0, 0.34, tt));
      col = mix(col, uTop * 0.88, smoothstep(0.30, 1.0, tt) * 0.6);
      // 地平线雾带：向阳侧暖，背阳侧偏冷（黄昏的蓝调）
      float az = dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(vec2(uSunDir.x, uSunDir.z) + 1e-5));
      float away = clamp(0.5 - 0.5 * az, 0.0, 1.0);
      vec3 hzCol = mix(uHor * 0.94 + uSunColor * 0.05, mix(uTop, uHor, 0.28), away * 0.7);
      col = mix(col, hzCol, exp(-tt * 7.5) * 0.72);
      // 地平线以下略暗
      col *= mix(1.0, 0.80, clamp(-d.y*3.0, 0.0, 1.0));
      vec3 sd = normalize(uSunDir);
      float cosA = dot(d, sd);
      // 日/月轮
      float disk = smoothstep(0.99985, 0.99995, cosA);
      col += uSunColor * disk * 6.0 * uSunI;
      // 大气辉光
      col += uSunColor * pow(max(cosA, 0.0), 12.0) * 0.55 * uSunI;
      col += uSunColor * pow(max(cosA, 0.0), 3.0) * 0.16 * uSunI;
      // 云：投影到高空平面
      if (uCloud > 0.002 && d.y > 0.012) {
        vec2 uv = d.xz / (d.y + 0.22) * 1.25;
        uv += vec2(uTime * 0.006, uTime * 0.0022);
        float n = fbm(uv * 1.15);
        float n2 = fbm(uv * 2.7 + 11.3);
        float c = smoothstep(0.54, 0.82, n * 0.70 + n2 * 0.36);
        c *= smoothstep(0.0, 0.16, d.y) * (0.55 + 0.45 * smoothstep(0.02, 0.42, 1.0 - d.y));
        // 云色：迎光面暖白，背光面偏灰蓝
        float lit = pow(max(cosA, 0.0), 4.0);
        vec3 cloudCol = mix(vec3(0.55, 0.60, 0.68), uSunColor * 0.85 + vec3(0.28, 0.24, 0.18), 0.35 + lit * 0.65);
        cloudCol *= 0.85 + 0.35 * n2;
        col = mix(col, cloudCol, c * uCloud * 0.92);
      }
      // 星空
      if (uStars > 0.01 && d.y > 0.0) {
        vec2 sp = d.xz / (d.y + 0.35) * 220.0;
        vec2 cell = floor(sp);
        float r = hash21(cell);
        if (r > 0.986) {
          vec2 f = fract(sp) - 0.5;
          float star = smoothstep(0.16, 0.0, length(f)) * (0.35 + 0.65 * hash21(cell + 3.1));
          col += vec3(0.85, 0.90, 1.0) * star * uStars * smoothstep(0.0, 0.25, d.y);
        }
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`;

  function makeSkyMesh() {
    const geo = new T.SphereGeometry(5200, 48, 28);
    const mat = new T.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: new T.Color('#3d76b8') }, uHor: { value: new T.Color('#cfe0ec') },
        uSunColor: { value: new T.Color('#fff6e6') }, uSunDir: { value: new T.Vector3(0.4, 0.5, 0.7) },
        uSunI: { value: 1 }, uStars: { value: 0 }, uCloud: { value: 1 }, uTime: { value: 0 },
      },
      side: T.BackSide, depthWrite: false, fog: false,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;
    return mesh;
  }

  /* ------------------------- 程序化地面纹理 ------------------------- */
  function defineTextures() {
    // 城外大地
    FC.tex.define('field', 512, 512, (x, W, H) => {
      x.fillStyle = '#565a44'; x.fillRect(0, 0, W, H);
      const rng = M.rng(99);
      for (let i = 0; i < 9000; i++) {
        const g = 60 + rng() * 60;
        x.fillStyle = `rgba(${g * 0.72 | 0},${g * 0.86 | 0},${g * 0.55 | 0},${0.10 + rng() * 0.2})`;
        x.fillRect(rng() * W, rng() * H, 2 + rng() * 14, 2 + rng() * 14);
      }
      // 田垄
      x.globalAlpha = 0.12;
      for (let i = 0; i < 26; i++) {
        x.strokeStyle = i % 2 ? '#4a4e38' : '#6e7050';
        x.lineWidth = 1 + rng() * 3;
        x.beginPath();
        const y0 = rng() * H;
        x.moveTo(0, y0); x.bezierCurveTo(W * 0.3, y0 + (rng() - .5) * 40, W * 0.7, y0 + (rng() - .5) * 40, W, y0 + (rng() - .5) * 30);
        x.stroke();
      }
      x.globalAlpha = 1;
    }, 26, 26);

    // 水面法线（细碎波纹）
    FC.tex.define('waterNormal', 256, 256, (x, W, H) => {
      // 用平滑噪声生成高度场，再求梯度转法线
      const rng = M.rng(2024);
      const g = new Float32Array(W * H);
      // 多层值噪声
      const layers = [[8, 0.6], [16, 0.3], [32, 0.12]];
      const grid = (n) => {
        const a = new Float32Array(n * n);
        for (let i = 0; i < n * n; i++) a[i] = rng();
        return a;
      };
      for (const [n, amp] of layers) {
        const a = grid(n);
        const f = W / n;
        for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
          const gx = px / f, gy = y / f;
          const x0 = Math.floor(gx) % n, y0 = Math.floor(gy) % n;
          const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
          const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
          const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
          const v = M.lerp(M.lerp(a[y0 * n + x0], a[y0 * n + x1], sx), M.lerp(a[y1 * n + x0], a[y1 * n + x1], sx), sy);
          g[y * W + px] += v * amp;
        }
      }
      const img = x.createImageData(W, H), d = img.data;
      for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
        const i = y * W + px;
        const l = g[y * W + ((px + W - 1) % W)], r = g[y * W + ((px + 1) % W)];
        const u = g[((y + H - 1) % H) * W + px], dn = g[((y + 1) % H) * W + px];
        const nx = (l - r) * 2.6, ny = (u - dn) * 2.6;
        const len = Math.hypot(nx, ny, 1);
        d[i * 4] = ((nx / len) * 0.5 + 0.5) * 255;
        d[i * 4 + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        d[i * 4 + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        d[i * 4 + 3] = 255;
      }
      x.putImageData(img, 0, 0);
    }, 26, 26, false);

    // 云影
    FC.tex.define('cloudShadow', 512, 512, (x, W, H) => {
      x.clearRect(0, 0, W, H);
      const img = x.createImageData(W, H), d = img.data;
      const rng = M.rng(7);
      const n = 24, a = new Float32Array(n * n);
      for (let i = 0; i < n * n; i++) a[i] = rng();
      const smp = (gx, gy) => {
        const x0 = Math.floor(gx) % n, y0 = Math.floor(gy) % n;
        const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const g = (xx, yy) => a[((yy + n) % n) * n + ((xx + n) % n)];
        return M.lerp(M.lerp(g(x0, y0), g(x0 + 1, y0), sx), M.lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), sx), sy);
      };
      for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
        const u = (px / W) * n, v = (y / H) * n;
        let val = smp(u, v) * 0.55 + smp(u * 2.1 + 3.3, v * 2.1 + 7.7) * 0.3 + smp(u * 4.3 + 11, v * 4.3 + 5) * 0.15;
        val = M.smoothstep(0.52, 0.78, val);
        const i = (y * W + px) * 4;
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = val * 255;
      }
      x.putImageData(img, 0, 0);
    }, 900, 900, false);
  }

  /* ------------------------- 水面 ------------------------- */
  function ringRect(xIn, zIn, xOut, zOut, y) {
    // 矩形环（世界坐标，UV 以米计）
    const verts = [], uvs = [], idx = [];
    const quads = [
      // 南
      [-xOut, zIn, xOut, zOut],
      // 北
      [-xOut, -zOut, xOut, -zIn],
      // 东
      [xIn, -zIn, xOut, zIn],
      // 西
      [-xOut, -zIn, -xIn, zIn],
    ];
    for (const [x0, z0, x1, z1] of quads) {
      const base = verts.length / 3;
      verts.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
      uvs.push(x0, z0, x1, z0, x1, z1, x0, z1);
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function buildWater(scene, moat) {
    const nm = FC.tex.waterNormal.map;
    const mat = new T.MeshStandardMaterial({
      color: 0x16292e, roughness: 0.14, metalness: 0.0,
      normalMap: nm, normalScale: new T.Vector2(0.18, 0.18),
      envMapIntensity: 0.62,
    });
    nm.wrapS = nm.wrapT = T.RepeatWrapping;
    const moatMesh = new T.Mesh(ringRect(moat.xIn, moat.zIn, moat.xOut, moat.zOut, moat.y), mat);
    moatMesh.receiveShadow = true;
    moatMesh.name = 'moat';
    scene.add(moatMesh);
    // 内金水河
    const r = L.river;
    const rg = new T.PlaneGeometry(r.halfW * 2, r.halfD * 2);
    FC.util.worldUV(rg);
    rg.rotateX(-Math.PI / 2);
    const riverMesh = new T.Mesh(rg, mat);
    riverMesh.position.set(0, r.y, r.z);
    riverMesh.receiveShadow = true;
    scene.add(riverMesh);
    return mat;
  }

  /* ------------------------- 地面 ------------------------- */
  function buildGround(scene, moat) {
    // 城内金砖/广场
    const city = new T.PlaneGeometry((moat.xIn - 4) * 2, (moat.zIn - 4) * 2);
    FC.util.worldUV(city);
    city.rotateX(-Math.PI / 2);
    const cityMesh = new T.Mesh(city, FC.mats.get('ground'));
    cityMesh.position.y = 0;
    cityMesh.receiveShadow = true;
    cityMesh.name = 'cityGround';
    scene.add(cityMesh);

    // 城外大地（四块）
    const fmat = new T.MeshStandardMaterial({ map: FC.tex.field.map, roughness: 0.95 });
    const ox = moat.xOut + 40, oz = moat.zOut + 40, far = 1500;
    const mk = (w, d, x, z) => {
      const g = new T.PlaneGeometry(w, d);
      FC.util.worldUV(g);
      g.rotateX(-Math.PI / 2);
      const m = new T.Mesh(g, fmat);
      m.position.set(x, -0.08, z);
      m.receiveShadow = true;
      scene.add(m);
    };
    mk(far * 2, far - oz, 0, (far + oz) / 2);          // 南
    mk(far * 2, far - oz, 0, -(far + oz) / 2);         // 北
    mk(far - ox, oz * 2, (far + ox) / 2, 0);           // 东
    mk(far - ox, oz * 2, -(far + ox) / 2, 0);          // 西
    // 城河外沿到地面的草土带
    const belt = new T.Mesh(ringRect(moat.xOut, moat.zOut, moat.xOut + 40, moat.zOut + 40, -0.04), fmat);
    belt.receiveShadow = true; scene.add(belt);
    return cityMesh;
  }

  /* ------------------------- 场地细部（御花园铺地等） ------------------------- */
  ENV.decorate = function (scene) {
    // 御花园：卵石/砖铺地 + 苔痕
    FC.tex.define('gardenGround', 512, 512, (x, W, H) => {
      x.fillStyle = '#6b6355'; x.fillRect(0, 0, W, H);
      const rng = M.rng(4242);
      for (let i = 0; i < 5200; i++) {
        const g = 90 + rng() * 70;
        x.fillStyle = `rgba(${g | 0},${g * 0.94 | 0},${g * 0.82 | 0},${0.12 + rng() * 0.25})`;
        x.beginPath(); x.arc(rng() * W, rng() * H, 1 + rng() * 4.5, 0, 7); x.fill();
      }
      // 石子路：十字与环
      x.strokeStyle = 'rgba(150,144,130,.75)';
      x.lineWidth = 26;
      x.beginPath(); x.moveTo(W * 0.5, 0); x.lineTo(W * 0.5, H); x.stroke();
      x.beginPath(); x.moveTo(0, H * 0.5); x.lineTo(W, H * 0.5); x.stroke();
      x.strokeStyle = 'rgba(120,116,104,.55)'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(W * 0.5, 0); x.lineTo(W * 0.5, H); x.stroke();
      x.beginPath(); x.moveTo(0, H * 0.5); x.lineTo(W, H * 0.5); x.stroke();
      // 苔痕
      for (let i = 0; i < 70; i++) {
        x.fillStyle = `rgba(74,92,58,${0.05 + rng() * 0.14})`;
        x.beginPath(); x.arc(rng() * W, rng() * H, 8 + rng() * 42, 0, 7); x.fill();
      }
    }, 16, 16);
    const gm = new T.MeshStandardMaterial({ map: FC.tex.gardenGround.map, roughness: 0.92 });
    const gg = new T.PlaneGeometry(128, 136);
    FC.util.worldUV(gg); gg.rotateX(-Math.PI / 2);
    const garden = new T.Mesh(gg, gm);
    garden.position.set(0, 0.07, -286);
    garden.receiveShadow = true;
    garden.name = 'gardenGround';
    scene.add(garden);
  };
  /* ------------------------- 创建环境 ------------------------- */
  ENV.create = function (renderer, scene) {
    defineTextures();
    const sky = makeSkyMesh();
    scene.add(sky);
    const moat = L.moat;

    // 光照
    const sun = new T.DirectionalLight(0xffe6c0, 2.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const S = 460;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 200, far: 4200 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.9;
    sun.shadow.radius = 1.4;
    scene.add(sun);
    scene.add(sun.target);

    const hemi = new T.HemisphereLight(0xb6d0ea, 0x4a3e30, 0.85);
    scene.add(hemi);
    const amb = new T.AmbientLight(0xffd8a8, 0.12);
    scene.add(amb);
    const moon = new T.DirectionalLight(0x93a8cc, 0.0);
    moon.position.set(-600, 900, -400);
    scene.add(moon);

    const ground = buildGround(scene, moat);
    const waterMat = buildWater(scene, moat);

    // 云影
    const cloudTex = FC.tex.cloudShadow.map;
    cloudTex.wrapS = cloudTex.wrapT = T.RepeatWrapping;
    const cloudMat = new T.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false,
      alphaMap: cloudTex, fog: false,
    });
    const cloudPlane = new T.Mesh(new T.PlaneGeometry(1500, 1500), cloudMat);
    cloudPlane.rotation.x = -Math.PI / 2;
    cloudPlane.position.y = 0.22;
    cloudPlane.renderOrder = 2;
    scene.add(cloudPlane);
    cloudTex.repeat.set(1 / 900, 1 / 900);

    // 雾
    scene.fog = new T.Fog(0xd8c3a8, 900, 4200);

    // 环境反射（PMREM）：随时间刷新
    let pmrem = null, envRT = null, envTimer = 0;
    const envScene = new T.Scene();
    const envSky = makeSkyMesh();
    envScene.add(envSky);
    envSky.material.uniforms.uCloud.value = 0.35;
    function refreshEnv() {
      try {
        if (!pmrem) pmrem = new T.PMREMGenerator(renderer);
        if (envRT) envRT.dispose();
        const u = sky.material.uniforms;
        const e = envSky.material.uniforms;
        e.uTop.value.copy(u.uTop.value); e.uHor.value.copy(u.uHor.value);
        e.uSunColor.value.copy(u.uSunColor.value); e.uSunDir.value.copy(u.uSunDir.value);
        e.uSunI.value = Math.min(2, u.uSunI.value); e.uStars.value = u.uStars.value * 0.5;
        envRT = pmrem.fromScene(envScene, 0.04, 1, 10000);
        scene.environment = envRT.texture;
      } catch (err) { console.warn('PMREM failed', err); }
    }
    refreshEnv();

    const state = {
      t: 0.725, cloud: 1.0, time: 0,
      sunDir: new T.Vector3(0, 1, 0),
      night: 0,
    };

    function setTimeOfDay(t) {
      state.t = M.clamp(t, 0, 1);
      const k = sampleKeys(state.t);
      const u = sky.material.uniforms;
      u.uTop.value.copy(k.top);
      u.uHor.value.copy(k.hor);
      u.uSunColor.value.copy(k.sun);
      u.uStars.value = k.star;
      u.uSunI.value = k.sunI;
      // 太阳方位：日出东 (+x) → 正午南 (+z) → 日落西 (-x)
      const dayU = M.clamp((state.t - 0.235) / 0.60, 0, 1);
      const phi = Math.PI * dayU;
      const el = Math.sin(dayU * Math.PI) * M.deg(58) + M.deg(4);
      const dir = new T.Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el) * 0.92);
      dir.normalize();
      state.sunDir.copy(dir);
      u.uSunDir.value.copy(dir);
      sun.position.copy(dir).multiplyScalar(1600);
      sun.target.position.set(0, 0, 0);
      sun.color.copy(k.sun);
      sun.intensity = k.sunI;
      hemi.color.copy(k.hs); hemi.groundColor.copy(k.hg); hemi.intensity = k.hi;
      amb.color.copy(k.sun); amb.intensity = k.amb;
      scene.fog.color.copy(k.fog);
      scene.fog.near = 620 - k.sunI * 60;
      scene.fog.far = 2700;
      renderer.toneMappingExposure = k.exp;
      state.night = M.smoothstep(0.55, 0.95, k.star + (1 - M.clamp(k.sunI / 2, 0, 1)) * 0.7);
      moon.intensity = 0.30 * state.night;
      // 水面颜色
      waterMat.color.copy(k.hor).multiplyScalar(0.22).lerp(new T.Color(0x1d3236), 0.55);
      waterMat.envMapIntensity = 0.5 + 0.9 * (1 - state.night);
      cloudMat.opacity = 0.16 * (1 - state.night * 0.6) * state.cloud;
      // 夜间门/窗发光
      const glow = M.smoothstep(0.35, 0.9, state.night);
      const door = FC.mats.get('door'), win = FC.mats.get('window');
      for (const m of [door, win]) {
        if (!m.emissiveMap) { m.emissiveMap = m.map; m.emissive = new T.Color(0xffb35c); }
        m.emissiveIntensity = glow * 0.55;
      }
      FC.mats.get('lantern').emissiveIntensity = 0.4 + glow * 2.4;
      // 地面颜色随光变化（夜间压暗）
      ground.material.color.setScalar(1.0);
      clearTimeout(envTimer);
      envTimer = setTimeout(refreshEnv, 260);
    }

    ENV.update = function (dt) {
      state.time += dt;
      sky.position.copy(mainCamera ? mainCamera.position : new T.Vector3());
      sky.material.uniforms.uTime.value = state.time;
      const T_ = state.time;
      // 水面微动
      FC.tex.waterNormal.map.offset.set(T_ * 0.006, T_ * 0.004);
      if (waterMat.normalMap) waterMat.normalMap.offset.set(T_ * 0.006, T_ * 0.004);
      // 云影漂移
      cloudTex.offset.set(T_ * 0.0018, -T_ * 0.0011);
      // 日光角度随时间轻微移动（默认黄昏时可用）
    };
    let mainCamera = null;
    ENV.setCamera = (cam) => { mainCamera = cam; };
    ENV.setTimeOfDay = setTimeOfDay;
    ENV.setCloud = (v) => { state.cloud = v ? 1 : 0; cloudMat.visible = !!v; sky.material.uniforms.uCloud.value = v ? 1.0 : 0.0; };
    ENV.refreshEnv = refreshEnv;
    ENV.sun = sun;
    ENV.sky = sky;
    ENV.state = state;
    ENV.setTimeOfDay(0.725);
    // 初始云量
    sky.material.uniforms.uCloud.value = 1.0;
    return ENV;
  };
})();









