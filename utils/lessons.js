// utils/lessons.js — 课程数据（数据驱动的分步动画 DSL）
// 节点: {id, type, x, y, label, state?}  type: client/server/lb/db/cache/queue/dns/idgen/key/ring
// 连线: {a, b, kind}  kind: req/res/slow/fail/sync/push/own
// 步骤: {tag, title, body, nodes, links, table?}
// tag: setup/problem/technique/solution/insight/tradeoff/recap

const RAD = Math.PI / 180;
// 环上取点：网格坐标（引擎投影后自动呈椭圆）
const rp = (cx, cy, R, deg) => ({
  x: +(cx + R * Math.cos(deg * RAD)).toFixed(3),
  y: +(cy + R * Math.sin(deg * RAD)).toFixed(3),
});

const N = (id, type, x, y, label, extra) =>
  Object.assign({ id, type, x, y, label }, extra || {});

// ============ L1 一个请求的旅程 ============
const journey = {
  id: 'request-journey', module: 'm1', title: '一个请求的旅程',
  en: 'Life of a Request', minutes: 8, level: '入门', ready: true,
  keywords: ['DNS', 'TLS', 'TCP', 'HTTP', '请求', '延迟', '握手'],
  steps: [
    { tag: 'setup', title: '从一次点击开始',
      body: '你在浏览器输入一个网址并回车。在页面出现之前，请求要穿过好几个系统：DNS、TCP/TLS、服务器、数据库。我们把这条链路一步步拆开看。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('net', 'dns', -4, -2, '互联网')],
      links: [] },
    { tag: 'technique', title: '第一站：DNS 解析',
      body: '浏览器只知道域名，不知道 IP。它先问 DNS：www.example.com 在哪？拿到答案后会缓存起来，下次就不用再问。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('dns', 'dns', -4, -2, 'DNS 服务器'), N('s1', 'server', 1, -1, 'web-1')],
      links: [{ a: 'c1', b: 'dns', kind: 'req' }] },
    { tag: 'technique', title: '第二站：TCP 与 TLS 握手',
      body: '拿到 IP 后先建立 TCP 连接（三次握手），如果走 HTTPS 还要再做 TLS 握手交换密钥。每一轮都是一次完整往返（RTT）。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('dns', 'dns', -4, -2, 'DNS 服务器'), N('s1', 'server', 1, -1, 'web-1')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'solution', title: '请求到达服务器',
      body: 'HTTP 请求终于进入 web-1：解析请求、跑业务逻辑。服务器开始变「热」——CPU 和内存开始干活。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }] },
    { tag: 'problem', title: '慢查询：数据库拖后腿',
      body: '业务逻辑需要查库，但这条 SQL 没走索引，扫了全表。请求在数据库这里停留了几百毫秒，用户只能干等。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1', { state: 'hot' }), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'insight', title: '延迟是逐跳累积的',
      body: 'DNS 缓存未命中 ~30ms、TCP+TLS 握手 ~60ms、慢查询 ~200ms……端到端延迟就是每一跳的总和。想快，先找到最长的那一段。',
      table: { head: ['环节', '典型耗时'], rows: [['DNS 解析（未命中）', '~30ms'], ['TCP + TLS 握手', '~60ms'], ['应用逻辑', '~20ms'], ['慢查询', '~200ms']] },
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1'), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'technique', title: '给热点数据加缓存',
      body: '在服务器旁边放一层缓存，把最常读的数据放在内存里。命中时完全不用碰数据库。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'solution', title: '命中缓存，快速返回',
      body: '大部分请求命中缓存，几毫秒内拿到结果；只有未命中的少量请求才会回源到数据库。响应沿着原路返回浏览器。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }, { a: 's1', b: 'c1', kind: 'res' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'tradeoff', title: '复用连接，省掉握手',
      body: 'Keep-Alive 让 TCP/TLS 连接保活，后续请求跳过握手直接发送；浏览器还会对 DNS 结果做缓存。这是「以少量内存换大量时间」。',
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 'c1', b: 's1', kind: 'sync' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'recap', title: '本课小结',
      body: '一个请求 = DNS + 建连 + 应用 + 数据访问 的串行链路；端到端延迟由最慢的一跳主导。',
      table: { head: ['优化手段', '作用'], rows: [['DNS / 连接缓存', '省掉解析与握手'], ['索引', '砍掉慢查询'], ['缓存', '挡住大部分读请求'], ['Keep-Alive', '复用已建立的连接']] },
      nodes: [N('c1', 'client', -4, 2, '浏览器'), N('s1', 'server', 1, -1, 'web-1'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '主库')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }] },
  ],
};

// ============ L2 延迟与吞吐量 ============
const latencyThroughput = {
  id: 'latency-throughput', module: 'm1', title: '延迟与吞吐量',
  en: 'Latency & Throughput', minutes: 9, level: '入门', ready: true,
  keywords: ['延迟', '吞吐量', 'QPS', 'p99', '长尾', '排队论', '并发', '利用率', '分位数'],
  steps: [
    { tag: 'setup', title: '延迟：一次往返的耗时',
      body: '延迟（Latency）衡量的是单个请求从发出到收到响应的完整时间。这是最简单的一条链路：客户端发出请求，服务器处理，然后响应原路返回。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('s1', 'server', 1, 0, '服务器')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'technique', title: '延迟由三段组成',
      body: '一个请求的耗时 = 网络传输 + 排队等待 + 实际处理。任何一段变长，用户感知到的延迟都会变长——而其中最不可控的，往往是排队。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('q1', 'queue', -2, 1, '排队'), N('s1', 'server', 1, 0, '服务器')],
      links: [{ a: 'c1', b: 'q1', kind: 'req' }, { a: 'q1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'insight', title: '吞吐量：系统每秒能处理多少',
      body: '吞吐量（Throughput）衡量的是系统整体每秒完成的请求数（QPS）。并发同时发出多个请求时，吞吐量取决于服务器的并行处理能力——它和延迟是两个不同的指标。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('s1', 'server', 1, 0, '服务器')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 'c1', b: 's1', kind: 'req' }, { a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'problem', title: '并发超过能力：开始排队',
      body: '并发量超过服务器的处理能力后，多出来的请求只能在队列里等待——等待时间直接叠加进每个请求的延迟。请求还在被处理，但每个都变慢了。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('q1', 'queue', -2, 1, '排队', { state: 'hot' }), N('s1', 'server', 1, 0, '服务器', { state: 'hot' })],
      links: [{ a: 'c1', b: 'q1', kind: 'req' }, { a: 'c1', b: 'q1', kind: 'req' }, { a: 'q1', b: 's1', kind: 'slow' }, { a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'insight', title: '接近饱和，延迟非线性爆炸',
      body: '排队论的核心结论：利用率越高，排队时间恶化得越快。利用率 50% 时队列几乎不积压；80% 时开始变长；90% 以上延迟呈指数级飙升——留余量不是浪费，是必需。',
      table: { head: ['利用率', '排队等待（M/M/1 估算）'], rows: [['50%', '约 1 倍处理时长'], ['80%', '约 4 倍'], ['90%', '约 9 倍'], ['95%', '约 19 倍']] },
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('q1', 'queue', -2, 1, '排队', { state: 'hot' }), N('s1', 'server', 1, 0, '服务器', { state: 'hot' })],
      links: [{ a: 'c1', b: 'q1', kind: 'fail' }, { a: 'q1', b: 's1', kind: 'slow' }] },
    { tag: 'technique', title: '水平扩容提升吞吐',
      body: '加负载均衡、横向加机器：系统单位时间能处理的请求总量上升，队列积压消散。这是提升吞吐量最直接的手段。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'), N('s1', 'server', 1, -2, 'web-1'), N('s2', 'server', 1, 0, 'web-2'), N('s3', 'server', 1, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }] },
    { tag: 'insight', title: '吞吐上去了，延迟未必变好',
      body: '扩容解决的是整体处理能力。如果单个请求慢的根源是慢查询或远距离网络调用，加再多机器，这个请求依然慢——吞吐量和延迟要分开治理。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'), N('s1', 'server', 1, -2, 'web-1'), N('s2', 'server', 1, 0, 'web-2'), N('s3', 'server', 1, 2, 'web-3'), N('db1', 'db', 4, 1, '数据库', { state: 'hot' })],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 's2', b: 'db1', kind: 'slow' }, { a: 's2', b: 'db1', kind: 'slow' }] },
    { tag: 'problem', title: '长尾延迟：平均值掩盖真相',
      body: '平均延迟 50ms 看起来很好，但 p99（最慢的 1% 请求）高达 2 秒——用户投诉恰恰来自这 1%。看延迟要看分位数（p50/p90/p99），不要只看平均值。',
      table: { head: ['分位数', '延迟'], rows: [['p50（中位数）', '50ms'], ['p90', '120ms'], ['p99', '2000ms']] },
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'), N('s1', 'server', 1, -1, 'web-1'), N('s2', 'server', 1, 2, 'web-2', { state: 'hot' })],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'slow' }, { a: 's2', b: 'c1', kind: 'fail' }] },
    { tag: 'solution', title: '两头都要治理',
      body: '吞吐量靠容量规划：压测摸清上限、扩容留出余量；延迟靠削峰与优化：限流挡住洪峰、缓存砍掉慢路径、分位数监控告警兜住长尾。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'), N('s1', 'server', 1, -1, 'web-1'), N('s2', 'server', 1, 2, 'web-2'), N('ca1', 'cache', 4, -1, '缓存')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }] },
    { tag: 'recap', title: '本课小结',
      body: '延迟关注单个请求的体验，吞吐量关注系统的整体能力；它们相互影响，但必须分开度量、分开优化。',
      table: { head: ['', '延迟', '吞吐量'], rows: [['衡量什么', '单个请求的耗时', '每秒处理的请求量'], ['受影响于', '排队、慢查询、网络', '容量、并发能力'], ['优化手段', '缓存、削峰、优化慢路径', '扩容、并发、批处理']] },
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'), N('s1', 'server', 1, 0, 'web-1')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },
  ],
};

