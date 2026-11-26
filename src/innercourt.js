/* =========================================================================
   内廷 - inner court   (模块作者：内廷)
   范围：乾清门 ~ 御花园；后三宫、东西六宫、慈宁宫/寿康宫、奉先殿/斋宫、御花园。
   规范见 src/KIT.md
   ------------------------------------------------------------------------
   构件库补充说明（不改 arch.js，均在本模块内自绘）：
   1) A.plinth 恒从 y=0 起算，无法做"月台之上的台明" → 本模块 plinth() 支持 y0。
   2) A.hall 的 noPlinth:true 时只跳过台基，柱顶标高仍为 baseY+plinthH，
      故"月台+台明"做法统一为：自绘 plinth(y0=月台面) + hall{noPlinth:true}。
   3) A.hall 不把 nu/nv 传给 A.roof，次要建筑屋顶只能用默认 64×22 精度
      → 本模块 hallLow() 自带逐参数屋顶精度（主殿仍用 A.hall）。
   4) A.railing 无开口能力（openFront/openBack 未实现）→ railRect() 逐段绘制。
   5) A.corridor 在 dir:'z' 时后墙用 d(=len) 定位，位置错误 → atRot() 旋转 dir:'x'。
   6) A.wall 的瓦帽按世界 z 偏移，斜墙（八字影壁）会歪 → screenWall() 按法向自绘。
   ========================================================================= */
