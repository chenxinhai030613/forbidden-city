/* =========================================================================
   紫禁城 · 三维复原  —  arch.js
   中国古建构件生成库：屋顶（庑殿/歇山/攒尖/硬山/重檐）、斗拱、额枋、
   台基、栏杆、踏跺、宫墙、廊庑、殿宇、匾额。
   所有构件均写入传入的 FC.Batch，便于按材质合并，最大限度减少 draw call。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, FC = window.FC, M = FC.math, A = (FC.arch = {});

  /* =========================== 基础工具 =========================== */

  // 由多边形点阵生成条带几何（rows: [[Vector3,...], ...]），可带法线修正
  function stripGeo(rows, uPeriod, vScale, faceNormal) {
    const nr = rows.length, nc = rows[0].length;
    const pos = new Float32Array(nr * nc * 3), uv = new Float32Array(nr * nc * 2);
    const nor = new Float32Array(nr * nc * 3);
    let vi = 0;
    for (let r = 0; r < nr; r++) {
      let acc = 0;
      for (let c = 0; c < nc; c++) {
        const p = rows[r][c];
        if (c > 0) acc += p.distanceTo(rows[r][c - 1]);
        pos[vi * 3] = p.x; pos[vi * 3 + 1] = p.y; pos[vi * 3 + 2] = p.z;
        uv[vi * 2] = acc / uPeriod; uv[vi * 2 + 1] = (r / (nr - 1)) * vScale;
        if (faceNormal) {
          nor[vi * 3] = faceNormal.x; nor[vi * 3 + 1] = faceNormal.y; nor[vi * 3 + 2] = faceNormal.z;
        }
        vi++;
      }
    }
    const idx = [];
    for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c, b = a + 1, d = a + nc, e = d + 1;
      idx.push(a, b, e, a, e, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (faceNormal) g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    else g.computeVertexNormals();
    g.setIndex(idx);
    return g;
  }

  /* =========================== 屋顶参数化带 ===========================
     ax0,az0 : 檐口半宽 / 半深（含出檐）
     ax1,az1 : 顶部半宽 / 半深（庑殿 az1=0；攒尖 ax1=az1=0；重檐下檐为围脊矩形）
     y0,y1   : 檐口高 / 顶高
     curve   : 举折曲线指数（>1，越大越"举折"）
     lift    : 翼角起翘高度
     run     : 翼角出翘（外伸）
  =================================================================== */
  function roofPoint(o, face, s, t) {
    const ax = o.ax0 + (o.ax1 - o.ax0) * t;
    const az = o.az0 + (o.az1 - o.az0) * t;
    const yb = o.y0 + (o.y1 - o.y0) * Math.pow(t, o.curve);
    const w = Math.pow(Math.abs(s), o.liftPow) * Math.pow(1 - t, o.liftFall);
    const li = (o.lift || 0) * w;
    const ru = (o.run || 0) * w;
    const ss = s >= 0 ? 1 : -1;
    let x, z;
    if (face === 0) { x = s * ax + ss * ru; z = az + ru; }
    else if (face === 1) { x = s * ax - ss * ru; z = -(az + ru); }
    else if (face === 2) { z = s * az + ss * ru; x = ax + ru; }
    else { z = s * az - ss * ru; x = -(ax + ru); }
    return new T.Vector3(x, yb + li, z);
  }
  const FACE_OUT = [
    new T.Vector3(0, 1, 0.55), new T.Vector3(0, 1, -0.55),
    new T.Vector3(0.55, 1, 0), new T.Vector3(-0.55, 1, 0),
  ];

  function faceGrid(o, face, nu, nv) {
    nu = nu || o.nu || 44; nv = nv || o.nv || 16;
    const stride = nu + 1;
    const pos = new Float32Array(stride * (nv + 1) * 3);
    const uv = new Float32Array(stride * (nv + 1) * 2);
    const halfW = face < 2 ? o.ax0 : o.az0;
    const slopeLen = Math.sqrt(
      Math.pow(o.y1 - o.y0, 2) +
      Math.pow(face < 2 ? o.az0 - o.az1 : o.ax0 - o.ax1, 2)
    );
    let k = 0;
    for (let j = 0; j <= nv; j++) {
      const t = j / nv;
      for (let i = 0; i <= nu; i++) {
        const s = -1 + (2 * i) / nu;
        const p = roofPoint(o, face, s, t);
        pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
        uv[k * 2] = (s * halfW) / (o.uPeriod || 3.4);
        uv[k * 2 + 1] = (t * slopeLen * 1.06) / (o.vPeriod || 4.0);
        k++;
      }
    }
    const idx = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 自动翻转朝内法线
    const nrm = g.getAttribute('normal');
    const out = FACE_OUT[face];
    const dot = nrm.getX(0) * out.x + nrm.getY(0) * out.y + nrm.getZ(0) * out.z;
    if (dot < 0) {
      const ia = g.index.array;
      for (let i = 0; i < ia.length; i += 3) { const tmp = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = tmp; }
      g.index.needsUpdate = true;
      g.computeVertexNormals();
    }
    return g;
  }

  // 沿檐口的一圈收边构件：勾头滴水条带 + 檐口板 + 檐下椽头斜面
  function eaveTrim(o, batch, face, keyEnd, keyFascia, keySoffit) {
    const nu = o.nu || 44;
    const rowsEnd = [], rowsFascia = [], rowsSoffit = [];
    const thick = o.eaveThick || 0.34;
    for (let i = 0; i <= nu; i++) {
      const s = -1 + (2 * i) / nu;
      const p = roofPoint(o, face, s, 0);
      // 在外侧方向推开一点，避免与屋面 z-fighting
      const dir = new T.Vector3();
      if (face === 0) dir.set(0, 0, 1); else if (face === 1) dir.set(0, 0, -1);
      else if (face === 2) dir.set(1, 0, 0); else dir.set(-1, 0, 0);
      const pOut = p.clone().addScaledVector(dir, 0.06);
      rowsEnd.push([pOut.clone(), pOut.clone().add(new T.Vector3(0, -thick, 0))]);
      rowsFascia.push([pOut.clone().add(new T.Vector3(0, -thick, 0)), pOut.clone().add(new T.Vector3(0, -thick - 0.30, 0))]);
      const inw = p.clone().addScaledVector(dir, -(o.soffitDepth || 2.2)).add(new T.Vector3(0, -thick - 0.30, 0));
      rowsSoffit.push([pOut.clone().add(new T.Vector3(0, -thick - 0.30, 0)), inw]);
    }
    // rows[0] 为上排, rows[1] 为下排
    const mk = (rowsArr, key, flip) => {
      const r0 = [], r1 = [];
      for (const pair of rowsArr) { r0.push(pair[0]); r1.push(pair[1]); }
      const g = stripGeo([r0, r1], o.uPeriod || 2.2, 1, null);
      batch.add(key, g);
    };
    mk(rowsEnd, keyEnd || 'tileEnd');
    mk(rowsFascia, keyFascia || 'underEave');
    mk(rowsSoffit, keySoffit || 'rafter');
  }

  // 顶点坐标采样（用于脊）
  function edgePath(o, face, sgn, n) {
    n = n || 10;
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(roofPoint(o, face, sgn, i / n));
    return pts;
  }

  // 脊：沿路径的梁 + 端头小构件
  function ridgeAlong(batch, pts, w, h, key, liftY) {
    const up = liftY === undefined ? h * 0.42 : liftY;
    const arr = pts.map((p) => p.clone().add(new T.Vector3(0, up, 0)));
    for (let i = 0; i < arr.length - 1; i++) {
      FC.util.beamBetween(arr[i], arr[i + 1], w, h, key, batch);
    }
    return arr;
  }

  // 吻兽轮廓（局部：x 沿脊，y 向上）
  let _chiShape = null;
  function chishouShape() {
    if (_chiShape) return _chiShape;
    const s = new T.Shape();
    // 鸱吻：基座 → 龙身 → 昂首（朝脊心）→ 卷尾（向外上方）
    s.moveTo(-0.62, 0);
    s.lineTo(0.56, 0);
    s.lineTo(0.63, 0.20);
    s.bezierCurveTo(0.60, 0.52, 0.44, 0.60, 0.38, 0.84);
    s.bezierCurveTo(0.33, 1.02, 0.42, 1.14, 0.34, 1.26);
    s.lineTo(0.47, 1.33);
    s.lineTo(0.31, 1.41);
    s.lineTo(0.42, 1.48);
    s.bezierCurveTo(0.20, 1.62, 0.02, 1.55, -0.03, 1.36);
    s.bezierCurveTo(-0.14, 1.30, -0.20, 1.44, -0.35, 1.39);
    s.bezierCurveTo(-0.53, 1.33, -0.45, 1.12, -0.57, 1.02);
    s.bezierCurveTo(-0.70, 0.90, -0.60, 0.66, -0.65, 0.48);
    s.bezierCurveTo(-0.72, 0.28, -0.67, 0.12, -0.62, 0);
    _chiShape = s;
    return s;
  }
  function addChishou(batch, x, y, z, flip, scale, rotY) {
    const g = new T.ExtrudeGeometry(chishouShape(), {
      depth: 0.42, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8,
    });
    const m = new T.Matrix4();
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, rotY || 0, 0));
    m.compose(new T.Vector3(x, y, z), q, new T.Vector3(flip ? -scale : scale, scale, scale));
    g.applyMatrix4(m);
    batch.add('tile', g);
  }

  // 走兽（脊兽小剪影）
  let _beastGeo = null;
  function beastGeo() {
    if (_beastGeo) return _beastGeo;
    const s = new T.Shape();
    s.moveTo(-0.10, 0);
    s.lineTo(0.10, 0);
    s.lineTo(0.12, 0.10);
    s.lineTo(0.06, 0.14);
    s.lineTo(0.10, 0.20);
    s.bezierCurveTo(0.14, 0.26, 0.10, 0.32, 0.02, 0.32);
    s.lineTo(0.02, 0.38);
    s.lineTo(-0.03, 0.40);
    s.lineTo(-0.04, 0.30);
    s.bezierCurveTo(-0.14, 0.30, -0.16, 0.20, -0.12, 0.10);
    s.lineTo(-0.10, 0);
    _beastGeo = new T.ExtrudeGeometry(s, { depth: 0.10, bevelEnabled: false, curveSegments: 3 });
    _beastGeo.translate(-0.03, 0, -0.05);
    return _beastGeo;
  }
  function addBeasts(batch, pts, count, scale, key) {
    // 沿脊靠檐一端排布
    const n = pts.length;
    for (let i = 0; i < count; i++) {
      const t = 0.03 + (i / Math.max(1, count)) * 0.20;
      const idx = M.clamp(Math.floor(t * (n - 1)), 0, n - 2);
      const p = pts[idx].clone();
      const g = beastGeo().clone();
      const m = new T.Matrix4();
      m.compose(p.add(new T.Vector3(0, (scale || 1) * 0.22, 0)),
        new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI / 2, 0)),
        new T.Vector3(scale || 1, scale || 1, scale || 1));
      g.applyMatrix4(m);
      batch.add(key || 'tile', g);
    }
  }

  // 宝顶
  function addFinial(batch, x, y, z, scale) {
    const pts = [];
    const prof = [
      [0.0, 0.0], [0.62, 0.0], [0.66, 0.10], [0.46, 0.22], [0.40, 0.34],
      [0.54, 0.50], [0.50, 0.64], [0.30, 0.78], [0.36, 0.94], [0.40, 1.06],
      [0.26, 1.24], [0.10, 1.40], [0.05, 1.72], [0.0, 1.80],
    ];
    for (const p of prof) pts.push(new T.Vector2(p[0] * scale, p[1] * scale));
    const g = new T.LatheGeometry(pts, 24);
    g.translate(x, y, z);
    batch.add('gold', g);
    // 宝顶下的须弥座
    batch.cyl('gold', 0.95 * scale, 0.95 * scale, 0.22 * scale, 16, x, y - 0.11 * scale, z);
  }

  /* ---------------- 屋顶主入口 ---------------- */
  A.roofInfo = null;
  A.roof = function (o) {
    const batch = o.batch;
    batch.pushOffset(o.x || 0, o.z || 0);
    try {
    const style = o.style || 'hip';
    o.nu = o.nu || (o.w > 30 ? 64 : 40);
    o.nv = o.nv || (o.w > 30 ? 22 : 14);
    o.curve = o.curve || 1.75;
    o.liftPow = o.liftPow || 5.0;
    o.liftFall = o.liftFall || 1.35;
    o.lift = o.lift !== undefined ? o.lift : 1.1;
    o.run = o.run !== undefined ? o.run : 0.75;
    o.uPeriod = 3.4;
    o.vPeriod = 4.0;
    o.ax0 = o.w / 2;
    o.az0 = o.d / 2;
    o.y0 = o.yEave;
    o.y1 = o.yTop;
    const info = { style, topY: o.y1, ridgeLen: 0, eaveY: o.y0, zB: 0, axB: 0, yB: 0 };

    if (style === 'hip') {
      // 正脊沿 x 方向，长度 = w - d（若为负则退化）
      let Lr = Math.max(o.w - o.d, o.w * 0.12);
      o.ax1 = Lr / 2; o.az1 = 0;
      for (let f = 0; f < 4; f++) batch.add(o.tileKey || 'tile', faceGrid(o, f));
      // 收边
      for (let f = 0; f < 4; f++) eaveTrim(o, batch, f);
      // 正脊
      const ry = o.y1;
      FC.util.beamBetween(new T.Vector3(-o.ax1, ry + 0.42, 0), new T.Vector3(o.ax1, ry + 0.42, 0), 0.62, 0.84, 'ridge', batch);
      // 垂脊
      for (const [f, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
        const pts = edgePath(o, f, s, 14);
        ridgeAlong(batch, pts, 0.40, 0.46, 'ridge');
        addBeasts(batch, pts, o.beasts || 6, 0.34, 'tile');
      }
      // 吻兽
      const cs = o.chishouScale || M.clamp(o.w / 34, 0.7, 1.7);
      addChishou(batch, -o.ax1 - 0.06, ry + 0.84, 0, false, cs, 0);
      addChishou(batch, o.ax1 + 0.06, ry + 0.84, 0, true, cs, 0);
      info.ridgeLen = 2 * o.ax1;
    } else if (style === 'pyramid') {
      o.ax1 = 0; o.az1 = 0;
      for (let f = 0; f < 4; f++) batch.add(o.tileKey || 'tile', faceGrid(o, f));
      for (let f = 0; f < 4; f++) eaveTrim(o, batch, f);
      for (const [f, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
        const pts = edgePath(o, f, s, 12);
        ridgeAlong(batch, pts, 0.34, 0.40, 'ridge');
        addBeasts(batch, pts, Math.min(o.beasts || 5, 5), 0.30, 'tile');
      }
      addFinial(batch, 0, o.y1 - 0.10, 0, o.finialScale || 1.35);
    } else if (style === 'gableHip') {
      // 歇山：下段四坡带 + 上段两坡带 + 山花
      const axB = o.gableHalfW !== undefined ? o.gableHalfW : o.ax0 - 0.42 * o.az0;
      const tB = 0.52;
      const yB = o.y0 + (o.y1 - o.y0) * Math.pow(tB, o.curve);
      const azB = o.az0 * (1 - tB);
      const lower = Object.assign({}, o, { ax0: o.ax0, az0: o.az0, ax1: axB, az1: azB, y0: o.y0, y1: yB, curve: o.curve, lift: o.lift, run: o.run });
      for (let f = 0; f < 4; f++) batch.add(o.tileKey || 'tile', faceGrid(lower, f));
      for (let f = 0; f < 4; f++) eaveTrim(lower, batch, f);
      // 上段（两坡 + 山花）
      const upper = Object.assign({}, o, {
        ax0: axB, az0: azB, ax1: axB, az1: 0, y0: yB, y1: o.y1,
        lift: o.lift * 0.0, run: 0, liftPow: 5, liftFall: 1.2,
      });
      batch.add(o.tileKey || 'tile', faceGrid(upper, 0));
      batch.add(o.tileKey || 'tile', faceGrid(upper, 1));
      batch.add('gable', faceGrid(upper, 2));
      batch.add('gable', faceGrid(upper, 3));
      // 正脊
      FC.util.beamBetween(new T.Vector3(-axB, o.y1 + 0.40, 0), new T.Vector3(axB, o.y1 + 0.40, 0), 0.56, 0.78, 'ridge', batch);
      const cs = o.chishouScale || M.clamp(axB / 14, 0.6, 1.5);
      addChishou(batch, -axB - 0.10, o.y1 + 0.74, 0, false, cs, 0);
      addChishou(batch, axB + 0.10, o.y1 + 0.74, 0, true, cs, 0);
      // 垂脊（山花斜边）+ 博缝板
      for (const f of [2, 3]) {
        for (const s of [1, -1]) {
          const pts = edgePath(upper, f, s, 10);
          ridgeAlong(batch, pts, 0.34, 0.38, 'ridge');
          addBeasts(batch, pts, 4, 0.28, 'tile');
        }
      }
      // 戗脊（下段角脊）
      for (const [f, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
        const pts = edgePath(lower, f, s, 10);
        ridgeAlong(batch, pts, 0.32, 0.36, 'ridge');
      }
      // 山花下收边（博缝板）
      for (const sx of [-1, 1]) {
        FC.util.beamBetween(new T.Vector3(sx * (axB + 0.06), yB - 0.05, azB), new T.Vector3(sx * (axB + 0.06), yB - 0.05, -azB), 0.22, 0.34, 'ridge', batch);
      }
      info.ridgeLen = 2 * axB; info.zB = azB; info.axB = axB; info.yB = yB;
    } else if (style === 'band') {
      // 重檐下檐：从檐口收到顶部矩形（围脊处），不设正脊
      o.ax1 = o.topAx; o.az1 = o.topAz;
      for (let f = 0; f < 4; f++) batch.add(o.tileKey || 'tile', faceGrid(o, f));
      for (let f = 0; f < 4; f++) eaveTrim(o, batch, f);
      // 围脊收口
      if (o.ridgeTop !== false) {
        batch.box('ridge', o.ax1 * 2 + 0.3, 0.3, 0.34, 0, o.y1 + 0.15, o.az1);
        batch.box('ridge', o.ax1 * 2 + 0.3, 0.3, 0.34, 0, o.y1 + 0.15, -o.az1);
        batch.box('ridge', 0.34, 0.3, o.az1 * 2 + 0.3, o.ax1, o.y1 + 0.15, 0);
        batch.box('ridge', 0.34, 0.3, o.az1 * 2 + 0.3, -o.ax1, o.y1 + 0.15, 0);
      }
      info.ridgeLen = 0;
    } else if (style === 'gable') {
      // 硬山/悬山：两坡 + 山墙
      o.ax1 = o.ax0; o.az1 = 0;
      batch.add(o.tileKey || 'tile', faceGrid(o, 0));
      batch.add(o.tileKey || 'tile', faceGrid(o, 1));
      batch.add(o.sideKey || 'wall', faceGrid(o, 2));
      batch.add(o.sideKey || 'wall', faceGrid(o, 3));
      for (let f = 0; f < 2; f++) eaveTrim(o, batch, f);
      FC.util.beamBetween(new T.Vector3(-o.ax0, o.y1 + 0.34, 0), new T.Vector3(o.ax0, o.y1 + 0.34, 0), 0.46, 0.62, 'ridge', batch);
      // 博缝板 / 山墙压边
      for (const f of [2, 3]) for (const s of [1, -1]) {
        const pts = edgePath(o, f, s, 8);
        ridgeAlong(batch, pts, 0.26, 0.30, 'ridge');
      }
      const cs = o.chishouScale || 0.7;
      addChishou(batch, -o.ax0 - 0.1, o.y1 + 0.60, 0, false, cs, 0);
      addChishou(batch, o.ax0 + 0.1, o.y1 + 0.60, 0, true, cs, 0);
      info.ridgeLen = 2 * o.ax0;
    }
    return info;
    } finally { batch.popOffset(); }
  };

  /* =========================== 台基与踏跺 =========================== */
  A.plinth = function (o) {
    const b = o.batch, w = o.w, d = o.d, h = o.h || 1.2;
    const levels = o.levels || 1;
    let cw = w, cd = d, y = o.baseY || 0;
    const each = h / levels;
    for (let i = 0; i < levels; i++) {
      // 须弥座式：主体 + 上下枭混
      b.box('stone', cw, each * 0.62, cd, o.x || 0, y + each * 0.31, o.z || 0);
      b.box('marble', cw + 0.22, each * 0.18, cd + 0.22, o.x || 0, y + each * 0.62 + each * 0.09, o.z || 0);
      b.box('marble', cw + 0.30, each * 0.2, cd + 0.30, o.x || 0, y + each * 0.8 + each * 0.1, o.z || 0);
      y += each; cw -= (o.inset || 0.5) * 2; cd -= (o.inset || 0.5) * 2;
    }
    // 阶条石顶面
    b.box('marble', cw + 0.14, 0.16, cd + 0.14, o.x || 0, y + 0.08, o.z || 0);
    return y + 0.16;
  };

  A.stairs = function (o) {
    const b = o.batch;
    const { x = 0, z = 0, y0 = 0, y1 = 1, width = 8, dir = 'south' } = o;
    const steps = o.steps || Math.max(3, Math.round((y1 - y0) / 0.16));
    const rise = (y1 - y0) / steps;
    const run = o.run || 0.34;
    const sign = dir === 'south' ? 1 : dir === 'north' ? -1 : dir === 'east' ? 1 : -1;
    const alongX = dir === 'east' || dir === 'west';
    const rampW = o.ramp ? Math.min(width * 0.32, 3.4) : 0;
    for (let i = 0; i < steps; i++) {
      const y = y0 + rise * (i + 0.5);
      const depth = run * (steps - i);
      if (alongX) {
        b.box('marble', depth, rise, width, x + sign * depth / 2, y, z);
      } else {
        b.box('marble', width, rise, depth, x, y, z + sign * depth / 2);
      }
    }
    if (rampW) {
      // 御路：斜置石板
      const len = Math.sqrt(Math.pow(run * steps, 2) + Math.pow(y1 - y0, 2));
      const ang = Math.atan2(y1 - y0, run * steps);
      if (!alongX) {
        b.box('ramp', rampW, 0.22, len, x, (y0 + y1) / 2 + 0.06, z + sign * (run * steps) / 2, 0, ang * sign, 0, false);
      } else {
        b.box('ramp', len, 0.22, rampW, x + sign * (run * steps) / 2, (y0 + y1) / 2 + 0.06, z, Math.PI / 2, ang * sign, 0, false);
      }
      // 御路两侧的垂带石
      for (const s of [-1, 1]) {
        if (alongX) {
          b.box('marble', len, 0.5, 0.9, x + sign * (run * steps) / 2, (y0 + y1) / 2, z + s * (width / 2));
        } else {
          b.box('marble', 0.9, 0.5, len, x + s * (width / 2), (y0 + y1) / 2, z + sign * (run * steps) / 2);
        }
      }
    }
  };

  /* ---------------- 栏杆 ---------------- */
  A.railing = function (o) {
    const b = o.batch;
    const { x = 0, z = 0, w, d, y = 0, h = 1.1 } = o;
    const gap = o.gap || 2.0;
    const openFront = o.openFront !== undefined ? o.openFront : 0;
    const openBack = o.openBack !== undefined ? o.openBack : 0;
    const key = o.key || 'marble';
    const drawSide = (x1, z1, x2, z2, offset) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(1, Math.round(len / gap));
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const mx = x1 + ux * len * (t0 + t1) / 2, mz = z1 + uz * len * (t0 + t1) / 2;
        // 栏板
        const pw = Math.max(0.14, Math.abs(ux) * len / n * 0.9), pd = Math.max(0.14, Math.abs(uz) * len / n * 0.9);
        b.box(key, pw, 0.78, pd, mx, y + 0.42, mz);
        // 望柱
        for (const tt of [t0]) {
          const px = x1 + ux * len * tt, pz = z1 + uz * len * tt;
          b.box(key, 0.30, h, 0.30, px, y + h / 2, pz);
          b.box(key, 0.42, 0.16, 0.42, px, y + h + 0.08, pz);
          b.cyl(key, 0.15, 0.2, 0.3, 8, px, y + h + 0.28, pz);
        }
      }
      // 端头望柱
      b.box(key, 0.30, h, 0.30, x2, y + h / 2, z2);
      b.box(key, 0.42, 0.16, 0.42, x2, y + h + 0.08, z2);
    };
    // 地栿
    const t = 0.34;
    b.box(key, w, 0.18, t, x, y + 0.09, z - d / 2 + t / 2);
    b.box(key, w, 0.18, t, x, y + 0.09, z + d / 2 - t / 2);
    b.box(key, t, 0.18, d, x - w / 2 + t / 2, y + 0.09, z);
    b.box(key, t, 0.18, d, x + w / 2 - t / 2, y + 0.09, z);
    drawSide(x - w / 2 + t, z - d / 2 + t, x + w / 2 - t, z - d / 2 + t);
    drawSide(x - w / 2 + t, z + d / 2 - t, x + w / 2 - t, z + d / 2 - t);
    drawSide(x - w / 2 + t, z - d / 2 + t, x - w / 2 + t, z + d / 2 - t);
    drawSide(x + w / 2 - t, z - d / 2 + t, x + w / 2 - t, z + d / 2 - t);
    // 螭首（排水兽）沿外沿
    if (o.chishou !== false) {
      const cs = 1.0;
      const step = 2.4;
      for (let px = -w / 2 + 1; px < w / 2; px += step) {
        for (const zz of [z - d / 2 - 0.25, z + d / 2 + 0.25]) {
          b.box('marble', 0.34, 0.34, 0.62, x + px, y - 0.05, zz);
        }
      }
      for (let pz = -d / 2 + 1; pz < d / 2; pz += step) {
        for (const xx of [x - w / 2 - 0.25, x + w / 2 + 0.25]) {
          b.box('marble', 0.62, 0.34, 0.34, xx, y - 0.05, z + pz);
        }
      }
    }
  };

  /* ---------------- 三台（多层须弥座 + 栏杆 + 踏跺） ---------------- */
  A.terrace = function (o) {
    const b = o.batch;
    let w = o.w, d = o.d, y = o.y0 || 0;
    const tiers = o.tiers || 3, totalH = o.h;
    const each = totalH / tiers;
    const tops = [];
    for (let i = 0; i < tiers; i++) {
      const inset = o.inset || 4.2;
      // 主体
      b.box('stone', w - 0.4, each * 0.72, d - 0.4, o.x, y + each * 0.36, o.z);
      // 须弥座上下线脚
      b.box('marble', w, each * 0.12, d, o.x, y + each * 0.86, o.z);
      b.box('marble', w + 0.1, each * 0.10, d + 0.1, o.x, y + each * 0.06, o.z);
      // 台面
      b.box('marble', w, 0.22, d, o.x, y + each - 0.11, o.z);
      const topY = y + each;
      // 栏杆（内退一点）
      A.railing({
        batch: b, x: o.x, z: o.z, w: w - 1.1, d: d - 1.1, y: topY, h: 1.05,
        gap: 1.9, chishou: true,
      });
      tops.push(topY);
      y = topY;
      w -= inset * 2; d -= inset * 2;
    }
    // 南面大踏跺（每层）
    let ww = o.w, dd = o.d, yy = o.y0 || 0;
    for (let i = 0; i < tiers; i++) {
      const inset = o.inset || 4.2;
      const nextY = yy + each;
      const stairW = o.stairW || Math.min(ww * 0.34, 34);
      A.stairs({
        batch: b, x: o.x, z: o.z + dd / 2, y0: yy, y1: nextY,
        width: stairW, dir: 'south', steps: Math.max(4, Math.round(each / 0.17)), run: 0.36, ramp: true,
      });
      // 两侧小踏跺
      for (const s of [-1, 1]) {
        A.stairs({
          batch: b, x: o.x + s * (ww * 0.34), z: o.z + dd / 2 + 2.0, y0: yy, y1: nextY,
          width: 5.2, dir: 'south', steps: Math.max(4, Math.round(each / 0.17)), run: 0.36,
        });
      }
      // 北面踏跺
      A.stairs({
        batch: b, x: o.x, z: o.z - dd / 2, y0: yy, y1: nextY,
        width: stairW * 0.7, dir: 'north', steps: Math.max(4, Math.round(each / 0.17)), run: 0.36, ramp: true,
      });
      yy = nextY;
      ww -= inset * 2; dd -= inset * 2;
    }
    return { topY: y, tops };
  };

  /* =========================== 殿宇 =========================== */
  // 生成柱网 x 坐标（明间大、次间递减）
  A.bayPositions = function (total, n, taper) {
    taper = taper || 0.62;
    const wts = [];
    for (let i = 0; i < n; i++) {
      const c = Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2);
      wts.push(1 - taper * Math.pow(c, 1.7));
    }
    const sum = wts.reduce((a, b) => a + b, 0);
    const xs = [-total / 2];
    let acc = -total / 2;
    for (let i = 0; i < n; i++) { acc += (wts[i] / sum) * total; xs.push(acc); }
    return xs;
  };

  function perimBand(o, y0, y1, inset, thickness, key, uvPerim) {
    // 沿建筑外圈的一圈带状构件（斗拱 / 垫板 / 围脊）
    const b = o.batch;
    const w = o.w - inset * 2, d = o.d - inset * 2;
    const k = uvPerim || 4.8;
    const vh = y1 - y0;
    const mk = (len, cx, cz, rotY) => {
      const g = new T.PlaneGeometry(len, vh);
      // 平面默认 UV 0..1，改写为米制并配合材质周期
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / k), uv.getY(i) * (vh / (o.vh || 1.3)));
      const m = new T.Matrix4().makeRotationY(rotY);
      m.setPosition(cx, (y0 + y1) / 2, cz);
      g.applyMatrix4(m);
      b.add(key, g);
    };
    // 南 / 北
    mk(w, 0, d / 2, 0);
    mk(w, 0, -d / 2, Math.PI);
    // 东 / 西
    mk(d, w / 2, 0, Math.PI / 2);
    mk(d, -w / 2, 0, -Math.PI / 2);
    // 转角封板
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box(key, 0.4, vh, 0.4, sx * w / 2, (y0 + y1) / 2, sz * d / 2);
    }
  }

  // 单栋殿宇
  A.hall = function (o) {
    const b = o.batch;
    const x = o.x || 0, z = o.z || 0;
    const w = o.w, d = o.d;
    const baseY = o.baseY || 0;
    const bodyH = o.bodyH || 11;          // 檐柱高
    const bays = o.bays || 9, depthBays = o.depthBays || 5;
    const colR = o.colR || 0.42;
    const overhang = o.overhang !== undefined ? o.overhang : 2.4;
    const tileKey = o.tileKey || 'tile';
    const xs = A.bayPositions(w, bays, o.taper);
    const zs = A.bayPositions(d, depthBays, o.taper);
    const plinthH = o.plinthH !== undefined ? o.plinthH : 1.1;
    const yPl = baseY + plinthH;

    /* ---- 台基 ---- */
    if (!o.noPlinth) {
      A.plinth({ batch: b, x, z, w: w + 2.2, d: d + 2.2, h: plinthH, baseY });
      if (o.steps !== false) {
        A.stairs({
          batch: b, x, z: z + d / 2 + 2.6, y0: baseY, y1: baseY + plinthH, width: Math.min(w * 0.42, 16),
          dir: 'south', steps: Math.max(3, Math.round(plinthH / 0.17)), run: 0.36, ramp: true,
        });
      }
    }

    /* ---- 柱子 ---- */
    const colH = bodyH;
    const colPos = [];
    for (const px of xs) { colPos.push([px, -d / 2]); colPos.push([px, d / 2]); }
    for (const pz of zs.slice(1, -1)) { colPos.push([-w / 2, pz]); colPos.push([w / 2, pz]); }
    // 廊内柱（前后内退一柱）不倒角
    for (const [px, pz] of colPos) {
      b.cyl('column', colR * 0.92, colR, colH, 12, x + px, yPl + colH / 2, z + pz);
      b.cyl('marble', colR * 1.25, colR * 1.45, 0.34, 12, x + px, yPl + 0.17, z + pz);
      // 柱头
      b.box('column', colR * 2.6, 0.3, colR * 2.6, x + px, yPl + colH - 0.15, z + pz);
    }

    /* ---- 门窗与墙体 ---- */
    const doorH = o.doorH || Math.min(bodyH - 1.5, 7.2);
    const wallKey = o.wallKey || 'wall';
    // 正面（南，+z）
    for (let i = 0; i < bays; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, bw = xs[i + 1] - xs[i];
      const isCenter = Math.abs(i - (bays - 1) / 2) < 0.51;
      // 隔扇门
      const pg = new T.PlaneGeometry(bw * 0.94, doorH);
      const m = new T.Matrix4().makeTranslation(x + cx, yPl + doorH / 2, z + d / 2 - 0.16);
      pg.applyMatrix4(m);
      b.add(o.doorKey || 'door', pg);
      // 门上方走马板
      if (bodyH - 0.95 > doorH) {
        b.box(wallKey, bw - 0.1, bodyH - 0.95 - doorH, 0.42, x + cx, yPl + doorH + (bodyH - 0.95 - doorH) / 2, z + d / 2 - 0.16);
      }
      // 门槛石
      b.box('stone', bw * 0.98, 0.22, 0.5, x + cx, yPl + 0.11, z + d / 2 - 0.16);
    }
    // 背面（北）
    b.box(wallKey, w, bodyH - 0.2, 0.55, x, yPl + (bodyH - 0.2) / 2 + 0.1, z - d / 2 + 0.05);
    if (o.backDoor) {
      const bw = xs[bays] - xs[bays - 1];
      const pg = new T.PlaneGeometry(bw * 0.9, doorH);
      pg.applyMatrix4(new T.Matrix4().makeTranslation(x, yPl + doorH / 2, z - d / 2 - 0.2));
      b.add('door', pg);
    }
    // 两侧
    for (const sx of [-1, 1]) {
      b.box(wallKey, 0.55, bodyH - 0.2, d, x + sx * (w / 2 - 0.05), yPl + (bodyH - 0.2) / 2 + 0.1, z);
    }

    /* ---- 额枋 / 斗拱 / 椽头 ---- */
    const beamTop = yPl + bodyH;               // 柱顶
    // 额枋
    b.box('paint', w + 0.3, 0.92, 0.5, x, beamTop - 0.46, z + d / 2 + 0.06);
    b.box('paint', w + 0.3, 0.92, 0.5, x, beamTop - 0.46, z - d / 2 - 0.06);
    b.box('paint', 0.5, 0.92, d + 0.3, x + w / 2 + 0.06, beamTop - 0.46, z);
    b.box('paint', 0.5, 0.92, d + 0.3, x - w / 2 - 0.06, beamTop - 0.46, z);
    // 斗拱层
    const dgH = o.dougongH || 1.25;
    o.w = w; o.d = d; // perimBand uses o.w/o.d
    b.pushOffset(x, z);
    perimBand({ batch: b, w: w + 0.1, d: d + 0.1, vh: dgH }, beamTop, beamTop + dgH, -0.18, 0.3, 'dougong', 4.8);
    b.popOffset();
    // 挑檐枋 + 檐下阴影
    b.box('underEave', w + 1.4, 0.34, 0.5, x, beamTop + dgH + 0.17, z + d / 2 + 0.55);
    b.box('underEave', w + 1.4, 0.34, 0.5, x, beamTop + dgH + 0.17, z - d / 2 - 0.55);
    b.box('underEave', 0.5, 0.34, d + 1.4, x + w / 2 + 0.55, beamTop + dgH + 0.17, z);
    b.box('underEave', 0.5, 0.34, d + 1.4, x - w / 2 - 0.55, beamTop + dgH + 0.17, z);
    // 椽头（斗拱上方一圈）
    const rafterY0 = beamTop + dgH + 0.34;
    b.pushOffset(x, z);
    perimBand({ batch: b, w: w + 1.1, d: d + 1.1, vh: 0.55 }, rafterY0, rafterY0 + 0.55, 0, 0.2, 'rafter', 3.2);
    b.popOffset();
    // 挑檐檩
    b.box('paint', w + 2.0, 0.4, 0.4, x, rafterY0 + 0.42, z + d / 2 + 1.05);
    b.box('paint', w + 2.0, 0.4, 0.4, x, rafterY0 + 0.42, z - d / 2 - 1.05);
    b.box('paint', 0.4, 0.4, d + 2.0, x + w / 2 + 1.05, rafterY0 + 0.42, z);
    b.box('paint', 0.4, 0.4, d + 2.0, x - w / 2 - 1.05, rafterY0 + 0.42, z);

    const eaveY = rafterY0 + 0.62;

    /* ---- 屋顶 ---- */
    const roofW = w + overhang * 2, roofD = d + overhang * 2;
    const roofRise = o.roofRise !== undefined ? o.roofRise : Math.min(roofD * 0.52, 15);
    if (o.doubleEave) {
      // 下檐：从大檐口收到围脊
      const lowRise = o.lowRise !== undefined ? o.lowRise : roofRise * 0.42;
      const wallW = w + 0.9, wallD = d + 0.9;
      const lowInfo = A.roof({
        batch: b, style: 'band', x, z,
        w: roofW, d: roofD, yEave: eaveY, yTop: eaveY + lowRise,
        topAx: wallW / 2, topAz: wallD / 2,
        curve: 1.7, lift: o.lift || 1.15, run: o.run || 0.8,
        tileKey, soffitDepth: overhang + 0.6,
        liftPow: 5.0, liftFall: 1.3,
      });
      // 上檐围脊墙
      const wrapH = o.wrapH !== undefined ? o.wrapH : 1.0;
      const wrapY = eaveY + lowRise;
      b.box('tile', wallW, wrapH, wallD, x, wrapY + wrapH / 2, z);
      b.box('ridge', wallW + 0.4, 0.26, wallD + 0.4, x, wrapY + wrapH + 0.13, z);
      // 上檐
      const upEave = wrapY + wrapH + 0.35;
      const upW = w + overhang * 1.32, upD = d + overhang * 1.32;
      const upRise = o.upRise !== undefined ? o.upRise : roofRise * 0.78;
      A.roof({
        batch: b, style: o.style || 'hip', x, z,
        w: upW, d: upD, yEave: upEave, yTop: upEave + upRise,
        curve: 2.0, lift: (o.lift || 1.15) * 0.9, run: (o.run || 0.8) * 0.9,
        tileKey, beasts: o.beasts || 7, chishouScale: o.chishouScale,
        soffitDepth: overhang * 1.32 + 0.4,
        gableHalfW: o.gableHalfW,
      });
    } else {
      A.roof({
        batch: b, style: o.style || 'hip', x, z,
        w: roofW, d: roofD, yEave: eaveY, yTop: eaveY + roofRise,
        curve: o.curve || 1.75, lift: o.lift, run: o.run,
        tileKey, beasts: o.beasts || 5, chishouScale: o.chishouScale,
        soffitDepth: overhang + 0.5, gableHalfW: o.gableHalfW,
        sideKey: o.sideKey,
      });
    }

    /* ---- 匾额 ---- */
    if (o.plaque) {
      const pw = Math.min(6.2, (xs[Math.floor(bays / 2) + 1] - xs[Math.floor(bays / 2)]) * 1.9);
      const ph = pw * 0.34;
      const m = FC.mats.plaque(o.plaque);
      const g = new T.PlaneGeometry(pw, ph);
      const mesh = new T.Mesh(g, m);
      mesh.position.set(x, beamTop - 0.62, z + d / 2 + 0.58);
      mesh.castShadow = false; mesh.receiveShadow = false;
      // 匾额无法合批，单独 small mesh 挂到 batch 的 parent 上
      b.extra(mesh);
    }
    return { eaveY, roofTop: eaveY + roofRise };
  };

  /* =========================== 廊庑 / 宫墙 =========================== */
  // 通用两坡顶（硬山/悬山），支持脊沿 x 或 z
  A.gableRoof = function (o) {
    const b = o.batch, T = THREE;
    const w = o.w, d = o.d, yE = o.yEave, yT = o.yTop;
    const rise = yT - yE, curve = o.curve || 1.45;
    const tileKey = o.tileKey || 'tile2', sideKey = o.sideKey || 'wall';
    const local = [];
    // 两坡
    for (const sgn of [1, -1]) {
      const rows = [];
      for (let r = 0; r <= 7; r++) {
        const t = r / 7;
        const row = [];
        for (let c = 0; c <= 12; c++) {
          const u = -w / 2 + (w * c) / 12;
          const v = sgn * (d / 2) * (1 - t);
          const y = yE + rise * Math.pow(t, curve);
          const lift = (o.lift || 0) * (1 - t) * Math.pow(Math.abs(u) / (w / 2), 3);
          row.push(new T.Vector3(u, y + lift, v));
        }
        rows.push(row);
      }
      local.push({ key: tileKey, geo: stripGeo(rows, 3.4, o.vMulti || 1, null) });
    }
    // 山墙三角
    for (const sx of [-1, 1]) {
      const g = new T.BufferGeometry();
      const verts = new Float32Array([
        sx * w / 2, yE, -d / 2,
        sx * w / 2, yE, d / 2,
        sx * w / 2, yT, 0,
      ]);
      const uv = new Float32Array([0, 0, d / 3.4, 0, d / 6.8, rise / 2.4]);
      g.setAttribute('position', new T.BufferAttribute(verts, 3));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setIndex([0, 1, 2]);
      g.computeVertexNormals();
      const ia = g.index.array;
      if (g.getAttribute('normal').getX(0) * sx < 0) { const t = ia[1]; ia[1] = ia[2]; ia[2] = t; g.computeVertexNormals(); }
      local.push({ key: sideKey, geo: g });
    }
    // 正脊 + 檐口 + 山墙压边（局部坐标）
    const ridge = FC.util.boxGeo(w + 0.24, 0.42, 0.5, true);
    ridge.translate(0, yT + 0.21, 0);
    local.push({ key: 'ridge', geo: ridge });
    for (const sgn of [1, -1]) {
      // 勾头滴水条带
      const rowsA = [], rowsB = [];
      for (let c = 0; c <= 12; c++) {
        const u = -w / 2 + (w * c) / 12;
        rowsA.push(new T.Vector3(u, yE + 0.02, sgn * d / 2));
        rowsB.push(new T.Vector3(u, yE - 0.30, sgn * d / 2));
      }
      local.push({ key: 'tileEnd', geo: stripGeo([rowsA, rowsB], 2.2, 1, null) });
      // 檐下暗板
      const rowsC = [];
      for (let c = 0; c <= 12; c++) {
        const u = -w / 2 + (w * c) / 12;
        rowsC.push(new T.Vector3(u, yE - 0.30, sgn * d / 2));
      }
      const rowsD = rowsC.map((p) => new T.Vector3(p.x, yE - 0.55, p.z));
      local.push({ key: 'underEave', geo: stripGeo([rowsC, rowsD], 3.2, 1, null) });
      // 山墙压边（博缝）
      for (const sx of [-1, 1]) {
        const g = FC.util.boxGeo(0.3, 0.34, 0.3, true);
        const a = new T.Vector3(sx * w / 2, yE, sgn * d / 2);
        const bb = new T.Vector3(sx * w / 2, yT, 0);
        const dir = new T.Vector3().subVectors(bb, a);
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
        const m = new T.Matrix4().compose(a.clone().addScaledVector(dir, 0.5), q, new T.Vector3(1, 1, 1));
        // 沿坡向拉长
        const gg = FC.util.boxGeo(0.32, 0.3, dir.length(), true);
        gg.applyMatrix4(new T.Matrix4().compose(a.clone().addScaledVector(dir, 0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir.clone().normalize()), new T.Vector3(1, 1, 1)));
        local.push({ key: 'ridge', geo: gg });
      }
    }
    // 旋转 + 平移
    const rot = new T.Matrix4().makeRotationY(o.alongZ ? Math.PI / 2 : 0);
    const trans = new T.Matrix4().makeTranslation(o.x || 0, 0, o.z || 0);
    const m = new T.Matrix4().multiplyMatrices(trans, rot);
    for (const item of local) { item.geo.applyMatrix4(m); b.add(item.key, item.geo); }
  };

  // 廊庑：长条低矮建筑（前后檐柱 + 隔扇 + 两坡顶）
  A.corridor = function (o) {
    const b = o.batch;
    const { x, z, len, dir = 'x', depth = 7, h = 4.6 } = o;
    const alongX = dir === 'x';
    const L2 = len / 2, D2 = depth / 2;
    const baseY = o.baseY || 0;
    const put = (w, hh, dd, px, py, pz, key) => b.box(key || 'marble', alongX ? w : dd, hh, alongX ? dd : w, px, py, pz);
    // 台基
    put(len + 1.4, 0.5, depth + 1.4, x, baseY + 0.25, z);
    // 背墙 / 两端山墙 / 前檐门窗
    const wallH = h - 0.5;
    const backOff = -D2 + 0.3;
    const frontOff = D2 - 0.55;
    const wx = alongX ? x : x + backOff;
    const wz = alongX ? z + backOff : z;
    put(len, wallH, 0.55, wx, baseY + 0.5 + wallH / 2, wz, 'wall');
    for (const s of [-1, 1]) {
      if (alongX) b.box('wall', 0.55, wallH, depth, x + s * (L2 - 0.3), baseY + 0.5 + wallH / 2, z);
      else b.box('wall', depth, wallH, 0.55, x, baseY + 0.5 + wallH / 2, z + s * (L2 - 0.3));
    }
    // 前檐柱 + 额枋 + 隔扇
    const nCol = Math.max(2, Math.round(len / 4.2));
    for (let i = 0; i <= nCol; i++) {
      const t = i / nCol;
      const px = alongX ? x - L2 + t * len : x + frontOff;
      const pz = alongX ? z + frontOff : z - L2 + t * len;
      b.cyl('column', 0.22, 0.26, h - 0.5, 8, px, baseY + 0.5 + (h - 0.5) / 2, pz);
    }
    const gx = alongX ? x : x + frontOff;
    const gz = alongX ? z + frontOff : z;
    b.box('paint', alongX ? len : 0.3, 0.42, alongX ? 0.3 : len, gx, baseY + h - 0.2, gz);
    const doorH = Math.min(2.5, h - 2.2);
    if (doorH > 1.2) {
      const g = new T.PlaneGeometry(len * 0.99, doorH);
      const mm = new T.Matrix4().makeRotationY(alongX ? Math.PI : Math.PI / 2);
      mm.setPosition(alongX ? x : x + frontOff - 0.12, baseY + 0.5 + doorH / 2, alongX ? z + frontOff - 0.12 : z);
      g.applyMatrix4(mm);
      b.add('door', g);
    }
    // 屋顶
    A.gableRoof({
      batch: b, alongZ: !alongX, x, z,
      w: len + 1.5, d: depth + 1.5,
      yEave: baseY + h, yTop: baseY + h + Math.min(depth * 0.52, 3.8),
      tileKey: o.tileKey || 'tile2', sideKey: 'wall', lift: 0.12, curve: 1.35,
    });
  };

  // 宫墙（红墙 + 琉璃瓦顶）
  A.wall = function (o) {
    const b = o.batch;
    const { x1, z1, x2, z2, h = 5.6, t = 1.2 } = o;
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.01) return;
    const ang = Math.atan2(z2 - z1, x2 - x1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const rot = new T.Matrix4().makeRotationY(-ang);
    // 墙体
    const body = new T.BoxGeometry(len, h, t);
    FC.util.worldUV(body);
    body.applyMatrix4(new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(cx, h / 2, cz), rot));
    b.add('wall', body);
    // 墙帽：两坡小瓦顶 + 正脊
    for (const s of [-1, 1]) {
      const slope = new T.BoxGeometry(len, 0.14, t * 0.62);
      FC.util.worldUV(slope);
      const rotX = new T.Matrix4().makeRotationX(s * 0.55);
      const m = new T.Matrix4()
        .multiplyMatrices(new T.Matrix4().makeTranslation(cx, h + 0.42, cz), rot)
        .multiply(new T.Matrix4().makeTranslation(0, 0, s * t * 0.22))
        .multiply(rotX);
      slope.applyMatrix4(m);
      b.add('tile2', slope);
    }
    const ridge = new T.BoxGeometry(len, 0.24, 0.3);
    FC.util.worldUV(ridge);
    ridge.applyMatrix4(new T.Matrix4().multiplyMatrices(new T.Matrix4().makeTranslation(cx, h + 0.62, cz), rot));
    b.add('ridge', ridge);
  };
  /* ---------------- 匾额（独立 Mesh） ---------------- */
  A.plaque = function (o) {
    const w = o.w || 3.6, h = o.h || w * 0.36;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), FC.mats.plaque(o.text));
    mesh.position.set(o.x, o.y, o.z);
    if (o.ry) mesh.rotation.y = o.ry;
    mesh.castShadow = false;
    return mesh;
  };

  /* ---------------- 附加小件：铜鼎、铜缸等（供道具模块复用） ---------------- */
  A.ding = function (o) {
    const b = o.batch, { x, y, z } = o;
    const s = o.scale || 1;
    b.cyl('bronze', 0.55 * s, 0.42 * s, 0.7 * s, 12, x, y + 0.55 * s, z);
    b.cyl('bronze', 0.62 * s, 0.62 * s, 0.12 * s, 12, x, y + 0.95 * s, z);
    b.cyl('bronze', 0.5 * s, 0.56 * s, 0.1 * s, 12, x, y + 0.05 * s, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.cyl('bronze', 0.09 * s, 0.09 * s, 0.42 * s, 6, x + sx * 0.42 * s, y + 0.52 * s, z + sz * 0.42 * s);
    }
    // 双耳
    for (const sx of [-1, 1]) b.box('bronze', 0.14 * s, 0.34 * s, 0.18 * s, x + sx * 0.6 * s, y + 1.22 * s, z);
    b.cyl('bronze', 0.08 * s, 0.05 * s, 0.2 * s, 8, x, y + 1.36 * s, z);
  };

  console.log('[FC] arch ready');
})();







