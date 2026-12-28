/* ==========================================================================
   HERO — 3D paper plane (Three.js r159, classic script, no build step)
   --------------------------------------------------------------------------
   Load order: js/vendor/three.min.js (defines window.THREE), then this file.
   A classic script works from a web server and when index.html is opened
   straight from disk. (ES modules are blocked on file:// by the browser.)

   If WebGL is off, Three.js is missing, or the first frame does not render
   in time, the page shows a still SVG paper plane (#heroFallback). The hero
   is never empty.

   Model: a paper dart built from the exact points and faces in the brief.
     N  nose            [ 3.60, 0.00,  0.00]
     T  spine rear top  [-2.20, 0.35,  0.00]
     WR right wing tip  [-2.50, 1.00,  2.35]
     WL left wing tip   [-2.50, 1.00, -2.35]
     IR inner fold R    [-2.20, 0.22,  0.34]
     IL inner fold L    [-2.20, 0.22, -0.34]
     B  keel bottom     [-2.05,-0.85,  0.00]
     M  keel mid        [ 0.60,-0.30,  0.00]
   Nine flat faces, each a different tone. The centre fold N-T is a thicker edge.
   Starting view: yaw -25 deg, pitch 18 deg, roll 18 deg.

   Motion:
     - slow float and turn on load
     - mouse move tilts and turns the plane with spring motion
     - drag on the stage orbits; release eases back; a real drag throws the plane
     - click or tap: gust (plane darts forward, banks, settles)
     - Throw button: plane flies a dashed loop in 3D space, then returns
     - scroll nudges the camera and the airspeed readout
   Runs on the shared AkifLoop. Pauses off screen or when the tab is hidden.
   Pixel ratio is capped at 1.5. Reduced motion shows one calm still view.
   Theme: PAPER faces are white and soft green with graphite edges.
          TEST CELL faces are graphite and ebony, with acid edges and a light
          green underside.
   ========================================================================== */
