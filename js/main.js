/* ============================================================
   main.js — تشغيل WebGL، الكاميرا، الحركة، والواجهة
   ============================================================ */

(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const glOpts = { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true };
  const gl = canvas.getContext('webgl2', glOpts) || canvas.getContext('webgl', glOpts);

  const messageEl = document.getElementById('message');
  const statusCard = document.getElementById('statusCard');
  const freeEl = document.getElementById('free');
  const freeTotalEl = document.getElementById('freeTotal');
  const occupiedEl = document.getElementById('occupiedCount');
  const capBar = document.getElementById('capBar');
  const spotsRight = document.getElementById('spotsRight');
  const spotsLeft = document.getElementById('spotsLeft');
  const triEl = document.getElementById('triCount');
  const drawEl = document.getElementById('drawCount');
  const entryChip = document.getElementById('entryGateChip');
  const exitChip = document.getElementById('exitGateChip');
  const entryText = document.getElementById('entryGateText');
  const exitText = document.getElementById('exitGateText');

  if (!gl) {
    messageEl.textContent = 'المتصفح ده مش بيدعم WebGL — جرّب Chrome أو Edge حديث.';
    statusCard.dataset.tone = 'danger';
    return;
  }

  /* ==========================================================
     1) برنامج الشادر
     ========================================================== */
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error('خطأ في الشادر: ' + gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('خطأ في الربط: ' + gl.getProgramInfoLog(p));
    }
    return p;
  }

  const program = createProgram(SHADERS.vertex, SHADERS.fragment);
  gl.useProgram(program);

  const A = {
    position: gl.getAttribLocation(program, 'aPosition'),
    normal: gl.getAttribLocation(program, 'aNormal'),
    uv: gl.getAttribLocation(program, 'aUV')
  };

  const U = {};
  [
    'uModel', 'uView', 'uProj', 'uNormalMatrix', 'uBaseColor', 'uTexture', 'uUseTexture',
    'uAmbientColor', 'uAmbientStrength', 'uSunDir', 'uSunColor', 'uSunStrength',
    'uLampPos', 'uLampStrength', 'uCameraPos', 'uShininess', 'uSpecular',
    'uEmissive', 'uAlpha'
  ].forEach(name => { U[name] = gl.getUniformLocation(program, name); });

  /* --- برنامج السماء: تدرّج لوني + نجوم بالليل، جوه المشهد نفسه --- */
  const skyProgram = createProgram(SKY_SHADERS.vertex, SKY_SHADERS.fragment);
  const skyA = gl.getAttribLocation(skyProgram, 'aPos');
  const skyU = {};
  ['uInvVP', 'uNight', 'uDayHorizon', 'uDayZenith', 'uNightHorizon', 'uNightZenith']
    .forEach(name => { skyU[name] = gl.getUniformLocation(skyProgram, name); });

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  /* ألوان السماء: لون الأفق ولون أعلى السما، نهار وليل */
  const SKY = {
    day:   { horizon: [0.70, 0.80, 0.91], zenith: [0.28, 0.51, 0.82] },
    night: { horizon: [0.05, 0.07, 0.14], zenith: [0.012, 0.02, 0.05] }
  };

  /* ==========================================================
     2) رفع الأشكال للمعالج
     ========================================================== */
  function uploadMesh(data) {
    const mesh = { count: data.indices.length };

    mesh.posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);

    mesh.normalBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.STATIC_DRAW);

    mesh.uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.uvs, gl.STATIC_DRAW);

    mesh.idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);

    return mesh;
  }

  const MESHES = {
    cube: uploadMesh(Geometry.cube()),
    plane: uploadMesh(Geometry.plane()),
    quadZ: uploadMesh(Geometry.quadZ()),
    wheel: uploadMesh(Geometry.cylinderX(20, 1, 1))
  };

  /* ==========================================================
     3) الملمس (صور مولّدة بالـ canvas)
     ========================================================== */
  function uploadTexture(source, repeat) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  const TEXTURES = {
    asphalt: uploadTexture(Textures.asphalt(), true),
    concrete: uploadTexture(Textures.concrete(), true),
    garageSign: uploadTexture(Textures.sign('GARAGE', '#1d4ed8', '#ffffff', 780, 210), false),
    'signدخول': uploadTexture(Textures.sign('دخول', '#0f766e'), false),
    'signخروج': uploadTexture(Textures.sign('خروج', '#9f1239'), false)
  };
  for (let i = 1; i <= 12; i++) {
    TEXTURES['num' + i] = uploadTexture(Textures.number(i), false);
  }

  /* ==========================================================
     4) المشهد
     ========================================================== */
  const sceneRoot = node({ name: 'scene' });
  const garage = buildGarage();
  addChild(sceneRoot, garage.root);

  const SPOT_COUNT = SPOTS.length;
  const cars = [];              // العربيات اللي في المشهد
  const spotOwner = new Array(SPOT_COUNT).fill(null);
  let entryCount = 0;        // عدد العربيات اللي دخلت — بنستخدمه لتنويع لون العربية
  let night = 1;                // 1 = ليل، 0 = نهار
  let nightTarget = 1;

  /* تجهيز كل node: مصفوفة محلية + عالمية */
  function prepare(node) {
    if (!node.local) node.local = M4.create();
    node.children.forEach(prepare);
  }
  prepare(sceneRoot);

  /* ==========================================================
     5) الكاميرا (orbit)
     ========================================================== */
  const VIEWS = {
    default: { yaw: 0.70, pitch: 0.26, dist: 30 },
    front:   { yaw: 0.02, pitch: 0.22, dist: 26 },
    top:     { yaw: 0.0, pitch: 1.42, dist: 40 },
    side:    { yaw: 1.55, pitch: 0.28, dist: 30 }
  };
  const cam = {
    yaw: VIEWS.default.yaw, pitch: VIEWS.default.pitch, dist: VIEWS.default.dist,
    targetYaw: VIEWS.default.yaw, targetPitch: VIEWS.default.pitch, targetDist: VIEWS.default.dist,
    target: [0, 0.8, 0]
  };

  const viewMatrix = M4.create();
  const projMatrix = M4.create();
  const eye = [0, 0, 0];

  function updateCamera(dt) {
    const k = Math.min(1, dt * 7);
    cam.yaw += angleDelta(cam.yaw, cam.targetYaw) * k;
    cam.pitch += (cam.targetPitch - cam.pitch) * k;
    cam.dist += (cam.targetDist - cam.dist) * k;

    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    eye[0] = cam.target[0] + cam.dist * cp * Math.sin(cam.yaw);
    eye[1] = cam.target[1] + cam.dist * sp;
    eye[2] = cam.target[2] + cam.dist * cp * Math.cos(cam.yaw);

    M4.lookAt(viewMatrix, eye, cam.target, [0, 1, 0]);
    const aspect = canvas.width / Math.max(1, canvas.height);
    M4.perspective(projMatrix, 45 * Math.PI / 180, aspect, 0.1, 400);
  }

  /* ==========================================================
     6) العربيات: الدخول والخروج
     ========================================================== */
  const CAR = {
    maxSpeed: 3.6,
    slowSpeed: 1.5,
    turnRate: 2.1,
    wheelRadius: 0.34,
    stopRadius: 0.32
  };

  function setMessage(text, tone) {
    messageEl.textContent = text;
    statusCard.dataset.tone = tone || 'info';
  }

  function isBusy() {
    return cars.some(c => c.path && c.path.length > 0);
  }

  function createCar(spotIndex, colorIndex) {
    const built = buildCar(CAR_COLORS[colorIndex % CAR_COLORS.length]);
    prepare(built.root);
    addChild(sceneRoot, built.root);
    return {
      node: built.root,
      wheels: built.wheels,
      steerNodes: built.steerNodes,
      spot: spotIndex,
      x: 0, z: 0, yaw: 0,
      speed: 0, spin: 0, steer: 0,
      path: [],
      state: 'parked'
    };
  }

  /* عربية واقفة في مكانها من غير حركة (بداية المشهد) */
  function placeCar(spotIndex) {
    const spot = SPOTS[spotIndex];
    const car = createCar(spotIndex, spotIndex);
    car.x = spot.x; car.z = spot.z; car.yaw = spot.yaw;
    car.state = 'parked';
    car.path = [];
    spotOwner[spotIndex] = car;
    cars.push(car);
    applyCarTransform(car);
  }

  function applyCarTransform(car) {
    car.node.pos[0] = car.x;
    car.node.pos[1] = 0;
    car.node.pos[2] = car.z;
    car.node.rot[1] = car.yaw;
    car.wheels.forEach(w => { w.rot[0] = car.spin; });
    car.steerNodes.forEach(s => { s.rot[1] = car.steer; });
  }

  /* نقاط قوس (quarter circle) عشان العربية تلف بسلاسة بدل زاوية قائمة */
  function arcPoints(cx, cz, r, a0, a1, n) {
    const pts = [];
    for (let i = 1; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      pts.push({ x: cx + r * Math.cos(a), z: cz + r * Math.sin(a), slow: true });
    }
    return pts;
  }

  const TURN_R = 2.3;

  /* مسار دخول: من الحارة → قوس → نص المكان */
  function entryPath(spot) {
    const dir = spot.row === 'back' ? -1 : 1;
    const cx = spot.x - TURN_R, cz = dir * TURN_R;
    const a0 = -dir * Math.PI / 2;
    const pts = [{ x: spot.x - TURN_R, z: 0 }];
    return pts
      .concat(arcPoints(cx, cz, TURN_R, a0, 0, 10))
      .concat([{ x: spot.x, z: spot.z, final: true }]);
  }

  /* مسار خروج: ترجع لورا من المكان في خط مستقيم، وبعدها قوس رجوع واحد
     بيلف وشها ناحية بوابة الخروج (+X) على طول — مش ناحية بوابة الدخول —
     وبعدها تمشي قدام وتطلع من بوابة الخروج */
  /* مسار الخروج:
     ١) رجوع مستقيم من المكان للحارة.
     ٢) قوس رجوع واحد ٩٠° بيلف الوش من ناحية المكان لحد ما يبقى ناحية بوابة الخروج (+X).
     ٣) طلوع مستقيم على طول الحارة ومن بوابة الخروج.
     القوس بيتحسب بالمعادلة (نص قطر ثابت وزاوية) مش بنقاط، عشان الزاوية
     تتغير بنفس معدل ما العربية بتتحرك — يعني لف ناعم من غير أي تقطيع. */
  function exitPath(spot) {
    const dir = spot.row === 'back' ? -1 : 1;
    const R = TURN_R;

    return [
      { x: spot.x, z: dir * R, reverse: true, stopR: 0.06 },  // ١) رجوع مستقيم
      { arc: { x: spot.x, R, dir, A: Math.PI / 2 } },    // ٢) قوس الرجوع
      { x: LAYOUT.GATE_X.exit - 2.5, z: LAYOUT.LANE_Z }, // ٣) قدام لحد البوابة
      { x: LAYOUT.GATE_X.exit + 7, z: LAYOUT.LANE_Z, final: true }
    ];
  }

  function enterCar(spotIndex) {
    if (isBusy()) { setMessage('استنى لحد ما العربية الحالية تركن', 'warn'); return; }
    let spot = (typeof spotIndex === 'number' && !spotOwner[spotIndex]) ? spotIndex : spotOwner.findIndex(v => !v);
    if (spot === -1) { setMessage('الجراج اتملى — مفيش مكان فاضي', 'danger'); return; }

    const target = SPOTS[spot];
    const car = createCar(spot, entryCount);
    car.x = LAYOUT.GATE_X.entry - 5.5;
    car.z = LAYOUT.LANE_Z;
    car.yaw = Math.PI / 2;          // داخلة في اتجاه +X
    car.state = 'entering';
    car.path = entryPath(target);
    spotOwner[spot] = car;
    cars.push(car);
    entryCount++;
    applyCarTransform(car);
    updateHUD();
    setMessage('عربية داخلة للمكان رقم ' + (spot + 1), 'info');
  }

  function exitCar(spotIndex) {
    if (isBusy()) { setMessage('استنى لحد ما العربية الحالية تطلع', 'warn'); return; }
    const car = cars.find(c => c.spot === spotIndex && c.state === 'parked');
    if (!car) { setMessage('مفيش عربية في المكان ده', 'warn'); return; }

    car.state = 'leaving';
    car.path = exitPath(SPOTS[spotIndex]);
    car.arcA = null;
    spotOwner[spotIndex] = null;
    updateHUD();
    setMessage('عربية خارجة من المكان رقم ' + (spotIndex + 1), 'info');
  }

  function exitFirstCar() {
    const parked = cars.find(c => c.state === 'parked');
    if (!parked) { setMessage(isBusy() ? 'استنى العربية الحالية تخلص' : 'الجراج فاضي', 'warn'); return; }
    exitCar(parked.spot);
  }

  /* حركة العربية على المسار: بيلف بحد أقصى turnRate وبيبطأ قرب الهدف */
  function updateCar(car, dt) {
    if (!car.path.length) return;

    const cur = car.path[0];

    /* ---- مرحلة القوس: العربية بتمشي على دايرة محسوبة ----
       المسافة اللي بتمشيها بتتحول لزاوية (a = المسافة / نصف القطر)، والوش
       بيلف بنفس الزاوية، فالحركة سلسة ومفيش أي لف مفاجئ في الآخر. */
    if (cur.arc) {
      const R = cur.arc.R, dir = cur.arc.dir, A = cur.arc.A;
      const targetV = -Math.min(CAR.maxSpeed * 0.62, 2.2);   // القوس دايماً بالرجوع
      car.speed += (targetV - car.speed) * Math.min(1, dt * 4);
      // أول فريم في القوس: بنحسب الزاوية من مكان العربية الحالي (مش من الصفر)
      // عشان مفيش أي نقلة في المكان لحظة ما تبدأ تلف
      if (car.arcA == null) {
        const ca = (car.x - cur.arc.x + R) / R;
        const sa = 1 - car.z / (dir * R);
        car.arcA = Math.atan2(sa, ca);
      }
      car.arcA += Math.abs(car.speed) * dt / R;
      if (car.arcA >= A) { car.arcA = A; car.path.shift(); }   // خلص القوس
      const a = car.arcA;
      car.x = cur.arc.x - R + R * Math.cos(a);
      car.z = dir * R * (1 - Math.sin(a));
      car.yaw = dir > 0 ? a : Math.PI - a;
      car.spin += car.speed * dt / CAR.wheelRadius;
      car.steer = -dir * 0.45;
      applyCarTransform(car);
      return;
    }

    const reversing = !!cur.reverse;
    const dx = cur.x - car.x, dz = cur.z - car.z;
    const dist = Math.hypot(dx, dz);

    // هدف التوجيه: أول نقطة على المسار بعيدة 0.9 على الأقل (look-ahead)
    // كده العربية بتاخد القوس بمنحنى ناعم بدل ما تنط من نقطة لنقطة
    let wp = cur;
    for (let i = 0; i < car.path.length && i < 8; i++) {
      const p = car.path[i];
      // ما نخلطش مرحلة الرجوع بمرحلة القدام: لو النقطة اللي بعدها من مرحلة تانية
      // نوقف الـlook-ahead هنا، وإلا العربية بتلف في اتجاه غلط عند لحظة التحويل
      if (!!p.reverse !== reversing) break;
      wp = p;
      if (Math.hypot(p.x - car.x, p.z - car.z) >= 0.7) break;
    }

    const desiredYaw = reversing
      ? Math.atan2(car.x - wp.x, car.z - wp.z)   // بترجع لورا: وشها بعيد عن الهدف
      : Math.atan2(wp.x - car.x, wp.z - car.z);
    const err = angleDelta(car.yaw, desiredYaw);

    const maxTurn = CAR.turnRate * dt;
    car.yaw += clamp(err, -maxTurn, maxTurn);

    // السرعة: أقل في الملفات وقرب نقطة الوصول
    let targetSpeed = reversing ? CAR.maxSpeed * 0.62 : CAR.maxSpeed;
    if (wp.slow) targetSpeed = Math.min(targetSpeed, 1.9);
    if (Math.abs(err) > 0.35) targetSpeed *= 0.6;
    if (wp.final) targetSpeed = Math.min(targetSpeed, CAR.slowSpeed + dist * 0.4);
    if (dist < 1.8) targetSpeed = Math.min(targetSpeed, 0.9 + dist * 0.5);

    // السرعة بإشارة: سالبة في الرجوع، موجبة في القدام. لما المرحلة تتغير
    // العربية بتعدي على صفر (بتقف لحظة) وبعدها تتحرك، مفيش قلب اتجاه فجائي
    const targetV = reversing ? -targetSpeed : targetSpeed;
    car.speed += (targetV - car.speed) * Math.min(1, dt * 4);
    const step = car.speed * dt;

    car.x += Math.sin(car.yaw) * step;
    car.z += Math.cos(car.yaw) * step;

    // لفة العجلة = المسافة / نصف القطر
    car.spin += (car.speed * dt / CAR.wheelRadius);
    car.steer = clamp(err * 1.3, -0.5, 0.5) * (reversing ? -1 : 1);

    // وصلنا النقطة؟
    const along = (Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dz) * (reversing ? -1 : 1);
    // نقطة المسار بتتحسب "فاتت" بس لو العربية قريبة منها فعلاً؛
    // لو خليناها ٣.٥ متر كانت بتاكل نقاط القوس بدري والعربية تقطع المنحنى
    const passed = along < 0 && dist < 1.0;
    // نصف قطر الوصول: افتراضي ٠.٣٢، وأصغر لنقطة بداية القوس عشان العربية
    // توصل لبدايته بالظبط من غير أي نقلة في الزاوية
    if (dist < (cur.stopR || CAR.stopRadius) || passed) {
      if (car.path.length === 1) { car.x = cur.x; car.z = cur.z; }
      car.path.shift();
      if (!car.path.length) {
        if (car.state === 'entering') {
          car.state = 'parked';
          car.yaw = SPOTS[car.spot].yaw;
          car.speed = 0; car.steer = 0;
          setMessage('العربية ركنت في المكان رقم ' + (car.spot + 1), 'success');
        } else {
          // خرجت من الجراج: نشيلها من المشهد
          const idx = cars.indexOf(car);
          if (idx >= 0) cars.splice(idx, 1);
          const parent = sceneRoot.children;
          const pi = parent.indexOf(car.node);
          if (pi >= 0) parent.splice(pi, 1);
          setMessage('عربية خرجت من الجراج', 'success');
          updateHUD();
        }
      }
    }
    applyCarTransform(car);
  }

  /* ==========================================================
     7) البوابات
     ========================================================== */
  function updateGates(dt) {
    const entryOpen = cars.some(c => c.state === 'entering' && Math.abs(c.x - LAYOUT.GATE_X.entry) < 11);
    const exitOpen = cars.some(c => c.state === 'leaving' && Math.abs(c.x - LAYOUT.GATE_X.exit) < 11);

    const speed = dt * 3.2;
    garage.gates.entry.open += ((entryOpen ? 1 : 0) - garage.gates.entry.open) * Math.min(1, speed);
    garage.gates.exit.open += ((exitOpen ? 1 : 0) - garage.gates.exit.open) * Math.min(1, speed);

    // الذراع بتلف حوالين الـ pivot — نفس فكرة "الدوران حول نقطة" في المحاضرة
    garage.gates.entry.pivot.rot[0] = -1.35 * garage.gates.entry.open;
    garage.gates.exit.pivot.rot[0] = 1.35 * garage.gates.exit.open;

    entryChip.classList.toggle('open', garage.gates.entry.open > 0.15);
    exitChip.classList.toggle('open', garage.gates.exit.open > 0.15);
    entryText.textContent = 'الدخول: ' + (garage.gates.entry.open > 0.15 ? 'مفتوح' : 'مغلق');
    exitText.textContent = 'الخروج: ' + (garage.gates.exit.open > 0.15 ? 'مفتوح' : 'مغلق');
  }

  /* ==========================================================
     8) الرسم
     ========================================================== */
  const lightState = {
    day: {
      sunDir: [-0.42, -1.0, -0.34], sunColor: [1.0, 0.96, 0.88], sunStrength: 1.02,
      ambient: [0.72, 0.80, 0.92], ambientStrength: 0.58, lamp: 0.35,
      clear: [0.62, 0.74, 0.86]
    },
    night: {
      sunDir: [0.32, -1.0, 0.30], sunColor: [0.46, 0.60, 0.98], sunStrength: 0.20,
      ambient: [0.32, 0.40, 0.60], ambientStrength: 0.52, lamp: 4.2,
      clear: [0.02, 0.04, 0.09]
    }
  };

  const drawList = [];
  let triangles = 0, drawCalls = 0;

  function bindMesh(mesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
    gl.enableVertexAttribArray(A.position);
    gl.vertexAttribPointer(A.position, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normalBuf);
    gl.enableVertexAttribArray(A.normal);
    gl.vertexAttribPointer(A.normal, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
    gl.enableVertexAttribArray(A.uv);
    gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
  }

  const normalMat = new Float32Array(9);
  const lampPositions = new Float32Array(12);
  const viewProj = M4.create();
  const invViewProj = M4.create();

  function collect(node, parentWorld) {
    if (!node.visible) return;
    M4.compose(node.local, node.pos, node.rot, node.scale);
    if (parentWorld) M4.multiply(node.world, parentWorld, node.local);
    else node.world.set(node.local);

    if (node.mesh && node.material) {
      const dx = eye[0] - node.world[12];
      const dy = eye[1] - node.world[13];
      const dz = eye[2] - node.world[14];
      drawList.push({ node, dist: dx * dx + dy * dy + dz * dz });
    }
    for (let i = 0; i < node.children.length; i++) collect(node.children[i], node.world);
  }

  function drawItem(item) {
    const n = item.node;
    const m = n.material;
    const mesh = MESHES[n.mesh];
    if (!mesh) return;

    gl.uniformMatrix4fv(U.uModel, false, n.world);
    M4.normalMatrix(normalMat, n.world);
    gl.uniformMatrix3fv(U.uNormalMatrix, false, normalMat);

    gl.uniform3fv(U.uBaseColor, m.color);
    gl.uniform1f(U.uShininess, m.shininess);
    gl.uniform1f(U.uSpecular, m.specular);
    gl.uniform1f(U.uEmissive, m.emissive);
    gl.uniform1f(U.uAlpha, m.alpha);

    if (m.texture && TEXTURES[m.texture]) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, TEXTURES[m.texture]);
      gl.uniform1i(U.uTexture, 0);
      gl.uniform1f(U.uUseTexture, 1);
    } else {
      gl.uniform1f(U.uUseTexture, 0);
    }

    bindMesh(mesh);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    drawCalls++;
    triangles += mesh.count / 3;
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    // ألوان اليوم/الليل بتتداخل بالنعومة
    const d = lightState.day, nt = lightState.night, t = night;
    const clear = V3.lerp(d.clear, nt.clear, t);
    gl.clearColor(clear[0], clear[1], clear[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // ---- السماء: بتترسم الأول كخلفية، والشعاع بيتحسب من الكاميرا نفسها ----
    M4.multiply(viewProj, projMatrix, viewMatrix);
    M4.invert(invViewProj, viewProj);
    gl.useProgram(skyProgram);
    gl.uniformMatrix4fv(skyU.uInvVP, false, invViewProj);
    gl.uniform1f(skyU.uNight, t);
    gl.uniform3fv(skyU.uDayHorizon, SKY.day.horizon);
    gl.uniform3fv(skyU.uDayZenith, SKY.day.zenith);
    gl.uniform3fv(skyU.uNightHorizon, SKY.night.horizon);
    gl.uniform3fv(skyU.uNightZenith, SKY.night.zenith);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyA);
    gl.vertexAttribPointer(skyA, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawCalls++;
    triangles += 1;
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    gl.useProgram(program);
    gl.uniformMatrix4fv(U.uView, false, viewMatrix);
    gl.uniformMatrix4fv(U.uProj, false, projMatrix);
    gl.uniform3fv(U.uCameraPos, eye);

    gl.uniform3fv(U.uSunDir, V3.normalize(V3.lerp(d.sunDir, nt.sunDir, t)));
    gl.uniform3fv(U.uSunColor, V3.lerp(d.sunColor, nt.sunColor, t));
    gl.uniform1f(U.uSunStrength, lerp(d.sunStrength, nt.sunStrength, t));
    gl.uniform3fv(U.uAmbientColor, V3.lerp(d.ambient, nt.ambient, t));
    gl.uniform1f(U.uAmbientStrength, lerp(d.ambientStrength, nt.ambientStrength, t));
    gl.uniform1f(U.uLampStrength, lerp(d.lamp, nt.lamp, t));

    garage.lamps.forEach((p, i) => {
      lampPositions[i * 3] = p[0];
      lampPositions[i * 3 + 1] = p[1];
      lampPositions[i * 3 + 2] = p[2];
    });
    gl.uniform3fv(U.uLampPos, lampPositions);

    // لمعان اللمبات والكشافات بيعتمد على الوقت
    MATS.lampGlass.emissive = lerp(0.12, 1.0, t);
    MATS.headlight.emissive = lerp(0.2, 0.95, t);
    MATS.taillight.emissive = lerp(0.25, 0.9, t);

    drawList.length = 0;
    triangles = 0; drawCalls = 0;
    collect(sceneRoot, null);

    // الأول: الأجسام المعتمة
    for (let i = 0; i < drawList.length; i++) {
      if (!drawList[i].node.material.transparent) drawItem(drawList[i]);
    }

    // بعدين: الشفاف (الظلال والأرقام) مرتبة من الأبعد للأقرب
    const transparent = drawList.filter(it => it.node.material.transparent).sort((a, b) => b.dist - a.dist);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (let i = 0; i < transparent.length; i++) drawItem(transparent[i]);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /* ==========================================================
     9) الواجهة
     ========================================================== */
  function buildSpotCards() {
    freeTotalEl.textContent = SPOT_COUNT;
    document.getElementById('maxKey').textContent = Math.min(SPOT_COUNT, 9);
    capBar.innerHTML = '';
    spotsRight.innerHTML = '';
    spotsLeft.innerHTML = '';

    for (let i = 0; i < SPOT_COUNT; i++) {
      const dot = document.createElement('span');
      dot.className = 'cap-dot';
      dot.id = 'capDot' + i;
      capBar.appendChild(dot);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'spot-card';
      card.id = 'spotCard' + i;
      card.innerHTML =
        '<div class="spot-head"><span class="spot-num">مكان ' + (i + 1) + '</span><span class="spot-led"></span></div>' +
        '<div class="spot-state">متاح</div><div class="spot-hint">اضغط للدخول</div>';
      card.addEventListener('click', () => {
        if (spotOwner[i]) exitCar(i); else enterCar(i);
      });
      (i < Math.ceil(SPOT_COUNT / 2) ? spotsRight : spotsLeft).appendChild(card);
    }
  }

  function updateHUD() {
    const occupied = spotOwner.filter(Boolean).length;
    freeEl.textContent = SPOT_COUNT - occupied;
    occupiedEl.textContent = occupied;

    for (let i = 0; i < SPOT_COUNT; i++) {
      const dot = document.getElementById('capDot' + i);
      const card = document.getElementById('spotCard' + i);
      const car = spotOwner[i];
      const stateEl = card.querySelector('.spot-state');
      const hintEl = card.querySelector('.spot-hint');
      const led = card.querySelector('.spot-led');

      dot.classList.toggle('occupied', !!car);
      card.classList.remove('occupied', 'moving');
      led.style.background = '';
      led.style.boxShadow = '';

      if (!car) {
        stateEl.textContent = 'متاح';
        hintEl.textContent = i < 9 ? 'اضغط أو ' + (i + 1) : 'اضغط للدخول';
      } else if (car.state === 'parked') {
        card.classList.add('occupied');
        stateEl.textContent = 'مشغول';
        hintEl.textContent = 'اضغط للخروج';
        const c = car.node.children[0].material.color;
        led.style.background = 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')';
        led.style.boxShadow = '0 0 9px ' + led.style.background;
      } else {
        card.classList.add('moving');
        stateEl.textContent = car.state === 'entering' ? 'جاري الدخول...' : 'جاري الخروج...';
        hintEl.textContent = car.state === 'entering' ? 'في الطريق للمكان' : 'راجعة للبوابة';
      }
    }
  }

  /* ==========================================================
     10) التحكم بالماوس ولوحة المفاتيح
     ========================================================== */
  let dragging = false, lastX = 0, lastY = 0;

  canvas.addEventListener('pointerdown', e => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.classList.add('dragging');
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    cam.targetYaw -= dx * 0.006;
    cam.targetPitch = clamp(cam.targetPitch + dy * 0.005, 0.06, 1.52);
  });

  canvas.addEventListener('pointerup', e => {
    dragging = false;
    canvas.classList.remove('dragging');
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    cam.targetDist = clamp(cam.targetDist * Math.exp(e.deltaY * 0.0012), 9, 78);
  }, { passive: false });

  canvas.addEventListener('dblclick', () => setView('default'));

  function setView(name) {
    const v = VIEWS[name];
    cam.targetYaw = cam.yaw + angleDelta(cam.yaw, v.yaw);
    cam.targetPitch = v.pitch;
    cam.targetDist = v.dist;
    document.querySelectorAll('.cam-presets .chip-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === name);
    });
  }

  document.querySelectorAll('.cam-presets .chip-btn').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  document.getElementById('enterBtn').addEventListener('click', () => enterCar());
  document.getElementById('exitBtn').addEventListener('click', exitFirstCar);
  document.getElementById('resetCamBtn').addEventListener('click', () => setView('default'));

  const themeBtn = document.getElementById('themeBtn');
  const themeIcon = document.getElementById('themeIcon');
  const themeLabel = document.getElementById('themeLabel');

  function toggleTheme() {
    nightTarget = nightTarget > 0.5 ? 0 : 1;
    themeIcon.textContent = nightTarget > 0.5 ? '🌙' : '☀️';
    themeLabel.textContent = nightTarget > 0.5 ? 'الوضع الليلي' : 'الوضع النهاري';
    document.documentElement.dataset.theme = nightTarget > 0.5 ? 'dark' : 'light';
  }
  themeBtn.addEventListener('click', toggleTheme);

  window.addEventListener('keydown', e => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'e') { enterCar(); }
    else if (k === 'x') { exitFirstCar(); }
    else if (k === 'n') { toggleTheme(); }
    else if (k === 'r') { setView('default'); }
    else if (/^[1-9]$/.test(k)) {
      const idx = parseInt(k, 10) - 1;
      if (idx < SPOT_COUNT) { if (spotOwner[idx]) exitCar(idx); else enterCar(idx); }
    }
  });

  /* ==========================================================
     11) الحجم والتحميل
     ========================================================== */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 960;
    const h = canvas.clientHeight || 560;
    const nw = Math.max(1, Math.round(w * dpr));
    const nh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== nw || canvas.height !== nh) {
      canvas.width = nw;
      canvas.height = nh;
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(canvas.parentElement || canvas);
  }
  resize();

  /* ==========================================================
     12) حلقة الرسم
     ========================================================== */
  /* خطوة محاكاة واحدة — بنستخدمها في الحلقة وفي وضع ?warp= للتصوير */
  function stepSim(dt) {
    night += (nightTarget - night) * Math.min(1, dt * 3.2);
    updateCamera(dt);
    for (let i = cars.length - 1; i >= 0; i--) updateCar(cars[i], dt);
    updateGates(dt);
  }

  let last = performance.now();
  let frame = 0;

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    stepSim(dt);

    // تحديث حالة البطاقات كل شوية بدل كل فريم
    if (++frame % 6 === 0) {
      updateHUD();
      triEl.textContent = Math.round(triangles).toLocaleString('en-US');
      drawEl.textContent = drawCalls;
    }

    render();
    requestAnimationFrame(loop);
  }

  /* ==========================================================
     13) البداية
     ========================================================== */
  buildSpotCards();
  [0, 2, 5, 7, 9].forEach(placeCar);

  /* باراميترات للتصوير والتشخيص: ?view=top&day=1&dist=24 */
  const qp = new URLSearchParams(location.search);
  if (qp.has('day')) { nightTarget = 0; night = 0; themeIcon.textContent = '\u2600\ufe0f'; themeLabel.textContent = '\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0646\u0647\u0627\u0631\u064a'; document.documentElement.dataset.theme = 'light'; }
  if (qp.has('view')) {
    const v = VIEWS[qp.get('view')] || VIEWS.default;
    cam.yaw = cam.targetYaw = v.yaw;
    cam.pitch = cam.targetPitch = v.pitch;
    cam.dist = cam.targetDist = v.dist;
  }
  if (qp.has('dist')) { cam.dist = cam.targetDist = parseFloat(qp.get('dist')); }
  if (qp.get('demo') === 'exit') { exitCar(parseInt(qp.get('spot') || '0', 10)); }
  if (qp.get('demo') === 'enter') {
    if (qp.has('warp')) enterCar(3); else setTimeout(() => enterCar(3), 700);
  }
  /* ?warp=ثواني : بنقدّم المحاكاة بسرعة قبل أول فريم (مفيد للتصوير والتجربة) */
  if (qp.has('warp')) {
    const steps = Math.round(parseFloat(qp.get('warp')) * 60);
    for (let i = 0; i < steps; i++) stepSim(1 / 60);
    updateHUD();
  }
  if (qp.has('yaw')) { cam.yaw = cam.targetYaw = parseFloat(qp.get('yaw')); }
  if (qp.has('pitch')) { cam.pitch = cam.targetPitch = parseFloat(qp.get('pitch')); }
  updateHUD();
  setMessage('اضغط «دخول عربية» لإدخال عربية — اسحب بالماوس للتدوير', 'info');
  requestAnimationFrame(loop);

  // نعرض معلومات المشهد بعد أول فريم
  setTimeout(() => {
    triEl.textContent = Math.round(triangles).toLocaleString('en-US');
    drawEl.textContent = drawCalls;
  }, 300);


  window.__garage = { cars, SPOTS, enterCar, exitCar, cam, setView, toggleTheme };
})();
