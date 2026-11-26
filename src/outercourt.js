/* =========================================================================
   外朝 - outer court
   范围：午门内广场 ~ 保和殿。内金水河与五座金水桥、太和门、太和门广场、
        三台、太和殿/中和殿/保和殿、体仁阁/弘义阁、两侧廊庑、广场御路。
   ========================================================================= */
(function () {
  'use strict';
  const FC = window.FC, T = THREE, A = FC.arch, L = FC.L;
  FC.areas = FC.areas || {};

  /* ---------- 局部小工具 ---------- */
  // 带缺口的汉白玉栏杆（沿 x 方向，z 固定）
  function railGaps(b, x0, x1, zLine, yBase, gaps) {
    const segs = [];
    let cur = x0;
    const sorted = (gaps || []).slice().sort((a, c) => a[0] - c[0]);
    for (const g of sorted) { if (g[0] > cur) segs.push([cur, g[0]]); cur = Math.max(cur, g[1]); }
    if (cur < x1) segs.push([cur, x1]);
    for (const [a, c] of segs) {
      const len = c - a;
      if (len < 0.8) continue;
      b.box('marble', len, 0.16, 0.34, (a + c) / 2, yBase + 0.08, zLine);
      const n = Math.max(1, Math.round(len / 1.9));
      for (let i = 0; i <= n; i++) {
        const px = a + (len * i) / n;
        b.box('marble', 0.26, 1.02, 0.26, px, yBase + 0.51, zLine);
        b.box('marble', 0.38, 0.15, 0.38, px, yBase + 1.09, zLine);
        b.cyl('marble', 0.14, 0.18, 0.26, 8, px, yBase + 1.3, zLine);
      }
      for (let i = 0; i < n; i++) {
        const pa = a + (len * i) / n, pb = a + (len * (i + 1)) / n;
        b.box('marble', pb - pa - 0.22, 0.6, 0.16, (pa + pb) / 2, yBase + 0.52, zLine);
      }
    }
  }
  // 月台三面栏杆（南/东/西），沿矩形边
  function railByPoints(b, pts, yBase, h) {
    // pts: 折线点数组 [[x,z],...] 依次在台面上
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(1, Math.round(len / 2.0));
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      b.box('marble', Math.max(0.16, Math.abs(ux) * len), 0.16, Math.max(0.16, Math.abs(uz) * len),
        (x1 + x2) / 2, yBase + 0.08, (z1 + z2) / 2);
      for (let j = 0; j <= n; j++) {
        const px = x1 + ux * len * (j / n), pz = z1 + uz * len * (j / n);
        b.box('marble', 0.26, h, 0.26, px, yBase + h / 2, pz);
        b.box('marble', 0.38, 0.14, 0.38, px, yBase + h + 0.07, pz);
      }
      for (let j = 0; j < n; j++) {
        const ax = x1 + ux * len * (j / n), az = z1 + uz * len * (j / n);
        b.box('marble', Math.max(0.12, Math.abs(ux) * (len / n) * 0.82), 0.58,
          Math.max(0.12, Math.abs(uz) * (len / n) * 0.82),
          ax + ux * len / n / 2, yBase + h * 0.48, az + uz * len / n / 2);
      }
    }
  }

  FC.areas.outercourt = {
    name: '外朝',
    build(ctx) {
      const b = ctx.batch;
      const hot = [];
      const Z = L.axisZ;

      /* ================= 1. 内金水河与金水桥 ================= */
      const R = L.river;                       // z=330, halfD=6, halfW=95
      const zS = R.z - R.halfD, zN = R.z + R.halfD;
      // 驳岸石壁 + 岸顶石条
      b.box('stone', R.halfW * 2 + 8, 3.4, 1.5, 0, -1.35, zS - 0.75);
      b.box('stone', R.halfW * 2 + 8, 3.4, 1.5, 0, -1.35, zN + 0.75);
      b.box('marble', R.halfW * 2 + 8, 0.26, 2.0, 0, 0.32, zS - 1.0);
      b.box('marble', R.halfW * 2 + 8, 0.26, 2.0, 0, 0.32, zN + 1.0);
      // 河道两端封口
      b.box('stone', 1.8, 3.6, R.halfD * 2 + 3.2, -R.halfW - 0.9, -1.3, R.z);
      b.box('stone', 1.8, 3.6, R.halfD * 2 + 3.2, R.halfW + 0.9, -1.3, R.z);

      const bridges = [
        { x: 0, w: 7.4 }, { x: -8.6, w: 6.2 }, { x: 8.6, w: 6.2 }, { x: -17.2, w: 5.4 }, { x: 17.2, w: 5.4 },
      ];
      const gaps = bridges.map((br) => [br.x - br.w / 2 - 0.35, br.x + br.w / 2 + 0.35]);
      railGaps(b, -R.halfW, R.halfW, zS - 1.05, 0.45, gaps);
      railGaps(b, -R.halfW, R.halfW, zN + 1.05, 0.45, gaps);

      for (const br of bridges) {
        const w = br.w, zc = R.z, deckLen = R.halfD * 2 + 2.4;
        // 桥体（三层叠出微拱）
        b.box('marble', w + 0.9, 0.30, deckLen + 1.4, br.x, 0.10, zc);
        b.box('marble', w + 0.4, 0.34, deckLen + 0.6, br.x, 0.36, zc);
        b.box('marbleFloor', w, 0.22, deckLen - 1.2, br.x, 0.55, zc);
        // 桥头抱鼓石
        for (const s of [-1, 1]) {
          for (const t of [-1, 1]) {
            b.box('marble', 0.7, 0.9, 0.7, br.x + s * (w / 2 + 0.1), 0.55, zc + t * (deckLen / 2 - 0.2));
            b.cyl('marble', 0.34, 0.4, 0.35, 10, br.x + s * (w / 2 + 0.1), 1.15, zc + t * (deckLen / 2 - 0.2));
          }
        }
        // 桥栏板
        for (const s of [-1, 1]) {
          const rx = br.x + s * (w / 2 - 0.15);
          const n = 7;
          for (let i = 0; i <= n; i++) {
            const pz = zc - deckLen / 2 + 0.3 + (deckLen - 0.6) * (i / n);
            b.box('marble', 0.22, 1.0, 0.22, rx, 1.0, pz);
            b.box('marble', 0.34, 0.13, 0.34, rx, 1.56, pz);
          }
          b.box('marble', 0.14, 0.6, deckLen - 0.8, rx, 1.02, zc);
        }
      }
      hot.push({ name: '内金水桥', en: 'Inner Golden Water Bridges', pos: [0, 4, R.z], desc: '内金水河上五座汉白玉石桥，中为御路桥，仅皇帝可通行；两侧王公桥、品级桥依次而降。' });

      /* ================= 2. 太和门 ================= */
      const tmZ = Z.taihemen;
      A.plinth({ batch: b, x: 0, z: tmZ, w: 50, d: 30, h: 2.6, levels: 2, inset: 0.9 });
      A.stairs({ batch: b, x: 0, z: tmZ + 15, y0: 0, y1: 2.6, width: 22, dir: 'south', steps: 15, run: 0.36, ramp: true });
      A.hall({
        batch: b, x: 0, z: tmZ, baseY: 2.76, plinthH: 0, noPlinth: true,
        w: 34, d: 16, bays: 9, depthBays: 3, bodyH: 7.6, overhang: 2.6,
        doubleEave: true, style: 'gableHip', roofRise: 9.8, lowRise: 4.0, wrapH: 0.9, upRise: 5.4,
        plaque: '太和门', beasts: 5, chishouScale: 0.9, colR: 0.36, doorH: 5.6,
      });
      hot.push({ name: '太和门', en: 'Gate of Supreme Harmony', pos: [0, 20, tmZ], desc: '紫禁城外朝正门，明代皇帝在此御门听政。面阔九间，重檐歇山顶，两侧列铜狮。' });
      // 太和门两侧宫墙（至东西垣）
      for (const s of [-1, 1]) {
        A.wall({ batch: b, x1: s * 25, z1: tmZ, x2: s * 106, z2: tmZ, h: 5.6, t: 1.2 });
        A.wall({ batch: b, x1: s * 106, z1: tmZ, x2: s * 106, z2: 470, h: 5.6, t: 1.2 });
      }

      /* ================= 3. 太和门广场与两侧廊庑 ================= */
      // 体仁阁 / 弘义阁（重楼）
      for (const s of [-1, 1]) {
        A.plinth({ batch: b, x: s * 100, z: 182, w: 30, d: 19, h: 1.5, levels: 1, inset: 0.5 });
        A.stairs({ batch: b, x: s * 100, z: 182 - 10.6, y0: 0, y1: 1.5, width: 10, dir: 'north', steps: 8, run: 0.34 });
        A.hall({
          batch: b, x: s * 100, z: 182, baseY: 1.66, plinthH: 0, noPlinth: true,
          w: 24, d: 12, bays: 7, depthBays: 3, bodyH: 7.4, overhang: 1.9,
          doubleEave: true, style: 'hip', roofRise: 8.2, lowRise: 3.2, wrapH: 0.8, upRise: 4.6,
          plaque: s > 0 ? '体仁阁' : '弘义阁', beasts: 4, chishouScale: 0.8, colR: 0.34, doorH: 5.2,
        });
      }
      hot.push({ name: '体仁阁 · 弘义阁', en: 'Pavilions of Benevolence & Righteousness', pos: [100, 20, 182], desc: '太和殿广场东西两侧的重檐楼阁，明代曾为内库，清代用于存放缎匹、瓷器和武备。' });
      // 廊庑：北段 / 南段
      for (const s of [-1, 1]) {
        A.corridor({ batch: b, x: s * 100, z: 146, len: 32, dir: 'z', depth: 8, h: 4.8, baseY: 0.55 });
        A.corridor({ batch: b, x: s * 100, z: 222, len: 52, dir: 'z', depth: 8, h: 4.8, baseY: 0.55 });
        A.corridor({ batch: b, x: s * 100, z: 400, len: 58, dir: 'z', depth: 8, h: 4.8, baseY: 0.55 });
        // 广场围合墙
        A.wall({ batch: b, x1: s * 66, z1: 130, x2: s * 106, z2: 130, h: 5.4, t: 1.2 });
        A.wall({ batch: b, x1: s * 106, z1: 130, x2: s * 106, z2: 250, h: 5.4, t: 1.2 });
      }
      // 御路（中轴石道）
      b.box('marbleFloor', 9.2, 0.06, 118, 0, 0.035, 190);
      b.box('marbleFloor', 9.2, 0.06, 52, 0, 0.035, 297);
      b.box('marbleFloor', 9.2, 0.06, 132, 0, 0.035, 402);
      // 广场两侧石条分界（弱化大片空地）
      for (const s of [-1, 1]) {
        b.box('marbleFloor', 1.6, 0.05, 116, s * 46, 0.03, 190);
        b.box('marbleFloor', 1.6, 0.05, 116, s * 74, 0.03, 190);
      }

      /* ================= 4. 三台 ================= */
      A.terrace({
        batch: b, x: 0, z: 66, w: L.terrace.w, d: L.terrace.d, h: L.terrace.h,
        tiers: 3, y0: 0, inset: 4.2, stairW: 30,
      });
      // 三台顶部海墁石缝（弱化大白面）
      b.box('marbleFloor', 128, 0.05, 126, 0, 8.12, 66);

      /* ================= 5. 三大殿 ================= */
      const TD = 8.1;
      // 太和殿月台
      A.plinth({ batch: b, x: 0, z: 107, w: 50, d: 22, h: 0.9, levels: 1, inset: 0.35, baseY: 8.1 });
      A.stairs({ batch: b, x: 0, z: 118.4, y0: TD, y1: TD + 0.9, width: 14, dir: 'south', steps: 6, run: 0.34, ramp: true });
      railByPoints(b, [
        [-24.6, 118.4], [-24.6, 96.6], [24.6, 96.6], [24.6, 118.4],
      ], TD + 0.9, 1.0);

      // 太和殿
      A.hall({
        batch: b, x: 0, z: 88, baseY: TD, plinthH: 0.9,
        w: 60, d: 33, bays: 11, depthBays: 5, bodyH: 10.5, overhang: 3.3,
        doubleEave: true, style: 'hip', roofRise: 14.0, lowRise: 4.8, wrapH: 1.05, upRise: 7.9,
        plaque: '太和殿', beasts: 9, chishouScale: 1.7, colR: 0.46, doorH: 7.4,
      });
      hot.push({ name: '太和殿', en: 'Hall of Supreme Harmony', pos: [0, 36, 88], desc: '俗称「金銮殿」，紫禁城等级最高的建筑：重檐庑殿顶、面阔十一间，殿内金砖铺地、蟠龙金柱，是明清两代举行大典之处。' });

      // 中和殿
      A.hall({
        batch: b, x: 0, z: 55, baseY: TD, plinthH: 1.5,
        w: 24.5, d: 24.5, bays: 5, depthBays: 5, bodyH: 8.6, overhang: 2.3,
        style: 'pyramid', roofRise: 9.4, plaque: '中和殿', beasts: 4, chishouScale: 0.8,
        colR: 0.42, doorH: 5.8,
      });
      hot.push({ name: '中和殿', en: 'Hall of Central Harmony', pos: [0, 28, 55], desc: '方形四角攒尖顶、鎏金宝顶。皇帝赴太和殿大典前在此小憩、接受执事官员朝拜。' });

      // 保和殿
      A.hall({
        batch: b, x: 0, z: 24, baseY: TD, plinthH: 1.2,
        w: 47, d: 23, bays: 9, depthBays: 5, bodyH: 9.4, overhang: 3.0,
        doubleEave: true, style: 'gableHip', roofRise: 12.2, lowRise: 4.4, wrapH: 0.92, upRise: 6.2,
        plaque: '保和殿', beasts: 7, chishouScale: 1.2, colR: 0.42, doorH: 6.6,
      });
      hot.push({ name: '保和殿', en: 'Hall of Preserving Harmony', pos: [0, 30, 24], desc: '重檐歇山顶，清代殿试之所，皇帝在此宴请王公大臣；殿后云龙石雕为宫内最大石雕。' });

      /* ================= 6. 三台北侧与乾清门广场之间的过渡 ================= */
      for (const s of [-1, 1]) {
        A.wall({ batch: b, x1: s * 66, z1: 2, x2: s * 106, z2: 2, h: 5.4, t: 1.2 });
        A.wall({ batch: b, x1: s * 106, z1: 2, x2: s * 106, z2: -40, h: 5.4, t: 1.2 });
      }
      b.box('marbleFloor', 9.2, 0.06, 40, 0, 0.035, -18);

      /* ================= 7. 东西两翼院落（文华殿 / 武英殿 / 南三所 / 内务府） ================= */
      function compound(cx, cz, o) {
        const w = o.w, d = o.d, xW = cx - w / 2, xE = cx + w / 2;
        const zS = cz + d / 2, zN = cz - d / 2;
        const wallH = o.wallH || 5.0, tw = 1.1, gateW = o.gateW || 16;
        A.wall({ batch: b, x1: xW, z1: zN, x2: xE, z2: zN, h: wallH, t: tw });
        A.wall({ batch: b, x1: xW, z1: zN, x2: xW, z2: zS, h: wallH, t: tw });
        A.wall({ batch: b, x1: xE, z1: zN, x2: xE, z2: zS, h: wallH, t: tw });
        A.wall({ batch: b, x1: xW, z1: zS, x2: cx - gateW / 2, z2: zS, h: wallH, t: tw });
        A.wall({ batch: b, x1: cx + gateW / 2, z1: zS, x2: xE, z2: zS, h: wallH, t: tw });
        // 宫门
        A.hall({
          batch: b, x: cx, z: zS - 6, baseY: 0.6, plinthH: 0.6, w: gateW, d: 8, bays: 3, depthBays: 3,
          bodyH: 5.2, overhang: 1.5, style: 'gable', roofRise: 3.6, plaque: o.gateName,
          beasts: 0, colR: 0.26, doorH: 3.8,
        });
        // 正殿
        A.hall({
          batch: b, x: cx, z: cz + o.mainZ, baseY: o.mainBase || 1.2, plinthH: 1.2,
          w: o.mainW, d: o.mainD, bays: o.mainBays || 7, depthBays: 3,
          bodyH: o.mainH || 8.0, overhang: 1.9, style: o.mainStyle || 'gableHip',
          roofRise: (o.mainD + 4) * 0.52, lowRise: 3.2, wrapH: 0.8, upRise: (o.mainD + 4) * 0.36,
          doubleEave: !!o.mainDouble, plaque: o.mainName, beasts: 3, colR: 0.32, doorH: 5.0,
        });
        // 后殿 / 配殿
        if (o.rearW) {
          A.hall({
            batch: b, x: cx, z: zN + 12, baseY: 0.8, plinthH: 0.8, w: o.rearW, d: o.rearD || 10,
            bays: 5, depthBays: 3, bodyH: 6.0, overhang: 1.6, style: 'gable', roofRise: 4.4,
            beasts: 0, colR: 0.28, doorH: 3.8,
          });
        }
        if (o.sideHalls) {
          for (const s of [-1, 1]) {
            A.hall({
              batch: b, x: cx + s * (w / 2 - 9), z: cz + o.mainZ - 4, baseY: 0.6, plinthH: 0.6,
              w: 10, d: o.mainD + 2, bays: 3, depthBays: 3, bodyH: 4.8, overhang: 1.4,
              style: 'gable', roofRise: 3.2, beasts: 0, colR: 0.24, doorH: 3.2,
            });
          }
        }
      }
      // 东：文华殿
      compound(186, 214, { w: 104, d: 100, gateName: '文华门', mainName: '文华殿', mainW: 32, mainD: 16, mainBays: 7, mainH: 8.4, mainStyle: 'gableHip', mainZ: 4, rearW: 22, rearD: 10, sideHalls: true, gateW: 18 });
      // 西：武英殿
      compound(-186, 214, { w: 104, d: 100, gateName: '武英门', mainName: '武英殿', mainW: 30, mainD: 15, mainBays: 7, mainH: 8.0, mainStyle: 'gableHip', mainZ: 4, rearW: 22, rearD: 10, sideHalls: true, gateW: 18 });
      // 东南：南三所（三组小院连成一片）
      for (let i = 0; i < 3; i++) {
        compound(252 + (i - 1) * 0, 132 - i * 34, {
          w: 76, d: 30, gateName: null, mainW: 20, mainD: 10, mainBays: 5, mainH: 6.0,
          mainStyle: 'gable', mainZ: 0, rearW: 0, sideHalls: false, gateW: 10, wallH: 4.4,
        });
      }
      // 西南：内务府
      compound(-252, 150, { w: 82, d: 80, gateName: null, mainW: 24, mainD: 12, mainBays: 5, mainH: 6.4, mainStyle: 'gable', mainZ: 0, rearW: 18, rearD: 9, sideHalls: false, gateW: 12, wallH: 4.6 });
      hot.push({ name: '文华殿 · 武英殿', en: 'Hall of Literary Glory & Martial Valour', pos: [186, 16, 214], desc: '外朝东路文华殿为经筵讲学之所，西路武英殿为刊刻书籍之处（武英殿本即出于此）。' });
      return hot;
    },
  };
})();