// ============ L3 负载均衡 ============
const balancer = {
  id: 'load-balancing', module: 'm2', title: '负载均衡', en: 'Load Balancing',
  minutes: 8, level: '入门', ready: true,
  keywords: ['LB', '轮询', '健康检查', '单点', '四层', '七层', '扩容'],
  steps: [
    { tag: 'setup', title: '从一台服务器开始',
      body: '初期一台服务器足够：客户端直连 web-1，简单直接。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }] },
    { tag: 'problem', title: '流量涨了，单机打满',
      body: '用户量上涨，web-1 CPU 长期 100%，请求开始超时、报错。垂直扩容（换更大的机器）很快会撞上价格和物理上限。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 'c1', b: 's1', kind: 'fail' }] },
    { tag: 'technique', title: '加一层负载均衡',
      body: '在服务器前面放一个 LB，后面挂多台对等的服务器。客户端只认识 LB 的地址，扩容对用户完全透明。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }] },
    { tag: 'solution', title: '轮询分发',
      body: '最简单的策略是轮询：请求 1 → web-1，请求 2 → web-2，请求 3 → web-3……三台机器平摊压力，每台都轻松了。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }, { a: 's1', b: 'lb', kind: 'res' }, { a: 's2', b: 'lb', kind: 'res' }, { a: 's3', b: 'lb', kind: 'res' }] },
    { tag: 'insight', title: '机器也会生病：健康检查',
      body: 'LB 不该把请求发给挂掉的机器。它周期性地对每台后端做健康检查（如探活 /health），失败的节点会被自动摘除。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2', { state: 'down' }), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'fail' }, { a: 'lb', b: 's3', kind: 'req' }] },
    { tag: 'insight', title: '不均匀的负载需要加权',
      body: '机器配置不同、在途请求不同，纯轮询可能让弱机过载。按权重或「最少连接数」分发能让压力更贴近各机的真实承载力。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -2, 'web-1 ×3', { state: 'hot' }), N('s2', 'server', 2, 0, 'web-2 ×1'), N('s3', 'server', 2, 2, 'web-3 ×1')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }] },
    { tag: 'problem', title: 'LB 自己成了单点',
      body: '所有流量都过 LB——它一挂，全站下线。任何被刻意引入的「中间层」都会成为新的风险点。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB', { state: 'down' }), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'fail' }] },
    { tag: 'solution', title: '主备 LB + 故障转移',
      body: '部署主备两台 LB（配合 VIP / DNS 切换）。主 LB 挂掉后，备机在秒级接管流量——冗余是可靠性的第一课。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, -1, 'LB 主'), N('lbb', 'lb', -1, 2, 'LB 备'), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }, { a: 'lbb', b: 'lb', kind: 'sync' }] },
    { tag: 'recap', title: '本课小结',
      body: '负载均衡 = 水平扩容的入口。选型时同时考虑分发策略、健康检查和自己的高可用。',
      table: { head: ['策略', '适用'], rows: [['轮询', '对等机器、短请求'], ['加权轮询', '配置不均的机器'], ['最少连接', '请求耗时不均'], ['一致性哈希', '需要会话/缓存亲和']] },
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }] },
  ],
};

// ============ L3 缓存 ============
const cacheLesson = {
  id: 'caching', module: 'm2', title: '缓存', en: 'Caching',
  minutes: 9, level: '入门', ready: true,
  keywords: ['缓存', 'Cache', '命中', 'TTL', 'LRU', '雪崩', '穿透', '一致性'],
  steps: [
    { tag: 'setup', title: '最朴素的读路径',
      body: '每个读请求都打到数据库：数据永远最新，但数据库要扛下全部读流量。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }] },
    { tag: 'problem', title: '热点数据把库拖慢',
      body: '少数热门内容被反复读取，数据库 CPU 飙升、查询变慢——绝大多数这些读其实是重复的。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('db1', 'db', 4, 1, '数据库', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'slow' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'technique', title: '引入缓存层',
      body: '在应用和数据库之间放一个内存缓存（如 Redis）。读请求先问缓存，快得多。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }] },
    { tag: 'solution', title: '缓存命中：~1ms 返回',
      body: '热点数据常驻内存，大部分请求直接命中。数据库只处理真正冷门的查询，压力骤降。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'insight', title: '未命中：回源并回填',
      body: '缓存没有的数据要「回源」查库，并把结果写回缓存供下次使用。命中率取决于 TTL 和淘汰策略（常用 LRU）。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }, { a: 'db1', b: 'ca1', kind: 'res' }, { a: 'ca1', b: 's1', kind: 'res' }] },
    { tag: 'tradeoff', title: '缓存与数据库会不一致',
      body: '数据库刚更新，缓存里还是旧值——用户看到旧数据。常见做法：更新库后删除缓存，并给缓存设 TTL 兜底。这是用「短暂不一致」换「巨大性能」。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存', { state: 'hot' }), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 's1', b: 'db1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'sync' }] },
    { tag: 'problem', title: '缓存雪崩',
      body: '缓存节点整体宕机（或大量 key 同一秒过期），全部流量瞬间砸向数据库——库被打挂，雪崩开始。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存', { state: 'down' }), N('db1', 'db', 4, 1, '数据库', { state: 'hot' })],
      links: [{ a: 's1', b: 'ca1', kind: 'fail' }, { a: 's1', b: 'db1', kind: 'fail' }, { a: 's1', b: 'db1', kind: 'fail' }] },
    { tag: 'solution', title: '给雪崩上三道保险',
      body: '① 过期时间加随机抖动，避免同时失效；② 缓存挂了要限流/熔断保护数据库；③ 热点 key 用逻辑过期 + 后台刷新。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }, { a: 's1', b: 'db1', kind: 'sync' }] },
    { tag: 'recap', title: '本课小结',
      body: '缓存是性能的第一杠杆，但要同时设计好未命中、失效与宕机三种时刻。',
      table: { head: ['问题', '对策'], rows: [['不一致', '更新库后删缓存 + TTL'], ['雪崩', '过期抖动 / 限流熔断'], ['穿透', '空值缓存 / 布隆过滤器'], ['热点', '本地缓存 + 多副本']] },
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '应用'), N('ca1', 'cache', 4, -1, '缓存'), N('db1', 'db', 4, 1, '数据库')],
      links: [{ a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }] },
  ],
};

