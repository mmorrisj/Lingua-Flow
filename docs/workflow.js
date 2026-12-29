/* LinguaFlow workflow animation.
 * Everything on screen is a pure function of the timeline time `t`, so jumping
 * between stages, pausing and looping need no per-object state. */
(function () {
  'use strict';

  // ---------- content ----------
  var STAGES = [
    { title: 'Input', short: 'Input',
      problem: 'Source material arrives as audio, video and text.',
      answer: 'One workbench takes all three, so nothing has to be typed up by hand before work can start.' },
    { title: 'Transcribe & detect', short: 'Detect',
      problem: 'Nobody should have to label the language first.',
      answer: 'Speech is transcribed, then the language is identified with a confidence score.' },
    { title: 'Route to the right model', short: 'Route',
      problem: 'No single model is best at every language.',
      answer: 'Each language routes to its configured default: OpenAI, Hugging Face, a local model or any compatible endpoint.' },
    { title: 'Segment & review', short: 'Review',
      problem: 'Machine output can\u2019t be trusted as-is.',
      answer: 'Text is split into segments and speaker turns. Linguists approve or correct each one, and their time and edits are recorded.' },
    { title: 'Export', short: 'Export',
      problem: 'Corrections usually vanish into a final document.',
      answer: 'Here they are exported as a JSON artifact with contributor credit, ready for publication or model fine-tuning.' }
  ];
  var START = [0, 5, 11, 17, 25];   // stage start times (s)
  var PULLBACK = 32;                // camera pulls back to the whole line
  var END = 35;

  var SOURCES = [
    { name: 'Audio', color: 0x4d8dff },
    { name: 'Video', color: 0xa56bff },
    { name: 'Text',  color: 0xff9548 }
  ];
  var PROVIDERS = ['OpenAI', 'Hugging Face', 'Local (Ollama / vLLM)', 'Custom endpoint'];

  var SAMPLES = [
    { code: 'ja', name: 'Japanese', rtl: false, source: 0, conf: '0.97', lane: 0, model: 'gpt-5.2', color: '#ff6b9d',
      project: 'Weekly sync', reviewer: 'Linguist A', time: 48200,
      segs: [
        { sp: 'Speaker 1', text: '本日の会議を始めます。' },
        { sp: 'Speaker 2', text: '先週の売上は十パーセント増えました。' },
        { sp: 'Speaker 1', text: '新しい製品の発表は来週です。', edit: '新しい製品の発表は来月です。' },
        { sp: 'Speaker 2', text: 'ありがとうございました。' }
      ] },
    { code: 'ar', name: 'Arabic', rtl: true, source: 1, conf: '0.94', lane: 1, model: 'Qwen2.5-72B-Instruct', color: '#ffb547',
      project: 'Project briefing', reviewer: 'Linguist B', time: 61500,
      segs: [
        { sp: 'Speaker 1', text: 'مرحباً بكم في اجتماع اليوم.' },
        { sp: 'Speaker 1', text: 'سنناقش خطة المشروع الجديد.' },
        { sp: 'Speaker 2', text: 'الموعد النهائي هو يوم الخميس.', edit: 'الموعد النهائي هو يوم الثلاثاء.' },
        { sp: 'Speaker 2', text: 'شكراً لكم جميعاً.' }
      ] },
    { code: 'es', name: 'Spanish', rtl: false, source: 2, conf: '0.99', lane: 2, model: 'llama3.1', color: '#3ddc97',
      project: 'Meeting notes', reviewer: 'Linguist C', time: 37900,
      segs: [
        { sp: 'Speaker 1', text: 'Buenos días a todos y gracias por venir.' },
        { sp: 'Speaker 1', text: 'El informe está listo el martes.', edit: 'El informe estará listo el martes.' },
        { sp: 'Speaker 2', text: '¿Alguna pregunta antes de continuar?' },
        { sp: 'Speaker 1', text: 'Seguimos con el siguiente punto.' }
      ] }
  ];

  // ---------- helpers ----------
  var $ = function (s) { return document.querySelector(s); };
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(a, b, x) { var k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  var params = new URLSearchParams(location.search);
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var staticMode = reduceMotion || params.has('static');
  var paused = params.has('paused');
  var t = parseFloat(params.get('t')) || 0;
  var sampleIdx = Math.max(0, SAMPLES.findIndex(function (s) { return s.code === params.get('lang'); }));

  // ---------- DOM: captions, controls, static list ----------
  var controls = $('#controls'), capH = $('#caption h2'), capP = $('#caption p'), sampleEl = $('#sample');
  var stageBtns = STAGES.map(function (s, i) {
    var b = el('button', 'st', '<span class="n">' + (i + 1) + '</span><span class="t">' + s.short + '</span><span class="fill"></span>');
    b.type = 'button';
    b.setAttribute('aria-label', 'Stage ' + (i + 1) + ': ' + s.title);
    b.addEventListener('click', function () { t = START[i] + 0.01; });
    controls.appendChild(b);
    return b;
  });
  var playBtn = el('button', '', '');
  playBtn.id = 'play'; playBtn.type = 'button';
  playBtn.addEventListener('click', function () { setPaused(!paused); });
  controls.appendChild(playBtn);
  function setPaused(p) {
    paused = p;
    playBtn.textContent = paused ? '\u25B6' : '\u275A\u275A';
    playBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  }
  setPaused(paused);

  var list = $('#static-list ol');
  STAGES.forEach(function (s, i) {
    list.appendChild(el('li', '', '<h2><span>' + (i + 1) + '</span>' + s.title + '</h2><p><strong>' + s.problem + '</strong> ' + s.answer + '</p>'));
  });

  var shownStage = -1, shownSample = -1;
  function showStage(i) {
    if (i === shownStage) return;
    shownStage = i;
    capH.innerHTML = '<span>' + (i + 1) + ' / 5</span>' + STAGES[i].title;
    capP.innerHTML = '<strong>' + STAGES[i].problem + '</strong> ' + STAGES[i].answer;
    stageBtns.forEach(function (b, j) { if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  }
  function showSample(i) {
    if (i === shownSample) return;
    shownSample = i;
    var s = SAMPLES[i];
    document.documentElement.style.setProperty('--accent', s.color);
    sampleEl.innerHTML = '<i></i>Sample: ' + s.name + ' \u00B7 ' + SOURCES[s.source].name.toLowerCase();
  }

  // ---------- WebGL setup ----------
  var stageEl = $('#stage'), labelsEl = $('#labels');
  var renderer = null;
  try {
    if (!window.THREE) throw new Error('three.js missing');
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch (e) {
    document.body.classList.add('static', 'nogl');
    return;
  }
  if (staticMode) document.body.classList.add('static');

  var BG = 0x090e1c;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(BG);
  stageEl.insertBefore(renderer.domElement, labelsEl);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 22, 60);
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

  var MID = 1.6;                                   // height of the main stream
  var SRC_Y = [MID + 1.3, MID, MID - 1.3];
  var LANE_Y = [MID + 1.65, MID + 0.55, MID - 0.55, MID - 1.65];
  var CAM_X = [-10.5, -6, 0, 6.6, 12.6];
  var CARD_POS = [[5.9, MID + 0.68], [8.5, MID + 0.68], [5.9, MID - 0.68], [8.5, MID - 0.68]];
  var EXPORT_X = 12.6;

  // floor
  var grid = new THREE.GridHelper(120, 120, 0x1b2a4d, 0x121c36);
  grid.position.y = -1.1;
  scene.add(grid);

  function lineMat(color, opacity) {
    return new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  function fillMat(color, opacity) {
    return new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, depthWrite: false, side: THREE.DoubleSide });
  }
  function polyline(fn, x0, x1, mat) {
    var pts = [];
    for (var i = 0; i <= 60; i++) { var x = lerp(x0, x1, i / 60); pts.push(new THREE.Vector3(x, fn(x), 0)); }
    var l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    scene.add(l);
    return l;
  }

  // The path every particle follows: y as a function of x.
  function srcY(x, k) { return lerp(SRC_Y[k], MID, smooth(-11.2, -7.6, x)); }
  function laneY(x, l) { return MID + (LANE_Y[l] - MID) * smooth(-3.2, -0.9, x) * (1 - smooth(0.9, 3.2, x)); }
  function pathY(x, k, l) { return x < -6 ? srcY(x, k) : laneY(x, l); }

  var srcLines = SOURCES.map(function (s, k) { return polyline(function (x) { return srcY(x, k); }, -11.4, -6.9, lineMat(s.color, 0.2)); });
  polyline(function () { return MID; }, -5.1, -3.2, lineMat(0x8fb0ff, 0.25));
  var laneLines = PROVIDERS.map(function (_, l) { return polyline(function (x) { return laneY(x, l); }, -3.2, 3.2, lineMat(0x8fb0ff, 0.2)); });
  polyline(function () { return MID; }, 3.2, 4.6, lineMat(0x8fb0ff, 0.25));

  // ---------- station 1: sources ----------
  var sourceGroups = SOURCES.map(function (s, k) {
    var g = new THREE.Group();
    g.position.set(-12, SRC_Y[k], 0);
    var mat = fillMat(s.color, 0.9);
    g.userData.mat = mat;
    if (k === 0) {                 // waveform
      g.userData.bars = [];
      for (var i = 0; i < 9; i++) {
        var bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, 0.07), mat);
        bar.position.x = (i - 4) * 0.13;
        g.add(bar); g.userData.bars.push(bar);
      }
    } else if (k === 1) {          // video frame + play triangle
      var frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.1, 0.7)), new THREE.LineBasicMaterial({ color: s.color, transparent: true }));
      g.userData.line = frame.material;
      var tri = new THREE.Shape(); tri.moveTo(-0.13, -0.18); tri.lineTo(0.2, 0); tri.lineTo(-0.13, 0.18);
      g.add(frame, new THREE.Mesh(new THREE.ShapeGeometry(tri), mat));
    } else {                       // lines of text
      [1.1, 0.8, 1.0, 0.55].forEach(function (w, i) {
        var ln = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.03), mat);
        ln.position.set((w - 1.1) / 2, 0.3 - i * 0.2, 0);
        g.add(ln);
      });
    }
    scene.add(g);
    return g;
  });

  // ---------- station 2: transcribe + language detection ----------
  var detect = new THREE.Group();
  detect.position.set(-6, MID, 0);
  var ringA = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.018, 8, 80), fillMat(0x8fb0ff, 0.8));
  var ringB = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.012, 8, 80), fillMat(0x8fb0ff, 0.5));
  var prismGeo = new THREE.OctahedronGeometry(0.5);
  var prism = new THREE.Mesh(prismGeo, fillMat(0xffffff, 0.14));
  var prismEdges = new THREE.LineSegments(new THREE.EdgesGeometry(prismGeo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true }));
  prism.add(prismEdges);
  detect.add(ringA, ringB, prism);
  scene.add(detect);

  // ---------- station 3: provider nodes ----------
  var nodes = PROVIDERS.map(function (_, l) {
    var n = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), fillMat(0x8fb0ff, 0.5));
    n.position.set(0, LANE_Y[l], 0);
    var halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.24, 40), fillMat(0x8fb0ff, 0.5));
    n.add(halo); n.userData.halo = halo;
    scene.add(n);
    return n;
  });

  // ---------- particles ----------
  var N = 520, X0 = -11.4, X1 = 4.6;
  var pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 3), pSeed = [];
  for (var i = 0; i < N; i++) pSeed.push({ p: Math.random(), a: Math.random() * 6.283, r: 0.03 + Math.random() * 0.1, s: 0.7 + Math.random() * 0.6 });
  var pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  var dot = document.createElement('canvas'); dot.width = dot.height = 64;
  (function () {
    var c = dot.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  })();
  var points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.2, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  points.frustumCulled = false;
  scene.add(points);

  // How far along the line the content has got at time t.
  var FRONT = [[0, X0], [1.6, -8.5], [5, -8.5], [6.2, -6], [8, -6], [9.2, -3.4], [12.2, -3.4], [14.6, 3.4], [17, 3.4], [17.7, X1]];
  function frontX(time) {
    for (var i = FRONT.length - 1; i >= 0; i--) {
      if (time >= FRONT[i][0]) {
        if (i === FRONT.length - 1) return FRONT[i][1];
        return lerp(FRONT[i][1], FRONT[i + 1][1], smooth(FRONT[i][0], FRONT[i + 1][0], time));
      }
    }
    return X0;
  }

  // ---------- canvas textures: segment cards + JSON panel ----------
  var FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", "Noto Sans", "Hiragino Sans", "Noto Sans JP", "Noto Sans Arabic", sans-serif';
  var MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function wrap(c, text, maxW) {
    var spaced = text.indexOf(' ') >= 0, toks = spaced ? text.split(' ') : Array.from(text), lines = [], cur = '';
    toks.forEach(function (tk) {
      var next = cur ? cur + (spaced ? ' ' : '') + tk : tk;
      if (cur && c.measureText(next).width > maxW) { lines.push(cur); cur = tk; } else cur = next;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  var STATUS = {
    draft:    { label: 'AI draft',          color: '#8fa3c9' },
    approved: { label: '\u2713 Approved',   color: '#3ddc97' },
    edited:   { label: '\u270E Corrected',  color: '#ffb547' }
  };
  function drawCard(card, seg, status, sample) {
    var c = card.ctx, W = 512, H = 256, st = STATUS[status];
    c.clearRect(0, 0, W, H);
    rr(c, 3, 3, W - 6, H - 6, 18);
    c.fillStyle = 'rgba(17,26,48,0.96)'; c.fill();
    c.lineWidth = 3; c.strokeStyle = status === 'draft' ? 'rgba(143,163,201,.45)' : st.color; c.stroke();
    c.direction = 'ltr'; c.textBaseline = 'middle';
    c.font = '600 21px ' + FONT; c.fillStyle = '#8fa3c9'; c.textAlign = 'left';
    c.fillText(seg.sp.toUpperCase(), 26, 40);
    c.textAlign = 'right'; c.fillStyle = st.color;
    c.fillText(st.label, W - 26, 40);
    var text = status === 'edited' ? seg.edit : seg.text;
    c.font = '500 30px ' + FONT; c.fillStyle = '#e9eefb';
    c.direction = sample.rtl ? 'rtl' : 'ltr'; c.textAlign = sample.rtl ? 'right' : 'left';
    wrap(c, text, W - 56).slice(0, 3).forEach(function (ln, i) { c.fillText(ln, sample.rtl ? W - 28 : 28, 100 + i * 42); });
    if (status === 'edited') {
      c.direction = 'ltr'; c.textAlign = 'left'; c.font = '500 19px ' + FONT; c.fillStyle = '#ffb547';
      c.fillText('linguist changed the AI draft', 28, H - 34);
    }
    card.tex.needsUpdate = true;
  }
  var cards = [0, 1, 2, 3].map(function () {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.renderOrder = 2;
    scene.add(mesh);
    return { mesh: mesh, ctx: cv.getContext('2d'), tex: tex, key: '' };
  });
  var cursor = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.135, 32), fillMat(0xffffff, 0.95));
  cursor.renderOrder = 3;
  scene.add(cursor);

  var jsonCv = document.createElement('canvas'); jsonCv.width = 640; jsonCv.height = 600;
  var jsonCtx = jsonCv.getContext('2d'), jsonTex = new THREE.CanvasTexture(jsonCv), jsonKey = '';
  jsonTex.colorSpace = THREE.SRGBColorSpace;
  jsonTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  var jsonPanel = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.375), new THREE.MeshBasicMaterial({ map: jsonTex, transparent: true, depthWrite: false }));
  jsonPanel.position.set(EXPORT_X, MID, 0);
  jsonPanel.renderOrder = 1;
  scene.add(jsonPanel);

  function jsonLines(s) {
    var edited = s.segs.filter(function (g) { return g.edit; }).length;
    return [
      ['{', 0],
      ['"projectName": ', '"' + s.project + '",'],
      ['"detectedLanguage": ', '"' + s.code + '",'],
      ['"modelUsed": ', '"' + s.model + '",'],
      ['"segments": ', '[ \u2026' + s.segs.length + ' reviewed ],'],
      ['"contributors": [{', 0],
      ['  "name": ', '"' + s.reviewer + '",'],
      ['  "segmentsReviewed": ', s.segs.length + ','],
      ['  "segmentsEdited": ', edited + ','],
      ['  "totalTimeMs": ', '' + s.time],
      ['}],', 0],
      ['"metadata": ', '{ "version": "1.0" }'],
      ['}', 0]
    ];
  }
  function drawJson(s, count) {
    var c = jsonCtx, W = 640, H = 600, lines = jsonLines(s);
    c.clearRect(0, 0, W, H);
    rr(c, 3, 3, W - 6, H - 6, 20);
    c.fillStyle = 'rgba(13,20,38,0.97)'; c.fill();
    c.lineWidth = 3; c.strokeStyle = s.color; c.stroke();
    c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = '600 20px ' + FONT; c.fillStyle = '#8fa3c9';
    c.fillText('TRANSCRIPTION ARTIFACT  \u00B7  .json', 30, 44);
    c.font = '500 23px ' + MONO;
    for (var i = 0; i < Math.min(count, lines.length); i++) {
      var y = 100 + i * 37, indent = (i === 0 || i === lines.length - 1) ? 30 : 56;
      c.fillStyle = '#8fb0ff'; c.fillText(lines[i][0], indent, y);
      if (lines[i][1]) { c.fillStyle = i >= 6 && i <= 9 ? s.color : '#e9eefb'; c.fillText(lines[i][1], indent + c.measureText(lines[i][0]).width, y); }
    }
    jsonTex.needsUpdate = true;
  }

  // ---------- HTML labels pinned to 3D points ----------
  var labels = [];
  function label(cls, x, y, html, align) {
    var e = el('div', 'lbl ' + cls, html);
    labelsEl.appendChild(e);
    var l = { el: e, pos: new THREE.Vector3(x, y, 0), align: align || 'c', alpha: 0, shown: -1 };
    labels.push(l);
    return l;
  }
  var titleLbl = STAGES.map(function (s, i) {
    return label('title', [-12, -6, 0, 7.2, EXPORT_X][i], [3.75, 3.1, 3.95, 3.1, 3.75][i], '<b>' + (i + 1) + '</b>' + s.title);
  });
  var srcLbl = SOURCES.map(function (s, k) { return label('', -12, SRC_Y[k] - 0.62, s.name); });
  var provLbl = PROVIDERS.map(function (p, l) { return label('', 0, LANE_Y[l] + 0.36, p); });
  var detectTag = label('tag', -6, MID - 1.55, '');
  var routeTag = label('tag', 0, MID - 2.35, '');
  var reviewTag = label('tag', 7.2, MID - 1.75, '');
  var outA = label('tag', EXPORT_X - 1.0, MID - 2.1, '\u2192 publication');
  var outB = label('tag', EXPORT_X + 1.1, MID - 2.1, '\u2192 model fine-tuning');
  function setHtml(l, html) { if (l.html !== html) { l.html = html; l.el.innerHTML = html; } }

  var v3 = new THREE.Vector3(), W = 1, H = 1;
  function placeLabels() {
    labels.forEach(function (l) {
      v3.copy(l.pos).project(camera);
      var a = v3.z > 1 ? 0 : l.alpha;
      if (a !== l.shown) { l.el.style.opacity = a.toFixed(2); l.shown = a; }
      if (a === 0) return;
      var x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
      l.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(' + (l.align === 'l' ? '0' : '-50%') + ',-50%)';
    });
  }

  // ---------- camera ----------
  var orbit = { yaw: 0, pitch: 0, drag: false, px: 0, py: 0 };
  var cv = renderer.domElement;
  cv.addEventListener('pointerdown', function (e) { orbit.drag = true; orbit.px = e.clientX; orbit.py = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', function (e) {
    if (!orbit.drag) return;
    orbit.yaw = Math.max(-0.7, Math.min(0.7, orbit.yaw - (e.clientX - orbit.px) * 0.005));
    orbit.pitch = Math.max(-0.15, Math.min(0.45, orbit.pitch + (e.clientY - orbit.py) * 0.004));
    orbit.px = e.clientX; orbit.py = e.clientY;
    if (staticMode) frame(0);
  });
  ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { orbit.drag = false; }); });

  var cam = { x: CAM_X[0], d: 12, init: false };
  function placeCamera(stage, dt) {
    var aspect = W / H, tan = Math.tan(camera.fov * Math.PI / 360);
    var halfW = aspect < 1 ? 3.6 : 5.2, tx = CAM_X[stage], overview = staticMode || t >= PULLBACK;
    if (overview) { halfW = 15.8; tx = 0.7; }
    var td = Math.max(overview ? 12 : 9.5, halfW / (tan * aspect));
    var k = cam.init && !staticMode ? 1 - Math.exp(-dt * 2.4) : 1;
    cam.x = lerp(cam.x, tx, k); cam.d = lerp(cam.d, td, k); cam.init = true;
    if (!orbit.drag && !staticMode) { var back = Math.exp(-dt * 0.6); orbit.yaw *= back; orbit.pitch *= back; }
    // Aim below the content so it sits above the caption panel.
    var drop = staticMode ? 0 : cam.d * tan * (aspect < 1 ? 0.12 : 0.2);
    var ty = MID - drop, cp = Math.cos(orbit.pitch);
    camera.position.set(cam.x + Math.sin(orbit.yaw) * cp * cam.d, ty + 0.5 + Math.sin(orbit.pitch) * cam.d, Math.cos(orbit.yaw) * cp * cam.d);
    camera.lookAt(cam.x, ty, 0);
  }

  function resize() {
    W = stageEl.clientWidth; H = stageEl.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    if (staticMode) frame(0);
  }
  window.addEventListener('resize', resize);

  // ---------- per-frame update ----------
  var colA = new THREE.Color(), colB = new THREE.Color(), WHITE = new THREE.Color(0xffffff), DIM = new THREE.Color(0x8fb0ff);
  var act = [0, 0, 0, 0, 0], clock = 0;

  function frame(dt) {
    clock += dt;
    if (!staticMode && !paused) {
      t += dt;
      if (t >= END) { t = 0; sampleIdx = (sampleIdx + 1) % SAMPLES.length; }
    }
    var s = SAMPLES[sampleIdx], stage = 0;
    for (var i = 0; i < 5; i++) if (t >= START[i]) stage = i;
    var tt = staticMode ? END : t;               // static mode shows the finished line
    var local = t - START[stage], dur = (stage < 4 ? START[stage + 1] : END) - START[stage];
    var overview = staticMode || t >= PULLBACK;
    showStage(stage); showSample(sampleIdx);
    stageBtns.forEach(function (b, j) { b.lastChild.style.width = (j < stage ? 100 : j === stage ? 100 * local / dur : 0) + '%'; });

    for (i = 0; i < 5; i++) {
      var target = overview || i === stage ? 1 : 0.3;
      act[i] = dt ? lerp(act[i], target, 1 - Math.exp(-dt * 4)) : target;
      titleLbl[i].alpha = (act[i] - 0.3) / 0.7;
    }
    var langCol = colA.set(s.color);

    // 1 sources
    sourceGroups.forEach(function (g, k) {
      var on = k === s.source, o = (on ? 1 : 0.22) * lerp(0.55, 1, act[0]);
      g.userData.mat.opacity = o; if (g.userData.line) g.userData.line.opacity = o;
      srcLines[k].material.opacity = on ? 0.3 : 0.07;
      srcLbl[k].alpha = on ? 1 : 0.45;
      if (g.userData.bars) g.userData.bars.forEach(function (b, j) {
        b.scale.y = 0.18 + (on ? 0.5 : 0.15) * (0.55 + 0.45 * Math.sin(clock * 5 + j * 1.3) * Math.sin(clock * 2.1 + j));
      });
      g.position.y = SRC_Y[k] + (on ? Math.sin(clock * 1.6) * 0.04 : 0);
    });

    // 2 detect
    var detected = smooth(7.6, 8.2, tt), working = tt > 6 && tt < 8 ? 1 : 0;
    ringA.rotation.set(Math.PI / 2 + Math.sin(clock * 0.5) * 0.35, clock * (0.5 + working * 2.2), 0);
    ringB.rotation.set(clock * (0.4 + working * 1.8), Math.PI / 3, clock * 0.3);
    prism.rotation.y = clock * 0.6; prism.rotation.x = 0.3;
    colB.copy(WHITE).lerp(langCol, detected);
    prism.material.color.copy(colB); prismEdges.material.color.copy(colB);
    prism.material.opacity = 0.12 + 0.2 * detected;
    prismEdges.material.opacity = act[1];
    ringA.material.opacity = 0.75 * act[1]; ringB.material.opacity = 0.45 * act[1];
    prism.scale.setScalar(1 + 0.25 * Math.sin(Math.PI * smooth(7.6, 8.6, tt)));
    detectTag.alpha = stage === 1 && local > 1 ? 1 : 0;
    setHtml(detectTag, detected > 0.5
      ? 'detected <em>' + s.name + ' (' + s.code + ')</em> \u00B7 confidence ' + s.conf
      : s.source === 2 ? 'text input \u00B7 no transcription needed' : 'transcribing\u2026 gpt-4o-mini-transcribe');

    // 3 route
    var routed = smooth(12, 12.8, tt);
    nodes.forEach(function (n, l) {
      var on = l === s.lane ? routed : 0;
      colB.copy(DIM).lerp(langCol, on);
      n.material.color.copy(colB); n.userData.halo.material.color.copy(colB);
      n.material.opacity = (0.35 + 0.65 * on) * act[2] + 0.1;
      n.userData.halo.material.opacity = on * (0.5 + 0.4 * Math.sin(clock * 4));
      n.userData.halo.scale.setScalar(1 + on * (0.5 + 0.25 * Math.sin(clock * 4)));
      laneLines[l].material.color.copy(colB);
      laneLines[l].material.opacity = 0.12 + 0.3 * on;
      provLbl[l].alpha = overview && l !== s.lane ? 0 : (0.4 + 0.6 * on) * (0.4 + 0.6 * act[2]);
    });
    routeTag.alpha = stage === 2 && local > 1 ? 1 : 0;
    setHtml(routeTag, 'language default: <em>' + s.code + ' \u2192 ' + s.model + '</em>');

    // particles
    var front = frontX(tt), srcCol = colB.set(SOURCES[s.source].color);
    for (i = 0; i < N; i++) {
      var sd = pSeed[i], u = (sd.p + clock * 0.055 * sd.s) % 1, x = lerp(X0, X1, u);
      var y = pathY(x, s.source, s.lane) + Math.sin(sd.a + clock * 1.7 * sd.s) * sd.r;
      var z = Math.cos(sd.a * 1.7 + clock * 1.3 * sd.s) * sd.r;
      // pull tight through the prism
      var squeeze = 1 - 0.8 * Math.exp(-Math.pow((x + 6) / 0.7, 2));
      pPos[i * 3] = x; pPos[i * 3 + 1] = pathY(x, s.source, s.lane) + (y - pathY(x, s.source, s.lane)) * squeeze; pPos[i * 3 + 2] = z * squeeze;
      var vis = clamp01((front - x) / 0.6) * smooth(X0, X0 + 0.6, x) * (1 - smooth(X1 - 0.8, X1, x));
      var mix = smooth(-6.3, -5.7, x);
      pCol[i * 3] = lerp(srcCol.r, langCol.r, mix) * vis;
      pCol[i * 3 + 1] = lerp(srcCol.g, langCol.g, mix) * vis;
      pCol[i * 3 + 2] = lerp(srcCol.b, langCol.b, mix) * vis;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

    // 4 + 5: cards
    var r4 = tt - START[3], r5 = staticMode ? -1 : tt - START[4], reviewed = 0, edits = 0;
    var cur = null, curK = 0;
    cards.forEach(function (card, j) {
      var seg = s.segs[j], appear = smooth(0.4 + j * 0.35, 1.3 + j * 0.35, r4), doneAt = 3.3 + j * 1.05;
      var done = r4 >= doneAt, status = !done ? 'draft' : seg.edit ? 'edited' : 'approved';
      if (done) { reviewed++; if (seg.edit) edits++; }
      var key = sampleIdx + status;
      if (card.key !== key) { card.key = key; drawCard(card, seg, status, s); }
      var away = r5 > 0 ? smooth(0.2 + j * 0.25, 1.3 + j * 0.25, r5) : 0;
      var px = lerp(lerp(X1, CARD_POS[j][0], appear), EXPORT_X, away), py = lerp(lerp(MID, CARD_POS[j][1], appear), MID, away);
      var pop = 1 + 0.07 * Math.sin(Math.PI * clamp01((r4 - doneAt) / 0.45));
      card.mesh.position.set(px, py, 0.05 + j * 0.01);
      card.mesh.scale.setScalar(lerp(0.08, 1, appear) * pop * lerp(1, 0.2, away));
      card.mesh.material.opacity = appear * (1 - smooth(0.6, 1, away));
      card.mesh.visible = card.mesh.material.opacity > 0.01;
      // reviewer cursor travels to this card just before it is reviewed
      if (r4 >= doneAt - 1.05 && r4 < doneAt + (j === 3 ? 0.6 : 0)) { cur = j; curK = smooth(doneAt - 1.05, doneAt - 0.35, r4); }
    });
    if (cur !== null && r5 <= 0 && !staticMode) {
      var from = cur === 0 ? [CARD_POS[0][0] - 1.6, MID] : CARD_POS[cur - 1];
      cursor.visible = true;
      cursor.position.set(lerp(from[0], CARD_POS[cur][0], curK) + 0.95, lerp(from[1], CARD_POS[cur][1], curK) - 0.38, 0.2);
      cursor.scale.setScalar(1 + 0.2 * Math.sin(clock * 6));
    } else cursor.visible = false;
    reviewTag.alpha = stage === 3 && local > 2.4 ? 1 : 0;
    setHtml(reviewTag, s.reviewer + ' \u00B7 <em>' + reviewed + ' / 4 reviewed</em> \u00B7 ' + edits + ' corrected \u00B7 ' +
      (s.time / 1000 * reviewed / 4).toFixed(0) + 's');

    // 5 export
    var show = staticMode ? 1 : smooth(0.9, 1.7, r5), nLines = staticMode ? 13 : Math.max(0, Math.floor((r5 - 1.5) * 4.5));
    nLines = Math.min(13, nLines);
    var jk = sampleIdx + ':' + nLines;
    if (jsonKey !== jk) { jsonKey = jk; drawJson(s, nLines); }
    jsonPanel.material.opacity = show; jsonPanel.visible = show > 0.01;
    if (staticMode) jsonPanel.position.x = EXPORT_X + 0.6;   // make room: cards stay put in the static view
    else jsonPanel.position.x = EXPORT_X;
    outA.alpha = outB.alpha = !overview && stage === 4 && local > 4.6 ? 1 : 0;

    placeCamera(stage, dt);
    renderer.render(scene, camera);
    placeLabels();
  }

  // ---------- run ----------
  var last = 0, running = false;
  function loop(now) {
    if (!running) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    frame(dt);
    requestAnimationFrame(loop);
  }
  function start() { if (running || staticMode) return; running = true; last = performance.now(); requestAnimationFrame(loop); }

  $('#motion').addEventListener('click', function () {
    staticMode = false; document.body.classList.remove('static');
    t = 0; act = [0, 0, 0, 0, 0]; cam.init = false; resize(); start(); window.scrollTo(0, 0);
  });
  window.addEventListener('keydown', function (e) {
    if (staticMode || e.target.tagName === 'BUTTON' && e.key === ' ') return;
    if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
    else if (e.key === 'ArrowRight') t = START[Math.min(4, shownStage + 1)] + 0.01;
    else if (e.key === 'ArrowLeft') t = START[Math.max(0, shownStage - 1)] + 0.01;
  });
  document.addEventListener('visibilitychange', function () { last = performance.now(); });

  resize();
  if (staticMode) frame(0); else start();
})();
