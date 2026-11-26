// utils/engine.js — 等轴测（2:1 isometric）动画渲染引擎，canvas 2d 实现
// 灵感对齐 Designed to Scale：暖纸墨线配色、画家深度排序、步骤补间、数据包飞行

const INK = '#1d1b18';
const PAPER = '#f4ebe0';
// 2:1 等轴测投影：x/y 每格对应 UX/UY 像素（单位空间，实际再乘相机缩放）
const UX = 22, UY = 11;
const TYPES = {
  client: { color: '#dfebf9', h: 26, label: '' },
  server: { color: '#e2f2d7', h: 20 },
  lb:     { color: '#f7e6b8', h: 16 },
  db:     { color: '#f3d9dc', h: 16 },
  cache:  { color: '#e7def4', h: 14 },
  queue:  { color: '#fbe3c9', h: 12 },
  dns:    { color: '#d7f0ec', h: 14 },
  idgen:  { color: '#d7f0ec', h: 14 },
  key:    { color: '#f2c94c', h: 0 },
  vn:     { color: '#bcd9c8', h: 0 },
  ring:   { color: '#8a8378', h: 0 },
};
const LINK_COLORS = {
  req: '#3d7bd9', res: '#2e9e5b', slow: '#e8912d',
  fail: '#d94b3d', sync: '#9a9285', push: '#8b5fd6', own: '#8a8378',
};
// 档位色（估算/数量级课程用）：按数值大小循环，保证相邻条目颜色可区分
const BAND_COLORS = ['#4a90d9', '#2e9e5b', '#f2c94c', '#e8912d', '#d94b3d', '#8b5fd6'];