// ============ L4 一致性哈希 ============
function ringStep(tag, title, body, servers, keys, opts) {
  opts = opts || {};
  const nodes = [N('ring', 'ring', 0, 0, '')];
  const links = [];
  servers.forEach(s => {
    const p = rp(0, 0, 4, s.deg);
    nodes.push(N(s.id, 'server', p.x, p.y, s.label, s.state ? { state: s.state } : {}));
    (s.angles || []).forEach(a => {
      const kp = rp(0, 0, 4, a);
      nodes.push(N('k' + s.id + '-' + a, 'key', kp.x, kp.y, '', { owner: s.id }));
      links.push({ a: 'k' + s.id + '-' + a, b: s.id, kind: 'own' });
    });
  });
  // 独立指定键（用于迁移演示）：清除自动生成的键，按 opts.keys 重建
  if (opts.keys) {
    const keyIds = new Set(opts.keys.map(k => k.id));
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i].type === 'key' && !keyIds.has(nodes[i].id)) nodes.splice(i, 1);
    }
    for (let i = links.length - 1; i >= 0; i--) {
      if (!nodes.find(n => n.id === links[i].a)) links.splice(i, 1);
    }
    opts.keys.forEach(k => {
      const p = rp(0, 0, 4, k.deg);
      nodes.push(N(k.id, 'key', p.x, p.y, '', { owner: k.owner, state: k.state }));
      links.push({ a: k.id, b: k.owner, kind: k.state === 'move' ? 'fail' : 'own' });
    });
  }
  if (opts.extra) nodes.push.apply(nodes, opts.extra);
  return { tag, title, body, nodes, links, table: opts.table };
}

