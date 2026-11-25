// pages/index/index.js — 课程目录 + 搜索 + 学习进度
const { MODULES, ALL_LESSONS, searchLessons } = require('../../utils/lessons.js');

const PROGRESS_KEY = 'dts:progress';

Page({
  data: {
    modules: [],
    results: [],
    query: '',
    stats: { lessons: 0, steps: 0, done: 0 },
    recent: null,
  },

  onShow() { this.refresh(); },

  refresh() {
    const saved = wx.getStorageSync(PROGRESS_KEY) || {};
    let doneCount = 0, stepTotal = 0, lastId = null;

    const modules = MODULES.map(m => ({
      id: m.id, no: m.no, title: m.title, en: m.en,
      lessons: m.lessons.map(l => {
        if (l.ready && l.steps) stepTotal += l.steps.length;
        const rec = saved[l.id];
        if (rec && rec.done) doneCount++;
        return {
          id: l.id, title: l.title, en: l.en || '',
          ready: !!l.ready, minutes: l.minutes || 8, level: l.level || '',
          steps: (l.ready && l.steps) ? l.steps.length : 0,
          done: !!(rec && rec.done),
          started: !!(rec && rec.last != null && rec.last > 0),
          pct: (l.ready && l.steps && rec && rec.last != null)
            ? Math.round(((rec.last + 1) / l.steps.length) * 100) : 0,
        };
      }),
    }));

    // 最近学习的一课
    let bestIdx = -1;
    ALL_LESSONS.forEach(l => {
      const rec = saved[l.id];
      if (rec && rec.last != null && l.ready && rec.last >= bestIdx && rec.last > 0) {
        bestIdx = rec.last; lastId = l.id;
      }
    });
    let recent = null;
    if (lastId) {
      const l = ALL_LESSONS.find(x => x.id === lastId);
      const rec = saved[lastId];
      recent = {
        id: l.id, title: l.title, module: l.moduleTitle,
        idx: rec.last + 1, total: l.steps.length,
      };
    }

    this.setData({
      modules,
      stats: { lessons: ALL_LESSONS.filter(l => l.ready).length, steps: stepTotal, done: doneCount },
      recent,
    });
  },

  onSearch(e) {
    const q = e.detail.value;
    // 只把渲染需要的字段传给视图层，避免把整份步骤数据反复 setData
    const results = searchLessons(q).map(l => ({
      id: l.id, title: l.title, en: l.en || '',
      moduleNo: l.moduleNo, moduleTitle: l.moduleTitle,
      minutes: l.minutes || 8, level: l.level || '', ready: !!l.ready,
    }));
    this.setData({ query: q, results });
  },
  clearSearch() {
    this.setData({ query: '', results: [] });
  },

  openLesson(e) {
    const id = e.currentTarget.dataset.id;
    const lesson = ALL_LESSONS.find(l => l.id === id);
    if (!lesson || !lesson.ready || !lesson.steps) {
      wx.showToast({ title: '该课程即将上线', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/lesson/lesson?id=' + id });
  },
  soon() {
    wx.showToast({ title: '该课程即将上线', icon: 'none' });
  },
  continueRecent() {
    if (this.data.recent) this.openLesson({ currentTarget: { dataset: { id: this.data.recent.id } } });
  },
});
