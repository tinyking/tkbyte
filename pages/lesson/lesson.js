// pages/lesson/lesson.js — 分步动画播放器
const { getLesson, TAG_META } = require('../../utils/lessons.js');
const { Stage } = require('../../utils/engine.js');

const PROGRESS_KEY = 'dts:progress';

Page({
  data: {
    lesson: null,
    tag: {}, stepTitle: '', body: '', table: null,
    idx: 0, total: 0, dots: [],
    playing: false,
    progressPct: 0,
    completed: false,
    lastStep: false,
  },

  onLoad(opts) {
    const lesson = getLesson(opts.id);
    if (!lesson || !lesson.ready) {
      wx.showToast({ title: '课程即将上线', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    this.lesson = lesson;
    this.stage = null;
    const saved = wx.getStorageSync(PROGRESS_KEY) || {};
    const rec = saved[lesson.id] || {};
    const startIdx = Math.min(rec.last || 0, lesson.steps.length - 1);
    this.setData({
      lesson: { id: lesson.id, title: lesson.title, en: lesson.en, level: lesson.level, minutes: lesson.minutes, module: lesson.moduleTitle },
      total: lesson.steps.length,
      dots: lesson.steps.map((_, i) => i),
      completed: !!rec.done,
    });
    this._go(startIdx, true);
  },

  onReady() {
    const query = wx.createSelectorQuery();
    query.select('#stage').fields({ node: true, size: true }).exec(res => {
      if (!res || !res[0]) return;
      const { node, width, height } = res[0];
      const dpr = wx.getSystemInfoSync().pixelRatio || 2;
      node.width = width * dpr;
      node.height = height * dpr;
      const ctx = node.getContext('2d');
      this.stage = new Stage(node, ctx, width, height, dpr);
      this.stage.applyScene(this.lesson.steps[this.data.idx]);
      this.stage.start();
    });
  },

  onUnload() { if (this.stage) this.stage.stop(); },
  onHide() { this._pause(); },

  _applyStep(idx) {
    const step = this.lesson.steps[idx];
    if (this.stage) this.stage.applyScene(step);
    this.setData({
      idx,
      tag: TAG_META[step.tag] || TAG_META.setup,
      stepTitle: step.title,
      body: step.body,
      table: step.table || null,
      lastStep: idx === this.lesson.steps.length - 1,
      progressPct: Math.round(((idx + 1) / this.lesson.steps.length) * 100),
    });
    // 记录进度
    const saved = wx.getStorageSync(PROGRESS_KEY) || {};
    const rec = saved[this.lesson.id] || {};
    rec.last = idx;
    saved[this.lesson.id] = rec;
    wx.setStorageSync(PROGRESS_KEY, saved);
  },

  _go(idx, force) {
    if (idx < 0 || idx >= this.lesson.steps.length) return;
    if (!force && idx === this.data.idx) return;
    this._applyStep(idx);
  },

  next() { this._go(this.data.idx + 1); },
  prev() { this._go(this.data.idx - 1); },

  replay() { this._applyStep(this.data.idx); },

  togglePlay() {
    this.data.playing ? this._pause() : this._play();
  },
  _play() {
    if (this.data.playing) return;
    this.setData({ playing: true });
    if (this.stage) this.stage.setPlaying(true);
    this._scheduleNext();
  },
  _pause() {
    if (!this.data.playing) return;
    this.setData({ playing: false });
    if (this.stage) this.stage.setPlaying(false);
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
  },
  _scheduleNext() {
    if (this._timer) clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      if (!this.data.playing) return;
      if (this.data.idx < this.lesson.steps.length - 1) {
        this._go(this.data.idx + 1);
        this._scheduleNext();
      } else {
        // 最后一课：停止自动推进，保留数据包流动
        this._pause();
      }
    }, 4200);
  },

  finish() {
    const saved = wx.getStorageSync(PROGRESS_KEY) || {};
    saved[this.lesson.id] = Object.assign({}, saved[this.lesson.id], { done: true, last: this.data.idx });
    wx.setStorageSync(PROGRESS_KEY, saved);
    this.setData({ completed: true });
    wx.showToast({ title: '已完成本课 ✓', icon: 'none' });
  },

  goBack() { wx.navigateBack(); },
});