(function () {
  'use strict';
  const FC = window.FC, T = THREE, A = FC.arch, L = FC.L;
  FC.areas = FC.areas || {};
  const AZ = L.axisZ;
  const PI = Math.PI;

  /* =======================================================================
     本地工具
     ======================================================================= */

  // 台明：顶面精确落在 y0+h（A.plinth 只能从 0 起）
  function plinth(b, o) {
    const x = o.x || 0, z = o.z || 0, w = o.w, d = o.d;
    const y0 = o.y0 || 0, h = o.h || 0.6;
    const top = Math.min(0.18, h * 0.34);
    const bh = h - top;
    b.box(o.key || 'stone', w, bh * 0.84, d, x, y0 + bh * 0.42, z);
    b.box('marble', w + 0.12, bh * 0.14, d + 0.12, x, y0 + bh * 0.07, z);
    b.box('marble', w + 0.08, bh * 0.12, d + 0.08, x, y0 + bh * 0.93, z);
    b.box('marble', w + 0.18, top, d + 0.18, x, y0 + h - top / 2, z);
    return y0 + h;
  }

  // 栏杆：单段（地栿 + 栏板 + 望柱），可在需要处留口（A.railing 无开口能力）
  function railRun(b, o) {
    const x1 = o.x1, z1 = o.z1, x2 = o.x2, z2 = o.z2;
    const y = o.y || 0, h = o.h !== undefined ? o.h : 1.05;
    const key = o.key || 'marble';
    const gap = o.gap || 2.2;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.6) return;
    const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    const ang = Math.atan2(-uz, ux);
    b.box(key, len, 0.16, 0.36, (x1 + x2) / 2, y + 0.08, (z1 + z2) / 2, ang);
    const n = Math.max(1, Math.round(len / gap));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, tm = (i + 0.5) / n;
      b.box(key, (len / n) * 0.88, 0.74, 0.2, x1 + ux * len * tm, y + 0.51, z1 + uz * len * tm, ang);
      const px = x1 + ux * len * t0, pz = z1 + uz * len * t0;
      b.box(key, 0.28, h, 0.28, px, y + h / 2, pz);
      b.box(key, 0.36, 0.13, 0.36, px, y + h + 0.06, pz);
    }
    b.box(key, 0.28, h, 0.28, x2, y + h / 2, z2);
    b.box(key, 0.36, 0.13, 0.36, x2, y + h + 0.06, z2);
  }

  // 矩形栏杆；gaps: {s:[x0,x1], n:[x0,x1], e:[z0,z1], w:[z0,z1]}
  // 注意：x/z/w/d 为"外沿"尺寸，栏板贴外沿内侧装
  function railRect(b, o) {
    const x = o.x, z = o.z;
    const hw = o.w / 2 - 0.22, hd = o.d / 2 - 0.22;
    const y = o.y, h = o.h, key = o.key || 'marble', gap = o.gap || 2.2;
    const g = o.gaps || {};
    const run = (a, c, d, e) => railRun(b, { x1: a, z1: c, x2: d, z2: e, y, h, key, gap });
    const seg = (side, ax, az, bx, bz) => {
      const gg = g[side];
      if (!gg) { run(ax, az, bx, bz); return; }
      if (side === 's' || side === 'n') { run(ax, az, gg[0], bz); run(gg[1], az, bx, bz); }
      else { run(ax, az, bx, gg[0]); run(ax, gg[1], bx, bz); }
    };
    seg('s', x - hw, z + hd, x + hw, z + hd);
    seg('n', x - hw, z - hd, x + hw, z - hd);
    seg('w', x - hw, z - hd, x - hw, z + hd);
    seg('e', x + hw, z - hd, x + hw, z + hd);
  }

  // 影壁 / 斜墙：墙身 + 石座 + 双坡瓦帽 + 正脊（按法向偏移，斜置不歪）
  function screenWall(b, o) {
    const x1 = o.x1, z1 = o.z1, x2 = o.x2, z2 = o.z2;
    const h = o.h || 4.6, t = o.t || 1.0;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    const px = -uz, pz = ux;
    const ang = Math.atan2(-uz, ux);
    b.box('stone', len + 0.4, 0.55, t + 0.5, cx, 0.275, cz, ang);
    b.box('marble', len + 0.2, 0.2, t + 0.24, cx, 0.65, cz, ang);
    b.box('wall', len, h, t, cx, 0.75 + h / 2, cz, ang);
    const yTop = 0.75 + h;
    for (const s of [-1, 1]) {
      b.box('tile2', len, 0.16, t * 0.95, cx + px * s * t * 0.26, yTop + 0.20, cz + pz * s * t * 0.26, ang, -s * 0.4, 0);
    }
    b.box('ridge', len + 0.1, 0.2, 0.3, cx, yTop + 0.36, cz, ang);
    for (const s of [-1, 1]) {
      b.box('wall', 0.5, h + 0.3, t + 0.3, cx + ux * len * 0.5 * s, 0.75 + (h + 0.3) / 2, cz + uz * len * 0.5 * s, ang);
    }
  }

  // 在旋转坐标系里生成一批构件（用于配殿、纵向廊庑等 A.hall/A.corridor 不支持的朝向）
  function atRot(b, ry, cx, cz, fn) {
    const tmp = new FC.Batch();
    fn(tmp);
    const m = new T.Matrix4().makeRotationY(ry);
    m.setPosition(cx, 0, cz);
    for (const [key, bucket] of tmp.buckets) {
      const dst = b.bucket(key);
      for (const g of bucket.geos) { g.applyMatrix4(m); dst.geos.push(g); }
    }
    tmp.buckets.clear(); tmp.mats.length = 0;
    if (tmp.extras) for (const e of tmp.extras) { e.position.applyMatrix4(m); b.extra(e); }
  }

  /* 一圈贴图带（斗拱 / 椽头）——A.perimBand 未导出，此处重建。
     借 batch.pushOffset 复用 arch.js 的"局部坐标 + 偏移"约定。 */
  function perimPlanes(b, w, d, y0, y1, key, uPeriod, vh, x, z) {
    const vhgt = y1 - y0, cy = (y0 + y1) / 2;
    b.pushOffset(x || 0, z || 0);
    const mk = (len, cx, cz, ry) => {
      const g = new T.PlaneGeometry(len, vhgt);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / uPeriod), uv.getY(i) * (vhgt / vh));
      const m = new T.Matrix4().makeRotationY(ry);
      m.setPosition(cx, cy, cz);
      g.applyMatrix4(m);
      b.add(key, g);
    };
    mk(w, 0, d / 2, 0);
    mk(w, 0, -d / 2, PI);
    mk(d, w / 2, 0, PI / 2);
    mk(d, -w / 2, 0, -PI / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box(key, 0.34, vhgt, 0.34, sx * w / 2, cy, sz * d / 2);
    }
    b.popOffset();
  }

  /* =======================================================================
     通用简化殿宇（可调屋顶网格精度，用于次要建筑/配殿/亭）
     ======================================================================= */
  function hallLow(b, o) {
    const x = o.x || 0, z = o.z || 0;
    const w = o.w, d = o.d;
    const baseY = o.baseY || 0;
    const ph = o.plinthH !== undefined ? o.plinthH : 0.55;
    const bodyH = o.bodyH || 6;
    const bays = o.bays || 3, depthBays = o.depthBays || 3;
    const colR = o.colR || 0.3;
    const ov = o.overhang !== undefined ? o.overhang : 1.9;
    const wallKey = o.wallKey || 'wall';
    const tileKey = o.tileKey || 'tile2';
    const nu = o.nu || 20, nv = o.nv || 7;
    const yPl = baseY + ph;

    plinth(b, { x, z, w: w + 1.7, d: d + 1.7, y0: baseY, h: ph });

    // 柱网
    const xs = A.bayPositions(w, bays, 0.62);
    const zs = A.bayPositions(d, depthBays, 0.55);
    const seg = o.colSeg || 8;
    for (const px of xs) for (const pz of [-d / 2, d / 2]) {
      b.cyl('column', colR * 0.92, colR, bodyH, seg, x + px, yPl + bodyH / 2, z + pz);
      if (o.colBase !== false) b.box('marble', colR * 2.5, 0.2, colR * 2.5, x + px, yPl + 0.1, z + pz);
    }
    for (const pz of zs.slice(1, -1)) for (const sx of [-1, 1]) {
      b.cyl('column', colR * 0.92, colR, bodyH, seg, x + sx * w / 2, yPl + bodyH / 2, z + pz);
    }

    // 墙 / 门窗
    for (const sx of [-1, 1]) b.box(wallKey, 0.42, bodyH, d, x + sx * (w / 2 - 0.2), yPl + bodyH / 2, z);
    b.box(wallKey, w, bodyH, 0.5, x, yPl + bodyH / 2, z - d / 2 + 0.2);
    const dh = Math.min(bodyH - 1.25, o.doorH || 4.2);
    for (let i = 0; i < bays; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, bw = xs[i + 1] - xs[i];
      const mid = Math.abs(i - (bays - 1) / 2) < 0.51;
      const hh = mid ? dh : dh * 0.74;
      const pg = new T.PlaneGeometry(bw * 0.9, hh);
      pg.applyMatrix4(new T.Matrix4().makeTranslation(x + cx, yPl + hh / 2 + 0.14, z + d / 2 - 0.12));
      b.add(mid ? 'door' : 'window', pg);
      const rest = bodyH - 0.95 - hh - 0.14;
      if (rest > 0.15) b.box(wallKey, bw - 0.04, rest, 0.34, x + cx, yPl + bodyH - 0.95 - rest / 2, z + d / 2 - 0.12);
      b.box('stone', bw * 0.98, 0.2, 0.4, x + cx, yPl + 0.1, z + d / 2 - 0.12);
    }

    // 额枋
    b.box('paint', w + 0.24, 0.66, 0.44, x, yPl + bodyH - 0.33, z + d / 2 + 0.05);
    b.box('paint', w + 0.24, 0.66, 0.44, x, yPl + bodyH - 0.33, z - d / 2 - 0.05);
    b.box('paint', 0.44, 0.66, d + 0.24, x + w / 2 + 0.05, yPl + bodyH - 0.33, z);
    b.box('paint', 0.44, 0.66, d + 0.24, x - w / 2 - 0.05, yPl + bodyH - 0.33, z);

    const beamTop = yPl + bodyH;
    const dgH = o.dougongH !== undefined ? o.dougongH : 0.95;
    if (o.band !== false) {
      perimPlanes(b, w + 0.15, d + 0.15, beamTop, beamTop + dgH, 'dougong', 4.8, 1.3, x, z);
      b.box('underEave', w + 1.0, 0.3, 0.46, x, beamTop + dgH + 0.15, z + d / 2 + 0.45);
      b.box('underEave', w + 1.0, 0.3, 0.46, x, beamTop + dgH + 0.15, z - d / 2 - 0.45);
      b.box('underEave', 0.46, 0.3, d + 1.0, x + w / 2 + 0.45, beamTop + dgH + 0.15, z);
      b.box('underEave', 0.46, 0.3, d + 1.0, x - w / 2 - 0.45, beamTop + dgH + 0.15, z);
      perimPlanes(b, w + 1.0, d + 1.0, beamTop + dgH + 0.3, beamTop + dgH + 0.82, 'rafter', 3.2, 0.8, x, z);
    }
    const eaveY = beamTop + dgH + 1.02;
    const roofW = w + ov * 2, roofD = d + ov * 2;

    if (o.doubleEave) {
      const lowRise = o.lowRise !== undefined ? o.lowRise : (o.roofRise || roofD * 0.5) * 0.4;
      // 围脊处收得比殿身更小，两层檐才有层次（亭子用 wrapScale 收得更狠）
      const ws = o.wrapScale || 0.96;
      const wallW = w * ws + 0.9, wallD = d * ws + 0.9;
      A.roof({
        batch: b, style: 'band', x, z, w: roofW, d: roofD, yEave: eaveY, yTop: eaveY + lowRise,
        topAx: wallW / 2, topAz: wallD / 2, curve: 1.7, lift: 1.0, run: 0.7,
        tileKey, soffitDepth: ov + 0.5, nu, nv: Math.max(5, nv - 2),
      });
      const wrapH = o.wrapH !== undefined ? o.wrapH : 0.85;
      const wrapY = eaveY + lowRise;
      b.box('tile', wallW, wrapH, wallD, x, wrapY + wrapH / 2, z);
      b.box('ridge', wallW + 0.4, 0.26, wallD + 0.4, x, wrapY + wrapH + 0.13, z);
      // 围脊以内的暗部（避免上檐下透空）
      b.box('underEave', wallW - 0.6, 0.3, wallD - 0.6, x, wrapY + wrapH + 0.2, z);
      const upEave = wrapY + wrapH + 0.35;
      const upW = wallW + ov * 1.32, upD = wallD + ov * 1.32;
      A.roof({
        batch: b, style: o.style || 'hip', x, z, w: upW, d: upD, yEave: upEave,
        yTop: upEave + (o.upRise !== undefined ? o.upRise : (o.roofRise || roofD * 0.5) * 0.78),
        curve: 2.0, lift: 0.95, run: 0.62, tileKey,
        beasts: o.beasts || 0, chishouScale: o.chishouScale || 0.8,
        soffitDepth: ov * 1.32 + 0.4, gableHalfW: o.gableHalfW, nu, nv,
      });
    } else {
      A.roof({
        batch: b, style: o.style || 'gable', x, z, w: roofW, d: roofD, yEave: eaveY,
        yTop: eaveY + (o.roofRise || roofD * 0.46),
        curve: o.curve || 1.72, lift: o.lift !== undefined ? o.lift : 0.5,
        run: o.run !== undefined ? o.run : 0.26, tileKey, sideKey: o.sideKey || 'wall',
        nu, nv, beasts: o.beasts || 0, chishouScale: o.chishouScale || 0.6,
        gableHalfW: o.gableHalfW, finialScale: o.finialScale || 0.9,
      });
    }
    // 匾额
    if (o.plaque) {
      const pw = Math.min(4.6, (xs[Math.floor(bays / 2) + 1] - xs[Math.floor(bays / 2)]) * 1.8);
      const mesh = new T.Mesh(new T.PlaneGeometry(pw, pw * 0.34), FC.mats.plaque(o.plaque));
      mesh.position.set(x, beamTop - 0.5, z + d / 2 + 0.56);
      mesh.castShadow = false; mesh.receiveShadow = false;
      b.extra(mesh);
    }
    return eaveY;
  }

  // 纵向廊庑（A.corridor 的 dir:'z' 有缺陷，且默认屋顶精度过高）
  function corrLow(b, o) {
    const x = o.x, z = o.z, len = o.len, depth = o.depth || 8, h = o.h || 5.0;
    const key = o.tileKey || 'tile2';
    b.box('marble', depth + 1.2, 0.55, len + 0.6, x, 0.275, z);
    b.box('wall', depth, h, len, x, 0.55 + h / 2, z - 0.0);
    // 前檐柱（面向中轴一侧，即内侧）
    const n = Math.max(2, Math.round(len / 4.4));
    for (let i = 0; i <= n; i++) {
      const pz = z - len / 2 + (i / n) * len;
      b.cyl('column', 0.2, 0.24, h, 8, x + (o.face || -1) * (depth / 2 - 0.55), 0.55 + h / 2, pz);
    }
    b.box('paint', 0.32, 0.46, len, x + (o.face || -1) * (depth / 2 - 0.55), 0.55 + h - 0.23, z);
    b.box('door', 0.16, 1.7, len * 0.98, x + (o.face || -1) * (depth / 2 - 0.55), 1.6, z);
    // 屋顶：沿 z 的硬山（用旋转坐标系）
    atRot(b, PI / 2, x, z, (t) => {
      A.roof({
        batch: t, style: 'gable', w: len + 1.4, d: depth + 1.4,
        yEave: 0.55 + h, yTop: 0.55 + h + Math.min(depth * 0.48, 3.4),
        curve: 1.7, lift: 0.22, run: 0.1, tileKey: key, sideKey: 'wall',
        nu: 16, nv: 4, beasts: 0, chishouScale: 0.4, uPeriod: 3.4, vPeriod: 4.0,
      });
    });
  }

  // 花坛：石台 + 绿团
  function planter(b, x, z, w, d, h) {
    h = h || 0.6;
    b.box('stone', w, h, d, x, h / 2, z);
    b.box('stoneDark', w - 0.6, 0.1, d - 0.6, x, h + 0.02, z);
    const n = Math.max(2, Math.round(w * d / 16));
    for (let i = 0; i < n; i++) {
      const gx = x + FC.rr(-w * 0.3, w * 0.3), gz = z + FC.rr(-d * 0.3, d * 0.3);
      const r = FC.rr(0.8, 1.6);
      const g = new T.IcosahedronGeometry(r, 0);
      g.applyMatrix4(new T.Matrix4().compose(
        new T.Vector3(gx, h + r * 0.5, gz),
        new T.Quaternion().setFromEuler(new T.Euler(FC.rr(0, 3), FC.rr(0, 3), FC.rr(0, 3))),
        new T.Vector3(1, 0.68, 1)));
      b.add(i % 2 ? 'treeLeaf' : 'treeLeaf2', g);
    }
  }

  // 假山石
  function rock(b, x, y, z, r, sy, key) {
    const g = new T.IcosahedronGeometry(r, 0);
    g.applyMatrix4(new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(FC.rr(0, 3), FC.rr(0, 3), FC.rr(0, 3))),
      new T.Vector3(1, sy || 1, FC.rr(0.8, 1.2))));
    b.add(key || 'rock', g);
  }

  /* =======================================================================
     一、中轴：乾清门 / 乾清宫 / 交泰殿 / 坤宁宫 / 坤宁门
     ======================================================================= */
  function buildAxis(b) {
    /* ---------- 1. 乾清门（单檐歇山 + 八字琉璃影壁） ---------- */
    const zQM = AZ.qianqingmen;            // -40
    plinth(b, { x: 0, z: zQM, w: 34, d: 20, y0: 0, h: 3.0 });
    A.stairs({ batch: b, x: 0, z: zQM + 10, y0: 0, y1: 3.0, width: 15, dir: 'south', steps: 16, run: 0.42, ramp: true });
    A.stairs({ batch: b, x: 0, z: zQM - 10, y0: 0, y1: 3.0, width: 9, dir: 'north', steps: 16, run: 0.42 });
    railRect(b, { x: 0, z: zQM, w: 33.2, d: 19.2, y: 3.0, h: 1.05, gap: 2.3, gaps: { s: [-7.8, 7.8], n: [-4.7, 4.7] } });
    // 乾清门门殿（歇山，可调屋顶精度以控制总面数）
    hallLow(b, {
      x: 0, z: zQM, baseY: 3.0, plinthH: 0.5,
      w: 26, d: 12, bays: 5, depthBays: 3, bodyH: 8,
      overhang: 2.2, style: 'gableHip', roofRise: 6.4,
      plaque: '乾清门', beasts: 5, chishouScale: 0.95, colR: 0.4, doorH: 6.2,
      nu: 28, nv: 9,
    });
    A.stairs({ batch: b, x: 0, z: zQM + 7.1, y0: 3.0, y1: 3.5, width: 9, dir: 'south', steps: 3, run: 0.4, ramp: true });
    // 八字琉璃影壁（各长 9m，45° 向南北张开）
    for (const s of [-1, 1]) {
      screenWall(b, { x1: s * 17.4, z1: zQM + 8.2, x2: s * 23.8, z2: zQM + 14.6, h: 4.6, t: 1.0 });
    }

    /* ---------- 2. 乾清宫（重檐庑殿 + 汉白玉月台） ---------- */
    const zQG = AZ.qianqinggong;           // -105
    const mt = { x: 0, z: -98, w: 62, d: 40, h: 3.0 };
    plinth(b, { x: mt.x, z: mt.z, w: mt.w, d: mt.d, y0: 0, h: mt.h });
    A.stairs({ batch: b, x: 0, z: mt.z + mt.d / 2, y0: 0, y1: 3.0, width: 16, dir: 'south', steps: 17, run: 0.42, ramp: true });
    for (const s of [-1, 1]) {
      A.stairs({ batch: b, x: s * mt.w / 2, z: -88, y0: 0, y1: 3.0, width: 11, dir: s > 0 ? 'east' : 'west', steps: 17, run: 0.42 });
    }
    railRect(b, {
      x: mt.x, z: mt.z, w: mt.w - 0.8, d: mt.d - 0.8, y: 3.0, h: 1.08, gap: 2.2,
      gaps: { s: [-8.4, 8.4], e: [-94.4, -81.6], w: [-94.4, -81.6] },
    });
    A.hall({
      batch: b, x: 0, z: zQG, baseY: 3.0, plinthH: 0.7, noPlinth: true,
      w: 45, d: 22, bays: 9, depthBays: 5, bodyH: 9.5,
      overhang: 3.2, doubleEave: true, style: 'hip', roofRise: 11.2,
      lowRise: 4.6, wrapH: 1.0, upRise: 5.6, plaque: '乾清宫',
      beasts: 7, chishouScale: 1.3, colR: 0.44, doorH: 7.0,
    });
    plinth(b, { x: 0, z: zQG, w: 47.2, d: 24.2, y0: 3.0, h: 0.7 });
    A.stairs({ batch: b, x: 0, z: zQG + 12.1, y0: 3.0, y1: 3.7, width: 13, dir: 'south', steps: 4, run: 0.4, ramp: true });
    // 月台陈设：铜鼎 + 日晷
    for (const s of [-1, 1]) {
      A.ding({ batch: b, x: s * 9.5, y: 3.0, z: -86, scale: 1.1 });
      A.ding({ batch: b, x: s * 22, y: 3.0, z: -83, scale: 1.0 });
    }
    // 日晷
    b.box('marble', 1.5, 0.9, 1.5, -13.5, 3.45, -85);
    b.box('marble', 0.5, 1.1, 2.6, -13.5, 4.4, -85, 0, 0, 0);
    b.cyl('bronze', 0.9, 0.9, 0.1, 16, -13.5, 4.95, -85, 0, 0.5, 0);

    /* ---------- 3. 交泰殿（四角攒尖） ---------- */
    const zJT = AZ.jiaotaidian;            // -140
    plinth(b, { x: 0, z: zJT, w: 25, d: 25, y0: 0, h: 2.4 });
    A.stairs({ batch: b, x: 0, z: zJT + 12.5, y0: 0, y1: 2.4, width: 9, dir: 'south', steps: 14, run: 0.4, ramp: true });
    railRect(b, { x: 0, z: zJT, w: 24.2, d: 24.2, y: 2.4, h: 1.0, gap: 2.1, gaps: { s: [-4.8, 4.8] } });
    A.hall({
      batch: b, x: 0, z: zJT, baseY: 2.4, plinthH: 0.6, noPlinth: true,
      w: 15.5, d: 15.5, bays: 3, depthBays: 3, bodyH: 6.8,
      overhang: 2.1, style: 'pyramid', roofRise: 7.6, plaque: '交泰殿',
      beasts: 4, chishouScale: 0.8, colR: 0.36, doorH: 5.4, finialScale: 1.15,
    });
    plinth(b, { x: 0, z: zJT, w: 17.7, d: 17.7, y0: 2.4, h: 0.6 });
    A.stairs({ batch: b, x: 0, z: zJT + 8.85, y0: 2.4, y1: 3.0, width: 7, dir: 'south', steps: 3, run: 0.4, ramp: true });

    /* ---------- 4. 坤宁宫（重檐庑殿） ---------- */
    const zKN = AZ.kunninggong;            // -176
    plinth(b, { x: 0, z: -174, w: 56, d: 30, y0: 0, h: 2.6 });
    A.stairs({ batch: b, x: 0, z: -159, y0: 0, y1: 2.6, width: 14, dir: 'south', steps: 15, run: 0.42, ramp: true });
    railRect(b, { x: 0, z: -174, w: 55.2, d: 29.2, y: 2.6, h: 1.05, gap: 2.2, gaps: { s: [-7.6, 7.6] } });
    A.hall({
      batch: b, x: 0, z: zKN, baseY: 2.6, plinthH: 0.8, noPlinth: true,
      w: 42, d: 20, bays: 9, depthBays: 5, bodyH: 9.2,
      overhang: 3.2, doubleEave: true, style: 'hip', roofRise: 10.6,
      lowRise: 4.4, wrapH: 0.95, upRise: 5.4, plaque: '坤宁宫',
      beasts: 7, chishouScale: 1.25, colR: 0.42, doorH: 6.8,
    });
    plinth(b, { x: 0, z: zKN, w: 44.2, d: 22.2, y0: 2.6, h: 0.8 });
    A.stairs({ batch: b, x: 0, z: zKN + 11.1, y0: 2.6, y1: 3.4, width: 12, dir: 'south', steps: 4, run: 0.4, ramp: true });
    for (const s of [-1, 1]) A.ding({ batch: b, x: s * 17, y: 2.6, z: -162, scale: 1.0 });

    /* ---------- 5. 坤宁门 ---------- */
    const zKM = AZ.kunningmen;             // -216
    plinth(b, { x: 0, z: zKM, w: 28, d: 18, y0: 0, h: 1.6 });
    A.stairs({ batch: b, x: 0, z: zKM + 9, y0: 0, y1: 1.6, width: 9, dir: 'south', steps: 9, run: 0.42, ramp: true });
    A.stairs({ batch: b, x: 0, z: zKM - 9, y0: 0, y1: 1.6, width: 9, dir: 'north', steps: 9, run: 0.42 });
    // 坤宁门（硬山门殿）
    hallLow(b, {
      x: 0, z: zKM, baseY: 1.6, plinthH: 0.45,
      w: 20, d: 10, bays: 3, depthBays: 3, bodyH: 6.2,
      overhang: 2.0, style: 'gableHip', roofRise: 5.0,
      plaque: '坤宁门', beasts: 4, chishouScale: 0.8, colR: 0.36, doorH: 5.0,
      nu: 26, nv: 9,
    });
    A.stairs({ batch: b, x: 0, z: zKM + 6.1, y0: 1.6, y1: 2.05, width: 8, dir: 'south', steps: 3, run: 0.4 });

    /* ---------- 6. 内廷广场御路（z -216 ~ -40，宽 7m） ---------- */
    b.box('marbleFloor', 7, 0.07, 176, 0, 0.035, -128);
    for (const s of [-1, 1]) b.box('marble', 0.5, 0.16, 176, s * 3.75, 0.08, -128);
    // 乾清宫月台御路石（南向踏跺中央的云龙石雕）
    b.box('ramp', 3.2, 0.1, 7.6, 0, 1.62, -74.2, 0, -1.28, 0, false);
    b.box('ramp', 3.2, 0.1, 3.2, 0, 3.44, -89.2, 0, -0.28, 0, false);
    // 月台前面的甬路（接御花园前的广场）

    /* ---------- 7. 后三宫东西庑 ---------- */
    for (const s of [-1, 1]) {
      corrLow(b, { x: s * 62, z: -129, len: 152, depth: 8, h: 5.0, face: -s });
    }
  }

  /* =======================================================================
     二、东西六宫（12 组院落）
     ======================================================================= */
  function buildSixPalace(b, cx, cz) {
    const HW = 27, HD = 29;
    const wallH = 5.2, wallT = 1.1;
    A.wall({ batch: b, x1: cx - HW, z1: cz - HD, x2: cx + HW, z2: cz - HD, h: wallH, t: wallT });
    A.wall({ batch: b, x1: cx - HW, z1: cz + HD, x2: cx - HW, z2: cz - HD, h: wallH, t: wallT });
    A.wall({ batch: b, x1: cx + HW, z1: cz + HD, x2: cx + HW, z2: cz - HD, h: wallH, t: wallT });
    A.wall({ batch: b, x1: cx - HW, z1: cz + HD, x2: cx - 7, z2: cz + HD, h: wallH, t: wallT });
    A.wall({ batch: b, x1: cx + 7, z1: cz + HD, x2: cx + HW, z2: cz + HD, h: wallH, t: wallT });
    // 院内地面（高出宫外 0.8m）
    b.box('ground', HW * 2 - 1.8, 0.8, HD * 2 - 1.8, cx, 0.4, cz);
    // 进宫门后的甬路
    hallLow(b, {
      x: cx, z: cz + HD, w: 12, d: 7, bays: 3, bodyH: 5.2, baseY: 0.8, plinthH: 0.5,
      style: 'gable', overhang: 1.7, roofRise: 3.4, nu: 10, nv: 3, colR: 0.25, doorH: 3.9,
    });
    A.stairs({ batch: b, x: cx, z: cz + HD + 3.5, y0: 0, y1: 0.8, width: 5, dir: 'south', steps: 5, run: 0.36 });
    // 正殿
    hallLow(b, {
      x: cx, z: cz - 4, w: 22, d: 11, bays: 5, bodyH: 6.2, baseY: 0.8, plinthH: 0.8,
      style: 'gable', overhang: 2.0, roofRise: 4.8, nu: 12, nv: 4, colR: 0.31, doorH: 4.8,
    });
    A.stairs({ batch: b, x: cx, z: cz + 2.7, y0: 0.8, y1: 1.6, width: 6, dir: 'south', steps: 5, run: 0.36 });
    // 后殿（内寝）
    hallLow(b, {
      x: cx, z: cz - 19.5, w: 18, d: 9, bays: 3, bodyH: 5.4, baseY: 0.8, plinthH: 0.65,
      style: 'gable', overhang: 1.8, roofRise: 4.0, nu: 10, nv: 3, colR: 0.27, doorH: 4.0,
    });
    A.stairs({ batch: b, x: cx, z: cz - 14.3, y0: 0.8, y1: 1.45, width: 5, dir: 'south', steps: 4, run: 0.36 });
    // 东西配殿（面向院内）
    for (const s of [-1, 1]) {
      atRot(b, s > 0 ? -PI / 2 : PI / 2, cx + s * 18.5, cz + 8, (t) => {
        hallLow(t, {
          x: 0, z: 0, w: 12, d: 8, bays: 3, bodyH: 4.8, baseY: 0.8, plinthH: 0.5,
          style: 'gable', overhang: 1.6, roofRise: 3.2, nu: 9, nv: 3, colR: 0.23, doorH: 3.6,
        });
      });
    }
    // 低矮廊庑：贴东西院墙、连通配殿与后殿
    for (const s of [-1, 1]) {
      corrLow(b, { x: cx + s * 24.2, z: cz - 11, len: 26, depth: 4.4, h: 3.4, face: s > 0 ? -1 : 1 });
    }
    // 陈设与甬路
    A.ding({ batch: b, x: cx, y: 0.8, z: cz + 13, scale: 0.8 });
    b.box('marbleFloor', 3.2, 0.06, 9, cx, 0.83, cz - 9);
    b.box('marbleFloor', 3.2, 0.06, 4, cx, 0.83, cz + 8.5);
    b.box('marbleFloor', 12, 0.06, 3.0, cx, 0.83, cz + 13.5);
  }

  function buildSixPalaces(b) {
    const cols = [112, 190, 268], rows = [-80, -175];
    for (const cx of cols) for (const cz of rows) for (const s of [-1, 1]) buildSixPalace(b, s * cx, cz);
  }

  /* =======================================================================
     三、御花园
     ======================================================================= */
  function buildGarden(b) {
    const zS = AZ.gardenS, zN = AZ.gardenN, HW = 68;
    A.wall({ batch: b, x1: -HW, z1: zS, x2: -14, z2: zS, h: 5.2, t: 1.1 });
    A.wall({ batch: b, x1: 14, z1: zS, x2: HW, z2: zS, h: 5.2, t: 1.1 });
    A.wall({ batch: b, x1: -HW, z1: zS, x2: -HW, z2: zN, h: 5.2, t: 1.1 });
    A.wall({ batch: b, x1: HW, z1: zS, x2: HW, z2: zN, h: 5.2, t: 1.1 });
    A.wall({ batch: b, x1: -HW, z1: zN, x2: HW, z2: zN, h: 5.2, t: 1.1 });
    // 园内主路
    b.box('marbleFloor', 7, 0.07, 140, 0, 0.035, -286);
    b.box('marbleFloor', 118, 0.07, 5.5, 0, 0.035, -250);
    b.box('marbleFloor', 118, 0.07, 5.5, 0, 0.035, -300);
    b.box('marbleFloor', 5.5, 0.07, 118, 44, 0.035, -286);
    b.box('marbleFloor', 5.5, 0.07, 118, -44, 0.035, -286);

    /* --- 万春亭 / 千秋亭（重檐攒尖方亭） --- */
    for (const s of [-1, 1]) {
      const px = s * 26, pz = -250;
      plinth(b, { x: px, z: pz, w: 20, d: 20, y0: 0, h: 1.2 });
      A.stairs({ batch: b, x: px, z: pz + 10, y0: 0, y1: 1.2, width: 5.5, dir: 'south', steps: 7, run: 0.4 });
      for (const d of ['east', 'west', 'north']) {
        const sx = d === 'east' ? 1 : d === 'west' ? -1 : 0;
        A.stairs({ batch: b, x: px + sx * 10, z: pz - (d === 'north' ? 10 : 0), y0: 0, y1: 1.2, width: 4.4, dir: d, steps: 7, run: 0.4 });
      }
      hallLow(b, {
        x: px, z: pz, baseY: 1.2, plinthH: 0.5,
        w: 14, d: 14, bays: 3, depthBays: 3, bodyH: 5.2,
        overhang: 2.0, doubleEave: true, style: 'pyramid',
        roofRise: 6.4, lowRise: 3.2, wrapH: 0.7, upRise: 3.8, wrapScale: 0.62,
        plaque: s > 0 ? '万春亭' : '千秋亭', beasts: 4, chishouScale: 0.6,
        colR: 0.3, doorH: 4.0, finialScale: 1.0, nu: 20, nv: 7,
      });
      planter(b, px, pz + 13.5, 8, 3.2, 0.5);
      planter(b, px, pz - 13.5, 8, 3.2, 0.5);
    }

    /* --- 浮碧亭 / 澄瑞亭（单檐方攒尖） --- */
    for (const s of [-1, 1]) {
      const px = s * 30, pz = -296;
      plinth(b, { x: px, z: pz, w: 13, d: 13, y0: 0, h: 0.9 });
      A.stairs({ batch: b, x: px, z: pz + 6.5, y0: 0, y1: 0.9, width: 4.6, dir: 'south', steps: 6, run: 0.4 });
      A.stairs({ batch: b, x: px, z: pz - 6.5, y0: 0, y1: 0.9, width: 4.6, dir: 'north', steps: 6, run: 0.4 });
      hallLow(b, {
        x: px, z: pz, baseY: 0.9, plinthH: 0.4,
        w: 9, d: 9, bays: 3, depthBays: 3, bodyH: 4.6,
        overhang: 1.8, style: 'pyramid', roofRise: 4.6,
        beasts: 3, chishouScale: 0.5, colR: 0.26, doorH: 3.6, finialScale: 0.85, nu: 14, nv: 4,
      });
    }

    /* --- 堆秀山 + 御景亭 --- */
    const rx = 30, rz = -330;
    plinth(b, { x: rx, z: rz, w: 26, d: 20, y0: 0, h: 0.6, key: 'stoneDark' });
    const rocks = [
      [0, 1.6, 0, 3.4, 1.25], [-3.4, 1.1, 1.6, 2.4, 1.1], [3.2, 1.2, -1.4, 2.6, 1.05],
      [-1.6, 3.0, -2.2, 2.2, 1.2], [2.0, 2.9, 2.0, 2.0, 1.15], [0.4, 4.4, 0.2, 2.3, 1.3],
      [-2.6, 4.2, 2.6, 1.7, 1.0], [3.0, 4.0, 1.0, 1.6, 1.0],
    ];
    for (const r of rocks) rock(b, rx + r[0], 0.6 + r[1], rz + r[2], r[3], r[4]);
    b.box('stoneDark', 9, 0.5, 9, rx, 6.1, rz);
    b.box('marble', 9.4, 0.18, 9.4, rx, 6.42, rz);
    hallLow(b, {
      x: rx, z: rz, w: 6, d: 6, bays: 3, bodyH: 3.4, baseY: 6.5, plinthH: 0.3,
      style: 'pyramid', overhang: 1.4, roofRise: 3.0, nu: 10, nv: 4, colR: 0.19, doorH: 2.6,
      chishouScale: 0.3, finialScale: 0.6,
    });
    A.stairs({ batch: b, x: rx, z: rz + 13, y0: 0, y1: 0.6, width: 5, dir: 'south', steps: 4, run: 0.4 });

    /* --- 延晖阁（两层楼阁，重檐） --- */
    const yx = -32, yz = -336;
    plinth(b, { x: yx, z: yz, w: 22, d: 16, y0: 0, h: 1.8 });
    A.stairs({ batch: b, x: yx, z: yz + 8, y0: 0, y1: 1.8, width: 6, dir: 'south', steps: 11, run: 0.4, ramp: true });
    hallLow(b, {
      x: yx, z: yz, baseY: 1.8, plinthH: 0.5,
      w: 16, d: 11, bays: 5, depthBays: 3, bodyH: 7.6,
      overhang: 2.0, doubleEave: true, style: 'gableHip',
      roofRise: 7.0, lowRise: 2.5, wrapH: 0.8, upRise: 4.4,
      beasts: 4, chishouScale: 0.8, colR: 0.32, doorH: 5.0, nu: 18, nv: 6,
    });
    // 平座（二层挑台）
    const yMid = 1.8 + 0.5 + 3.9;
    b.box('woodDark', 18.6, 0.34, 13.6, yx, yMid, yz);
    railRect(b, { x: yx, z: yz, w: 18.2, d: 13.2, y: yMid + 0.17, h: 0.85, gap: 1.8, key: 'woodDark' });

    /* --- 摛藻堂 / 位育斋（园东北、西北小殿） --- */
    for (const s of [-1, 1]) {
      const px = s * 56, pz = -330;
      hallLow(b, {
        x: px, z: pz, w: 14, d: 8, bays: 3, bodyH: 5.2, baseY: 0.7, plinthH: 0.6,
        style: 'gable', overhang: 1.8, roofRise: 4.0, nu: 10, nv: 3, colR: 0.27, doorH: 4.0,
        plaque: s > 0 ? '摛藻堂' : '位育斋',
      });
      A.stairs({ batch: b, x: px, z: pz + 5.4, y0: 0, y1: 1.3, width: 5, dir: 'south', steps: 6, run: 0.36 });
      A.wall({ batch: b, x1: s * 66, z1: -318, x2: s * 44, z2: -318, h: 4.2, t: 0.9 });
    }

    /* --- 花坛 / 石径 / 小径 --- */
    planter(b, 0, -238, 9, 3.4, 0.55);
    planter(b, 0, -272, 9, 3.4, 0.55);
    planter(b, -14, -312, 3.4, 9, 0.55);
    planter(b, 14, -312, 3.4, 9, 0.55);
    planter(b, -44, -240, 9, 3.4, 0.5);
    planter(b, 44, -240, 9, 3.4, 0.5);
    planter(b, -9, -348, 10, 3, 0.5);
    planter(b, 9, -348, 10, 3, 0.5);
    b.box('marbleFloor', 3, 0.06, 40, -26, 0.03, -272);
    b.box('marbleFloor', 3, 0.06, 40, 26, 0.03, -272);
    b.box('marbleFloor', 3, 0.06, 32, -30, 0.03, -314);
    b.box('marbleFloor', 3, 0.06, 32, 30, 0.03, -314);
    A.ding({ batch: b, x: -8, y: 0, z: -232, scale: 0.95 });
    A.ding({ batch: b, x: 8, y: 0, z: -232, scale: 0.95 });
    A.ding({ batch: b, x: -8, y: 0, z: -344, scale: 0.85 });
    A.ding({ batch: b, x: 8, y: 0, z: -344, scale: 0.85 });
  }

  /* =======================================================================
     四、西侧慈宁宫 / 寿康宫，东侧奉先殿 / 斋宫
     ======================================================================= */
  function sideCourt(b, o) {
    const cx = o.cx, cz = o.cz, hw = o.hw, hd = o.hd;
    const wh = o.wallH || 5.4, wt = 1.2;
    A.wall({ batch: b, x1: cx - hw, z1: cz - hd, x2: cx + hw, z2: cz - hd, h: wh, t: wt });
    A.wall({ batch: b, x1: cx - hw, z1: cz + hd, x2: cx + hw, z2: cz + hd, h: wh, t: wt });
    A.wall({ batch: b, x1: cx - hw, z1: cz - hd, x2: cx - hw, z2: cz + hd, h: wh, t: wt });
    A.wall({ batch: b, x1: cx + hw, z1: cz - hd, x2: cx + hw, z2: cz + hd, h: wh, t: wt });
    const gw = o.gateW || 14, gd = o.gateD || 8;
    hallLow(b, {
      x: cx, z: cz + hd, w: gw, d: gd, bays: 3, bodyH: o.gateH || 5.6, baseY: 0.8, plinthH: 0.55,
      style: 'gableHip', overhang: 1.9, roofRise: 3.8, nu: 12, nv: 4, colR: 0.28, doorH: 4.2, chishouScale: 0.45,
    });
    A.stairs({ batch: b, x: cx, z: cz + hd + gd / 2 + 1.0, y0: 0, y1: 0.8, width: 6, dir: 'south', steps: 5, run: 0.38 });
    b.box('ground', hw * 2 - 2, 0.8, hd * 2 - 2, cx, 0.4, cz);
    // 主殿（月台 + 台明 + 殿身）
    const m = o.main;
    plinth(b, { x: cx, z: m.z, w: m.pw, d: m.pd, y0: 0.8, h: m.ph });
    A.stairs({ batch: b, x: cx, z: m.z + m.pd / 2, y0: 0.8, y1: 0.8 + m.ph, width: m.stW || 10, dir: 'south', steps: 8, run: 0.4, ramp: true });
    railRect(b, {
      x: cx, z: m.z, w: m.pw - 0.8, d: m.pd - 0.8, y: 0.8 + m.ph, h: 1.0, gap: 2.2,
      gaps: { s: [-(m.stW || 10) / 2 - 0.5, (m.stW || 10) / 2 + 0.5] },
    });
    hallLow(b, {
      x: cx, z: m.z, baseY: 0.8 + m.ph, plinthH: 0.6,
      w: m.w, d: m.d, bays: m.bays || 7, depthBays: m.depthBays || 5, bodyH: m.bodyH,
      overhang: m.overhang || 3.0, doubleEave: !!m.doubleEave, style: m.style || 'gableHip',
      roofRise: m.roofRise || 9, lowRise: m.lowRise, wrapH: m.wrapH, upRise: m.upRise,
      plaque: m.plaque, beasts: m.beasts || 5, chishouScale: m.chishouScale || 0.9,
      colR: 0.38, doorH: m.doorH || 6.4, nu: m.nu || 24, nv: m.nv || 9,
    });
    if (o.sides !== false) {
      for (const s of [-1, 1]) {
        atRot(b, s > 0 ? -PI / 2 : PI / 2, cx + s * (hw - 12), m.z + 15, (t) => {
          hallLow(t, {
            x: 0, z: 0, w: 14, d: 8, bays: 3, bodyH: 5.0, baseY: 0.8, plinthH: 0.55,
            style: 'gable', overhang: 1.7, roofRise: 3.6, nu: 10, nv: 3, colR: 0.25, doorH: 3.8,
          });
        });
      }
    }
    for (const s of [-1, 1]) A.ding({ batch: b, x: cx + s * 6, y: 0.8, z: m.z + 12, scale: 0.95 });
    b.box('marbleFloor', 5, 0.06, hd * 1.1, cx, 0.83, cz + 4);
  }

  function buildSideCourts(b) {
    sideCourt(b, {
      cx: -333, cz: -72, hw: 33, hd: 40, wallH: 5.6, gateW: 15, gateD: 8, gateH: 5.8,
      main: {
        z: -78, w: 34, d: 18, pw: 46, pd: 28, ph: 2.0, bodyH: 9, bays: 7, depthBays: 5,
        style: 'gableHip', roofRise: 10, lowRise: 4.2, upRise: 5.0, doubleEave: true,
        plaque: '慈宁宫', beasts: 6, chishouScale: 1.1, stW: 12, doorH: 6.8, nu: 22, nv: 8,
      },
    });
    sideCourt(b, {
      cx: -333, cz: -180, hw: 30, hd: 31, wallH: 5.2, gateW: 13, gateD: 7, gateH: 5.2,
      main: {
        z: -186, w: 26, d: 14, pw: 38, pd: 22, ph: 1.6, bodyH: 7.5, bays: 5, depthBays: 3,
        style: 'gableHip', roofRise: 7.4, plaque: '寿康宫', beasts: 4, chishouScale: 0.85,
        stW: 10, doorH: 5.8, nu: 18, nv: 6,
      },
    });
    sideCourt(b, {
      cx: 333, cz: -58, hw: 30, hd: 35, wallH: 5.6, gateW: 15, gateD: 8, gateH: 5.8,
      main: {
        z: -64, w: 30, d: 16, pw: 42, pd: 26, ph: 2.0, bodyH: 8.5, bays: 7, depthBays: 5,
        style: 'gableHip', roofRise: 9, lowRise: 4.0, upRise: 4.6, doubleEave: true,
        plaque: '奉先殿', beasts: 6, chishouScale: 1.05, stW: 11, doorH: 6.4, nu: 20, nv: 7,
      },
    });
    sideCourt(b, {
      cx: 333, cz: -165, hw: 30, hd: 35, wallH: 5.2, gateW: 13, gateD: 7, gateH: 5.2,
      main: {
        z: -172, w: 26, d: 14, pw: 38, pd: 22, ph: 1.6, bodyH: 7.2, bays: 5, depthBays: 3,
        style: 'gableHip', roofRise: 7.2, plaque: '斋宫', beasts: 4, chishouScale: 0.85,
        stW: 10, doorH: 5.6, nu: 18, nv: 6,
      },
    });
  }

  /* =======================================================================
     注册
     ======================================================================= */
  FC.areas.innercourt = {
    name: '内廷',
    build(ctx) {
      const b = ctx.batch;
      buildAxis(b);
      buildSixPalaces(b);
      buildGarden(b);
      buildSideCourts(b);
      return [
        { name: '乾清宫', pos: [0, 22, -105], desc: '内廷正殿，重檐庑殿，汉白玉月台三出陛' },
        { name: '交泰殿', pos: [0, 13, -140], desc: '四角攒尖方殿，帝后大婚洞房' },
        { name: '坤宁宫', pos: [0, 21, -176], desc: '皇后中宫，重檐庑殿' },
        { name: '乾清门', pos: [0, 12, -40], desc: '内廷正门，八字琉璃影壁' },
        { name: '坤宁门', pos: [0, 8, -216], desc: '御花园正门' },
        { name: '万春亭', pos: [26, 13, -250], desc: '御花园重檐攒尖方亭' },
        { name: '堆秀山', pos: [30, 8, -330], desc: '御花园叠石假山，山顶御景亭' },
        { name: '御花园', pos: [0, 6, -286], desc: '宫廷后苑，亭台叠石' },
        { name: '东西六宫', pos: [190, 9, -175], desc: '十二组后妃院落' },
        { name: '慈宁宫', pos: [-333, 14, -78], desc: '西侧太后宫院' },
        { name: '奉先殿', pos: [333, 14, -64], desc: '东侧皇家祭祀殿院' },
      ];
    },
  };
})();