function shade(hex, f) {
  // f<1 变暗, f>1 提亮
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f <= 1) { r *= f; g *= f; b *= f; }
  else { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
  return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
}
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Stage {
  constructor(canvas, ctx, W, H, dpr) {
    this.canvas = canvas; this.ctx = ctx;
    this.W = W; this.H = H; this.dpr = dpr;
    this.ents = new Map();       // id -> entity（含补间状态）
    this.dying = [];             // 淡出中的实体
    this.links = [];
    this.packets = [];
    this.fx = [];
    this.playing = false;
    this.spawnAcc = 0;
    this.last = 0;
    this.cam = { x: W / 2, y: H / 2, s: 1, tx: W / 2, ty: H / 2, ts: 1 };
    this._camInit = false;
    this.running = false;
  }

  // 应用一个步骤的场景：新增节点弹入、位置变化补间、消失节点淡出
  applyScene(step) {
    const now = Date.now();
    this._step = step;
    this._stepAt = now;
    const targets = new Map();
    (step.nodes || []).forEach(n => targets.set(n.id, n));

    for (const [id, e] of this.ents) {
      if (!targets.has(id)) {
        this.dying.push(Object.assign({}, e, { dieAt: now }));
        this.ents.delete(id);
      }
    }
    (step.nodes || []).forEach((t, i) => {
      const e = this.ents.get(t.id);
      if (!e) {
        this.ents.set(t.id, {
          def: t,
          cur: { x: t.x, y: t.y, scale: 0.01, alpha: 0 },
          from: { x: t.x, y: t.y, scale: 0.01, alpha: 0 },
          to: { x: t.x, y: t.y, scale: 1, alpha: 1 },
          t0: now + Math.min(i * 40, 200), dur: 550,
        });
      } else {
        const moved = Math.abs(t.x - e.def.x) > 0.001 || Math.abs(t.y - e.def.y) > 0.001;
        e.def = t;
        if (moved) {
          e.from = { x: e.cur.x, y: e.cur.y, scale: e.cur.scale, alpha: e.cur.alpha };
          e.to = { x: t.x, y: t.y, scale: 1, alpha: 1 };
          e.t0 = now; e.dur = 650;
        }
      }
    });
    this.links = (step.links || []).slice();
    this.packets = [];
    this._updateCameraTarget();
  }

  setPlaying(v) { this.playing = !!v; }

  _updateCameraTarget() {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    this.ents.forEach(e => {
      const px = UX * (e.def.x + e.def.y);
      const py = UY * (e.def.x - e.def.y);
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    });
    if (minX > maxX) return;
    const padX = 80, padTop = 90, padBot = 50;
    const bw = (maxX - minX) + padX * 2;
    const bh = (maxY - minY) + padTop + padBot;
    const ts = clamp(Math.min(this.W * 0.94 / bw, this.H * 0.9 / bh), 0.42, 1.7);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2 + (padTop - padBot) / 2;
    this.cam.tx = this.W / 2 - cx * ts;
    this.cam.ty = this.H / 2 - cy * ts;
    this.cam.ts = ts;
    if (!this._camInit) {
      this.cam.x = this.cam.tx; this.cam.y = this.cam.ty; this.cam.s = ts;
      this._camInit = true;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = Date.now();
    const loop = () => {
      if (!this.running) return;
      const now = Date.now();
      const dt = clamp(now - this.last, 0, 50);
      this.last = now;
      this._tick(dt, now);
      this._draw(now);
      this.canvas.requestAnimationFrame(loop);
    };
    this.canvas.requestAnimationFrame(loop);
  }
  stop() { this.running = false; }

  _tick(dt, now) {
    // 补间推进
    const tw = e => {
      const k = clamp((now - e.t0) / e.dur, 0, 1);
      const r = easeOutCubic(k);
      e.cur.x = e.from.x + (e.to.x - e.from.x) * r;
      e.cur.y = e.from.y + (e.to.y - e.from.y) * r;
      e.cur.scale = e.from.scale + (e.to.scale - e.from.scale) * r;
      e.cur.alpha = e.from.alpha + (e.to.alpha - e.from.alpha) * r;
      return k >= 1;
    };
    this.ents.forEach(tw);
    this.dying = this.dying.filter(e => now - e.dieAt < 300);
    // 相机缓动
    const c = this.cam;
    c.s += (c.ts - c.s) * 0.07;
    c.x += (c.tx - c.x) * 0.07;
    c.y += (c.ty - c.y) * 0.07;
    // 数据包生成
    if (this.playing) {
      const flow = this.links.filter(l => l.kind !== 'own' && l.kind !== 'sync');
      if (flow.length) {
        this.spawnAcc += dt;
        while (this.spawnAcc > 380 && this.packets.length < 10) {
          this.spawnAcc -= 380;
          const l = flow[Math.floor(Math.random() * flow.length)];
          const ea = this.ents.get(l.a), eb = this.ents.get(l.b);
          if (!ea || !eb) continue;
          const A = this._topPoint(ea), B = this._topPoint(eb);
          const dist = Math.hypot(B.x - A.x, B.y - A.y);
          this.packets.push({ a: A, b: B, kind: l.kind, t: 0, dur: clamp(dist * 5.2, 550, 1700), x: A.x, y: A.y });
        }
      }
    }
    // 数据包推进
    this.packets.forEach(p => {
      if (this.playing) p.t = Math.min(1, p.t + dt / p.dur);
      p.x = p.a.x + (p.b.x - p.a.x) * p.t;
      p.y = p.a.y + (p.b.y - p.a.y) * p.t;
      if (p.t >= 1 && !p.done) {
        p.done = true;
        this.fx.push({ x: p.b.x, y: p.b.y, color: LINK_COLORS[p.kind] || INK, t0: now,
          fail: p.kind === 'fail' });
      }
    });
    this.packets = this.packets.filter(p => p.t < 1 || now - (p.t0 || 0) < 99999);
    this.fx = this.fx.filter(f => now - f.t0 < 520);
  }

  _proj(x, y) {
    const c = this.cam;
    return { x: c.x + UX * (x + y) * c.s, y: c.y + UY * (x - y) * c.s };
  }
  _topPoint(e) {
    const t = TYPES[e.def.type] || TYPES.server;
    const p = this._proj(e.cur.x, e.cur.y);
    return { x: p.x, y: p.y - t.h * this.cam.s * e.cur.scale - 3 };
  }

  _draw(now) {
    const ctx = this.ctx, u = this.cam.s;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, this.W, this.H);

    // 淡淡的等轴测网格
    ctx.strokeStyle = 'rgba(29,27,24,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -14; i <= 14; i += 2) {
      const a = this._proj(i, -14), b = this._proj(i, 14);
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      const c = this._proj(-14, i), d = this._proj(14, i);
      ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    }
    ctx.stroke();

    // 1) 场景背景层：哈希环 / 数量级坐标轴
    this.dying.forEach(e => { if (e.def.type === 'ring') this._drawRing(e, now); });
    this.ents.forEach(e => { if (e.def.type === 'ring') this._drawRing(e, now); });
    this._drawScales(now);

    // 2) 连线
    this.links.forEach(l => this._drawLink(l, u));

    // 3) 实体（画家算法：x-y 越大越靠前）
    const all = [];
    this.dying.forEach(e => all.push(e));
    this.ents.forEach(e => { if (e.def.type !== 'ring') all.push(e); });
    all.sort((a, b) => (a.cur.x - a.cur.y) - (b.cur.x - b.cur.y));
    all.forEach(e => {
      const alpha = this.dying.indexOf(e) >= 0 ? 1 - (now - e.dieAt) / 300 : e.cur.alpha;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (e.def.type === 'key') this._drawKey(e, now);
      else if (e.def.type === 'vn') this._drawVn(e);
      else if (e.def.type === 'db' || e.def.type === 'dns') this._drawCyl(e, now);
      else this._drawBox(e, now);
      ctx.globalAlpha = 1;
    });

    // 4) 数据包与特效
    this.packets.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2 * u, 0, Math.PI * 2);
      ctx.fillStyle = LINK_COLORS[p.kind] || INK;
      ctx.fill();
      ctx.strokeStyle = 'rgba(29,27,24,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    this.fx.forEach(f => {
      const k = clamp((now - f.t0) / 520, 0, 1);
      ctx.globalAlpha = 1 - k;
      if (f.fail) {
        ctx.strokeStyle = '#d94b3d'; ctx.lineWidth = 2.4 * u;
        const r = 6 * u;
        ctx.beginPath();
        ctx.moveTo(f.x - r, f.y - r); ctx.lineTo(f.x + r, f.y + r);
        ctx.moveTo(f.x + r, f.y - r); ctx.lineTo(f.x - r, f.y + r);
        ctx.stroke();
      } else {
        ctx.strokeStyle = f.color; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, (4 + 12 * k) * u, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });
  }

  _drawLink(l, u) {
    const ea = this.ents.get(l.a) || this.dying.find(e => e.def.id === l.a);
    const eb = this.ents.get(l.b) || this.dying.find(e => e.def.id === l.b);
    if (!ea || !eb) return;
    const A = this._topPoint(ea), B = this._topPoint(eb);
    const ctx = this.ctx;
    const col = LINK_COLORS[l.kind] || INK;
    ctx.strokeStyle = col;
    ctx.globalAlpha = l.kind === 'own' ? 0.28 : 0.4;
    ctx.lineWidth = l.kind === 'own' ? 1 : 1.6 * u;
    if (l.kind === 'sync') ctx.setLineDash([4 * u, 4 * u]);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.setLineDash([]);
    // 箭头
    if (l.kind !== 'own') {
      const ang = Math.atan2(B.y - A.y, B.x - A.x);
      const r = 5 * u;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(B.x, B.y);
      ctx.lineTo(B.x - r * Math.cos(ang - 0.42), B.y - r * Math.sin(ang - 0.42));
      ctx.lineTo(B.x - r * Math.cos(ang + 0.42), B.y - r * Math.sin(ang + 0.42));
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _faces(ctx, e, now) {
    const t = TYPES[e.def.type] || TYPES.server;
    const u = this.cam.s, sc = e.cur.scale;
    const p = this._proj(e.cur.x, e.cur.y);
    const g = 12 * u * sc;               // 半宽（略小于格距，避免相邻方块挤在一起）
    const h = t.h * u * sc;              // 高度
    const down = e.def.state === 'down';
    const base = down ? '#c9c2b6' : t.color;
    // 顶面菱形四角（抬升 h）
    const E = { x: p.x + g, y: p.y - h }, S = { x: p.x, y: p.y + g / 2 - h },
          W = { x: p.x - g, y: p.y - h };
    const Eb = { x: p.x + g, y: p.y }, Sb = { x: p.x, y: p.y + g / 2 },
          Wb = { x: p.x - g, y: p.y };
    // 左面
    ctx.beginPath();
    ctx.moveTo(S.x, S.y); ctx.lineTo(W.x, W.y); ctx.lineTo(Wb.x, Wb.y); ctx.lineTo(Sb.x, Sb.y);
    ctx.closePath();
    ctx.fillStyle = shade(base, 0.68); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    // 右面
    ctx.beginPath();
    ctx.moveTo(S.x, S.y); ctx.lineTo(E.x, E.y); ctx.lineTo(Eb.x, Eb.y); ctx.lineTo(Sb.x, Sb.y);
    ctx.closePath();
    ctx.fillStyle = shade(base, 0.85); ctx.fill();
    ctx.stroke();
    // 顶面
    ctx.beginPath();
    ctx.moveTo(E.x, E.y); ctx.lineTo(S.x, S.y); ctx.lineTo(W.x, W.y);
    ctx.lineTo(p.x, p.y - g / 2 - h); ctx.closePath();
    ctx.fillStyle = base; ctx.fill(); ctx.stroke();

    if (down) { // 红色叉
      ctx.strokeStyle = '#d94b3d'; ctx.lineWidth = 2.6 * u;
      const cx = p.x, cy = p.y - h - 8 * u, r = 6 * u;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
    } else if (e.def.state === 'hot') { // 过热脉冲描边
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(now / 260);
      ctx.strokeStyle = '#d94b3d'; ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.moveTo(E.x, E.y); ctx.lineTo(S.x, S.y); ctx.lineTo(W.x, W.y);
      ctx.lineTo(p.x, p.y - g / 2 - h); ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    return { p, g, h, u, sc };
  }

  _drawBox(e, now) {
    const ctx = this.ctx;
    const f = this._faces(ctx, e, now);
    if (e.def.type === 'queue') { // 队列槽位线
      ctx.strokeStyle = 'rgba(29,27,24,0.5)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        const yy = f.p.y - f.h * i / 3;
        ctx.beginPath();
        ctx.moveTo(f.p.x - f.g, yy - f.g / 2 + f.h * 0);
        ctx.lineTo(f.p.x, yy);
        ctx.stroke();
      }
    }
    if (e.def.label) this._drawLabel(ctx, f.p.x, f.p.y - f.h - 10 * f.u, e.def.label, f.u);
  }

  _drawCyl(e, now) {
    const ctx = this.ctx;
    const t = TYPES[e.def.type];
    const u = this.cam.s, sc = e.cur.scale;
    const p = this._proj(e.cur.x, e.cur.y);
    const g = 12 * u * sc, h = t.h * u * sc;
    const down = e.def.state === 'down';
    const base = down ? '#c9c2b6' : t.color;
    ctx.beginPath(); // 筒身
    ctx.moveTo(p.x - g, p.y - h);
    ctx.lineTo(p.x - g, p.y);
    ctx.ellipse(p.x, p.y, g, g / 2, 0, Math.PI, 0, true);
    ctx.lineTo(p.x + g, p.y - h);
    ctx.fillStyle = shade(base, 0.85); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); // 顶面
    ctx.ellipse(p.x, p.y - h, g, g / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = base; ctx.fill(); ctx.stroke();
    if (down) {
      ctx.strokeStyle = '#d94b3d'; ctx.lineWidth = 2.6 * u;
      const cy = p.y - h - 8 * u, r = 6 * u;
      ctx.beginPath();
      ctx.moveTo(p.x - r, cy - r); ctx.lineTo(p.x + r, cy + r);
      ctx.moveTo(p.x + r, cy - r); ctx.lineTo(p.x - r, cy + r);
      ctx.stroke();
    }
    if (e.def.label) this._drawLabel(ctx, p.x, p.y - h - 10 * u, e.def.label, u);
  }

  _drawRing(e, now) {
    const ctx = this.ctx, u = this.cam.s;
    const R = e.def.r || 4;
    const p = this._proj(e.cur.x, e.cur.y);
    const rx = Math.SQRT2 * R * UX * u, ry = Math.SQRT2 * R * UY * u;
    ctx.strokeStyle = '#8a8378';
    ctx.globalAlpha = 0.8 * e.cur.alpha;
    ctx.lineWidth = 1.6 * u;
    ctx.setLineDash([7 * u, 5 * u]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 顺时针方向小箭头（画在环的右上段）
    const a = -55 * Math.PI / 180;
    const ax = p.x + rx * Math.cos(a), ay = p.y + ry * Math.sin(a);
    const t = a + Math.PI / 2; // 顺时针切线方向（屏幕坐标下为前进方向）
    ctx.fillStyle = '#8a8378';
    const r = 6 * u;
    ctx.beginPath();
    ctx.moveTo(ax + r * Math.cos(t), ay + r * Math.sin(t));
    ctx.lineTo(ax - r * Math.cos(t - 0.45), ay - r * Math.sin(t - 0.45));
    ctx.lineTo(ax - r * Math.cos(t + 0.45), ay - r * Math.sin(t + 0.45));
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }

  _drawKey(e, now) {
    const ctx = this.ctx, u = this.cam.s, sc = e.cur.scale;
    const p = this._proj(e.cur.x, e.cur.y);
    const r = 5 * u * Math.max(sc, 0.2);
    const moving = e.def.state === 'move';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c94c';
    ctx.fill();
    ctx.strokeStyle = moving ? '#d94b3d' : INK;
    ctx.lineWidth = moving ? 2.2 * u : 1;
    if (moving) ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(now / 200));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  _drawVn(e) {
    const ctx = this.ctx, u = this.cam.s, sc = e.cur.scale;
    const p = this._proj(e.cur.x, e.cur.y);
    const r = 4 * u * Math.max(sc, 0.2);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fillStyle = '#bcd9c8'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke();
  }

  // 数量级坐标轴：把「纳秒→秒」「KB→TB」这类跨度画成对数刻度条
  // 步骤可带 scales: [{ x, y, w, kind: 'time'|'data'|'plain', ticks:[{v,label,at?}], bars:[{label,value,detail?,band?}] }]
  _drawScales(now) {
    const ctx = this.ctx, u = this.cam.s;
    const scales = (this._step && this._step.scales) || [];
    scales.forEach(sc => {
      const n = sc.ticks.length;
      const at = i => {
        const t = sc.ticks[i];
        // ticks 自带 at（0~1 的位置）时按它分布，否则等距
        return t.at != null ? t.at : n > 1 ? i / (n - 1) : 0;
      };
      const p0 = this._proj(sc.x, sc.y);
      const x = p0.x - (sc.w || 8) * 11 * u;
      const w = (sc.w || 8) * 22 * u;
      const yAxis = p0.y + 10 * u;
      // 轴线
      ctx.strokeStyle = 'rgba(29,27,24,0.55)'; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.moveTo(x, yAxis); ctx.lineTo(x + w, yAxis); ctx.stroke();
      // 刻度 + 标签
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      sc.ticks.forEach((t, i) => {
        const tx = x + at(i) * w, tpos = yAxis + 2 * u;
        ctx.strokeStyle = 'rgba(29,27,24,0.4)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(tx, tpos); ctx.lineTo(tx, tpos + 6 * u); ctx.stroke();
        ctx.fillStyle = 'rgba(29,27,24,0.65)';
        ctx.font = '600 ' + Math.max(8, 9.5 * u) + 'px monospace';
        ctx.fillText(t.label, tx, tpos + 9 * u);
      });
      // 数值条：位置按对数插值（时间/数据量跨度都是数量级）
      (sc.bars || []).forEach((b, i) => {
        const v = b.value;
        let lo = 0, hi = n - 1;
        if (v <= sc.ticks[0].v) hi = 1;
        else if (v >= sc.ticks[n - 1].v) lo = n - 2;
        else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (sc.ticks[mid].v <= v) lo = mid; else hi = mid; }
        const a = sc.ticks[lo], c = sc.ticks[hi];
        const frac = (Math.log(v) - Math.log(a.v)) / (Math.log(c.v) - Math.log(a.v));
        const px = x + (at(lo) + (at(hi) - at(lo)) * clamp(frac, 0, 1)) * w;
        const appear = clamp((now - (this._stepAt || 0) - i * 110) / 420, 0, 1);
        const by = yAxis - (26 + i * 30) * u;
        const col = BAND_COLORS[(b.band != null ? b.band : i) % BAND_COLORS.length];
        // 圆点 + 引导线
        ctx.globalAlpha = appear;
        ctx.strokeStyle = 'rgba(29,27,24,0.3)'; ctx.lineWidth = 1;
        ctx.setLineDash([3 * u, 3 * u]);
        ctx.beginPath(); ctx.moveTo(px, by + 5 * u); ctx.lineTo(px, yAxis); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(px, by, (4.5 + 2 * (1 - appear)) * u, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = '#1d1b18'; ctx.lineWidth = 1; ctx.stroke();
        // 名称（放在圆点上方，交替左右避免重叠）
        ctx.font = '600 ' + Math.max(9, 10 * u) + 'px sans-serif';
        ctx.fillStyle = '#1d1b18';
        ctx.textBaseline = 'bottom';
        const side = i % 2 === 0 ? -1 : 1;
        ctx.textAlign = side < 0 ? 'right' : 'left';
        ctx.fillText(b.label, px + side * 9 * u, by - 1 * u);
        if (b.detail) {
          ctx.font = Math.max(8, 9 * u) + 'px monospace';
          ctx.fillStyle = 'rgba(29,27,24,0.6)';
          ctx.textBaseline = 'top';
          ctx.fillText(b.detail, px + side * 9 * u, by + 2 * u);
        }
        ctx.globalAlpha = 1;
      });
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    });
  }

  _drawLabel(ctx, cx, cy, text, u) {
    const fs = Math.max(8.5, 9 * u);
    ctx.font = '500 ' + fs + 'px sans-serif';
    const tw = ctx.measureText(text).width;
    const w = tw + 8 * u, h = 14 * u;
    ctx.fillStyle = '#fbf6ee';
    ctx.strokeStyle = 'rgba(29,27,24,0.75)';
    ctx.lineWidth = 1;
    this._roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 3 * u);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

module.exports = { Stage, INK, PAPER };