(function () {
  'use strict';

  var hero = document.getElementById('hero');
  var stage = document.getElementById('heroStage');
  var canvas = document.getElementById('planeCanvas');
  var fallback = document.getElementById('heroFallback');
  if (!hero || !stage || !canvas) return;

  /* ---------- Fallback ---------- */
  var fallbackReasonShown = false;

  function showFallback(reason) {
    window.__akifPlaneReady = false;
    if (canvas) canvas.style.display = 'none';
    if (fallback) fallback.hidden = false;
    if (!fallbackReasonShown && window.console && console.warn) {
      fallbackReasonShown = true;
      console.warn('[hero] Still paper plane shown. Reason: ' + reason);
    }
  }

  function hideFallback() {
    if (fallback) fallback.hidden = true;
    if (canvas) canvas.style.display = '';
  }

  window.AkifPlaneFallback = { show: showFallback };

  var THREE = window.THREE;
  if (!THREE || !THREE.WebGLRenderer) {
    showFallback('Three.js did not load');
    return;
  }

  // Check for WebGL before Three.js tries to make a renderer, so a browser
  // with WebGL off shows the still drawing with no scary error text.
  var probeGl = null;
  try {
    var probe = document.createElement('canvas');
    probeGl = probe.getContext('webgl2') || probe.getContext('webgl') || probe.getContext('experimental-webgl');
  } catch (e) { probeGl = null; }
  if (!probeGl) {
    showFallback('WebGL is not available in this browser');
    return;
  }
  try {
    var loseExt = probeGl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
  } catch (e) { /* ignore */ }

  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function isReduced() { return reducedMQ.matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rad(d) { return d * Math.PI / 180; }
  function wake() { if (window.AkifLoop) window.AkifLoop.wake(); }

  /* ---------- Renderer ---------- */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: true, alpha: true, powerPreference: 'default'
    });
  } catch (err) {
    showFallback('WebGL could not start');
    return;
  }
  renderer.setClearColor(0x000000, 0);
  // Shadows are drawn by a cheap soft blob only. Real shadow maps cost too much on scroll.
  renderer.shadowMap.enabled = false;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  else renderer.outputEncoding = THREE.sRGBEncoding;

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    showFallback('WebGL context was lost');
  }, false);
  canvas.addEventListener('webglcontextrestored', function () {
    hideFallback();
    wake();
  }, false);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  var BASE_DIST = 10.6;
  var baseD = BASE_DIST;
  camera.position.set(0, 0, BASE_DIST);
  camera.lookAt(0, 0, 0);

  /* ---------- Lights: soft key, fill, and a weak rim ---------- */
  var hemi = new THREE.HemisphereLight(0xffffff, 0xb9b3a1, 0.9);
  scene.add(hemi);

  var keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
  keyLight.position.set(1.2, 10, 1.8);
  keyLight.castShadow = false;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -5;
  keyLight.shadow.camera.right = 5;
  keyLight.shadow.camera.top = 5;
  keyLight.shadow.camera.bottom = -5;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.bias = -0.001;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 5;
  scene.add(keyLight);

  var fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
  fillLight.position.set(-6, 2.5, 6);
  scene.add(fillLight);

  var rimLight = new THREE.DirectionalLight(0xffffff, 0.3);
  rimLight.position.set(-2, -5, -4);
  scene.add(rimLight);

  /* ---------- Groups: flight (throw path) > gimbal (angles) > model ---------- */
  var flightG = new THREE.Group();
  scene.add(flightG);
  var gimbal = new THREE.Group();
  gimbal.rotation.order = 'YXZ';
  flightG.add(gimbal);
  var model = new THREE.Group();
  model.scale.setScalar(0.88);
  gimbal.add(model);

  /* ---------- The exact paper dart model ---------- */
  var VERTS = {
    N: [3.60, 0.00, 0.00],
    T: [-2.20, 0.35, 0.00],
    WR: [-2.50, 1.00, 2.35],
    WL: [-2.50, 1.00, -2.35],
    IR: [-2.20, 0.22, 0.34],
    IL: [-2.20, 0.22, -0.34],
    B: [-2.05, -0.85, 0.00],
    M: [0.60, -0.30, 0.00]
  };

  // N-WR-IR, N-IR-T, N-IL-WL, N-T-IL, N-IR-B, N-B-M, N-B-IL, T-IR-B, T-B-IL
  var FACES = [
    ['N', 'WR', 'IR', 'rightOuter'],
    ['N', 'IR', 'T', 'rightInner'],
    ['N', 'IL', 'WL', 'leftOuter'],
    ['N', 'T', 'IL', 'leftInner'],
    ['N', 'IR', 'B', 'keelRightFront'],
    ['N', 'B', 'M', 'keelCentre'],
    ['N', 'B', 'IL', 'keelLeftFront'],
    ['T', 'IR', 'B', 'keelRightRear'],
    ['T', 'B', 'IL', 'keelLeftRear']
  ];

  var positions = [];
  FACES.forEach(function (face) {
    for (var i = 0; i < 3; i++) {
      var v = VERTS[face[i]];
      positions.push(v[0], v[1], v[2]);
    }
  });

  var colors = new Float32Array(FACES.length * 3 * 3);
  var faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  faceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  faceGeo.computeVertexNormals();

  var faceMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide
  });
  var planeMesh = new THREE.Mesh(faceGeo, faceMat);
  planeMesh.castShadow = false;
  planeMesh.receiveShadow = false;
  model.add(planeMesh);

  // Edges: every face edge once, as thin lines.
  var edgeSeen = {};
  var edgePts = [];
  FACES.forEach(function (face) {
    for (var i = 0; i < 3; i++) {
      var a = face[i], b = face[(i + 1) % 3];
      var k = a < b ? a + '|' + b : b + '|' + a;
      if (edgeSeen[k]) continue;
      edgeSeen[k] = 1;
      edgePts.push(new THREE.Vector3().fromArray(VERTS[a]));
      edgePts.push(new THREE.Vector3().fromArray(VERTS[b]));
    }
  });
  var edgeMat = new THREE.LineBasicMaterial({ color: 0x363635, transparent: true, opacity: 0.95 });
  var edges = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edgePts), edgeMat);
  model.add(edges);

  // Centre fold line N-T on top, thicker than other edges (a thin rod).
  var nV = new THREE.Vector3().fromArray(VERTS.N);
  var tV = new THREE.Vector3().fromArray(VERTS.T);
  var foldMat = new THREE.MeshBasicMaterial({ color: 0x363635 });
  var fold = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, nV.distanceTo(tV), 8, 1),
    foldMat
  );
  fold.position.copy(nV).add(tV).multiplyScalar(0.5);
  fold.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3().subVectors(tV, nV).normalize()
  );
  model.add(fold);

  /* ---------- Contact shadow under the plane ---------- */
  var shadowMat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.18 });
  shadowMat.transparent = true;
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), shadowMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.8;
  ground.receiveShadow = true;
  ground.visible = false;
  scene.add(ground);

  // Soft dark blob that sits in the real shadow and moves with the plane.
  function makeBlobTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.30)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.10)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  var blobMat = new THREE.MeshBasicMaterial({
    map: makeBlobTexture(), transparent: true, opacity: 0.2, depthWrite: false
  });
  var blob = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.8), blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0.2, -1.78, 0.1);
  scene.add(blob);

  /* ---------- Dashed loop path in 3D ---------- */
  // A closed loop that starts and ends at the plane home spot:
  // P(a) = R * (sin(a) * u + (1 - cos(a)) * v).
  var LOOP = {
    R: 1.08,
    u: new THREE.Vector3(1.2, 0.12, -0.5),
    v: new THREE.Vector3(0.08, 0.78, -0.86)
  };
  function loopPoint(a, out) {
    var s = Math.sin(a);
    var c = 1 - Math.cos(a);
    out.set(
      LOOP.R * (s * LOOP.u.x + c * LOOP.v.x),
      LOOP.R * (s * LOOP.u.y + c * LOOP.v.y),
      LOOP.R * (s * LOOP.u.z + c * LOOP.v.z)
    );
    return out;
  }
  var pathPts = [];
  var tmpV = new THREE.Vector3();
  for (var pi = 0; pi <= 140; pi++) {
    pathPts.push(loopPoint(pi / 140 * Math.PI * 2, new THREE.Vector3()));
  }
  var pathMat = new THREE.LineDashedMaterial({
    color: 0x595a4a, dashSize: 0.16, gapSize: 0.14, transparent: true, opacity: 0.55, depthWrite: false
  });
  var flightPath = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pathPts), pathMat);
  flightPath.computeLineDistances();
  scene.add(flightPath);

  /* ---------- Trail behind the plane during a throw ---------- */
  var TRAIL_MAX = 56;
  var trailPts = [];
  var trailPosArr = new Float32Array(TRAIL_MAX * 3);
  var trailColArr = new Float32Array(TRAIL_MAX * 3);
  var trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPosArr, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColArr, 3));
  trailGeo.setDrawRange(0, 0);
  var trailMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0, depthWrite: false
  });
  var trail = new THREE.Line(trailGeo, trailMat);
  trail.frustumCulled = false;
  scene.add(trail);

  /* ---------- Wind tunnel air lines (WIND ON) ----------
     Each air line is a faint full curve plus one bright dash that moves along
     it. Air flows from the nose (+x) to the tail (-x). Lines bend up over the
     top and down under the wing. Behind the tail they wobble as a soft wake.
     The dash moves faster on the lines above the plane. */
  var windG = new THREE.Group();
  windG.visible = false;
  scene.add(windG);
  var windBaseMat = new THREE.LineBasicMaterial({ color: 0x3f9b3a, transparent: true, opacity: 0, depthWrite: false });
  var windDashMat = new THREE.LineBasicMaterial({ color: 0x3f9b3a, transparent: true, opacity: 0, depthWrite: false });

  var STREAM_ROWS = [-2.35, -1.75, -1.15, -0.55, 0.55, 1.15, 1.75, 2.35];
  var STREAM_LANES = [-0.85, 0.85];
  var STREAM_X0 = 7.4, STREAM_X1 = -7.4, STREAM_N = 44, DASH_N = 10, DASH_LEN = 1.05;
  var streams = [];
  STREAM_ROWS.forEach(function (y0, ri) {
    STREAM_LANES.forEach(function (z, li) {
      var basePos = new Float32Array(STREAM_N * 3);
      var baseGeo = new THREE.BufferGeometry();
      baseGeo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
      var baseLine = new THREE.Line(baseGeo, windBaseMat);
      baseLine.frustumCulled = false;
      windG.add(baseLine);

      var dashPos = new Float32Array(DASH_N * 3);
      var dashGeo = new THREE.BufferGeometry();
      dashGeo.setAttribute('position', new THREE.BufferAttribute(dashPos, 3));
      var dashLine = new THREE.Line(dashGeo, windDashMat);
      dashLine.frustumCulled = false;
      windG.add(dashLine);

      streams.push({
        y0: y0, z: z, phase: ri * 0.9 + li * 1.7,
        speed: y0 > 0 ? 9.8 : 6.6,
        basePos: basePos, baseGeo: baseGeo,
        dashPos: dashPos, dashGeo: dashGeo
      });
    });
  });

  // Height of one air line at x. Small changes in roll and pitch tilt the flow.
  function windY(y0, z, phase, x, t, roll, pitch) {
    var top = y0 > 0;
    var body = Math.exp(-Math.pow((x - 0.3) / 2.7, 2));
    var near = 1 - Math.min(1, Math.abs(z) / 1.8);
    var bump = (top ? 0.95 : -0.62) * body * (0.55 + 0.45 * near);
    var asym = Math.sin(roll) * body * (top ? 1 : -0.45) * (z >= 0 ? -1 : 1) * 0.4;
    var lift = 0.24 * body * (top ? 1 : 0.35);
    var out = bump + asym + lift + Math.sin(pitch) * body * 0.25;
    var wd = -2.5 - x;
    if (wd > 0) {
      var decay = Math.exp(-wd / 3.2);
      out += Math.sin(x * 1.7 + t * 5.0 + phase + y0 * 0.7) * 0.075 * wd * decay * (top ? 1 : 0.45);
      out += Math.sin(x * 3.3 - t * 3.4 + phase * 2) * 0.022 * wd * decay;
    }
    return y0 + out;
  }

  function drawWind(t, roll, pitch) {
    var span = STREAM_X0 - STREAM_X1;
    for (var s = 0; s < streams.length; s++) {
      var st = streams[s];
      var i, x, o;
      for (i = 0; i < STREAM_N; i++) {
        x = STREAM_X0 - (i / (STREAM_N - 1)) * span;
        o = i * 3;
        st.basePos[o] = x;
        st.basePos[o + 1] = windY(st.y0, st.z, st.phase, x, t, roll, pitch);
        st.basePos[o + 2] = st.z;
      }
      st.baseGeo.attributes.position.needsUpdate = true;

      var head = STREAM_X0 - ((t * st.speed + st.phase * 2.4) % span);
      for (i = 0; i < DASH_N; i++) {
        x = clamp(head + (i / (DASH_N - 1)) * DASH_LEN, STREAM_X1, STREAM_X0);
        o = i * 3;
        st.dashPos[o] = x;
        st.dashPos[o + 1] = windY(st.y0, st.z, st.phase, x, t, roll, pitch);
        st.dashPos[o + 2] = st.z;
      }
      st.dashGeo.attributes.position.needsUpdate = true;
    }
  }

  /* ---------- Theme palettes ---------- */
  var THEMES = {
    paper: {
      faces: {
        rightOuter: '#BFE7B6', rightInner: '#D9F1D0', leftOuter: '#FAF8F0', leftInner: '#EFEBDD',
        keelRightFront: '#FAF8F0', keelCentre: '#EFEBDD', keelLeftFront: '#D9F1D0',
        keelRightRear: '#C4EABB', keelLeftRear: '#FAF8F0'
      },
      edge: '#363635', edgeOpacity: 0.95, fold: '#363635',
      shadow: 0, blob: 0.145,
      path: '#595A4A', pathOpacity: 0.55,
      trail: '#3F9B3A', bg: '#F2EFE6',
      hemiSky: '#ffffff', hemiGround: '#d8d2c2', hemiInt: 2.7,
      keyInt: 3.3, fillInt: 1.3
    },
    dark: {
      faces: {
        rightOuter: '#848C81', rightInner: '#6C746B', leftOuter: '#949B90', leftInner: '#7A8279',
        keelRightFront: '#81E979', keelCentre: '#6FD46A', keelLeftFront: '#74DB6E',
        keelRightRear: '#5FBE5C', keelLeftRear: '#8FEF86'
      },
      edge: '#B0FE76', edgeOpacity: 1, fold: '#B0FE76',
      shadow: 0, blob: 0.28,
      path: '#81E979', pathOpacity: 0.42,
      trail: '#B0FE76', bg: '#20241F',
      hemiSky: '#dfe9da', hemiGround: '#20241F', hemiInt: 1.5,
      keyInt: 3.0, fillInt: 1.0
    }
  };
  var theme = THEMES.paper;
  var tmpColor = new THREE.Color();

  function applyTheme(name) {
    var mode = name || (window.AkifTheme ? window.AkifTheme.name() : 'paper');
    theme = mode === 'test-cell' ? THEMES.dark : THEMES.paper;

    FACES.forEach(function (face, fi) {
      tmpColor.set(theme.faces[face[3]]);
      for (var k = 0; k < 3; k++) {
        var o = (fi * 3 + k) * 3;
        colors[o] = tmpColor.r;
        colors[o + 1] = tmpColor.g;
        colors[o + 2] = tmpColor.b;
      }
    });
    faceGeo.attributes.color.needsUpdate = true;

    edgeMat.color.set(theme.edge);
    edgeMat.opacity = theme.edgeOpacity;
    foldMat.color.set(theme.fold);
    shadowMat.opacity = theme.shadow;
    blobMat.opacity = theme.blob;
    pathMat.color.set(theme.path);
    pathMat.opacity = theme.pathOpacity;
    windBaseMat.color.set(theme.trail);
    windDashMat.color.set(theme.trail);

    hemi.color.set(theme.hemiSky);
    hemi.groundColor.set(theme.hemiGround);
    hemi.intensity = theme.hemiInt;
    keyLight.intensity = theme.keyInt;
    fillLight.intensity = theme.fillInt;

    paintTrail();
  }

  function paintTrail() {
    var n = trailPts.length;
    if (!n) return;
    var newest = tmpColor.set(theme.trail);
    var bg = new THREE.Color(theme.bg);
    var mix = new THREE.Color();
    for (var i = 0; i < n; i++) {
      var p = trailPts[i];
      trailPosArr[i * 3] = p.x;
      trailPosArr[i * 3 + 1] = p.y;
      trailPosArr[i * 3 + 2] = p.z;
      var f = n > 1 ? i / (n - 1) : 1;
      mix.copy(bg).lerp(newest, Math.pow(f, 0.8));
      trailColArr[i * 3] = mix.r;
      trailColArr[i * 3 + 1] = mix.g;
      trailColArr[i * 3 + 2] = mix.b;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
    trailGeo.setDrawRange(0, n);
  }

  /* ---------- State ---------- */
  var BASE_YAW = rad(-25), BASE_PITCH = rad(-18), BASE_ROLL = rad(18);

  var state = {
    started: false,
    visible: true,
    time: 0,
    // pointer tilt (spring)
    tx: 0, ty: 0, px: 0, py: 0, vx: 0, vy: 0,
    // orbit from drag (eases back to 0)
    oy: 0, op: 0, oty: 0, otp: 0,
    // drag bookkeeping
    dragging: false, dragId: null, lastX: 0, lastY: 0, moved: 0, hadDrag: false, suppressClick: false,
    // gust (spring)
    gust: 0, gustV: 0,
    // throw flight
    flightT: -1, flightDur: 2.5, trailFade: 0,
    // scroll and camera
    scroll: 0, scrollT: 0,
    // wind tunnel (0 = off, 1 = full wind)
    windCur: 0,
    // DOM caches
    angleTxt: '', aspTxt: '', statusTxt: ''
  };

  // Cached layout (kept out of scroll handlers).
  var heroLeft = 0, heroTopDoc = 0, heroW = 1, heroH = 1;
  var stageW = 1, stageH = 1;

  var aoaOut = document.getElementById('aoaVal');
  var aspOut = document.getElementById('aspVal');
  var statusOut = document.getElementById('statusVal');

  function setText(el, key, txt) {
    if (!el || state[key] === txt) return;
    state[key] = txt;
    el.textContent = txt;
  }

  function readouts(angleDeg, speed, status) {
    var aTxt = (angleDeg >= 0 ? '+' : '-') + Math.abs(angleDeg).toFixed(1);
    setText(aoaOut, 'angleTxt', aTxt);
    setText(aspOut, 'aspTxt', String(Math.round(speed)).padStart(3, '0'));
    setText(statusOut, 'statusTxt', status);
    if (statusOut && statusOut.parentElement) statusOut.parentElement.classList.toggle('is-stall', status === 'STALL');
  }

  /* ---------- Layout ---------- */
  function resize() {
    var r = stage.getBoundingClientRect();
    stageW = Math.max(1, r.width);
    stageH = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(stageW, stageH, false);
    camera.aspect = stageW / stageH;
    baseD = BASE_DIST * clamp(1.18 / camera.aspect, 1, 1.5);
    camera.updateProjectionMatrix();

    var hr = hero.getBoundingClientRect();
    heroLeft = hr.left;
    heroTopDoc = hr.top + window.scrollY;
    heroW = Math.max(1, hr.width);
    heroH = Math.max(1, hr.height);

    if (isReduced()) renderStill();
    else if (state.started) wake();
  }

  /* ---------- Interactions ---------- */
  function launchThrow() {
    if (isReduced() || state.flightT >= 0) return;
    state.flightT = 0;
    state.trailFade = 0;
    trailPts.length = 0;
    trailMat.opacity = 0.9;
    wake();
  }

  function gust() {
    if (isReduced()) return;
    state.gustV += 5.4;
    wake();
  }

  function triggerGust() {
    gust();
  }

  hero.addEventListener('pointermove', function (e) {
    if (isReduced() || e.pointerType !== 'mouse' || state.dragging) return;
    var viewTop = heroTopDoc - window.scrollY;
    state.tx = clamp(((e.clientX - heroLeft) / heroW) * 2 - 1, -1, 1);
    state.ty = clamp(((e.clientY - viewTop) / heroH) * 2 - 1, -1, 1);
    wake();
  }, { passive: true });

  hero.addEventListener('pointerleave', function () {
    state.tx = 0;
    state.ty = 0;
  });

  // Drag on the stage orbits the plane. The stage has touch-action: none, so a
  // finger drag on the plane does not scroll the page. Release after a real
  // drag (more than 36 px) throws the plane. A tap or click is a gust.
  stage.addEventListener('pointerdown', function (e) {
    if (isReduced()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    state.dragging = true;
    state.dragId = e.pointerId;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.moved = 0;
    state.suppressClick = false;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  stage.addEventListener('pointermove', function (e) {
    if (!state.dragging || e.pointerId !== state.dragId) return;
    var dx = e.clientX - state.lastX;
    var dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.moved += Math.abs(dx) + Math.abs(dy);
    if (state.moved > 4) state.suppressClick = true;
    state.oty = clamp(state.oty + dx * 0.0075, -1.2, 1.2);
    state.otp = clamp(state.otp + dy * 0.006, -0.55, 0.55);
    wake();
  }, { passive: true });

  function endDrag(e) {
    if (!state.dragging) return;
    if (e && e.pointerId !== undefined && e.pointerId !== state.dragId) return;
    var moved = state.moved;
    state.dragging = false;
    state.dragId = null;
    // Ease back to the good angle.
    state.oty = 0;
    state.otp = 0;
    if (moved > 36) {
      state.suppressClick = false; // no click follows a real drag usually
      launchThrow();
    }
    wake();
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('lostpointercapture', function () { if (state.dragging) endDrag(); });

  hero.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('a, button, input, label')) return;
    if (state.suppressClick) {
      state.suppressClick = false;
      return;
    }
    triggerGust();
  });

  // Keyboard: the stage itself can be focused, Enter or Space throws the plane.
  stage.setAttribute('tabindex', '0');
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', '3D paper plane. Drag to orbit, or press Enter to throw.');
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      launchThrow();
    }
  });

  var throwBtn = document.getElementById('throwBtn');
  if (throwBtn) throwBtn.addEventListener('click', launchThrow);

  // Wind toggle. The choice is saved for this visit with sessionStorage.
  // Reduced motion starts with the wind off.
  var windBtn = document.getElementById('windBtn');
  var windLabel = document.getElementById('windLabel');
  var windOn = false;
  try { windOn = sessionStorage.getItem('akif-wind') === '1'; } catch (e) { windOn = false; }
  if (isReduced()) windOn = false;

  function syncWindBtn() {
    if (!windBtn) return;
    windBtn.setAttribute('aria-pressed', String(windOn));
    windBtn.classList.toggle('is-on', windOn);
    if (windLabel) windLabel.textContent = windOn ? 'Wind on' : 'Wind off';
  }
  if (windBtn) {
    windBtn.addEventListener('click', function () {
      windOn = !windOn;
      try { sessionStorage.setItem('akif-wind', windOn ? '1' : '0'); } catch (e) { /* ignore */ }
      syncWindBtn();
      if (isReduced()) renderStill();
      wake();
    });
  }
  syncWindBtn();

  state.scrollT = clamp(window.scrollY / Math.max(1, heroH), 0, 1);
  // Scroll only moves the hero out of view naturally. No camera push, so no cropped frames.

  /* ---------- Pause when hidden or off screen ---------- */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && state.visible && !isReduced()) wake();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      state.visible = entries[0].isIntersecting;
      if (state.visible && !isReduced()) wake();
    }, { threshold: 0.02 }).observe(hero);
  }

  /* ---------- Resize, debounced ---------- */
  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 140);
  });
  if ('ResizeObserver' in window) {
    var roTimer = 0;
    new ResizeObserver(function () {
      clearTimeout(roTimer);
      roTimer = window.setTimeout(resize, 90);
    }).observe(stage);
  }

  /* ---------- Theme change ---------- */
  if (window.AkifTheme) {
    window.AkifTheme.onChange(function () {
      applyTheme();
      if (isReduced()) renderStill();
      else wake();
    });
  }

  /* ---------- Reduced motion change ---------- */
  if (reducedMQ.addEventListener) {
    reducedMQ.addEventListener('change', function () {
      if (isReduced()) {
        state.gust = 0; state.gustV = 0;
        state.flightT = -1; state.trailFade = 0;
        trailPts.length = 0; trailMat.opacity = 0;
        windOn = false;
        syncWindBtn();
        renderStill();
      } else {
        wake();
      }
    });
  }

  /* ---------- First good frame tells the watchdog the 3D view is live ---------- */
  function markReady() {
    if (!window.__akifPlaneReady) {
      window.__akifPlaneReady = true;
      hideFallback();
    }
  }

  /* ---------- Still frame for reduced motion ---------- */
  function renderStill() {
    gimbal.rotation.set(BASE_PITCH, BASE_YAW, BASE_ROLL);
    flightG.position.set(0, 0, 0);
    blob.position.set(0.2, -1.78, 0.1);
    camera.position.set(0, 0, baseD);
    camera.lookAt(0, 0, 0);
    pathMat.opacity = theme.pathOpacity * 0.85;
    // A still set of air lines when wind is on in calm mode.
    state.windCur = windOn ? 1 : 0;
    windG.visible = windOn;
    if (windOn) {
      windG.position.set(0, 0.25, 0);
      windBaseMat.opacity = 0.34;
      windDashMat.opacity = 0.95;
      drawWind(0.6, BASE_ROLL, BASE_PITCH);
    }
    renderer.render(scene, camera);
    markReady();
    readouts(windOn ? 22 : 18, (window.AkifAir ? window.AkifAir.value() : 42) + (windOn ? 16 : 0), windOn ? 'WIND' : 'GLIDE');
  }

  /* ---------- One frame on the shared loop ---------- */
  var lastStatus = '';

  function tick(now, dt) {
    if (!state.started || document.hidden || !state.visible) return false;
    if (isReduced()) { return false; }

    state.time += dt;

    // Pointer tilt: spring to the target angle.
    state.vx += ((state.tx - state.px) * 60 - state.vx * 11) * dt;
    state.px += state.vx * dt;
    state.vy += ((state.ty - state.py) * 60 - state.vy * 11) * dt;
    state.py += state.vy * dt;

    // Orbit: follows the drag, eases back to zero when released.
    var orbitK = Math.min(1, dt * (state.dragging ? 18 : 5));
    state.oy += (state.oty - state.oy) * orbitK;
    state.op += (state.otp - state.op) * orbitK;

    // Gust: spring in and back out.
    state.gustV += (-state.gust * 70 - state.gustV * 7.5) * dt;
    state.gust += state.gustV * dt;

    // Scroll: camera eases a little.
    state.scroll += (state.scrollT - state.scroll) * Math.min(1, dt * 4);

    // Wind: ease the air lines in or out.
    state.windCur += ((windOn ? 1 : 0) - state.windCur) * Math.min(1, dt * 3.4);

    // Slow float and turn.
    var floatX = Math.cos(state.time * 0.55) * 0.05;
    var floatY = Math.sin(state.time * 0.9) * 0.075;
    var floatZ = Math.sin(state.time * 0.45) * 0.06;
    var fYaw = Math.sin(state.time * 0.42) * 0.10;
    var fPitch = Math.sin(state.time * 0.33 + 0.8) * 0.045;
    var fRoll = Math.sin(state.time * 0.37 + 0.4) * 0.07;

    // Throw flight along the loop.
    var flightActive = state.flightT >= 0;
    var loopX = 0, loopY = 0, loopZ = 0;
    var fYawAdd = 0, fPitchAdd = 0, fRollAdd = 0;
    if (flightActive) {
      state.flightT += dt;
      var f = state.flightT / state.flightDur;
      if (f >= 1) {
        state.flightT = -1;
        flightActive = false;
        state.trailFade = 1;
        f = 0;
      } else {
        var a = f * Math.PI * 2;
        loopPoint(a, tmpV);
        loopX = tmpV.x; loopY = tmpV.y; loopZ = tmpV.z;
        fYawAdd = Math.sin(a) * 0.4;
        fPitchAdd = Math.cos(a) * 0.16;
        fRollAdd = Math.sin(a) * 0.5;
      }
    }

    // Fade the trail out after the throw.
    if (!flightActive && state.trailFade > 0) {
      state.trailFade = Math.max(0, state.trailFade - dt * 1.3);
      trailMat.opacity = state.trailFade * 0.85;
      if (state.trailFade === 0) {
        trailPts.length = 0;
        trailGeo.setDrawRange(0, 0);
      }
    }

    // Compose angles around the starting view: yaw -25, pitch 18, roll 18.
    // Wind adds a small lift, tilt, and shake.
    var wc = state.windCur;
    var yaw = BASE_YAW + state.px * 0.26 + fYaw + state.oy + state.gust * 0.2 + fYawAdd + wc * Math.sin(state.time * 2.3) * 0.028;
    var pitch = BASE_PITCH + state.py * 0.12 + fPitch + state.op + state.gust * 0.1 + fPitchAdd + wc * (0.075 + Math.sin(state.time * 4.1) * 0.02);
    var roll = BASE_ROLL + fRoll - state.gust * 0.42 + fRollAdd + wc * Math.sin(state.time * 3.2 + 0.5) * 0.04;
    gimbal.rotation.set(pitch, yaw, roll);

    // Position: throw offset + float + wind lift + gust surge forward.
    flightG.position.set(
      loopX + floatX + state.gust * 1.15 + wc * Math.sin(state.time * 6.7) * 0.012,
      loopY + floatY + state.gust * 0.16 + wc * (0.16 + Math.sin(state.time * 5.3) * 0.035),
      loopZ + floatZ
    );

    // Air lines follow the plane and bend around its current angles.
    windG.visible = wc > 0.01;
    if (windG.visible) {
      windG.position.set(flightG.position.x, 0.25, flightG.position.z);
      windBaseMat.opacity = 0.34 * wc;
      windDashMat.opacity = 0.95 * wc;
      drawWind(state.time, gimbal.rotation.z, gimbal.rotation.x);
    }

    // Contact blob follows the plane a little.
    blob.position.x = 0.2 + loopX * 0.5 + state.gust * 0.7;
    blob.position.z = 0.1 + loopZ * 0.5;

    // Camera stays fixed while the hero scrolls away. No zoom or crop jump.
    camera.position.set(0, 0, baseD);
    camera.lookAt(0, 0, 0);

    // Trail while in flight.
    if (flightActive) {
      trailPts.push({
        x: flightG.position.x - loopX * 0.15,
        y: flightG.position.y + 0.02,
        z: flightG.position.z
      });
      if (trailPts.length > TRAIL_MAX) trailPts.shift();
      trailMat.opacity = 0.9;
      paintTrail();
    }

    renderer.render(scene, camera);
    markReady();

    // Readouts: angle, airspeed, status. Angle is shown relative to the base view.
    var speed = window.AkifAir ? window.AkifAir.value() : 42;
    var status = flightActive ? 'LOOP' : (Math.abs(state.gust) > 0.14 ? 'GUST' : (windOn && wc > 0.5 ? 'WIND' : 'GLIDE'));
    lastStatus = status;
    var idleTick = Math.sin(state.time * 0.85) * 0.35;
    readouts(18 + (pitch - BASE_PITCH) * 180 / Math.PI + idleTick, speed + wc * 16, status);
    return true;
  }

  /* ---------- Start ---------- */
  applyTheme();
  state.started = true;
  resize();
  if (isReduced()) {
    renderStill();
  } else {
    if (window.AkifLoop) window.AkifLoop.add(tick);
    wake();
  }
})();
