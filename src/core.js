/* =========================================================================
   紫禁城 · 三维复原  —  core.js
   基础层：命名空间 / 布局常量 / 程序化纹理 / 材质 / 几何合并 / 工具
   坐标系： +x 东，+z 南，-z 北，y 上。原点 = 太和殿中心投影。
   单位：米。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE;
  // r149：启用色彩管理，使十六进制颜色按 sRGB 解释并转到线性空间，避免画面发白
  if (T.ColorManagement) T.ColorManagement.legacyMode = false;
  const FC = (window.FC = window.FC || {});
  FC.T = T;

  /* ---------------- 数学工具 ---------------- */
  const M = (FC.math = {
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    smooth: (t) => t * t * (3 - 2 * t),
    smoothstep: (a, b, x) => { const t = M.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
    deg: (d) => (d * Math.PI) / 180,
    rng: (seed) => {
      let s = seed >>> 0;
      return function () {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
  });
  FC.rng = M.rng(0x5e7a1c3d);
  FC.rr = (a, b) => a + (b - a) * FC.rng();

  /* ---------------- 布局常量（各模块共用，禁止各自改动） ---------------- */
  FC.L = {
    axisZ: {
      wumen: 480,          // 午门（南城墙中）
      taihemenRiver: 330,  // 内金水河
      taihemen: 270,       // 太和门
      squareS: 250,        // 太和殿广场南界（太和门北）
      terraceS: 130,       // 三台南沿
      terraceN: 2,         // 三台北沿
      taihedian: 88,       // 太和殿
      zhonghedian: 55,     // 中和殿
      baohedian: 24,       // 保和殿
      qianqingmen: -40,    // 乾清门
      qinggongSquare: -40,
      qianqinggong: -105,  // 乾清宫
      jiaotaidian: -140,   // 交泰殿
      kunninggong: -176,   // 坤宁宫
      kunningmen: -216,    // 坤宁门
      gardenS: -216,       // 御花园南界
      gardenN: -356,       // 御花园北界
      shenwumen: -480,     // 神武门（北城墙中）
    },
    city: {
      w: 753, d: 961,      // 东西 × 南北（城墙中线）
      wallH: 9.9, wallBase: 8.6, wallTop: 7.0,
      moatW: 52, moatGap: 18,
      corner: { x: 376.5, z: 480.5 },
    },
    terrace: { w: 130, d: 128, h: 8.1, tiers: 3 }, // 三台
    plaza: { halfW: 105 },                            // 太和殿广场半宽
    river: { z: 330, halfD: 6, halfW: 95, y: -2.0 },  // 内金水河（简化直河）
    moat: { xIn: 398.8, xOut: 450.8, zIn: 502.8, zOut: 554.8, y: -2.6 }, // 护城河
    sideZones: { x: 205, z: 250 },                    // 东西六宫中心大致
  };
  const L = FC.L;

  /* ---------------- 调色板 ---------------- */
  FC.P = {
    gold: 0xc9a24a,
    goldBright: 0xe8c46a,
    goldDark: 0x8a6820,
    red: 0x9c2f24,
    redDark: 0x6f1f18,
    redBright: 0xb03a2a,
    column: 0xa32b1f,
    marble: 0xd9d4c6,
    marbleShade: 0xb8b2a4,
    stone: 0x8a8578,
    ground: 0x7d7a70,
    paintBlue: 0x1c3f66,
    paintGreen: 0x1c5a4a,
    paintGold: 0xc9a24a,
    woodDark: 0x4a221a,
    bronze: 0x7a5f36,
    water: 0x2e4a52,
    tile: 0xc99a33,
    sky: 0x9ec4e8,
  };

  /* ---------------- 几何合并 ---------------- */
  function ensureAttr(geo, name, size, fill) {
    if (geo.getAttribute(name)) return;
    const n = geo.getAttribute('position').count;
    geo.setAttribute(name, new T.BufferAttribute(new Float32Array(n * size).fill(fill), size));
  }
  function mergeGeos(list) {
    if (!list.length) return null;
    let vTotal = 0, iTotal = 0;
    for (const g of list) {
      if (!g) continue;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      ensureAttr(g, 'uv', 2, 0);
      ensureAttr(g, 'color', 3, 1);
      const vc = g.getAttribute('position').count;
      vTotal += vc;
      iTotal += g.index ? g.index.count : vc;
    }
    const pos = new Float32Array(vTotal * 3), nor = new Float32Array(vTotal * 3),
      uv = new Float32Array(vTotal * 2), col = new Float32Array(vTotal * 3);
    const idx = new Uint32Array(iTotal);
    let vo = 0, io = 0;
    for (const g of list) {
      if (!g) continue;
      const p = g.getAttribute('position'), n = g.getAttribute('normal'),
        u = g.getAttribute('uv'), c = g.getAttribute('color');
      pos.set(p.array.subarray(0, p.count * 3), vo * 3);
      nor.set(n.array.subarray(0, n.count * 3), vo * 3);
      uv.set(u.array.subarray(0, u.count * 2), vo * 2);
      col.set(c.array.subarray(0, c.count * 3), vo * 3);
      if (g.index) {
        const ia = g.index.array;
        for (let k = 0; k < ia.length; k++) idx[io + k] = ia[k] + vo;
        io += ia.length;
      } else {
        for (let k = 0; k < p.count; k++) idx[io + k] = vo + k;
        io += p.count;
      }
      vo += p.count;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.setIndex(new T.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  }
  FC.util = FC.util || {};
  FC.util.mergeGeos = mergeGeos;

  /* ---------------- 世界坐标 UV（米制，配合材质 map.repeat=1/period） ---------------- */
  function boxGeo(w, h, d, metersUV = true) {
    const g = new T.BoxGeometry(w, h, d);
    if (metersUV) worldUV(g);
    return g;
  }
  // 依据法线选择投影平面，UV 以米为单位
  function worldUV(g) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      if (nx >= ny && nx >= nz) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
      else if (ny >= nx && ny >= nz) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
      else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }
  FC.util.worldUV = worldUV;
  FC.util.boxGeo = boxGeo;

  // 圆柱：UV u = 弧长（米），v = 高度（米）
  function cylGeo(rTop, rBot, h, seg, openEnded = false) {
    const g = new T.CylinderGeometry(rTop, rBot, h, seg, 1, openEnded);
    const p = g.getAttribute('position');
    const uv = new Float32Array(p.count * 2);
    const r = Math.max(rTop, rBot);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      uv[i * 2] = Math.atan2(x, z) * r;
      uv[i * 2 + 1] = p.getY(i);
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }
  FC.util.cylGeo = cylGeo;

  /* ---------------- Batch：按材质合并静态几何 ---------------- */
  class Batch {
    constructor() { this.buckets = new Map(); this.mats = []; this.tx = 0; this.tz = 0; this._offStack = []; }
    pushOffset(x, z) { this._offStack.push([this.tx, this.tz]); this.tx += x || 0; this.tz += z || 0; return this; }
    popOffset() { const s = this._offStack.pop(); if (s) { this.tx = s[0]; this.tz = s[1]; } return this; }
    bucket(key) {
      let b = this.buckets.get(key);
      if (!b) {
        const mat = FC.mats.get(key);
        b = { mat, geos: [], key };
        this.buckets.set(key, b);
        this.mats.push(b);
      }
      return b;
    }
    add(key, geo, matrix) {
      if (!geo) return;
      if (matrix) geo.applyMatrix4(matrix);
      if (this.tx || this.tz) geo.translate(this.tx, 0, this.tz);
      this.bucket(key).geos.push(geo);
      return this;
    }
    box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, metersUV = true) {
      const g = boxGeo(w, h, d, metersUV);
      const m = new T.Matrix4();
      m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      if (this.tx || this.tz) g.translate(this.tx, 0, this.tz);
      this.bucket(key).geos.push(g);
      return this;
    }
    cyl(key, rTop, rBot, h, seg, x, y, z, ry = 0, rx = 0, rz = 0, open = false) {
      const g = cylGeo(rTop, rBot, h, seg, open);
      const m = new T.Matrix4();
      m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      if (this.tx || this.tz) g.translate(this.tx, 0, this.tz);
      this.bucket(key).geos.push(g);
      return this;
    }
    extra(mesh) { (this.extras = this.extras || []).push(mesh); return this; }
    finish(parent, opts = {}) {
      const meshes = [];
      if (this.extras) {
        for (const m of this.extras) { m.castShadow = false; parent.add(m); meshes.push(m); }
        this.extras = null;
      }
      for (const b of this.mats) {
        const geo = mergeGeos(b.geos);
        if (!geo) continue;
        const mesh = new T.Mesh(geo, b.mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (opts.noShadow) mesh.castShadow = false;
        mesh.name = 'batch_' + b.key;
        parent.add(mesh);
        meshes.push(mesh);
      }
      this.buckets.clear(); this.mats.length = 0;
      return meshes;
    }
  }
  FC.Batch = Batch;

  /* ---------------- 矩阵工具 ---------------- */
  FC.util.mat = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) =>
    new T.Matrix4().compose(new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
      new T.Vector3(s, s, s));
  // 两点之间的方梁（用于脊、栏杆扶手等）
  FC.util.beamBetween = function (a, b, w, h, key, batch) {
    const dir = new T.Vector3().subVectors(b, a);
    const len = dir.length();
    const g = boxGeo(w, h, len, true);
    const m = new T.Matrix4();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir.clone().normalize());
    m.compose(new T.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    if (batch) batch.add(key, g); else return g;
  };

  /* =========================================================================
     程序化纹理
     ========================================================================= */
  const TEX = {};
  const texCache = {};
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function ctex(canvas, srgb, periodW, periodH) {
    const t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = FC.maxAniso || 8;
    t.encoding = srgb ? T.sRGBEncoding : T.LinearEncoding;
    if (periodW) t.repeat.set(1 / periodW, 1 / periodH);
    t.needsUpdate = true;
    return t;
  }
  function noiseFill(ctx, w, h, amount, alpha) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (FC.rng() - 0.5) * amount;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
      if (alpha !== undefined) d[i + 3] = alpha;
    }
    ctx.putImageData(img, 0, 0);
  }
  function vgrad(ctx, w, h, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    for (const s of stops) g.addColorStop(s[0], s[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  // 绘制卷云/龙纹线条（用于彩画、御路石雕）
  function curl(ctx, x, y, r, turns, dir, lw, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = t * Math.PI * 2 * turns * dir + dir * 1.2;
      const rr = r * (1 - t * 0.82);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }
  const TEXLIB = {
    /* ---- 黄琉璃瓦：颜色 + 凹凸 ---- */
    tile: () => {
      const W = 512, H = 512, cols = 8, rows = 8;
      const c = makeCanvas(W, H), x = c.getContext('2d');
      const b = makeCanvas(W, H), bx = b.getContext('2d');
      const cw = W / cols, rh = H / rows;
      const rng = M.rng(11);
      // 底：瓦沟阴影
      x.fillStyle = '#6d4d12'; x.fillRect(0, 0, W, H);
      bx.fillStyle = '#303030'; bx.fillRect(0, 0, W, H);
      for (let i = 0; i < cols; i++) {
        const x0 = i * cw;
        const light = 0.92 + rng() * 0.16;
        // 筒瓦：圆弧高光
        const g = x.createLinearGradient(x0, 0, x0 + cw, 0);
        g.addColorStop(0.0, '#6a4a11');
        g.addColorStop(0.12, '#a97c22');
        g.addColorStop(0.38, `rgba(${235 * light | 0},${196 * light | 0},${98 * light | 0},1)`);
        g.addColorStop(0.55, `rgba(${214 * light | 0},${168 * light | 0},${68 * light | 0},1)`);
        g.addColorStop(0.82, '#8f6518');
        g.addColorStop(1.0, '#5f430f');
        x.fillStyle = g; x.fillRect(x0 + 1, 0, cw - 2, H);
        // 瓦缝暗线
        x.fillStyle = 'rgba(52,36,8,.75)';
        x.fillRect(x0, 0, 1.6, H);
        x.fillRect(x0 + cw - 1.6, 0, 1.6, H);
        // 凹凸：圆弧
        const bg = bx.createLinearGradient(x0, 0, x0 + cw, 0);
        bg.addColorStop(0, '#1a1a1a');
        bg.addColorStop(0.42, '#e0e0e0');
        bg.addColorStop(0.62, '#b0b0b0');
        bg.addColorStop(1, '#1a1a1a');
        bx.fillStyle = bg; bx.fillRect(x0, 0, cw, H);
        // 横向瓦头搭接
        for (let j = 0; j < rows; j++) {
          const y0 = j * rh;
          x.fillStyle = 'rgba(72,50,10,.22)';
          x.fillRect(x0 + 1, y0, cw - 2, 2.2);
          x.fillStyle = 'rgba(255,232,160,.16)';
          x.fillRect(x0 + 1, y0 + 3.4, cw - 2, 2.0);
          bx.fillStyle = 'rgba(0,0,0,.34)'; bx.fillRect(x0, y0, cw, 3);
          // 每片瓦的独立色差
          if (rng() > 0.5) {
            x.fillStyle = `rgba(${180 + rng() * 60 | 0},${130 + rng() * 50 | 0},${40 + rng() * 40 | 0},.16)`;
            x.fillRect(x0 + 1, y0, cw - 2, rh);
          }
        }
      }
      // 高处污渍与反光不匀
      for (let i = 0; i < 260; i++) {
        const px = rng() * W, py = rng() * H, r = 1 + rng() * 9;
        x.fillStyle = `rgba(60,42,10,${0.02 + rng() * 0.05})`;
        x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      }
      return { map: ctex(c, true, 3.4, 4.0), bump: ctex(b, false, 3.4, 4.0) };
    },

    /* ---- 檐口勾头滴水条带（贴图 + 透明） ---- */
    tileEnd: () => {
      const W = 512, H = 128, n = 8;
      const c = makeCanvas(W, H), x = c.getContext('2d');
      x.clearRect(0, 0, W, H);
      const step = W / n;
      for (let i = 0; i < n; i++) {
        const x0 = i * step;
        if (i % 2 === 0) {
          // 勾头：圆瓦当
          x.fillStyle = '#c79a30';
          x.beginPath(); x.arc(x0 + step / 2, H * 0.34, step * 0.42, 0, 7); x.fill();
          x.strokeStyle = '#7d5a12'; x.lineWidth = 2.5; x.stroke();
          x.fillStyle = '#8a6414';
          x.beginPath(); x.arc(x0 + step / 2, H * 0.34, step * 0.2, 0, 7); x.fill();
          x.fillStyle = '#e8c672';
          x.beginPath(); x.arc(x0 + step / 2 - step * 0.09, H * 0.29, step * 0.1, 0, 7); x.fill();
        } else {
          // 滴水：如意形
          x.fillStyle = '#bb9130';
          x.beginPath();
          x.moveTo(x0 + 2, H * 0.08);
          x.lineTo(x0 + step - 2, H * 0.08);
          x.lineTo(x0 + step * 0.62, H * 0.62);
          x.quadraticCurveTo(x0 + step * 0.5, H * 0.74, x0 + step * 0.38, H * 0.62);
          x.closePath(); x.fill();
          x.strokeStyle = 'rgba(90,62,10,.7)'; x.lineWidth = 2; x.stroke();
        }
        x.fillStyle = 'rgba(70,48,8,.6)';
        x.fillRect(x0, 0, 1.5, H);
      }
      return { map: ctex(c, true, 2.2, 0.55) };
    },

    /* ---- 红宫墙 ---- */
    redWall: () => {
      const W = 512, H = 512, c = makeCanvas(W, H), x = c.getContext('2d');
      vgrad(x, W, H, [[0, '#a03a2b'], [0.55, '#943226'], [1, '#7e2a20']]);
      const rng = M.rng(7);
      for (let i = 0; i < 9000; i++) {
        x.fillStyle = `rgba(${rng() > 0.5 ? '255,205,170' : '50,18,12'},${rng() * 0.05})`;
        x.fillRect(rng() * W, rng() * H, 1 + rng() * 3, 1 + rng() * 3);
      }
      // 竖向雨痕
      for (let i = 0; i < 60; i++) {
        const px = rng() * W, w = 2 + rng() * 12, h = 60 + rng() * 300;
        const g = x.createLinearGradient(0, H - h, 0, H);
        g.addColorStop(0, 'rgba(60,22,16,0)');
        g.addColorStop(1, `rgba(58,20,14,${0.06 + rng() * 0.1})`);
        x.fillStyle = g; x.fillRect(px, H - h, w, h);
      }
      // 底部返潮
      const g2 = x.createLinearGradient(0, H * 0.72, 0, H);
      g2.addColorStop(0, 'rgba(40,14,10,0)');
      g2.addColorStop(1, 'rgba(38,12,9,.35)');
      x.fillStyle = g2; x.fillRect(0, H * 0.72, W, H * 0.28);
      return { map: ctex(c, true, 4.5, 4.5) };
    },

    /* ---- 汉白玉 ---- */
    marble: () => {
      const W = 512, H = 512, c = makeCanvas(W, H), x = c.getContext('2d');
      vgrad(x, W, H, [[0, '#e2ded2'], [1, '#cdc7b8']]);
      const rng = M.rng(23);
      // 石纹
      x.globalAlpha = 0.5;
      for (let i = 0; i < 34; i++) {
        x.strokeStyle = `rgba(${120 + rng() * 40 | 0},${115 + rng() * 40 | 0},${105 + rng() * 40 | 0},${0.04 + rng() * 0.07})`;
        x.lineWidth = 0.6 + rng() * 2.4;
        x.beginPath();
        let px = rng() * W, py = rng() * H;
        x.moveTo(px, py);
        for (let k = 0; k < 7; k++) {
          px += (rng() - 0.5) * 120; py += (rng() - 0.3) * 90;
          x.quadraticCurveTo(px + (rng() - 0.5) * 60, py + (rng() - 0.5) * 60, px, py);
        }
        x.stroke();
      }
      x.globalAlpha = 1;
      // 石缝
      x.strokeStyle = 'rgba(95,92,84,.35)'; x.lineWidth = 1.4;
      for (let i = 0; i <= 2; i++) {
        x.beginPath(); x.moveTo((i * W) / 2, 0); x.lineTo((i * W) / 2, H); x.stroke();
        x.beginPath(); x.moveTo(0, (i * H) / 2); x.lineTo(W, (i * H) / 2); x.stroke();
      }
      // 污渍
      for (let i = 0; i < 120; i++) {
        x.fillStyle = `rgba(110,105,92,${0.02 + rng() * 0.05})`;
        x.beginPath(); x.arc(rng() * W, rng() * H, 2 + rng() * 16, 0, 7); x.fill();
      }
      return { map: ctex(c, true, 3.0, 3.0) };
    },

    /* ---- 金砖地面 ---- */
    ground: () => {
      const W = 512, H = 512, N = 4, c = makeCanvas(W, H), x = c.getContext('2d');
      const rng = M.rng(31);
      x.fillStyle = '#4e4c45'; x.fillRect(0, 0, W, H);
      const s = W / N;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const v = 0.82 + rng() * 0.3;
        x.fillStyle = `rgb(${112 * v | 0},${109 * v | 0},${100 * v | 0})`;
        x.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        // 每块砖内部斑驳
        for (let k = 0; k < 26; k++) {
          x.fillStyle = `rgba(${rng() > 0.5 ? '170,165,150' : '60,58,52'},${rng() * 0.08})`;
          x.fillRect(i * s + rng() * s, j * s + rng() * s, 2 + rng() * 22, 1 + rng() * 8);
        }
        x.strokeStyle = 'rgba(38,37,33,.5)'; x.lineWidth = 2;
        x.strokeRect(i * s + 1, j * s + 1, s - 2, s - 2);
      }
      return { map: ctex(c, true, 4.0, 4.0) };
    },

    /* ---- 和玺彩画：额枋条带 ---- */
    paint: () => {
      const W = 1024, H = 256, c = makeCanvas(W, H), x = c.getContext('2d');
      // 底色：青绿分段
      x.fillStyle = '#173a5c'; x.fillRect(0, 0, W, H);
      // 上下金边
      x.fillStyle = '#c9a24a'; x.fillRect(0, 0, W, 7); x.fillRect(0, H - 7, W, 7);
      x.fillStyle = '#8a6414'; x.fillRect(0, 7, W, 2); x.fillRect(0, H - 9, W, 2);
      // 一个重复单元：箍头 | 藻头 | 枋心 | 藻头 | 箍头
      const drawUnit = (ox, uw) => {
        const P = (a) => ox + a * uw;
        // 箍头
        x.fillStyle = '#1b5d4b';
        x.fillRect(P(0.0), 0, uw * 0.05, H);
        x.fillStyle = '#c9a24a';
        x.fillRect(P(0.05), 0, uw * 0.008, H);
        // 藻头（青绿相间 + 卷云）
        x.fillStyle = '#1b5d4b';
        x.fillRect(P(0.058), 9, uw * 0.17, H - 18);
        x.fillStyle = '#123a5a';
        x.fillRect(P(0.228), 9, uw * 0.12, H - 18);
        for (let i = 0; i < 4; i++) {
          curl(x, P(0.075 + i * 0.042), H * 0.5, H * 0.30, 1.6, i % 2 ? 1 : -1, 5, 'rgba(201,162,74,.92)');
        }
        for (let i = 0; i < 3; i++) {
          curl(x, P(0.252 + i * 0.038), H * 0.5, H * 0.24, 1.4, i % 2 ? -1 : 1, 4, 'rgba(214,182,110,.9)');
        }
        // 枋心：深青底 + 金龙
        x.fillStyle = '#0f2f4d';
        x.fillRect(P(0.352), 3, uw * 0.296, H - 6);
        x.strokeStyle = '#c9a24a'; x.lineWidth = 6;
        x.strokeRect(P(0.352), 3, uw * 0.296, H - 6);
        // 简化的行龙：S 形躯干 + 头 + 爪
        x.save();
        x.translate(P(0.5), H * 0.5);
        x.strokeStyle = '#e2c078'; x.lineWidth = 9; x.lineCap = 'round';
        x.beginPath();
        x.moveTo(-uw * 0.12, 14);
        x.bezierCurveTo(-uw * 0.07, -26, uw * 0.04, 30, uw * 0.09, -12);
        x.bezierCurveTo(uw * 0.115, -28, uw * 0.105, -34, uw * 0.085, -38);
        x.stroke();
        // 龙爪
        x.lineWidth = 5;
        for (const s of [-1, 1]) {
          x.beginPath(); x.moveTo(-uw * 0.045, 2);
          x.quadraticCurveTo(-uw * 0.06, 22 * s, -uw * 0.082, 26 * s); x.stroke();
          x.beginPath(); x.moveTo(uw * 0.03, 0);
          x.quadraticCurveTo(uw * 0.02, 20 * s, uw * 0.002, 24 * s); x.stroke();
        }
        // 龙头
        x.fillStyle = '#e8c884';
        x.beginPath(); x.arc(uw * 0.088, -40, 9, 0, 7); x.fill();
        x.fillStyle = '#0f2f4d';
        x.beginPath(); x.arc(uw * 0.088, -40, 3.4, 0, 7); x.fill();
        // 云
        for (let i = 0; i < 5; i++) {
          curl(x, (FC.rng() - 0.5) * uw * 0.24, (FC.rng() - 0.5) * H * 0.5, 12 + FC.rng() * 8, 1.3, FC.rng() > 0.5 ? 1 : -1, 2.6, 'rgba(160,200,220,.5)');
        }
        x.restore();
      };
      drawUnit(0, W / 2);
      drawUnit(W / 2, W / 2);
      return { map: ctex(c, true, 6.0, 1.5) };
    },

    /* ---- 斗拱层（透明镂空，贴图自带小构件剪影） ---- */
    dougong: () => {
      const W = 512, H = 256, c = makeCanvas(W, H), x = c.getContext('2d');
      x.clearRect(0, 0, W, H);
      const units = 4, uw = W / units;
      for (let u = 0; u < units; u++) {
        const ox = u * uw;
        // 垫板/枋底
        x.fillStyle = '#123a5a'; x.fillRect(ox, H * 0.78, uw, H * 0.22);
        x.fillStyle = '#c9a24a'; x.fillRect(ox, H * 0.78, uw, 4);
        // 坐斗
        const cx = ox + uw / 2;
        x.fillStyle = '#2b7d68';
        x.fillRect(cx - uw * 0.09, H * 0.55, uw * 0.18, H * 0.26);
        x.fillStyle = 'rgba(201,162,74,.9)';
        x.fillRect(cx - uw * 0.09, H * 0.55, uw * 0.18, 2.6);
        // 翘 / 昂（向两侧伸展，带卷杀）
        for (const s of [-0.5, 0.5]) {
          x.save();
          x.translate(cx, H * 0.52);
          x.scale(1, 1);
          x.rotate(s * 0.22);
          x.fillStyle = '#2f8571';
          roundRect(x, -uw * 0.02, -H * 0.13, uw * 0.5 * (s > 0 ? 1 : -1), H * 0.11, 4);
          x.fill();
          x.restore();
          x.save();
          x.translate(cx, H * 0.43);
          x.rotate(-s * 0.35);
          x.fillStyle = '#3a9a83';
          roundRect(x, 0, -H * 0.05, uw * 0.42 * s, H * 0.09, 3);
          x.fill();
          // 昂嘴
          x.fillStyle = '#d9b263';
          x.beginPath();
          x.moveTo(uw * 0.42 * s, -H * 0.05);
          x.lineTo(uw * 0.5 * s, H * 0.0);
          x.lineTo(uw * 0.42 * s, H * 0.02);
          x.closePath(); x.fill();
          x.restore();
        }
        // 栱（横木层）
        for (let k = 0; k < 3; k++) {
          const ww = uw * (0.66 - k * 0.1), yy = H * (0.46 - k * 0.115);
          x.fillStyle = k % 2 ? '#2b7d68' : '#26637d';
          x.fillRect(cx - ww / 2, yy - H * 0.045, ww, H * 0.075);
          x.fillStyle = 'rgba(201,162,74,.85)';
          x.fillRect(cx - ww / 2, yy - H * 0.045, ww, 2.4);
          // 升
          x.fillStyle = '#2b705e';
          x.fillRect(cx - ww / 2 - 5, yy - H * 0.055, 10, H * 0.05);
          x.fillRect(cx + ww / 2 - 5, yy - H * 0.055, 10, H * 0.05);
        }
        // 柱头小斗
        x.fillStyle = '#2b7d68';
        x.fillRect(cx - 8, H * 0.22, 16, H * 0.1);
        x.fillStyle = '#c9a24a'; x.fillRect(cx - 8, H * 0.22, 16, 2.4);
      }
      return { map: ctex(c, true, 4.8, 1.7), alpha: true };
    },

    /* ---- 三交六椀菱花隔扇门 ---- */
    door: () => {
      const W = 512, H = 1024, c = makeCanvas(W, H), x = c.getContext('2d');
      // 边框
      x.fillStyle = '#5e1a13'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#3d100c'; x.fillRect(14, 14, W - 28, H - 28);
      // 上段：菱花格心
      const gx = 30, gy = 30, gw = W - 60, gh = H * 0.66;
      x.fillStyle = '#241310'; x.fillRect(gx, gy, gw, gh);
      // 斜方格（三交六椀）
      x.save();
      x.beginPath(); x.rect(gx, gy, gw, gh); x.clip();
      x.strokeStyle = '#c9a24a'; x.lineWidth = 5; x.globalAlpha = 0.95;
      const step = 46;
      for (let d = -H; d < W + H; d += step) {
        x.beginPath(); x.moveTo(gx + d, gy); x.lineTo(gx + d - gh, gy + gh); x.stroke();
        x.beginPath(); x.moveTo(gx + d, gy); x.lineTo(gx + d + gh, gy + gh); x.stroke();
      }
      // 六椀小花
      x.globalAlpha = 1;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 11; j++) {
        const cx = gx + 30 + i * 60, cy = gy + 30 + j * 60;
        x.strokeStyle = 'rgba(201,162,74,.55)'; x.lineWidth = 2.5;
        x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.stroke();
        x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.stroke();
      }
      x.restore();
      // 绦环板
      x.fillStyle = '#5e1a13'; x.fillRect(gx, gy + gh + 12, gw, H * 0.06);
      x.strokeStyle = '#c9a24a'; x.lineWidth = 4;
      x.strokeRect(gx + 20, gy + gh + 26, gw - 40, H * 0.06 - 34);
      // 下段裙板：浮雕云龙
      const sy = gy + gh + H * 0.09;
      x.fillStyle = '#4a150f'; x.fillRect(gx, sy, gw, H - sy - 30);
      x.strokeStyle = '#8a5a20'; x.lineWidth = 6;
      x.strokeRect(gx + 26, sy + 26, gw - 52, H - sy - 82);
      x.save();
      x.translate(gx + gw / 2, sy + (H - sy) / 2 - 10);
      curl(x, 0, 0, 52, 2.0, 1, 7, 'rgba(201,162,74,.62)');
      curl(x, 0, 0, 52, 2.0, -1, 7, 'rgba(201,162,74,.62)');
      x.strokeStyle = 'rgba(201,162,74,.7)'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(-180, 40); x.bezierCurveTo(-60, -70, 60, 80, 180, -20); x.stroke();
      x.restore();
      return { map: ctex(c, true) };
    },

    /* ---- 槛窗 ---- */
    window: () => {
      const W = 512, H = 512, c = makeCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = '#5e1a13'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#221310'; x.fillRect(20, 20, W - 40, H - 40);
      x.save();
      x.beginPath(); x.rect(20, 20, W - 40, H - 40); x.clip();
      x.strokeStyle = '#c9a24a'; x.lineWidth = 6;
      const step = 58;
      for (let d = -H; d < W + H; d += step) {
        x.beginPath(); x.moveTo(d, 0); x.lineTo(d - H, H); x.stroke();
        x.beginPath(); x.moveTo(d, 0); x.lineTo(d + H, H); x.stroke();
      }
      x.restore();
      x.strokeStyle = '#3d100c'; x.lineWidth = 12; x.strokeRect(14, 14, W - 28, H - 28);
      return { map: ctex(c, true) };
    },

    /* ---- 山花（歇山端面） ---- */
    gable: () => {
      const W = 512, H = 512, c = makeCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = '#7d2419'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 500; i++) {
        x.fillStyle = `rgba(0,0,0,${FC.rng() * 0.05})`;
        x.fillRect(FC.rng() * W, FC.rng() * H, 3, 3);
      }
      // 金线绶带纹
      x.strokeStyle = 'rgba(201,162,74,.85)'; x.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        const y = H * (0.3 + i * 0.2);
        x.beginPath();
        for (let px = 0; px <= W; px += 16) {
          const py = y + Math.sin(px * 0.03 + i) * 26;
          if (!px) x.moveTo(px, py); else x.lineTo(px, py);
        }
        x.stroke();
      }
      for (let i = 0; i < 6; i++) curl(x, 60 + i * 78, H * 0.5, 30, 1.5, i % 2 ? 1 : -1, 3, 'rgba(201,162,74,.7)');
      return { map: ctex(c, true, 2.4, 2.4) };
    },

    /* ---- 屋脊（脊筒） ---- */
    ridge: () => {
      const W = 512, H = 128, c = makeCanvas(W, H), x = c.getContext('2d');
      vgrad(x, W, H, [[0, '#8d6415'], [0.35, '#c99a33'], [0.62, '#e0b95c'], [1, '#8a6214']]);
      const rng = M.rng(5);
      for (let i = 0; i < 14; i++) {
        const px = i * (W / 14);
        x.fillStyle = 'rgba(70,48,8,.5)'; x.fillRect(px, 0, 3, H);
        x.fillStyle = 'rgba(255,230,160,.3)'; x.fillRect(px + 4, 0, 2.5, H);
      }
      // 脊筒横向分段
      x.fillStyle = 'rgba(80,55,10,.45)';
      for (let i = 0; i < 8; i++) x.fillRect(0, i * (H / 8), W, 2);
      // 连珠
      for (let i = 0; i < 22; i++) {
        x.fillStyle = 'rgba(240,214,140,.55)';
        x.beginPath(); x.arc(i * 24 + 12, H * 0.5, 4.5, 0, 7); x.fill();
      }
      return { map: ctex(c, true, 3.2, 0.9) };
    },

    /* ---- 椽头彩画（檐下） ---- */
    rafter: () => {
      const W = 512, H = 128, c = makeCanvas(W, H), x = c.getContext('2d');
      x.fillStyle = '#123a5a'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 16; i++) {
        const cx = i * (W / 16) + W / 32;
        x.fillStyle = i % 2 ? '#1b5d4b' : '#20506e';
        x.beginPath(); x.arc(cx, H * 0.5, W / 40, 0, 7); x.fill();
        x.strokeStyle = '#c9a24a'; x.lineWidth = 2.4; x.stroke();
        x.fillStyle = 'rgba(201,162,74,.85)';
        x.beginPath(); x.arc(cx, H * 0.5, W / 90, 0, 7); x.fill();
        // 椽间连檐
        x.fillStyle = '#0f2f4d'; x.fillRect(i * (W / 16), 0, 2, H);
      }
      x.fillStyle = '#c9a24a'; x.fillRect(0, H - 5, W, 5);
      return { map: ctex(c, true, 3.2, 0.8) };
    },

    /* ---- 御路云龙石雕 ---- */
    dragonRamp: () => {
      const W = 512, H = 1024, c = makeCanvas(W, H), x = c.getContext('2d');
      vgrad(x, W, H, [[0, '#d5d0c2'], [1, '#c8c2b2']]);
      const rng = M.rng(77);
      for (let i = 0; i < 3000; i++) {
        x.fillStyle = `rgba(${rng() > .5 ? '255,255,250' : '120,115,100'},${rng() * 0.05})`;
        x.fillRect(rng() * W, rng() * H, 2, 2);
      }
      // 边框
      x.strokeStyle = 'rgba(105,100,88,.65)'; x.lineWidth = 10;
      x.strokeRect(24, 24, W - 48, H - 48);
      x.strokeStyle = 'rgba(160,155,140,.6)'; x.lineWidth = 3;
      x.strokeRect(36, 36, W - 72, H - 72);
      // 云龙：S 形龙身 + 云头
      x.save();
      x.translate(W / 2, H * 0.5);
      x.strokeStyle = 'rgba(112,107,95,.75)'; x.lineWidth = 28; x.lineCap = 'round';
      x.beginPath();
      x.moveTo(-40, 300);
      x.bezierCurveTo(120, 180, -150, 60, 10, -40);
      x.bezierCurveTo(150, -140, -80, -250, 30, -320);
      x.stroke();
      // 鳞片
      x.strokeStyle = 'rgba(95,90,80,.5)'; x.lineWidth = 4;
      for (let i = 0; i < 16; i++) {
        const t = i / 16;
        const px = Math.sin(t * 7) * 70, py = 300 - t * 620;
        x.beginPath(); x.arc(px, py, 16, 0.4, 2.6); x.stroke();
      }
      // 龙头
      x.fillStyle = 'rgba(105,100,88,.75)';
      x.beginPath(); x.ellipse(30, -320, 46, 34, -0.4, 0, 7); x.fill();
      x.fillStyle = 'rgba(160,155,142,.9)';
      x.beginPath(); x.arc(50, -330, 9, 0, 7); x.fill();
      x.beginPath(); x.arc(-2, -338, 9, 0, 7); x.fill();
      // 云
      for (let i = 0; i < 12; i++) {
        const sx = (rng() - 0.5) * 380, sy = (rng() - 0.5) * 860;
        curl(x, sx, sy, 26 + rng() * 20, 1.6, rng() > .5 ? 1 : -1, 6, 'rgba(118,112,99,.38)');
      }
      x.restore();
      return { map: ctex(c, true, 2.2, 4.4) };
    },

    /* ---- 匾额 ---- */
    plaque: (text) => {
      const W = 768, H = 256, c = makeCanvas(W, H), x = c.getContext('2d');
      // 外框
      x.fillStyle = '#7a5a18'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#c9a24a'; x.fillRect(8, 8, W - 16, H - 16);
      x.fillStyle = '#12203a'; x.fillRect(24, 24, W - 48, H - 48);
      // 内描金边
      x.strokeStyle = '#c9a24a'; x.lineWidth = 5; x.strokeRect(38, 38, W - 76, H - 76);
      x.strokeStyle = 'rgba(201,162,74,.5)'; x.lineWidth = 2; x.strokeRect(50, 50, W - 100, H - 100);
      // 字
      const n = text.length;
      const fs = Math.min(H * 0.55, (W - 140) / n);
      x.font = `700 ${fs}px "STKaiti","KaiTi","SimSun","Noto Serif SC",serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      // 阴影
      x.fillStyle = 'rgba(0,0,0,.65)';
      for (let i = 0; i < n; i++) {
        x.fillText(text[i], W / 2 + (i - (n - 1) / 2) * (fs * 1.06), H / 2 + 4);
      }
      x.fillStyle = '#e8c46a';
      for (let i = 0; i < n; i++) {
        x.fillText(text[i], W / 2 + (i - (n - 1) / 2) * (fs * 1.06), H / 2);
      }
      return { map: ctex(c, true) };
    },
  };

  // 惰性纹理访问（首次访问时绘制）
  FC.tex = new Proxy({}, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === 'lib') return TEXLIB;
      if (texCache[key]) return texCache[key];
      if (key === 'plaque') {
        return (text) => {
          const k = 'plaque:' + text;
          if (!texCache[k]) texCache[k] = TEXLIB.plaque(text);
          return texCache[k];
        };
      }
      if (!(key in TEXLIB)) return undefined;
      if (!texCache[key]) texCache[key] = TEXLIB[key]();
      return texCache[key];
    },
  });

  /* =========================================================================
     材质库
     ========================================================================= */
  const MATDEFS = {
    /* --- 琉璃瓦（三种色差以增加变化） --- */
    tile: () => {
      const t = FC.tex.tile;
      return new T.MeshStandardMaterial({
        map: t.map, bumpMap: t.bump, bumpScale: 0.5,
        roughness: 0.33, metalness: 0.10, color: 0xffffff,
      });
    },
    tile2: () => {
      const t = FC.tex.tile;
      return new T.MeshStandardMaterial({
        map: t.map, bumpMap: t.bump, bumpScale: 0.5,
        roughness: 0.42, metalness: 0.05, color: 0xf0e2c8,
      });
    },
    tileEnd: () => new T.MeshStandardMaterial({
      map: FC.tex.tileEnd.map, transparent: true, alphaTest: 0.3,
      roughness: 0.38, metalness: 0.05, side: T.DoubleSide,
    }),
    ridge: () => {
      const t = FC.tex.ridge;
      return new T.MeshStandardMaterial({ map: t.map, roughness: 0.34, metalness: 0.08 });
    },
    /* --- 墙体 --- */
    wall: () => new T.MeshStandardMaterial({ map: FC.tex.redWall.map, roughness: 0.78, metalness: 0.0 }),
    wallCity: () => {
      const m = new T.MeshStandardMaterial({ map: FC.tex.redWall.map, roughness: 0.82 });
      m.color.set(0xb8a294);
      return m;
    },
    column: () => new T.MeshStandardMaterial({ color: FC.P.column, roughness: 0.46, metalness: 0.02 }),
    woodDark: () => new T.MeshStandardMaterial({ color: FC.P.woodDark, roughness: 0.62 }),
    /* --- 石作 --- */
    marble: () => new T.MeshStandardMaterial({ map: FC.tex.marble.map, roughness: 0.58, metalness: 0.0, color: 0xded8cb }),
    marbleFloor: () => new T.MeshStandardMaterial({ map: FC.tex.marble.map, roughness: 0.62 }),
    ground: () => new T.MeshStandardMaterial({ map: FC.tex.ground.map, roughness: 0.82 }),
    ramp: () => new T.MeshStandardMaterial({ map: FC.tex.dragonRamp.map, roughness: 0.6, bumpMap: FC.tex.dragonRamp.map, bumpScale: 0.12 }),
    stone: () => new T.MeshStandardMaterial({ color: 0x8f8a7d, roughness: 0.85 }),
    stoneDark: () => new T.MeshStandardMaterial({ color: 0x6f6a60, roughness: 0.88 }),
    /* --- 彩画 / 门窗 --- */
    paint: () => new T.MeshStandardMaterial({ map: FC.tex.paint.map, roughness: 0.58 }),
    rafter: () => new T.MeshStandardMaterial({ map: FC.tex.rafter.map, roughness: 0.62 }),
    dougong: () => new T.MeshStandardMaterial({
      map: FC.tex.dougong.map, transparent: true, alphaTest: 0.35,
      roughness: 0.55, side: T.DoubleSide, depthWrite: true,
    }),
    door: () => new T.MeshStandardMaterial({ map: FC.tex.door.map, roughness: 0.55, side: T.DoubleSide }),
    window: () => new T.MeshStandardMaterial({ map: FC.tex.window.map, roughness: 0.55, side: T.DoubleSide }),
    gable: () => new T.MeshStandardMaterial({ map: FC.tex.gable.map, roughness: 0.6, side: T.DoubleSide }),
    /* --- 金属 --- */
    gold: () => new T.MeshStandardMaterial({ color: FC.P.gold, metalness: 0.92, roughness: 0.26 }),
    goldDark: () => new T.MeshStandardMaterial({ color: FC.P.goldDark, metalness: 0.9, roughness: 0.34 }),
    bronze: () => new T.MeshStandardMaterial({ color: FC.P.bronze, metalness: 0.82, roughness: 0.4 }),
    bronzeDark: () => new T.MeshStandardMaterial({ color: 0x4c4436, metalness: 0.75, roughness: 0.52 }),
    iron: () => new T.MeshStandardMaterial({ color: 0x2b2a28, metalness: 0.6, roughness: 0.6 }),
    /* --- 其他 --- */
    archDark: () => new T.MeshStandardMaterial({ color: 0x0d0806, roughness: 1.0, side: T.DoubleSide }),
    underEave: () => new T.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.85 }),
    darkHole: () => new T.MeshStandardMaterial({ color: 0x0a0705, roughness: 1.0 }),
    interior: () => new T.MeshStandardMaterial({ color: 0x1a0e08, roughness: 0.95 }),
    treeLeaf: () => new T.MeshStandardMaterial({ color: 0x3d5a2c, roughness: 0.9 }),
    treeLeaf2: () => new T.MeshStandardMaterial({ color: 0x56703a, roughness: 0.9 }),
    treeTrunk: () => new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.95 }),
    rock: () => new T.MeshStandardMaterial({ color: 0x7c776d, roughness: 0.95 }),
    brass: () => new T.MeshStandardMaterial({ color: 0xb08d3f, metalness: 0.85, roughness: 0.32 }),
    lantern: () => new T.MeshStandardMaterial({ color: 0xd23a20, emissive: 0x903010, emissiveIntensity: 0.4, roughness: 0.5 }),
  };
  const matCache = {};
  FC.mats = {
    get(key) {
      if (matCache[key]) return matCache[key];
      const f = MATDEFS[key];
      if (!f) { console.warn('unknown material', key); return new T.MeshStandardMaterial({ color: 0xff00ff }); }
      const m = f();
      m.name = key;
      matCache[key] = m;
      return m;
    },
    has: (k) => !!MATDEFS[k],
    define(key, factory) { MATDEFS[key] = factory; return this; },
    defs: MATDEFS,
    plaque(text) {
      const key = 'plaque:' + text;
      if (matCache[key]) return matCache[key];
      const m = new T.MeshStandardMaterial({ map: FC.tex.plaque(text).map, roughness: 0.5, metalness: 0.15 });
      matCache[key] = m;
      return m;
    },
  };

  // 供各区域模块注册自有程序化纹理：drawFn(ctx, w, h)
  FC.tex.define = function (name, w, h, drawFn, periodW, periodH, isColor) {
    if (texCache[name]) return texCache[name];
    const c = makeCanvas(w, h);
    drawFn(c.getContext('2d'), w, h);
    texCache[name] = { map: ctex(c, isColor !== false, periodW || w / 64, periodH || h / 64) };
    return texCache[name];
  };

  /* ---------------- 阴影/受光设置辅助 ---------------- */
  FC.util.setShadow = function (obj, cast = true, receive = true) {
    obj.traverse((o) => {
      if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
    });
    return obj;
  };

  /* ---------------- 简易 Mesh 构造 ---------------- */
  FC.util.mesh = function (key, geo, x = 0, y = 0, z = 0, ry = 0) {
    const m = new T.Mesh(geo, FC.mats.get(key));
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  console.log('[FC] core ready, three r' + T.REVISION);
})();









