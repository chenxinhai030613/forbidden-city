/* =========================================================================
   城防 - citadel   (模块作者：城防)
   范围：城墙四面与角楼、午门、神武门、东华门、西华门、马道、护城河岸。
   规范见 src/KIT.md
   坐标系：+x 东，+z 南，-z 北，y 上。单位：米。
   ========================================================================= */
(function () {
  'use strict';
  const FC = window.FC, T = THREE, A = FC.arch, L = FC.L, M = FC.math;
  FC.areas = FC.areas || {};

  /* =========================== 布局常量 =========================== */
  const CX = L.city.corner.x;      // 376.5  城墙中线
  const CZ = L.city.corner.z;      // 480.5
  const WH = L.city.wallH;         // 9.9
  const WB = L.city.wallBase;      // 8.6 底厚
  const WT = L.city.wallTop;       // 7.0 顶厚
  const MO = L.moat;               // 护城河

  const WU_X = 60;                 // 午门台总半宽（含两翼）
  const WU_MAIN_HX = 30, WU_MAIN_Z0 = 465, WU_MAIN_Z1 = 495, WU_H = 12;
  const SW_HX = 30, SW_H = 12;     // 神武门
  const SG_HX = 20, SG_HZ = 15, SG_H = 11;  // 东华门/西华门（x 半深 20、z 半宽 15）

  let B = null;                    // 当前 batch

  /* =========================================================================
     一、基础几何工具（自写 8 顶点挤出 / 任意面片累加）
     ========================================================================= */
  function faceUV(n, v) {
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    if (ax >= ay && ax >= az) return [v[2], v[1]];
    if (ay >= ax && ay >= az) return [v[0], v[2]];
    return [v[0], v[1]];
  }
  const Acc = () => ({ p: [], n: [], u: [], i: [], c: 0 });

  function accQuad(g, a, b, c, d, hint) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    let vs = [a, b, c, d];
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
      n = [-n[0], -n[1], -n[2]]; vs = [a, d, c, b];
    }
    const base = g.c;
    for (const v of vs) {
      g.p.push(v[0], v[1], v[2]);
      g.n.push(n[0], n[1], n[2]);
      const uv = faceUV(n, v);
      g.u.push(uv[0], uv[1]);
      g.c++;
    }
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function accTri(g, a, b, c, hint) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    let vs = [a, b, c];
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
      n = [-n[0], -n[1], -n[2]]; vs = [a, c, b];
    }
    const base = g.c;
    for (const v of vs) {
      g.p.push(v[0], v[1], v[2]);
      g.n.push(n[0], n[1], n[2]);
      const uv = faceUV(n, v);
      g.u.push(uv[0], uv[1]);
      g.c++;
    }
    g.i.push(base, base + 1, base + 2);
  }
  function accDone(g) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(g.n, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(g.u, 2));
    geo.setIndex(g.i);
    return geo;
  }

  // 任意矩形平面（局部坐标）→ 世界坐标
  function quadAt(key, cx, cy, cz, ry, w, h, nx, ny, nz) {
    const ax = Math.cos(ry), az = -Math.sin(ry);     // 沿面方向
    const hw = w / 2, hh = h / 2;
    const p = (s, t) => [cx + ax * s, cy + t, cz + az * s];
    const g = Acc();
    accQuad(g, p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh), [nx, ny, nz]);
    B.add(key, accDone(g));
  }

  /* --- 梯形截面墙身（沿 p0→p1 挤出）：底厚 tB、顶厚 tT --- */
  function wallPrism(x1, z1, x2, z2, y0, y1, tB, tT, keySide, keyTop, keyCap) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const P = (s, o, y) => [x1 + ux * s + px * o, y, z1 + uz * s + pz * o];
    const h = y1 - y0, dh = (tB - tT) / 2, sl = Math.hypot(h, dh);
    const no = h / sl, ny = dh / sl;                 // 侧面法线（(o,y) 平面）
    const g = Acc();
    const A0 = P(0, -tB / 2, y0), A1 = P(0, tB / 2, y0), A2 = P(0, tT / 2, y1), A3 = P(0, -tT / 2, y1);
    const C0 = P(len, -tB / 2, y0), C1 = P(len, tB / 2, y0), C2 = P(len, tT / 2, y1), C3 = P(len, -tT / 2, y1);
    // 两侧斜面
    accQuad(g, A1, C1, C2, A2, [px * no, ny, pz * no]);
    accQuad(g, A3, C3, C0, A0, [-px * no, ny, -pz * no]);
    // 底面
    accQuad(g, A0, C0, C1, A1, [0, -1, 0]);
    // 端头
    accQuad(g, A0, A1, A2, A3, [-ux, 0, -uz]);
    accQuad(g, C0, C1, C2, C3, [ux, 0, uz]);
    B.add(keySide, accDone(g));
    // 顶面（马道铺装）
    const gt = Acc();
    accQuad(gt, P(0, -tT / 2, y1 + 0.01), P(len, -tT / 2, y1 + 0.01), P(len, tT / 2, y1 + 0.01), P(0, tT / 2, y1 + 0.01), [0, 1, 0]);
    B.add(keyTop, accDone(gt));
  }

  /* --- 四棱台（上小下大） --- */
  function frustum(key, cx, cz, y0, y1, w0, d0, w1, d1, topKey) {
    const c = [
      [cx - w0 / 2, y0, cz - d0 / 2], [cx + w0 / 2, y0, cz - d0 / 2],
      [cx + w0 / 2, y0, cz + d0 / 2], [cx - w0 / 2, y0, cz + d0 / 2],
      [cx - w1 / 2, y1, cz - d1 / 2], [cx + w1 / 2, y1, cz - d1 / 2],
      [cx + w1 / 2, y1, cz + d1 / 2], [cx - w1 / 2, y1, cz + d1 / 2],
    ];
    const g = Acc();
    const ctr = [cx, (y0 + y1) / 2, cz];
    const hint = (a, b, cq, d) => {
      const mx = (c[a][0] + c[b][0] + c[cq][0] + c[d][0]) / 4 - ctr[0];
      const my = (c[a][1] + c[b][1] + c[cq][1] + c[d][1]) / 4 - ctr[1];
      const mz = (c[a][2] + c[b][2] + c[cq][2] + c[d][2]) / 4 - ctr[2];
      return [mx, my, mz];
    };
    accQuad(g, c[0], c[1], c[2], c[3], [0, -1, 0]);
    accQuad(g, c[4], c[7], c[6], c[5], [0, 1, 0]);
    accQuad(g, c[0], c[4], c[5], c[1], hint(0, 4, 5, 1));
    accQuad(g, c[1], c[5], c[6], c[2], hint(1, 5, 6, 2));
    accQuad(g, c[2], c[6], c[7], c[3], hint(2, 6, 7, 3));
    accQuad(g, c[3], c[7], c[4], c[0], hint(3, 7, 4, 0));
    B.add(key, accDone(g));
    if (topKey) {
      const t2 = Acc();
      accQuad(t2, [cx - w1 / 2, y1 + 0.012, cz - d1 / 2], [cx + w1 / 2, y1 + 0.012, cz - d1 / 2],
        [cx + w1 / 2, y1 + 0.012, cz + d1 / 2], [cx - w1 / 2, y1 + 0.012, cz + d1 / 2], [0, 1, 0]);
      B.add(topKey, accDone(t2));
    }
  }

  /* --- 沿直线的矮墙（宇墙 / 女墙） --- */
  function lowWall(x1, z1, x2, z2, y0, h, t, key) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const ry = Math.atan2(-dz, dx);
    B.box(key || 'wallCity', len, h, t, (x1 + x2) / 2, y0 + h / 2, (z1 + z2) / 2, ry);
  }

  /* --- 一圈斗拱 / 额枋 带（4 面朝外的平面） --- */
  function ringBand(key, cx, cz, w, d, y0, y1, uPer, vPer) {
    const vh = y1 - y0, yc = (y0 + y1) / 2;
    const mk = (len, px, pz, ry) => {
      const g = new T.PlaneGeometry(len, vh);
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / uPer), uv.getY(i) * (vh / vPer));
      g.applyMatrix4(new T.Matrix4().makeRotationY(ry).setPosition(px, yc, pz));
      B.add(key, g);
    };
    mk(w, cx, cz + d / 2, 0);
    mk(w, cx, cz - d / 2, Math.PI);
    mk(d, cx + w / 2, cz, Math.PI / 2);
    mk(d, cx - w / 2, cz, -Math.PI / 2);
    // 转角封头
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      B.box(key === 'dougong' ? 'paint' : key, 0.44, vh, 0.44, cx + sx * w / 2, yc, cz + sz * d / 2);
    }
  }

  /* --- 在指定位置/朝向生成一段构件（临时 batch + 变换） --- */
  function inFrame(x, z, ry, fn) {
    const tmp = new FC.Batch();
    fn(tmp);
    const m = new T.Matrix4();
    if (ry) m.makeRotationY(ry);
    m.setPosition(x, 0, z);
    for (const bk of tmp.buckets.values()) {
      const dst = B.bucket(bk.key);
      for (const g of bk.geos) { g.applyMatrix4(m); dst.geos.push(g); }
    }
    if (tmp.extras) for (const mesh of tmp.extras) { mesh.applyMatrix4(m); B.extra(mesh); }
    tmp.buckets.clear();
    tmp.extras = null;
  }

  /* --- 屋顶（A.roof 总是以原点为中心，这里做平移/旋转） --- */
  function roofHere(o, x, z, ry) {
    inFrame(x || 0, z || 0, ry || 0, (tb) => {
      A.roof(Object.assign({}, o, { batch: tb }));
    });
  }

  /* --- 宝顶（鎏金 lathe） --- */
  function finial(x, y, z, s) {
    const prof = [
      [0.00, 0.00], [0.66, 0.00], [0.72, 0.12], [0.50, 0.26], [0.42, 0.40],
      [0.58, 0.58], [0.54, 0.74], [0.32, 0.90], [0.38, 1.06], [0.44, 1.20],
      [0.28, 1.42], [0.11, 1.60], [0.06, 1.96], [0.00, 2.06],
    ].map((p) => new T.Vector2(p[0] * s, p[1] * s));
    const g = new T.LatheGeometry(prof, 20);
    g.translate(x, y, z);
    B.add('gold', g);
    B.cyl('gold', 1.02 * s, 1.02 * s, 0.24 * s, 16, x, y - 0.12 * s, z);
  }

  /* --- 券洞轮廓 --- */
  function archShape(w, h) {
    const r = w / 2, yS = h - r;
    const s = new T.Shape();
    s.moveTo(-r, 0);
    s.lineTo(-r, yS);
    s.absarc(0, yS, r, Math.PI, 0, true);
    s.lineTo(r, 0);
    s.lineTo(-r, 0);
    return s;
  }
  function archRingShape(w, t) {
    const r = w / 2;
    const s = new T.Shape();
    s.absarc(0, 0, r + t, Math.PI, 0, true);
    s.absarc(0, 0, r, 0, Math.PI, false);
    return s;
  }

  /* --- 城门洞（局部坐标朝 +z，face 平面在 z=0，墙向 -z 延伸） --- */
  function gateArch(tmp, w, h, yFloor, open) {
    const r = w / 2, yS = yFloor + h - r;
    // 暗色券洞
    const plug = new T.ExtrudeGeometry(archShape(w, h), { depth: 0.75, bevelEnabled: false, curveSegments: 14 });
    plug.translate(0, yFloor, -0.62);
    tmp.add('archDark', plug);
    // 券脸（石圈）
    const ring = new T.ExtrudeGeometry(archRingShape(w, 0.66), { depth: 0.36, bevelEnabled: false, curveSegments: 16 });
    ring.translate(0, yS, 0.02);
    tmp.add('marble', ring);
    // 券脚石（两侧竖框）
    for (const s of [-1, 1]) {
      tmp.box('marble', 0.66, h - r + 0.1, 0.38, s * (r + 0.33), yFloor + (h - r) / 2, 0.19);
    }
    // 门槛石
    tmp.box('stone', w + 1.4, 0.26, 1.6, 0, yFloor + 0.13, 0.5);
    if (!open) {
      // 红门（门钉纹理）
      const dh = h - r + 0.42;
      const g = new T.BoxGeometry(w * 0.99, dh, 0.24);
      g.translate(0, yFloor + dh / 2, 0.26);
      tmp.add('gateDoor', g);
      // 铺首
      tmp.box('goldDark', 0.85, 0.85, 0.14, 0, yFloor + dh * 0.52, 0.43);
    }
  }

  /* --- 门洞（世界坐标，带朝向） --- */
  function gateOpening(x, z, ry, w, h, yFloor, open) {
    inFrame(x, z, ry, (tmp) => gateArch(tmp, w, h, yFloor, open));
  }

  /* =========================================================================
     二、材质 / 纹理
     ========================================================================= */
  function defineMats() {
    // 门钉（9 行 × 7 列）
    FC.tex.define('gateNail', 384, 448, (x, W, H) => {
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#932d1f'); g.addColorStop(0.45, '#7d2418'); g.addColorStop(1, '#5d180f');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      const rng = M.rng(4211);
      for (let i = 0; i < 500; i++) {
        x.fillStyle = `rgba(28,7,4,${rng() * 0.07})`;
        x.fillRect(rng() * W, 0, 1 + rng() * 3, H);
      }
      // 边框
      x.strokeStyle = '#38100a'; x.lineWidth = 16; x.strokeRect(8, 8, W - 16, H - 16);
      x.strokeStyle = 'rgba(201,162,74,.5)'; x.lineWidth = 3; x.strokeRect(20, 20, W - 40, H - 40);
      // 门缝
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(W / 2 - 2.5, 0, 5, H);
      // 门钉 9 行 7 列
      const cols = 7, rows = 9;
      const x0 = W * 0.16, x1 = W * 0.84, y0 = H * 0.12, y1 = H * 0.90;
      const rad = Math.min(W / (cols * 3.1), H / (rows * 3.1));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const px = x0 + (x1 - x0) * c / (cols - 1);
        const py = y0 + (y1 - y0) * r / (rows - 1);
        const gg = x.createRadialGradient(px - rad * 0.35, py - rad * 0.38, rad * 0.12, px, py, rad * 1.02);
        gg.addColorStop(0, '#f6dfa4'); gg.addColorStop(0.42, '#c9a24a');
        gg.addColorStop(0.82, '#8a6218'); gg.addColorStop(1, '#4d3408');
        x.fillStyle = gg;
        x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
      }
      // 铺首（中央门环）
      x.strokeStyle = '#d8b464'; x.lineWidth = 5;
      x.beginPath(); x.arc(W / 2, H * 0.57, W * 0.05, 0, 7); x.stroke();
      x.strokeStyle = 'rgba(60,30,10,.8)'; x.lineWidth = 1.8;
      x.beginPath(); x.arc(W / 2, H * 0.57, W * 0.05, 0, 7); x.stroke();
    }, 1, 1);
    FC.mats.define('gateDoor', () => new T.MeshStandardMaterial({
      map: FC.tex.gateNail.map, roughness: 0.6, metalness: 0.18,
    }));
    // 券洞暗面（双面，避免挤出几何朝向问题）
    FC.mats.define('archDark', () => new T.MeshStandardMaterial({
      color: 0x0d0806, roughness: 1.0, side: T.DoubleSide,
    }));
    // 城砖（城墙专用：紫红细砖）
    FC.tex.define('cityBrick', 512, 512, (x, W, H) => {
      x.fillStyle = '#4e2a24'; x.fillRect(0, 0, W, H);
      const rng = M.rng(913);
      const rows = 16, rh = H / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * rh * 1.1;
        for (let c = -1; c < 9; c++) {
          const bw = W / 8;
          const v = 0.86 + rng() * 0.3;
          x.fillStyle = `rgb(${172 * v | 0},${98 * v | 0},${82 * v | 0})`;
          x.fillRect(c * bw + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
          for (let k = 0; k < 8; k++) {
            x.fillStyle = `rgba(${rng() > 0.5 ? '208,158,138' : '62,30,24'},${rng() * 0.12})`;
            x.fillRect(c * bw + off + rng() * bw, r * rh + rng() * rh, 2 + rng() * 18, 1 + rng() * 5);
          }
        }
      }
      // 雨痕
      for (let i = 0; i < 90; i++) {
        const px = rng() * W, w = 3 + rng() * 16, hh = 80 + rng() * 340;
        const gg = x.createLinearGradient(0, H - hh, 0, H);
        gg.addColorStop(0, 'rgba(46,20,16,0)'); gg.addColorStop(1, `rgba(44,18,14,${0.05 + rng() * 0.09})`);
        x.fillStyle = gg; x.fillRect(px, H - hh, w, hh);
      }
    }, 5.0, 5.0);
    FC.mats.define('cityBrick', () => new T.MeshStandardMaterial({
      map: FC.tex.cityBrick.map, roughness: 0.9, metalness: 0.0,
    }));
  }

  /* =========================================================================
     三、城墙
     ========================================================================= */
  function wallRun(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len, ry = Math.atan2(-uz, ux);
    const px = -uz, pz = ux;                       // 局部 +o 方向（外侧）
    const P = (s, o) => [x1 + ux * s + px * o, z1 + uz * s + pz * o];

    // 墙身
    wallPrism(x1, z1, x2, z2, 0, WH, WB, WT, 'cityBrick', 'ground', 'cityBrick');
    // 石脚
    B.box('stone', len, 0.95, WB + 0.7, ...(P(len / 2, 0).slice(0, 1).concat([0.475], P(len / 2, 0).slice(1))), ry);

    // 外侧女墙：连续下段 + 垛口
    const oOut = WT / 2 - 0.32;
    const baseH = 0.55;
    {
      const c = P(len / 2, oOut);
      B.box('cityBrick', len, baseH, 0.62, c[0], WH + baseH / 2, c[1], ry);
      // 垛口
      for (let s = 0.65; s + 0.62 <= len - 0.1; s += 2.4) {
        const q = P(s, oOut);
        B.box('cityBrick', 1.2, 0.92, 0.62, q[0], WH + baseH + 0.46, q[1], ry);
        // 垛口压顶
        B.box('stone', 1.32, 0.1, 0.72, q[0], WH + baseH + 0.97, q[1], ry);
      }
      // 女墙压顶
      B.box('stone', len, 0.12, 0.72, c[0], WH + baseH + 0.06, c[1], ry);
    }
    // 内侧宇墙
    {
      const oIn = -(WT / 2 - 0.26);
      const c = P(len / 2, oIn);
      B.box('cityBrick', len, 1.1, 0.52, c[0], WH + 0.55, c[1], ry);
      B.box('stone', len, 0.14, 0.66, c[0], WH + 1.17, c[1], ry);
    }
  }

  function buildWalls() {
    const runs = [
      [-CX, CZ, -WU_X + 1.5, CZ],      // 南墙西段
      [WU_X - 1.5, CZ, CX, CZ],        // 南墙东段
      [CX, CZ, CX, -85 + 1.5],         // 东墙南段
      [CX, -115 - 1.5, CX, -CZ],       // 东墙北段
      [CX, -CZ, SW_HX - 1.5, -CZ],     // 北墙东段
      [-SW_HX + 1.5, -CZ, -CX, -CZ],   // 北墙西段
      [-CX, -CZ, -CX, -115 - 1.5],     // 西墙北段
      [-CX, -85 + 1.5, -CX, CZ],       // 西墙南段
    ];
    for (const r of runs) wallRun(r[0], r[1], r[2], r[3]);
  }

  /* =========================================================================
     四、角台 + 角楼
     ========================================================================= */
  function cornerPlatform(cx, cz) {
    frustum('cityBrick', cx, cz, 0, 10, 17.8, 17.8, 16.5, 16.5, 'ground');
    // 石脚
    B.box('stone', 18.2, 0.95, 18.2, cx, 0.475, cz);
    // 顶面压条
    B.box('stone', 17.0, 0.16, 17.0, cx, 10.04, cz);
  }

  function cornerTower(cx, cz) {
    const yTopWall = 10.0;

    /* --- 城台 18×18 --- */
    const yT0 = yTopWall, yT1 = yTopWall + 2.5;
    frustum('cityBrick', cx, cz, yT0, yT1, 18.8, 18.8, 18.0, 18.0, null);
    B.box('marble', 19.0, 0.3, 19.0, cx, yT0 + 0.15, cz);
    B.box('marble', 18.3, 0.2, 18.3, cx, yT1 + 0.1, cz);
    // 城台宇墙
    const hy = yT1 + 0.2, hh = 0.82;
    const hw = 8.85;
    lowWall(cx - hw, cz - hw, cx + hw, cz - hw, hy, hh, 0.42, 'cityBrick');
    lowWall(cx - hw, cz + hw, cx + hw, cz + hw, hy, hh, 0.42, 'cityBrick');
    lowWall(cx - hw, cz - hw, cx - hw, cz + hw, hy, hh, 0.42, 'cityBrick');
    lowWall(cx + hw, cz - hw, cx + hw, cz + hw, hy, hh, 0.42, 'cityBrick');

    /* --- 一层 --- */
    const y1 = yT1 + 0.2;
    const w1 = 13, d1 = 13, h1 = 4.2;
    const top1 = towerBody(cx, cz, w1, d1, y1, h1, { bays: 3, colR: 0.36, beamH: 0.82, dgH: 1.0 });

    /* --- 下檐（band） --- */
    const eave1 = top1 + 0.18;
    const rise1 = 2.9, topAx1 = 6.6;
    roofHere({
      style: 'band', w: 20, d: 20, yEave: eave1, yTop: eave1 + rise1,
      topAx: topAx1, topAz: topAx1, curve: 1.75, lift: 1.25, run: 0.95,
      tileKey: 'tile', soffitDepth: 3.0, nu: 44, nv: 12,
    }, cx, cz, 0);
    const y2 = eave1 + rise1;

    /* --- 平座 --- */
    const deckY = y2 + 0.22;
    B.box('ground', 13.1, 0.44, 13.1, cx, deckY - 0.22, cz);
    B.box('marble', 13.4, 0.16, 13.4, cx, deckY + 0.02, cz);
    A.railing({ batch: B, x: cx, z: cz, w: 12.9, d: 12.9, y: deckY + 0.1, h: 0.92, gap: 1.55 });

    /* --- 二层 --- */
    const y3 = deckY + 0.1;
    const w2 = 8.6, d2 = 8.6, h2 = 2.55;
    const top2 = towerBody(cx, cz, w2, d2, y3, h2, { bays: 3, colR: 0.3, beamH: 0.6, dgH: 0.72, doorH: 2.0 });

    /* --- 腰檐（band） --- */
    const eave2 = top2 + 0.14;
    const rise2 = 1.45, topAx2 = 4.4;
    roofHere({
      style: 'band', w: 12.4, d: 12.4, yEave: eave2, yTop: eave2 + rise2,
      topAx: topAx2, topAz: topAx2, curve: 1.8, lift: 0.9, run: 0.7,
      tileKey: 'tile', soffitDepth: 2.1, nu: 36, nv: 9,
    }, cx, cz, 0);
    const y4 = eave2 + rise2;

    /* --- 上层十字歇山：两片正交歇山（gable）叠加 --- */
    const xArm = 6.25, zArm = 4.35, rise3 = 2.35;
    const crossOpt = {
      style: 'gable', yEave: y4, yTop: y4 + rise3, curve: 1.8,
      lift: 1.15, run: 0.85, tileKey: 'tile', sideKey: 'gable',
      beasts: 4, chishouScale: 0.72, soffitDepth: 1.6, nu: 40, nv: 11,
    };
    roofHere(Object.assign({}, crossOpt, { w: xArm * 2, d: zArm * 2 }), cx, cz, 0);
    roofHere(Object.assign({}, crossOpt, { w: zArm * 2, d: xArm * 2 }), cx, cz, Math.PI / 2);

    /* --- 宝顶 --- */
    finial(cx, y4 + rise3 + 0.42, cz, 1.15);
  }

  /* --- 楼身（柱网 + 门窗 + 额枋 + 斗拱），返回斗拱顶标高 --- */
  function towerBody(cx, cz, w, d, y0, h, o) {
    o = o || {};
    const bays = o.bays || 3;
    const colR = o.colR || 0.34;
    const xs = A.bayPositions(w, bays, 0.5);
    const zs = A.bayPositions(d, bays, 0.5);
    // 内芯（避免透空）
    B.box('wall', w - 1.5, h - 0.1, d - 1.5, cx, y0 + (h - 0.1) / 2, cz);
    // 柱
    const cols = [];
    for (const px of xs) { cols.push([px, -d / 2]); cols.push([px, d / 2]); }
    for (const pz of zs.slice(1, -1)) { cols.push([-w / 2, pz]); cols.push([w / 2, pz]); }
    for (const [px, pz] of cols) {
      B.cyl('column', colR * 0.9, colR, h, 10, cx + px, y0 + h / 2, cz + pz);
      B.cyl('marble', colR * 1.22, colR * 1.38, 0.24, 10, cx + px, y0 + 0.12, cz + pz);
      B.box('column', colR * 2.5, 0.26, colR * 2.5, cx + px, y0 + h - 0.13, cz + pz);
    }
    // 四面门窗
    const doorH = o.doorH || Math.min(h - 1.0, h * 0.78);
    const faces = [
      [0, cx, cz + d / 2, w, xs],
      [Math.PI, cx, cz - d / 2, w, xs],
      [Math.PI / 2, cx + w / 2, cz, d, zs],
      [-Math.PI / 2, cx - w / 2, cz, d, zs],
    ];
    for (const f of faces) {
      const ry = f[0], fx = f[1], fz = f[2], pos = f[4];
      const ax = Math.cos(ry), az = -Math.sin(ry);
      for (let i = 0; i < pos.length - 1; i++) {
        const u = (pos[i] + pos[i + 1]) / 2, bw = pos[i + 1] - pos[i];
        const px = fx + ax * u, pz = fz + az * u;
        const pg = new T.PlaneGeometry(bw * 0.92, doorH);
        pg.applyMatrix4(new T.Matrix4().makeRotationY(ry).setPosition(px, y0 + doorH / 2, pz));
        B.add(o.doorKey || 'door', pg);
        if (h - 0.6 > doorH) {
          B.box('wall', bw * 0.97, h - 0.6 - doorH, 0.34, px, y0 + doorH + (h - 0.6 - doorH) / 2, pz, ry);
        }
        B.box('stone', bw * 0.96, 0.2, 0.42, px, y0 + 0.1, pz, ry);
      }
      // 面阔方向额枋
      B.box('paint', pos[pos.length - 1] - pos[0] + 0.5, o.beamH || 0.8, 0.46, fx, y0 + h + (o.beamH || 0.8) / 2, fz, ry);
    }
    // 进深方向额枋（东西两侧，用 d 长度）
    // 已在 faces 中通过 ry=±90 覆盖
    const yb = y0 + h + (o.beamH || 0.8);
    const dgH = o.dgH || 0.9;
    ringBand('dougong', cx, cz, w + 0.55, d + 0.55, yb, yb + dgH, 4.8, 1.3);
    // 挑檐枋
    B.box('underEave', w + 1.3, 0.3, 0.5, cx, yb + dgH + 0.15, cz + d / 2 + 0.5);
    B.box('underEave', w + 1.3, 0.3, 0.5, cx, yb + dgH + 0.15, cz - d / 2 - 0.5);
    B.box('underEave', 0.5, 0.3, d + 1.3, cx + w / 2 + 0.5, yb + dgH + 0.15, cz);
    B.box('underEave', 0.5, 0.3, d + 1.3, cx - w / 2 - 0.5, yb + dgH + 0.15, cz);
    return yb + dgH;
  }

  function buildCorners() {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * CX, cz = sz * CZ;
      cornerPlatform(cx, cz);
      cornerTower(cx, cz);
    }
  }

  /* =========================================================================
     五、城楼（重檐殿宇）
     ========================================================================= */
  function gateHall(o) {
    // o: {x,z,ry,baseY,w,d,bodyH,bays,style,doubleEave,lowRise,upRise,plaque,tileKey}
    const ry = o.ry || 0;
    const ww = o.w + 2.8, dd = o.d + 2.8;
    // 台明（汉白玉）
    B.box('stone', ww + 0.6, 0.16, dd + 0.6, o.x, o.baseY + 0.08, o.z, ry);
    B.box('marble', ww, 0.26, dd, o.x, o.baseY + 0.13, o.z, ry);
    const by = o.baseY + 0.26;
    inFrame(o.x, o.z, ry, (tmp) => {
      A.hall({
        batch: tmp, x: 0, z: 0, baseY: by, noPlinth: true, plinthH: 0,
        w: o.w, d: o.d, bodyH: o.bodyH, bays: o.bays || 7, depthBays: o.depthBays || 3,
        style: o.style || 'hip', doubleEave: o.doubleEave !== false,
        lowRise: o.lowRise, upRise: o.upRise, roofRise: o.roofRise,
        overhang: o.overhang !== undefined ? o.overhang : 2.3,
        tileKey: o.tileKey || 'tile', colR: o.colR || 0.4,
        wrapH: o.wrapH, doorH: o.doorH, plaque: o.plaque, beasts: o.beasts,
        chishouScale: o.chishouScale, lift: o.lift, run: o.run, curve: o.curve,
        gableHalfW: o.gableHalfW, sideKey: o.sideKey,
      });
    });
  }

  /* =========================================================================
     六、午门
     ========================================================================= */
  function buildWumen() {
    const zc = 480;
    const y0 = 0, y1 = WU_H;

    // 主城台（垂直面 + 石脚收分，保证券门贴面）
    B.box('cityBrick', 60, y1, 30, 0, y1 / 2, zc);
    frustum('stone', 0, zc, 0, 1.2, 61.6, 31.6, 60, 30, null);
    // 两翼城台
    for (const s of [-1, 1]) {
      const wx = s * 45, wz = 455;
      B.box('cityBrick', 30, y1, 50, wx, y1 / 2, wz);
      frustum('stone', wx, wz, 0, 1.2, 31.6, 51.6, 30, 50, null);
    }
    // 台顶压条
    B.box('marble', 60.5, 0.18, 30.5, 0, y1 + 0.09, zc);
    for (const s of [-1, 1]) B.box('marble', 29.7, 0.18, 49.7, s * 45, y1 + 0.09, 455);

    // 城台宇墙（U 形外缘）
    const hw = 0.82;
    const py = y1 + 0.18;
    const poly = [
      [-30, 495], [30, 495], [30, 480], [60, 480], [60, 430], [30, 430],
      [30, 465], [-30, 465], [-30, 430], [-60, 430], [-60, 480], [-30, 480],
    ];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      lowWall(a[0], a[1], b[0], b[1], py, hw, 0.46, 'cityBrick');
    }

    /* --- 券门 --- */
    const zS = 495, zN = 465;
    gateOpening(0, zS, 0, 8.5, 9, 0.1, true);        // 中门（开）
    gateOpening(0, zN, Math.PI, 8.5, 9, 0.1, true);
    for (const s of [-1, 1]) {
      gateOpening(s * 15, zS, 0, 6, 7.5, 0.1, false);
      gateOpening(s * 15, zN, Math.PI, 6, 7.5, 0.1, false);
    }

    /* --- 五凤楼（重檐庑殿） --- */
    gateHall({
      x: 0, z: zc, baseY: y1, w: 57, d: 23, bodyH: 9.5, bays: 9, depthBays: 4,
      style: 'hip', doubleEave: true, lowRise: 4.2, upRise: 6.6,
      overhang: 2.6, colR: 0.48, plaque: '午门', tileKey: 'tile',
      wrapH: 1.2, beasts: 7,
    });

    /* --- 两翼雁翅楼（沿 z 向长条重檐歇山） --- */
    for (const s of [-1, 1]) {
      gateHall({
        x: s * 45, z: 456, ry: Math.PI / 2, baseY: y1,
        w: 34, d: 18, bodyH: 7.4, bays: 9, depthBays: 3,
        style: 'gableHip', doubleEave: true, lowRise: 3.2, upRise: 5.0,
        overhang: 2.2, colR: 0.4, tileKey: 'tile', wrapH: 0.95, beasts: 5,
      });
    }
  }

  /* --- 攒尖小亭 --- */
  function pavilion(cx, cz, baseY) {
    const w = 8.6, d = 8.6, h = 3.9;
    // 台明
    B.box('marble', w + 2.0, 0.28, d + 2.0, cx, baseY + 0.14, cz);
    const y0 = baseY + 0.28;
    const top = towerBody(cx, cz, w, d, y0, h, { bays: 3, colR: 0.26, beamH: 0.55, dgH: 0.62, doorH: 2.4 });
    const eave = top + 0.12;
    roofHere({
      style: 'pyramid', w: w + 4.0, d: d + 4.0, yEave: eave, yTop: eave + 3.0,
      curve: 1.9, lift: 1.0, run: 0.7, tileKey: 'tile', beasts: 3,
      finialScale: 0.95, soffitDepth: 2.0, nu: 32, nv: 10,
    }, cx, cz, 0);
  }

  /* =========================================================================
     七、神武门
     ========================================================================= */
  function buildShenwu() {
    const zc = -480, y1 = SW_H;
    B.box('cityBrick', 60, y1, 30, 0, y1 / 2, zc);
    frustum('stone', 0, zc, 0, 1.2, 61.6, 31.6, 60, 30, null);
    B.box('marble', 60.5, 0.18, 30.5, 0, y1 + 0.09, zc);
    // 宇墙
    const py = y1 + 0.18, hh = 0.82;
    const hx = 29.9, hz = 14.9;
    lowWall(-hx, zc - hz, hx, zc - hz, py, hh, 0.46, 'cityBrick');
    lowWall(-hx, zc + hz, hx, zc + hz, py, hh, 0.46, 'cityBrick');
    lowWall(-hx, zc - hz, -hx, zc + hz, py, hh, 0.46, 'cityBrick');
    lowWall(hx, zc - hz, hx, zc + hz, py, hh, 0.46, 'cityBrick');
    // 门洞
    gateOpening(0, zc - 15, Math.PI, 7, 8, 0.1, false);
    gateOpening(0, zc + 15, 0, 7, 8, 0.1, false);
    // 城楼
    gateHall({
      x: 0, z: zc, baseY: y1, w: 40, d: 18, bodyH: 8.0, bays: 7, depthBays: 3,
      style: 'hip', doubleEave: true, lowRise: 3.4, upRise: 5.6,
      overhang: 2.3, colR: 0.42, plaque: '神武门', tileKey: 'tile',
      wrapH: 1.05, beasts: 6,
    });
  }

  /* =========================================================================
     八、东华门 / 西华门
     ========================================================================= */
  function buildSideGate(sign) {
    const gx = sign * CX, gz = -100, y1 = SG_H;
    const hx = SG_HX, hz = SG_HZ;      // 40(x) × 30(z)
    B.box('cityBrick', hx * 2, y1, hz * 2, gx, y1 / 2, gz);
    frustum('stone', gx, gz, 0, 1.2, hx * 2 + 1.6, hz * 2 + 1.6, hx * 2, hz * 2, null);
    B.box('marble', hx * 2 + 0.5, 0.18, hz * 2 + 0.5, gx, y1 + 0.09, gz);
    // 宇墙
    const py = y1 + 0.18, hh = 0.82;
    lowWall(gx - hx + 0.2, gz - hz + 0.2, gx + hx - 0.2, gz - hz + 0.2, py, hh, 0.46, 'cityBrick');
    lowWall(gx - hx + 0.2, gz + hz - 0.2, gx + hx - 0.2, gz + hz - 0.2, py, hh, 0.46, 'cityBrick');
    lowWall(gx - hx + 0.2, gz - hz + 0.2, gx - hx + 0.2, gz + hz - 0.2, py, hh, 0.46, 'cityBrick');
    lowWall(gx + hx - 0.2, gz - hz + 0.2, gx + hx - 0.2, gz + hz - 0.2, py, hh, 0.46, 'cityBrick');
    // 门洞（朝外）
    const ry = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
    gateOpening(gx + sign * hx, gz, ry, 7, 8, 0.1, false);
    gateOpening(gx - sign * hx, gz, ry + Math.PI, 7, 8, 0.1, false);
    // 城楼（重檐歇山，长向沿 z）
    gateHall({
      x: gx, z: gz, ry: ry, baseY: y1, w: 26, d: 14, bodyH: 7.2, bays: 5, depthBays: 3,
      style: 'gableHip', doubleEave: true, lowRise: 3.0, upRise: 4.8,
      overhang: 2.1, colR: 0.4, plaque: sign > 0 ? '东华门' : '西华门',
      tileKey: 'tile', wrapH: 0.95, beasts: 5,
    });
  }

  /* =========================================================================
     九、护城河岸
     ========================================================================= */
  function buildMoatBanks() {
    const xi = MO.xIn, xo = MO.xOut, zi = MO.zIn, zo = MO.zOut;
    const yBot = -3.8, yTop = 0.62, t = 1.25;
    const CH = 9;   // 转角斜岸切角

    /* ---- 内岸（矩形环，四角 45° 斜岸；驳岸体在陆侧） ---- */
    bankRun(-xi + CH, zi, xi - CH, zi, -1);      // 南
    bankRun(-xi + CH, -zi, xi - CH, -zi, 1);     // 北
    bankRun(xi, -zi + CH, xi, zi - CH, 1);       // 东
    bankRun(-xi, -zi + CH, -xi, zi - CH, -1);    // 西
    for (const c of [[xi, zi], [-xi, zi], [xi, -zi], [-xi, -zi]]) {
      const sx = Math.sign(c[0]), sz = Math.sign(c[1]);
      diagBank(c[0] - sx * CH, c[1], c[0], c[1] - sz * CH, yBot, yTop, t, -sx * 0.44, -sz * 0.44);
    }

    /* ---- 外岸 ---- */
    bankRun(-xo + CH, zo, xo - CH, zo, 1);       // 南
    bankRun(-xo + CH, -zo, xo - CH, -zo, -1);    // 北
    bankRun(xo, -zo + CH, xo, zo - CH, -1);      // 东
    bankRun(-xo, -zo + CH, -xo, zo - CH, 1);     // 西
    for (const c of [[xo, zo], [-xo, zo], [xo, -zo], [-xo, -zo]]) {
      const sx = Math.sign(c[0]), sz = Math.sign(c[1]);
      diagBank(c[0] - sx * CH, c[1], c[0], c[1] - sz * CH, yBot, yTop, t, sx * 0.44, sz * 0.44);
    }

    /* ---- 内岸顶矮石栏 ---- */
    moatRail(-xi + CH, zi - 0.95, xi - CH, zi - 0.95);
    moatRail(-xi + CH, -zi + 0.95, xi - CH, -zi + 0.95);
    moatRail(xi - 0.95, -zi + CH, xi - 0.95, zi - CH);
    moatRail(-xi + 0.95, -zi + CH, -xi + 0.95, zi - CH);

    /* ---- 内岸岸顶铺装（补齐 env 地面到驳岸的缝隙，随斜岸收角） ---- */
    const ix = 4.6, iz = 5.6;
    apronRing([
      [-xi + CH, zi], [xi - CH, zi], [xi, zi - CH], [xi, -zi + CH],
      [xi - CH, -zi], [-xi + CH, -zi], [-xi, -zi + CH], [-xi, zi - CH],
    ], [
      [-xi + CH, zi - iz], [xi - CH, zi - iz], [xi - ix, zi - CH], [xi - ix, -zi + CH],
      [xi - CH, -zi + iz], [-xi + CH, -zi + iz], [-xi + ix, -zi + CH], [-xi + ix, zi - CH],
    ], 0.05);

    /* ---- 外岸外侧铺装到 ±720 ---- */
    const OUT = 720, gY = 0.03, E = 1.4;
    const slab = (x0, z0, x1, z1) => {
      B.box('ground', x1 - x0, 0.22, z1 - z0, (x0 + x1) / 2, gY - 0.11, (z0 + z1) / 2);
    };
    slab(-xo - E, zo + E, xo + E, OUT);          // 南
    slab(-xo - E, -OUT, xo + E, -zo - E);        // 北
    slab(xo + E, -OUT, OUT, OUT);                // 东
    slab(-OUT, -OUT, -xo - E, OUT);              // 西
    // 外岸顶外侧石压条（过渡到地面）
    const capRun = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
      B.box('stone', len, 0.55, 1.6, (x0 + x1) / 2, 0.35, (z0 + z1) / 2, ry);
    };
    capRun(-xo + CH, zo + 0.7, xo - CH, zo + 0.7);
    capRun(-xo + CH, -zo - 0.7, xo - CH, -zo - 0.7);
    capRun(xo + 0.7, -zo + CH, xo + 0.7, zo - CH);
    capRun(-xo - 0.7, -zo + CH, -xo - 0.7, zo - CH);
  }

  // 环形铺装带：外圈 → 内圈 一一对应的四边形条带
  function apronRing(outer, inner, y) {
    const g = Acc();
    const n = outer.length;
    for (let i = 0; i < n; i++) {
      const a = outer[i], b = outer[(i + 1) % n];
      const c = inner[(i + 1) % n], d = inner[i];
      accQuad(g, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]], [0, 1, 0]);
    }
    B.add('ground', accDone(g));
  }

  // 直驳岸：dir=+1 表示水面在 +o 侧
  function bankRun(x1, z1, x2, z2, side) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const ry = Math.atan2(-dz, dx);
    const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const o = side * 0.62;
    const cx = (x1 + x2) / 2 + px * o, cz = (z1 + z2) / 2 + pz * o;
    B.box('stone', len, 4.42, 1.25, cx, -1.59, cz, ry);
    // 压顶
    B.box('marble', len, 0.22, 1.55, cx, 0.52, cz, ry);
    // 水下基脚
    B.box('stoneDark', len, 0.7, 1.7, cx, -3.5, cz, ry);
  }
  function diagBank(x1, z1, x2, z2, yBot, yTop, t, bx, bz) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz, dx);
    const cx = (x1 + x2) / 2 + (bx || 0), cz = (z1 + z2) / 2 + (bz || 0);
    B.box('stone', len + 1.2, yTop - yBot, t, cx, (yTop + yBot) / 2, cz, ry);
    B.box('marble', len + 1.4, 0.22, t + 0.3, cx, yTop - 0.1, cz, ry);
    B.box('stoneDark', len + 1.4, 0.7, t + 0.4, cx, yBot + 0.3, cz, ry);
  }
  function moatRail(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz, dx);
    const ux = dx / len, uz = dz / len;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    // 通长扶手
    B.box('stone', len, 0.18, 0.36, cx, 0.62 + 0.82, cz, ry);
    B.box('stone', len, 0.16, 0.3, cx, 0.62 + 0.36, cz, ry);
    // 望柱
    const n = Math.max(2, Math.round(len / 4.2));
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * len;
      const px = x1 + ux * s, pz = z1 + uz * s;
      B.box('stone', 0.32, 0.92, 0.32, px, 0.62 + 0.46, pz, ry);
      B.box('marble', 0.42, 0.12, 0.42, px, 0.62 + 0.96, pz, ry);
    }
  }

  /* =========================================================================
     十、马道（城墙内侧登城坡道）
     ========================================================================= */
  function buildRamps() {
    // 四角内侧各一条，沿墙方向
    const list = [
      // [x0(低端), x1(高端), z, 方向沿 x]
      { x0: -352, x1: -312, z: 468.5, along: 'x', flip: 1 },
      { x0: 352, x1: 312, z: 468.5, along: 'x', flip: -1 },
      { x0: -352, x1: -312, z: -468.5, along: 'x', flip: 1 },
      { x0: 352, x1: 312, z: -468.5, along: 'x', flip: -1 },
    ];
    for (const r of list) {
      const len = Math.abs(r.x1 - r.x0);
      const ang = Math.atan2(WH, len);
      const cx = (r.x0 + r.x1) / 2;
      const dir = Math.sign(r.x1 - r.x0);
      // 斜板
      const g = new T.BoxGeometry(len / Math.cos(ang) + 0.4, 0.55, 7.2);
      FC.util.worldUV(g);
      const m = new T.Matrix4().makeRotationZ(dir * ang);
      m.setPosition(cx, WH / 2 - 0.15, r.z);
      g.applyMatrix4(m);
      B.add('cityBrick', g);
      // 两侧矮墙
      for (const s of [-1, 1]) {
        const gw = new T.BoxGeometry(len / Math.cos(ang) + 0.4, 1.0, 0.42);
        FC.util.worldUV(gw);
        const mm = new T.Matrix4().makeRotationZ(dir * ang);
        mm.setPosition(cx, WH / 2 + 0.45, r.z + s * 3.8);
        gw.applyMatrix4(mm);
        B.add('cityBrick', gw);
      }
      // 底端小平台
      B.box('cityBrick', 3.0, 0.5, 7.6, r.x0 - dir * 1.2, 0.25, r.z);
    }
  }

  /* =========================================================================
     构建入口
     ========================================================================= */
  FC.areas.citadel = {
    name: '城防',
    build(ctx) {
      B = ctx.batch;
      defineMats();
      buildWalls();
      buildCorners();
      buildWumen();
      buildShenwu();
      buildSideGate(1);
      buildSideGate(-1);
      buildRamps();
      buildMoatBanks();
      return [
        { name: '午门', pos: [0, 30, 495], desc: '紫禁城正南门，五凤楼重檐庑殿，两翼雁翅楼' },
        { name: '神武门', pos: [0, 30, -495], desc: '紫禁城北门，重檐庑殿城楼' },
        { name: '角楼', pos: [376.5, 26, 480.5], desc: '城墙四隅角楼，十字歇山三重檐' },
        { name: '城墙', pos: [0, 11, 480.5], desc: '城垣周长约 3.4 公里，高 9.9 米，外设垛口内设宇墙' },
        { name: '东华门', pos: [396.5, 24, -100], desc: '紫禁城东门' },
      ];
    },
  };
})();