const s1deg = 20, s2deg = 140, s3deg = 260;
const hashing = {
  id: 'consistent-hashing', module: 'm3', title: '一致性哈希', en: 'Consistent Hashing',
  minutes: 10, level: '中级', ready: true,
  keywords: ['哈希环', '取模', '迁移', '虚拟节点', '分片', '缓存', '扩容'],
  steps: [
    ringStep('setup', '普通哈希：hash(key) % N',
      '3 台缓存服务器，用「键的哈希值对服务器数量取模」决定数据放哪台。简单、均匀——只要服务器数量永远不变。',
      [{ id: 's1', deg: s1deg, label: 'S1', angles: [60, 200, 320] },
       { id: 's2', deg: s2deg, label: 'S2', angles: [100, 240] },
       { id: 's3', deg: s3deg, label: 'S3', angles: [160, 280, 30] }]),
    ringStep('problem', '扩容：取模几乎全部失效',
      '加第 4 台服务器，公式变成 % 4。几乎所有键的归属都变了——缓存里 3/4 的数据瞬间「找不到」，等于全量回源数据库。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' },
       { id: 's3', deg: s3deg, label: 'S3' }, { id: 's4', deg: 320, label: 'S4', state: 'hot' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's1' }, { id: 'k2', deg: 200, owner: 's1', state: 'move' },
               { id: 'k3', deg: 320, owner: 's4', state: 'move' }, { id: 'k4', deg: 100, owner: 's2', state: 'move' },
               { id: 'k5', deg: 240, owner: 's4', state: 'move' }, { id: 'k6', deg: 160, owner: 's3', state: 'move' },
               { id: 'k7', deg: 280, owner: 's4', state: 'move' }, { id: 'k8', deg: 30, owner: 's4', state: 'move' }] }),
    ringStep('technique', '换个思路：把环立起来',
      '一致性哈希把哈希空间想成一个 0 ~ 2³² 的圆环：服务器（按其标识的哈希值）和键（按键的哈希值）都放在环上。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' }, { id: 's3', deg: s3deg, label: 'S3' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's1' }, { id: 'k2', deg: 200, owner: 's3' },
               { id: 'k3', deg: 320, owner: 's1' }, { id: 'k4', deg: 100, owner: 's2' },
               { id: 'k5', deg: 240, owner: 's3' }, { id: 'k6', deg: 160, owner: 's3' },
               { id: 'k7', deg: 280, owner: 's1' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('solution', '顺时针找下一台服务器',
      '每个键沿顺时针方向走，遇到的第一个服务器就是它的归属。这样键与服务器数量彻底解耦。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' }, { id: 's3', deg: s3deg, label: 'S3' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k2', deg: 200, owner: 's1' },
               { id: 'k3', deg: 320, owner: 's1' }, { id: 'k4', deg: 100, owner: 's3' },
               { id: 'k5', deg: 240, owner: 's1' }, { id: 'k6', deg: 160, owner: 's1' },
               { id: 'k7', deg: 280, owner: 's1' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('solution', '扩容只动一小段弧',
      '新增 S4，只接管它逆时针方向到上一台服务器之间那段弧上的键——其余键原地不动。迁移量从「几乎全部」降到约 1/N。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' },
       { id: 's3', deg: s3deg, label: 'S3' }, { id: 's4', deg: 320, label: 'S4', state: 'hot' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k2', deg: 200, owner: 's1' },
               { id: 'k3', deg: 320, owner: 's4', state: 'move' }, { id: 'k4', deg: 100, owner: 's3' },
               { id: 'k5', deg: 240, owner: 's1' }, { id: 'k6', deg: 160, owner: 's1' },
               { id: 'k7', deg: 280, owner: 's4', state: 'move' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('solution', '缩容同理',
      '摘掉 S3：它负责的键顺时针交给下一台 S1，其余键完全不受影响。节点增减都只影响相邻一段弧。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' }, { id: 's4', deg: 320, label: 'S4' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k2', deg: 200, owner: 's1' },
               { id: 'k3', deg: 320, owner: 's4' }, { id: 'k4', deg: 100, owner: 's1', state: 'move' },
               { id: 'k5', deg: 240, owner: 's1' }, { id: 'k6', deg: 160, owner: 's1', state: 'move' },
               { id: 'k7', deg: 280, owner: 's4' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('insight', '从 O(全部) 到 O(K/N)',
      '这是分布式缓存、分片存储（如 DynamoDB、Cassandra）的地基：扩缩容时只迁移一小部分数据，集群规模越大越平稳。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: s2deg, label: 'S2' }, { id: 's4', deg: 320, label: 'S4' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k3', deg: 320, owner: 's4' }, { id: 'k5', deg: 240, owner: 's1' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('problem', '新问题：环上的倾斜',
      '服务器少或位置随机时，弧段长短不均——某台服务器分到的键远多于其他台，负载失衡。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: 170, label: 'S2', state: 'hot' }, { id: 's4', deg: 320, label: 'S4' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k2', deg: 200, owner: 's2' },
               { id: 'k3', deg: 320, owner: 's1' }, { id: 'k4', deg: 100, owner: 's2' },
               { id: 'k5', deg: 240, owner: 's2' }, { id: 'k6', deg: 160, owner: 's2' },
               { id: 'k7', deg: 280, owner: 's2' }, { id: 'k8', deg: 30, owner: 's1' }] }),
    ringStep('technique', '虚拟节点摊平负载',
      '让每台物理服务器在环上映射出几十上百个「虚拟节点」。弧段被打碎、充分混合，键的分布趋于均匀；节点宕机时，负载也被更多节点分摊。',
      [{ id: 's1', deg: s1deg, label: 'S1' }, { id: 's2', deg: 170, label: 'S2' }, { id: 's4', deg: 320, label: 'S4' }],
      null,
      { keys: [{ id: 'k1', deg: 60, owner: 's2' }, { id: 'k2', deg: 200, owner: 's2' },
               { id: 'k3', deg: 320, owner: 's4' }, { id: 'k4', deg: 100, owner: 's2' },
               { id: 'k5', deg: 240, owner: 's1' }, { id: 'k6', deg: 160, owner: 's1' },
               { id: 'k7', deg: 280, owner: 's4' }, { id: 'k8', deg: 30, owner: 's1' }],
        extra: [N('v1', 'vn', rp(0, 0, 4, 80).x, rp(0, 0, 4, 80).y, ''), N('v2', 'vn', rp(0, 0, 4, 130).x, rp(0, 0, 4, 130).y, ''),
                N('v3', 'vn', rp(0, 0, 4, 210).x, rp(0, 0, 4, 210).y, ''), N('v4', 'vn', rp(0, 0, 4, 300).x, rp(0, 0, 4, 300).y, ''),
                N('v5', 'vn', rp(0, 0, 4, 350).x, rp(0, 0, 4, 350).y, ''), N('v6', 'vn', rp(0, 0, 4, 10).x, rp(0, 0, 4, 10).y, '')] }),
    { tag: 'recap', title: '本课小结',
      body: '一致性哈希 = 环 + 顺时针归属 + 虚拟节点，把「数据搬家的代价」与集群规模解耦。',
      table: { head: ['', '取模哈希', '一致性哈希'], rows: [['扩容迁移量', '≈ 全部键', '≈ K/N 个键'], ['分布均匀性', '均匀（数量不变时）', '依赖虚拟节点'], ['典型应用', '固定分片', '分布式缓存 / 存储']] },
      nodes: [N('ring', 'ring', 0, 0, ''), N('s1', 'server', rp(0, 0, 4, s1deg).x, rp(0, 0, 4, s1deg).y, 'S1'),
              N('s2', 'server', rp(0, 0, 4, 170).x, rp(0, 0, 4, 170).y, 'S2'), N('s4', 'server', rp(0, 0, 4, 320).x, rp(0, 0, 4, 320).y, 'S4')],
      links: [] },
  ],
};

// ============ L5 消息队列 ============
const queueLesson = {
  id: 'message-queue', module: 'm4', title: '消息队列', en: 'Message Queue',
  minutes: 9, level: '入门', ready: true,
  keywords: ['MQ', '异步', '削峰', '生产者', '消费者', '死信', 'ACK', '解耦'],
  steps: [
    { tag: 'setup', title: '同步调用链',
      body: '下单 → 扣库存 → 发通知 → 记日志全部串行完成，一个请求要等所有下游做完才返回。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 0, 0, '订单服务'), N('db1', 'db', 4, 1, '下游服务')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }, { a: 'db1', b: 's1', kind: 'res' }] },
    { tag: 'problem', title: '大促洪峰：下游被打挂',
      body: '秒杀开始，请求量 ×50。下游服务扛不住，拖慢整个链条——下单也跟着失败。全局被最慢的一环绑架。',
      nodes: [N('c1', 'client', -4, 2, '客户端', { state: 'hot' }), N('s1', 'server', 0, 0, '订单服务', { state: 'hot' }), N('db1', 'db', 4, 1, '下游服务', { state: 'down' })],
      links: [{ a: 'c1', b: 's1', kind: 'fail' }, { a: 's1', b: 'db1', kind: 'fail' }] },
    { tag: 'technique', title: '在中间放一个队列',
      body: '订单服务把「要做的后续工作」写成消息投进队列就立刻返回；消费者按自己的节奏从队列取消息处理。生产与消费在时间上解耦。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', -2, 1, '生产者'), N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者')],
      links: [{ a: 's1', b: 'q1', kind: 'req' }, { a: 'q1', b: 'w1', kind: 'req' }] },
    { tag: 'solution', title: '削峰填谷',
      body: '洪峰时消息先在队列里排队，消费者以恒定速率慢慢消化。上游不会被下游拖死，下游也不会被上游冲垮。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', -2, 1, '生产者'), N('q1', 'queue', 1, -1, '队列', { state: 'hot' }), N('w1', 'server', 4, 0, '消费者')],
      links: [{ a: 's1', b: 'q1', kind: 'req' }, { a: 'q1', b: 'w1', kind: 'req' }, { a: 'w1', b: 'q1', kind: 'res' }] },
    { tag: 'insight', title: '异步的代价：不再实时',
      body: '用户下单瞬间返回「成功」，但通知可能几秒后才发出。适合异步的场景：通知、日志、积分；不适合：扣款、查余额这类必须立刻知道结果的操作。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', -2, 1, '生产者'), N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者')],
      links: [{ a: 's1', b: 'q1', kind: 'req' }, { a: 'q1', b: 'w1', kind: 'slow' }] },
    { tag: 'problem', title: '毒丸消息',
      body: '某条消息格式非法或触发 bug，消费者每次处理都失败——如果无脑重试，它会卡死整个队列。',
      nodes: [N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者', { state: 'hot' })],
      links: [{ a: 'q1', b: 'w1', kind: 'fail' }, { a: 'q1', b: 'w1', kind: 'fail' }] },
    { tag: 'solution', title: '重试上限 + 死信队列',
      body: '重试超过上限（如 3 次）的消息转入死信队列（DLQ），由人工或专门任务兜底处理，主流程永不阻塞。',
      nodes: [N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者'), N('dlq', 'queue', 1, 2, '死信 DLQ')],
      links: [{ a: 'q1', b: 'w1', kind: 'req' }, { a: 'w1', b: 'dlq', kind: 'fail' }] },
    { tag: 'insight', title: '消息不能丢：ACK 与持久化',
      body: '消费者处理成功后必须显式确认（ACK），Broker 收到 ACK 才删除消息；消息本身落盘持久化。三者配合才能做到「至少一次」投递。',
      nodes: [N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者'), N('dlq', 'queue', 1, 2, '死信 DLQ')],
      links: [{ a: 'q1', b: 'w1', kind: 'req' }, { a: 'w1', b: 'q1', kind: 'res' }, { a: 'q1', b: 'dlq', kind: 'sync' }] },
    { tag: 'recap', title: '本课小结',
      body: '消息队列 = 削峰 + 解耦 + 异步化，代价是延迟与额外的一致性复杂度。',
      table: { head: ['机制', '解决'], rows: [['队列缓冲', '洪峰打不挂下游'], ['ACK + 持久化', '消息不丢'], ['重试 + DLQ', '坏消息不阻塞'], ['幂等消费', '消息不重复生效']] },
      nodes: [N('q1', 'queue', 1, -1, '队列'), N('w1', 'server', 4, 0, '消费者'), N('dlq', 'queue', 1, 2, '死信 DLQ')],
      links: [{ a: 'q1', b: 'w1', kind: 'req' }] },
  ],
};

// ============ L6 限流 ============
const rateLimit = {
  id: 'rate-limiting', module: 'm5', title: '限流', en: 'Rate Limiting',
  minutes: 8, level: '入门', ready: true,
  keywords: ['限流', '令牌桶', '滑动窗口', '429', '熔断', '惊群', '阈值'],
  steps: [
    { tag: 'setup', title: '一切正常的时候',
      body: '网关把请求转给服务，服务有条不紊地处理。此时没人关心限流——直到流量异常的那一天。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 's1', kind: 'req' }] },
    { tag: 'problem', title: '恶意流量 / 重试风暴',
      body: '脚本刷接口、或上游故障引发的疯狂重试，QPS 瞬间 ×20。服务过热、响应变慢，慢又触发更多重试——雪球越滚越大。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('s1', 'server', 2, 0, '服务', { state: 'hot' })],
      links: [{ a: 'gw', b: 's1', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }, { a: 'gw', b: 's1', kind: 'fail' }] },
    { tag: 'technique', title: '固定窗口计数器',
      body: '最简单的限流：每个时间窗口（如每秒）维护一个计数器，超过阈值（如 100 次/秒）的请求直接拒绝。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '计数器'), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 'ct', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }] },
    { tag: 'solution', title: '超限的请求被拒绝',
      body: '超限请求立刻返回 429 Too Many Requests。被拒绝比被打死好：快速失败保护了服务，也让客户端尽早退避。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '计数器', { state: 'hot' }), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 'ct', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }, { a: 'gw', b: 's1', kind: 'fail' }] },
    { tag: 'insight', title: '固定窗口的边界突刺',
      body: '两个窗口的交界处最多可能放过 2 倍阈值：前一窗口末尾 100 个 + 新窗口开头 100 个，服务实际在瞬间承受了 200 QPS。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '计数器'), N('s1', 'server', 2, 0, '服务', { state: 'hot' })],
      links: [{ a: 'gw', b: 'ct', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }] },
    { tag: 'technique', title: '滑动窗口 / 令牌桶',
      body: '滑动窗口按更细的粒度统计，消除边界突刺；令牌桶以固定速率生成令牌，请求消耗令牌——既限平均速率，又允许合理突发。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '令牌桶'), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 'ct', kind: 'req' }, { a: 'gw', b: 's1', kind: 'req' }, { a: 'ct', b: 'gw', kind: 'res' }] },
    { tag: 'tradeoff', title: '被限之后怎么办',
      body: '拒绝（返回 429）、排队（进缓冲区稍后处理）、降级（返回兜底数据）是三种应对。核心业务宁可拒绝，边缘功能可以先降级。',
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '令牌桶'), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 's1', kind: 'req' }, { a: 'gw', b: 's1', kind: 'fail' }, { a: 'gw', b: 'ct', kind: 'sync' }] },
    { tag: 'recap', title: '本课小结',
      body: '限流是系统的保险丝：阈值要压测得出，算法要兼顾平均与突发，超限要有配套动作。',
      table: { head: ['算法', '特点'], rows: [['固定窗口', '简单，有边界突刺'], ['滑动窗口', '精确，成本略高'], ['令牌桶', '允许突发，最常用'], ['漏桶', '绝对平滑，不允许突发']] },
      nodes: [N('gw', 'lb', -2, 0, '网关'), N('ct', 'cache', 0, 2, '令牌桶'), N('s1', 'server', 2, 0, '服务')],
      links: [{ a: 'gw', b: 's1', kind: 'req' }] },
  ],
};

// ============ L7 设计短链接服务 ============
const shortUrl = {
  id: 'short-url', module: 'm9', title: '设计短链接服务', en: 'Design a URL Shortener',
  minutes: 10, level: '中级', ready: true,
  keywords: ['短链', '302', '重定向', 'Base62', '发号器', '读写分离', '容量估算'],
  steps: [
    { tag: 'problem', title: '长 URL 的烦恼',
      body: '营销链接动辄上百字符：难看、难分享、还浪费短信字符。目标：把任意长 URL 变成简短稳定的短链，点击后跳回原地址。',
      nodes: [N('c1', 'client', -3, 1, '用户'), N('s1', 'server', 1, -1, 'app')],
      links: [] },
    { tag: 'setup', title: '最基本的架构',
      body: '客户端 → 负载均衡 → 应用服务 → 数据库（存短码 → 长 URL 的映射）。读多写少（典型 100:1），优化重点在读路径。',
      nodes: [N('c1', 'client', -4, 2, '用户'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -1, 'app'), N('db1', 'db', 5, 1, 'DB')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }] },
    { tag: 'technique', title: '短码怎么来：发号器 + Base62',
      body: '用自增 ID 发号器给每个长 URL 发一个全局唯一 ID，再用 Base62（a-z A-Z 0-9）编码成短码。10⁹ 个 ID 也只要 6 位字符。',
      nodes: [N('lb', 'lb', -3, 0, 'LB'), N('s1', 'server', 0, 1, 'app'), N('idg', 'idgen', 0, -2, '发号器'), N('db1', 'db', 4, 1, 'DB')],
      links: [{ a: 's1', b: 'idg', kind: 'req' }, { a: 'idg', b: 's1', kind: 'res' }, { a: 's1', b: 'db1', kind: 'req' }] },
    { tag: 'solution', title: '跳转流程：302 重定向',
      body: '用户点击短链 → 服务查库拿到长 URL → 返回 HTTP 302 + Location 头 → 浏览器再请求长地址。用户感知不到中间这一跳。',
      nodes: [N('c1', 'client', -4, 2, '用户'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -1, 'app'), N('db1', 'db', 5, 1, 'DB')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'req' }, { a: 's1', b: 'lb', kind: 'res' }, { a: 'lb', b: 'c1', kind: 'res' }] },
    { tag: 'insight', title: '301 还是 302？',
      body: '301 永久重定向：浏览器缓存后不再回源，省请求但丢统计；302 临时重定向：每次都经过服务，能统计点击量。商业短链几乎都用 302。',
      table: { head: ['', '301', '302'], rows: [['浏览器缓存', '是', '否'], ['点击统计', '丢失', '完整'], ['适用', '确定不变的地址', '需要分析的场景']] },
      nodes: [N('c1', 'client', -4, 2, '用户'), N('s1', 'server', 1, -1, 'app')],
      links: [{ a: 's1', b: 'c1', kind: 'res' }] },
    { tag: 'problem', title: '读放大：每次点击都查库',
      body: '热门短链每秒被点成千上万次，全打到数据库——读 QPS 是写入的百倍，数据库先崩溃。',
      nodes: [N('c1', 'client', -4, 2, '用户'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -1, 'app'), N('db1', 'db', 5, 1, 'DB', { state: 'hot' })],
      links: [{ a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'db1', kind: 'slow' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'solution', title: '缓存热门短链',
      body: '热门短码放 Redis（内存查询 <1ms），配合淘汰策略；再往上一层可以用 CDN / 多地域节点就近响应。数据库只接冷门查询。',
      nodes: [N('c1', 'client', -4, 2, '用户'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -1, 'app'), N('ca1', 'cache', 5, -1, '缓存'), N('db1', 'db', 5, 1, 'DB')],
      links: [{ a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }, { a: 's1', b: 'db1', kind: 'slow' }] },
    { tag: 'insight', title: '容量估算（Napkin Math）',
      body: '假设 1 亿新短链/年、读写比 100:1：写入 ≈ 3 QPS（峰值按 ×10 算 30），读取 ≈ 300~3000 QPS，存储 10 年 < 10TB。量级决定了「一台好机器 + 缓存」就能起步。',
      nodes: [N('lb', 'lb', -3, 0, 'LB'), N('s1', 'server', 0, 1, 'app'), N('ca1', 'cache', 0, -2, '缓存'), N('db1', 'db', 4, 1, 'DB')],
      links: [{ a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }] },
    { tag: 'recap', title: '本课小结',
      body: '短链服务 = 发号器 + 重定向 + 读路径优化，是学习 HLD 的最小完整案例。',
      table: { head: ['决策点', '选择'], rows: [['短码生成', '发号器 + Base62'], ['重定向', '302（保统计）'], ['读优化', '缓存 + CDN'], ['扩展', '分库分表 / 多地域']] },
      nodes: [N('c1', 'client', -4, 2, '用户'), N('lb', 'lb', -1, 0, 'LB'), N('s1', 'server', 2, -1, 'app'), N('ca1', 'cache', 5, -1, '缓存'), N('db1', 'db', 5, 1, 'DB')],
      links: [{ a: 'lb', b: 's1', kind: 'req' }, { a: 's1', b: 'ca1', kind: 'req' }, { a: 'ca1', b: 's1', kind: 'res' }] },
  ],
};

// ============ L3  Napkin Math 估算（designed-to-scale #/napkin-math/1） ============
// 把「日志条数轴」交给 engine.js 的 scales 渲染：ticks 按对数刻度等距排列，
// bars 的 value 自动落在正确的数量级位置；nodes 仍用等轴测节点做场景说明。
const timeTicks = [
  { v: 1e-10, label: '0.1ns' }, { v: 1e-9, label: '1ns' }, { v: 1e-6, label: '1μs' },
  { v: 1e-3, label: '1ms' }, { v: 1, label: '1s' }, { v: 60, label: '1min' },
  { v: 86400, label: '1day' },
];
const dataTicks = [
  { v: 1e3, label: '1KB' }, { v: 1e6, label: '1MB' }, { v: 1e9, label: '1GB' },
  { v: 1e12, label: '1TB' }, { v: 1e15, label: '1PB' },
];
const scale = (kind, bars, extra) => Object.assign({ x: 2, y: 0, w: 10, kind,
  ticks: kind === 'time' ? timeTicks : dataTicks, bars }, extra || {});

const napkinMath = {
  id: 'napkin-math', module: 'm1', title: '估算（Napkin Math）',
  en: 'Napkin Math', minutes: 10, level: '入门', ready: true,
  keywords: ['估算', '数量级', 'napkin', '2的幂', '延迟数字', '带宽', '容量', '推算', 'QPS', '存储'],
  steps: [
    { tag: 'setup', title: '为什么系统设计要先算账',
      body: '在画任何架构图之前，先问一句「量级多大？」同样是「用户 feed」，100 人用和 1 亿人用是两个完全不同的系统。Napkin Math 不追求精确，只用 10 的幂和 2 的幂做心算，快速判断方案是否可行。',
      nodes: [N('q', 'key', -4, 0, ''), N('brain', 'server', 0, 0, '心里那张 napkin'), N('arch', 'server', 4, 0, '架构图')],
      links: [{ a: 'q', b: 'brain', kind: 'req' }, { a: 'brain', b: 'arch', kind: 'req' }] },

    { tag: 'technique', title: '五个 2 的幂，走遍天下',
      body: '记住五个数，其余都能推：2¹⁰≈10³（K）、2²⁰≈10⁶（M）、2³⁰≈10⁹（B）、2³²≈4×10⁹、2⁴⁰≈10¹²（T）。每多 10 bit，大约就是 1000 倍——因为 1024≈1000。',
      table: { head: ['2 的幂', '精确值', '记作', '一句话'], rows: [
        ['2¹⁰', '1,024', '1K', '一千'],
        ['2²⁰', '1,048,576', '1M', '一百万'],
        ['2³⁰', '1,073,741,824', '1B', '十亿'],
        ['2³²', '4,294,967,296', '4B', '32 位整数上限'],
        ['2⁴⁰', '1,099,511,627,776', '1T', '一万亿'],
      ] },
      nodes: [], links: [] },

    { tag: 'insight', title: '运算规则：加减法代替乘除法',
      body: '同底数幂相乘 = 指数相加，相除 = 指数相减。于是 1 亿 ≈ 10⁸ ≈ 2²⁷；一天 86400 秒 ≈ 10⁵ ≈ 2¹⁷。把大数都写成「2 的几次方」，乘除瞬间变成心算加减。',
      table: { head: ['常用量', '十进制', '≈ 2 的幂'], rows: [
        ['一千（K）', '10³', '2¹⁰'], ['一百万（M）', '10⁶', '2²⁰'],
        ['一亿', '10⁸', '2²⁷'], ['十亿（B）', '10⁹', '2³⁰'],
        ['一天秒数', '8.64×10⁴', '2¹⁷'], ['一年秒数', '3.15×10⁷', '2²⁵'],
      ] },
      nodes: [], links: [] },

    { tag: 'technique', title: '第一组坐标：每个程序员该知道的数字',
      body: '把常见操作的耗时放在同一条对数轴上，跨度有多大一眼可见：L1 缓存 0.5ns，主存 100ns，SSD 随机读 ~10μs，同机房往返 ~0.5ms，跨大洋往返 ~150ms。从 L1 到磁盘差了一百万倍。',
      nodes: [], links: [], scales: [scale('time', [
        { label: 'L1 缓存', value: 0.5e-9, detail: '0.5ns' },
        { label: '主存', value: 100e-9, detail: '100ns', band: 1 },
        { label: 'SSD 随机读', value: 1e-5, detail: '~10μs', band: 2 },
        { label: '同机房 RTT', value: 5e-4, detail: '~0.5ms', band: 3 },
        { label: '跨洋 RTT', value: 0.15, detail: '~150ms', band: 4 },
      ])] },

    { tag: 'insight', title: '把时间放大成人类尺度',
      body: 'Jeff Dean 的经典换算：若一次 L1 缓存访问 = 1 秒，那主存访问 ≈ 3 分钟，SSD 随机读 ≈ 5.5 小时，同机房往返 ≈ 12 天，跨洋往返 ≈ 10 年。CPU 等待 I/O 的「漫长」由此直观起来。',
      table: { head: ['操作', '真实耗时', 'L1=1 秒时'], rows: [
        ['L1 缓存访问', '0.5ns', '1 秒'],
        ['主存访问', '100ns', '~3 分钟'],
        ['SSD 随机读', '~10μs', '~5.5 小时'],
        ['同机房往返', '0.5ms', '~12 天'],
        ['跨洋往返', '150ms', '~10 年'],
      ] },
      nodes: [], links: [], scales: [scale('time', [
        { label: 'L1', value: 0.5e-9, detail: '1 秒', band: 0 },
        { label: '主存', value: 100e-9, detail: '3 分钟', band: 1 },
        { label: 'SSD', value: 1e-5, detail: '5 小时', band: 2 },
        { label: '机房', value: 5e-4, detail: '12 天', band: 3 },
        { label: '跨洋', value: 0.15, detail: '10 年', band: 4 },
      ], { y: -1 })] },

    { tag: 'technique', title: '第二组坐标：带宽与存储',
      body: '除了时间，还要记住空间与速率的量级：一条 JSON 记录 ~1KB；1 张图片 ~1MB；1 小时 720p 视频 ~1GB。带宽上：1Gbps 网卡 ≈ 125MB/s，跨地域公网往往只有几十 Mbps。',
      table: { head: ['对象 / 链路', '量级', '推算'], rows: [
        ['一条 JSON 记录', '~1KB', '10¹² 条 = 1TB'],
        ['一张图片', '~1MB', '10⁶ 张 = 1TB'],
        ['1 小时视频', '~1GB', '10³ 小时 = 1TB'],
        ['1Gbps 网卡', '~125MB/s', '1KB×12.5 万/秒'],
        ['机械盘顺序读', '~100MB/s', '1TB 扫一遍 ≈ 3 小时'],
      ] },
      nodes: [], links: [], scales: [scale('data', [
        { label: 'JSON', value: 1e3, detail: '1KB', band: 0 },
        { label: '图片', value: 1e6, detail: '1MB', band: 1 },
        { label: '视频/小时', value: 1e9, detail: '1GB', band: 2 },
        { label: '磁盘', value: 1e12, detail: '1TB', band: 3 },
      ], { y: 1 })] },

    { tag: 'insight', title: '五步推演法',
      body: '① 写下已知量与假设；② 全部换算成 10 的幂 / 2 的幂；③ 先算总量，再算单位时间；④ 算出 QPS、存储、带宽三个数；⑤ 检查数量级是否撑得住。任何一步被反问「为什么是这个数」，就说明假设该换了。',
      nodes: [N('a1', 'key', -4, 2, ''), N('a2', 'server', -1, 1, '假设'), N('a3', 'server', 1, -1, '换算'), N('a4', 'server', 3, 1, 'QPS/存储/带宽'), N('a5', 'server', 5, -1, '验算')],
      links: [{ a: 'a1', b: 'a2', kind: 'req' }, { a: 'a2', b: 'a3', kind: 'req' },
              { a: 'a3', b: 'a4', kind: 'req' }, { a: 'a4', b: 'a5', kind: 'req' }] },

    { tag: 'solution', title: '例题一：短链服务的容量',
      body: '假设每天新增 1 亿条短链，读写比 100:1。写 QPS ≈ 10⁸/10⁵ ≈ 1000，峰值 ×10 ≈ 1 万；读 QPS ≈ 10 万，峰值 ≈ 100 万。10 年数据 = 10⁸×3650 ≈ 3.65×10¹¹ 条，每条约 100B + 索引 ≈ 300B → ~100TB。结论：写可以被单机扛住，读必须缓存，存储需要分片。',
      table: { head: ['指标', '推算', '结论'], rows: [
        ['写 QPS', '10⁸ / 86400 ≈ 10³', '峰值 ~10⁴，单库可行'],
        ['读 QPS', '写 ×100 ≈ 10⁵', '峰值 ~10⁶，必须缓存'],
        ['10 年存储', '3.65×10¹¹ × 300B', '~100TB，需分片'],
        ['缓存热点', '20% 请求占 80% 读', '10⁶×20%×300B ≈ 60GB'],
      ] },
      nodes: [N('u', 'client', -4, 2, '100 万读/秒'), N('lb', 'lb', -1, 0, 'LB'), N('ca', 'cache', 2, -1, '缓存 60GB'), N('db', 'db', 4, 1, 'DB 100TB')],
      links: [{ a: 'u', b: 'lb', kind: 'req' }, { a: 'lb', b: 'ca', kind: 'req' }, { a: 'ca', b: 'db', kind: 'slow' }] },

    { tag: 'solution', title: '例题二：跨洋同步的延迟预算',
      body: '上海到美西 RTT ≈ 150ms。若一次写操作要串行跨洋 3 次往返 = 450ms，再加单机处理，用户等待近半秒。换成「本地写 + 异步跨区复制」，用户只等本地 1ms；代价是另一区短暂读到旧值——这就是 Napkin Math 揭示的取舍。',
      table: { head: ['方案', '用户等待', '代价'], rows: [
        ['3 次跨洋往返', '~450ms', '强一致、体验差'],
        ['本地写 + 异步复制', '~1ms', '秒级最终一致'],
        ['折中：就近机房', '~50ms', '多地域部署成本'],
      ] },
      nodes: [N('cn', 'client', -4, 2, '上海用户'), N('local', 'db', 0, -1, '本地写 1ms'), N('us', 'db', 4, 1, '美西副本')],
      links: [{ a: 'cn', b: 'local', kind: 'req' }, { a: 'local', b: 'cn', kind: 'res' }, { a: 'local', b: 'us', kind: 'sync' }] },

    { tag: 'tradeoff', title: '估算会错，所以要标注与复核',
      body: 'Napkin Math 的目标不是精确，而是「数量级正确」。把假设写出来（如「假设活跃率 10%」），误差 10 倍以内可接受；一旦估算显示离上限只差几倍，就必须实测校准。经验法则：答案离临界点不到 10 倍时，精确数字才值得追求。',
      nodes: [N('est', 'key', -3, 0, ''), N('real', 'server', 1, 0, '压测 / 监控'), N('fix', 'server', 5, 0, '修正假设')],
      links: [{ a: 'est', b: 'real', kind: 'req' }, { a: 'real', b: 'fix', kind: 'req' }, { a: 'fix', b: 'est', kind: 'res' }] },

    { tag: 'recap', title: '本课小结',
      body: '记住 2 的幂，把问题写成指数；用延迟/带宽两张坐标图定位量级；最后把估算翻译成 QPS、存储、带宽三个具体数字。先算账，再画图。',
      table: { head: ['工具', '用途'], rows: [
        ['2¹⁰≈10³ 系列', '心算进制换算'],
        ['延迟数字表', '判断本地/远程 I/O 代价'],
        ['带宽与存储量级', '算容量与瓶颈'],
        ['五步推演法', '把假设变成 QPS/存储/带宽'],
      ] },
      nodes: [N('n1', 'key', -4, 1, ''), N('n2', 'cache', 0, -1, '延迟 / 带宽'), N('n3', 'server', 4, 1, 'QPS · 存储 · 带宽')],
      links: [{ a: 'n1', b: 'n2', kind: 'req' }, { a: 'n2', b: 'n3', kind: 'req' }] },
  ],
};

// ============ M2-L1 垂直还是水平（Vertical vs. Horizontal） ============
const verticalHorizontal = {
  id: 'vertical-horizontal', module: 'm2', title: '垂直还是水平',
  en: 'Vertical vs. Horizontal', minutes: 7, level: '入门', ready: true,
  keywords: ['垂直扩容', '水平扩容', 'scale up', 'scale out', '单机', '加机器', '天花板', '无状态', '冗余', '成本'],
  steps: [
    { tag: 'setup', title: '一切从一台服务器开始',
      body: '产品刚上线，一台 web-1 就够用：客户端发请求，服务器处理并返回。此时讨论扩容为时过早——但记住这条最朴素的链路，后面的每一种方案都是在它上面做加法。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },

    { tag: 'problem', title: '流量上涨，单机开始冒烟',
      body: '用户数暴涨，请求同时涌向 web-1：CPU 长期 100%，队列越排越长，响应变慢、超时增多。单机能力有上限，而需求没有——必须想办法扩。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('c2', 'client', -4, -1, '客户端'), N('c3', 'client', -3, 0, '客户端'),
              N('s1', 'server', 1, 0, 'web-1', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 'c2', b: 's1', kind: 'req' },
              { a: 'c3', b: 's1', kind: 'slow' }, { a: 's1', b: 'c1', kind: 'fail' }] },

    { tag: 'technique', title: '第一条路：垂直扩容（Scale Up）',
      body: '最直觉的做法是让这台机器更强：加内存、换更多核的 CPU、上更快的 SSD。应用代码几乎不用改，运维也只需要重启——这就是垂直扩容，也叫「向上扩展」。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1 ↑ 32核/128GB', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },

    { tag: 'solution', title: '换上大机器，立竿见影',
      body: '性能立刻提升一截：请求不再排队，延迟回落。对小团队、早期产品或难以拆分的单体数据库，垂直扩容往往是最快、最省事的第一步。',
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1 32核/128GB')],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'res' }] },

    { tag: 'problem', title: '天花板：收益递减、成本飙升',
      body: '机器越往上配，单价涨得越快，而性能增益越来越小——顶配机的钱能买十几台普通机。更关键的是：它依然只有一台，宕机就是全站下线。',
      table: { head: ['配置', '相对成本', '性能提升'], rows: [
        ['2× CPU / 2× 内存', '约 2 倍', '接近 2×'],
        ['4× 配置', '约 5 倍', '约 3×'],
        ['8× 配置', '约 15 倍', '约 5×'],
        ['16× 顶配', '约 50 倍', '约 7×'],
      ] },
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('s1', 'server', 1, 0, 'web-1 顶配', { state: 'hot' })],
      links: [{ a: 'c1', b: 's1', kind: 'req' }, { a: 's1', b: 'c1', kind: 'fail' }] },

    { tag: 'technique', title: '第二条路：水平扩容（Scale Out）',
      body: '不换更强的机器，而是加更多普通机器。在前面放一层负载均衡（LB），把请求分给后面一群对等的 web 节点。系统容量 = 单机容量 × 机器数。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'),
              N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' },
              { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' }] },

    { tag: 'solution', title: '流量被平摊，容量随之增长',
      body: '每台机器只处理一部分请求，队列消失、延迟回落。要扛更多流量？再加一台就行——扩容对用户透明，而且理论上没有单机那样的硬天花板。',
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'),
              N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2'), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' },
              { a: 'lb', b: 's2', kind: 'req' }, { a: 'lb', b: 's3', kind: 'req' },
              { a: 's1', b: 'lb', kind: 'res' }, { a: 's2', b: 'lb', kind: 'res' }, { a: 's3', b: 'lb', kind: 'res' }] },

    { tag: 'insight', title: '前提：应用要「无状态」',
      body: '水平扩容不是免费的：如果登录状态、缓存、上传文件都放在某台机器的本地，请求落到别的机器就会出错。把状态外移到 Redis / 数据库 / 对象存储，让任意一台都能服务任意请求，水平扩容才成立。',
      nodes: [N('lb', 'lb', -3, 0, 'LB'),
              N('s1', 'server', 0, -2, 'web-1'), N('s2', 'server', 0, 2, 'web-2'),
              N('ca', 'cache', 4, 0, '共享状态 Redis')],
      links: [{ a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' },
              { a: 's1', b: 'ca', kind: 'sync' }, { a: 's2', b: 'ca', kind: 'sync' }] },

    { tag: 'tradeoff', title: '两条路的取舍',
      body: '垂直扩容赢在简单，水平扩容赢在上限与可靠性。多机还带来一个额外好处：一台挂了，LB 把流量转给其余机器——故障域从「全站」缩小到「单机」。代价是分布式复杂度。',
      table: { head: ['', '垂直扩容', '水平扩容'], rows: [
        ['改造成本', '几乎为零', '需无状态化 + LB'],
        ['容量上限', '受单机硬件限制', '理论无限'],
        ['大规模成本', '指数上升，不划算', '普通机器堆叠更省'],
        ['单点故障', '是，宕机全站停', '否，可故障转移'],
        ['适合', '早期 / 单体数据库', '无状态 Web 层'],
      ] },
      nodes: [N('c1', 'client', -5, 2, '客户端'), N('lb', 'lb', -2, 0, 'LB'),
              N('s1', 'server', 2, -2, 'web-1'), N('s2', 'server', 2, 0, 'web-2', { state: 'down' }), N('s3', 'server', 2, 2, 'web-3')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' },
              { a: 'lb', b: 's2', kind: 'fail' }, { a: 'lb', b: 's3', kind: 'req' }] },

    { tag: 'recap', title: '本课小结',
      body: '先垂直、后水平：早期用大机器快速解决问题；当成本曲线变陡或需要高可用时，把状态外移、加 LB、横向铺开。这是后续「负载均衡」「无状态服务」两课的地基。',
      table: { head: ['决策点', '选择'], rows: [
        ['早期、要快', '垂直扩容'],
        ['流量持续增长', '水平扩容'],
        ['扩容前提', '应用无状态'],
        ['高可用', '多副本 + 故障转移'],
      ] },
      nodes: [N('c1', 'client', -4, 2, '客户端'), N('lb', 'lb', -1, 0, 'LB'),
              N('s1', 'server', 2, -1, 'web-1'), N('s2', 'server', 2, 1, 'web-2')],
      links: [{ a: 'c1', b: 'lb', kind: 'req' }, { a: 'lb', b: 's1', kind: 'req' }, { a: 'lb', b: 's2', kind: 'req' }] },
  ],
};

// ============ 模块目录（对齐 Designed to Scale 全部 40 课） ============
const MODULES = [
  { id: 'm1', no: '01', title: '基础', en: 'Foundations', lessons: [journey, latencyThroughput, napkinMath] },
  { id: 'm2', no: '02', title: '扩展', en: 'Scaling', lessons: [
    verticalHorizontal, balancer, cacheLesson,
    { id: 'stateless', title: '无状态服务', ready: false, minutes: 7, level: '入门' },
    { id: 'cdn', title: '内容分发（CDN）', ready: false, minutes: 8, level: '入门' }] },
  { id: 'm3', no: '03', title: '数据与存储', en: 'Data & Storage', lessons: [
    { id: 'sql-nosql', title: 'SQL 还是 NoSQL', ready: false, minutes: 9, level: '中级' },
    { id: 'indexing', title: '索引', ready: false, minutes: 9, level: '中级' },
    { id: 'storage-engines', title: '存储引擎', ready: false, minutes: 10, level: '中级' },
    { id: 'replication', title: '复制', ready: false, minutes: 9, level: '中级' },
    { id: 'sharding', title: '分片', ready: false, minutes: 9, level: '中级' },
    hashing,
    { id: 'unique-id', title: '大规模唯一 ID', ready: false, minutes: 8, level: '中级' },
    { id: 'cap', title: 'CAP 与一致性', ready: false, minutes: 9, level: '高级' },
    { id: 'consensus', title: '共识与 Leader', ready: false, minutes: 11, level: '高级' },
    { id: 'transactions', title: '事务与隔离', ready: false, minutes: 10, level: '高级' },
    { id: 'files-media', title: '文件与媒体', ready: false, minutes: 7, level: '中级' }] },
  { id: 'm4', no: '04', title: '通信', en: 'Communication', lessons: [
    { id: 'rest-rpc-graphql', title: 'REST / RPC / GraphQL', ready: false, minutes: 8, level: '入门' },
    queueLesson,
    { id: 'pubsub', title: '发布 / 订阅与事件', ready: false, minutes: 8, level: '中级' },
    { id: 'realtime', title: '实时更新', ready: false, minutes: 8, level: '中级' }] },
  { id: 'm5', no: '05', title: '可靠性', en: 'Reliability', lessons: [
    { id: 'redundancy', title: '冗余与故障转移', ready: false, minutes: 8, level: '入门' },
    rateLimit,
    { id: 'timeouts-retries', title: '超时与重试', ready: false, minutes: 8, level: '中级' },
    { id: 'observability', title: '可观测性', ready: false, minutes: 8, level: '中级' }] },
  { id: 'm6', no: '06', title: '架构', en: 'Architecture', lessons: [
    { id: 'monolith-micro', title: '单体还是微服务', ready: false, minutes: 9, level: '中级' },
    { id: 'service-discovery', title: '服务发现', ready: false, minutes: 7, level: '中级' },
    { id: 'saga', title: 'Saga 与分布式事务', ready: false, minutes: 10, level: '高级' },
    { id: 'batch-stream', title: '批处理与流处理', ready: false, minutes: 9, level: '高级' }] },
  { id: 'm7', no: '07', title: '安全', en: 'Security', lessons: [
    { id: 'authn', title: '认证', ready: false, minutes: 8, level: '入门' },
    { id: 'authz', title: '授权', ready: false, minutes: 7, level: '入门' },
    { id: 'crypto-keys', title: '加密与密钥', ready: false, minutes: 8, level: '中级' }] },
  { id: 'm8', no: '08', title: '交付', en: 'Shipping', lessons: [
    { id: 'testing', title: '测试', ready: false, minutes: 7, level: '入门' },
    { id: 'cicd', title: 'CI/CD 与部署', ready: false, minutes: 9, level: '中级' }] },
  { id: 'm9', no: '09', title: '完整系统', en: 'Whole Systems', lessons: [
    { id: 'hld-lld', title: 'HLD 与 LLD', ready: false, minutes: 8, level: '中级' },
    shortUrl,
    { id: 'news-feed', title: '设计信息流', ready: false, minutes: 12, level: '高级' },
    { id: 'chat', title: '设计聊天系统', ready: false, minutes: 12, level: '高级' }] },
];

// 展开全部课程（扁平）
const ALL_LESSONS = [];
MODULES.forEach(m => m.lessons.forEach(l => {
  const item = Object.assign({}, l, { moduleId: m.id, moduleTitle: m.title, moduleNo: m.no });
  item.steps = (l.ready && l.steps) ? l.steps : null;
  ALL_LESSONS.push(item);
}));

const TAG_META = {
  setup:    { label: '铺垫', cls: 'tag-setup' },
  problem:  { label: '问题', cls: 'tag-problem' },
  technique:{ label: '原理', cls: 'tag-technique' },
  solution: { label: '方案', cls: 'tag-solution' },
  insight:  { label: '洞见', cls: 'tag-insight' },
  tradeoff: { label: '权衡', cls: 'tag-tradeoff' },
  recap:    { label: '小结', cls: 'tag-recap' },
};

function getLesson(id) {
  return ALL_LESSONS.find(l => l.id === id) || null;
}

// 简易搜索：标题/关键词加权 + 子串匹配
function searchLessons(q) {
  const query = (q || '').trim().toLowerCase();
  if (!query) return [];
  const out = [];
  for (const l of ALL_LESSONS) {
    let score = 0;
    const title = l.title.toLowerCase();
    const en = (l.en || '').toLowerCase();
    if (title.indexOf(query) >= 0) score += 10;
    if (en.indexOf(query) >= 0) score += 8;
    if ((l.keywords || []).some(k => k.toLowerCase().indexOf(query) >= 0 || query.indexOf(k.toLowerCase()) >= 0)) score += 6;
    if ((l.moduleTitle || '').indexOf(query) >= 0) score += 3;
    if (score > 0) out.push(Object.assign({ score }, l));
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 12);
}

module.exports = { MODULES, ALL_LESSONS, TAG_META, getLesson, searchLessons };
