/* ============================================================
   scene.js — كل حاجة عن المشهد: التخطيط، المواد، الملمس،
   وبناء الجراج والعربيات والبوابات كشجرة nodes.
   ============================================================ */

/* ---------- تخطيط الجراج (كل الوحدات بالمتر) ---------- */
const LAYOUT = {
  BAY_W: 3.2,          // عرض المكان
  BAY_D: 5.6,          // عمق المكان
  BAY_XS: [-8.6, -5.2, -1.8, 1.8, 5.2, 8.6],
  ROW_Z: { back: -6.9, front: 6.9 },   // مركز صف الركن البعيد والقريب
  LANE_Z: 0,           // حارة السير في النص
  GATE_X: { entry: -15.5, exit: 15.5 },
  GATE_HALF_W: 2.3,
  FLOOR_HALF_X: 16.5,
  FLOOR_HALF_Z: 11,
  WALL_H: 1.15,
  LAMP_Y: 4.3
};

const SPOTS = (() => {
  const out = [];
  for (let i = 0; i < 12; i++) {
    const row = i < 6 ? 'back' : 'front';
    out.push({
      index: i,
      row,
      x: LAYOUT.BAY_XS[i % 6],
      z: LAYOUT.ROW_Z[row],
      // اتجاه ركن العربية: البعيد وشه بيقابل الحيطة، القريب وشه للباب
      yaw: row === 'back' ? Math.PI : 0
    });
  }
  return out;
})();

/* ---------- المواد ---------- */
function material(o) {
  return Object.assign({
    color: [0.7, 0.7, 0.7],
    texture: null,
    useTexture: 0,
    shininess: 32,
    specular: 0.15,
    emissive: 0,
    transparent: false,
    alpha: 1
  }, o);
}

const MATS = {
  asphalt:    material({ color: [0.42, 0.45, 0.50], texture: 'asphalt', useTexture: 1, shininess: 12, specular: 0.06 }),
  outside:    material({ color: [0.44, 0.58, 0.40], texture: 'asphalt', useTexture: 1, shininess: 8, specular: 0.03 }),
  concrete:   material({ color: [0.72, 0.73, 0.76], texture: 'concrete', useTexture: 1, shininess: 18, specular: 0.08 }),
  pillar:     material({ color: [0.66, 0.67, 0.70], texture: 'concrete', useTexture: 1, shininess: 16, specular: 0.07 }),
  line:       material({ color: [0.95, 0.96, 0.97], emissive: 0.16, shininess: 20, specular: 0.1 }),
  lineYellow: material({ color: [0.98, 0.80, 0.28], emissive: 0.18 }),
  steel:      material({ color: [0.58, 0.61, 0.66], shininess: 46, specular: 0.4 }),
  darkSteel:  material({ color: [0.22, 0.24, 0.28], shininess: 40, specular: 0.3 }),
  glass:      material({ color: [0.20, 0.27, 0.36], shininess: 110, specular: 0.95 }),
  tire:       material({ color: [0.075, 0.078, 0.09], shininess: 14, specular: 0.12 }),
  rim:        material({ color: [0.62, 0.64, 0.68], shininess: 90, specular: 0.5 }),
  headlight:  material({ color: [1.0, 0.96, 0.86], emissive: 0.85, shininess: 80, specular: 0.7 }),
  taillight:  material({ color: [1.0, 0.24, 0.20], emissive: 0.75 }),
  lampGlass:  material({ color: [1.0, 0.97, 0.88], emissive: 1.0 }),
  barrier:    material({ color: [0.86, 0.20, 0.18], shininess: 30, specular: 0.2 }),
  barrierW:   material({ color: [0.97, 0.97, 0.97], emissive: 0.1 }),
  foliage:    material({ color: [0.16, 0.32, 0.20], shininess: 10, specular: 0.05 }),
  trunk:      material({ color: [0.28, 0.20, 0.14] }),
  signFrame:  material({ color: [0.30, 0.33, 0.38], shininess: 30, specular: 0.25 })
};

const CAR_COLORS = ['#e63946', '#2563eb', '#f59e0b', '#8b5cf6', '#14b8a6', '#ec4899', '#e2e8f0', '#0ea5e9'];

/* ---------- نظام الـ nodes ---------- */
function node(o) {
  return Object.assign({
    name: '',
    mesh: null,          // اسم الشكل في geometry
    material: null,
    pos: [0, 0, 0],
    rot: [0, 0, 0],
    scale: [1, 1, 1],
    children: [],
    visible: true,
    world: M4.create()
  }, o);
}

function addChild(parent, child) {
  parent.children.push(child);
  return child;
}

/* ---------- توليد الملمس بالـ canvas 2D ---------- */
const Textures = {
  /* أسفلت: لون غامق + حبيبات عشوائية + شقوق خفيفة */
  asphalt(size = 512) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#5c6169';
    g.fillRect(0, 0, size, size);

    for (let i = 0; i < size * 22; i++) {
      const v = 60 + Math.random() * 90;
      g.fillStyle = `rgba(${v},${v + 4},${v + 10},${0.10 + Math.random() * 0.22})`;
      g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    // خطوط خفيفة زي وصلات الخرسانة
    g.strokeStyle = 'rgba(35,38,44,0.30)';
    g.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      g.beginPath(); g.moveTo(0, (size / 4) * i); g.lineTo(size, (size / 4) * i); g.stroke();
      g.beginPath(); g.moveTo((size / 4) * i, 0); g.lineTo((size / 4) * i, size); g.stroke();
    }
    return c;
  },

  concrete(size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#b9bcc2';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < size * 14; i++) {
      const v = 140 + Math.random() * 90;
      g.fillStyle = `rgba(${v},${v},${v + 6},${0.08 + Math.random() * 0.16})`;
      g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    return c;
  },

  /* ظل ناعم تحت العربية */
  shadow(size = 128) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
    grd.addColorStop(0, 'rgba(0,0,0,0.62)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.30)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    return c;
  },

  /* رقم المكان مرسوم على الأرض */
  number(n, size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.clearRect(0, 0, size, size);
    g.font = `bold ${size * 0.62}px "Segoe UI", Tahoma, Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = size * 0.045;
    g.strokeStyle = 'rgba(20,24,30,0.55)';
    g.strokeText(String(n), size / 2, size * 0.54);
    g.fillStyle = 'rgba(240,244,250,0.92)';
    g.fillText(String(n), size / 2, size * 0.54);
    return c;
  },

  /* لوحة مكتوب عليها (دخول / خروج / اسم الجراج) */
  sign(text, bg = '#1d4ed8', fg = '#ffffff', w = 512, h = 192) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 6;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // نص عربي: نخلي المتصفح يمشيه من اليمين للشمال ويرسم الحروف متوصلة.
    // نص إنجليزي: شمال لليمين عادي، مع مسافة بسيطة بين الحروف عشان يبان حاد.
    const arabic = /[\u0600-\u06FF]/.test(text);
    g.direction = arabic ? 'rtl' : 'ltr';

    // نصغّر الخط لحد ما النص كله يدخل جوه اللوحة (من غير قص من الجناب)
    const maxW = w - 56;
    const spacing = size0 => (arabic ? 0 : Math.round(size0 * 0.07));
    const setFont = size => {
      g.font = `bold ${size}px "Segoe UI", Tahoma, "Noto Sans Arabic", Arial, sans-serif`;
      if ('letterSpacing' in g) g.letterSpacing = spacing(size) + 'px';
    };
    let size = Math.round(h * (arabic ? 0.46 : 0.60));
    setFont(size);
    while (size > 12 && g.measureText(text).width > maxW) {
      size -= 2;
      setFont(size);
    }
    // المسافة اللي بعد آخر حرف بتزحزح النص شمال شوية، فبنعوّض نصها
    g.fillText(text, w / 2 + spacing(size) / 2, h / 2 + 4);
    return c;
  },

  /* سهم مرسوم على الأرض يوضح اتجاه السير */
  arrow(size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.clearRect(0, 0, size, size);
    g.fillStyle = 'rgba(240,244,250,0.85)';
    const cx = size / 2;
    g.beginPath();
    g.moveTo(cx, size * 0.12);
    g.lineTo(cx + size * 0.20, size * 0.46);
    g.lineTo(cx + size * 0.075, size * 0.46);
    g.lineTo(cx + size * 0.075, size * 0.88);
    g.lineTo(cx - size * 0.075, size * 0.88);
    g.lineTo(cx - size * 0.075, size * 0.46);
    g.lineTo(cx - size * 0.20, size * 0.46);
    g.closePath();
    g.fill();
    return c;
  }
};

/* ---------- بناء الجراج ---------- */
function buildGarage() {
  const root = node({ name: 'garage' });

  /* أرضية أسفلت خارجية كبيرة */
  addChild(root, node({
    name: 'ground', mesh: 'plane', material: MATS.outside,
    pos: [0, -0.03, 0], scale: [70, 1, 70]
  }));

  /* بلاطة الجراج */
  addChild(root, node({
    name: 'slab', mesh: 'cube', material: MATS.asphalt,
    pos: [0, -0.12, 0], scale: [LAYOUT.FLOOR_HALF_X, 0.12, LAYOUT.FLOOR_HALF_Z]
  }));

  /* طرق الأسفلت اللي بتوصل للبوابتين */
  [[-1, -22], [1, 22]].forEach(([sign, x]) => {
    addChild(root, node({
      name: 'road', mesh: 'cube', material: MATS.asphalt,
      pos: [x, -0.02, 0], scale: [6.2, 0.03, 2.8]
    }));
    for (let i = 0; i < 3; i++) {
      addChild(root, node({
        name: 'roadDash', mesh: 'cube', material: MATS.lineYellow,
        pos: [sign * (17.5 + i * 2.4), 0.02, 0], scale: [0.8, 0.005, 0.06]
      }));
    }
  });

  /* حواجز منخفضة: الخلف والأمام */
  [-1, 1].forEach(sign => {
    addChild(root, node({
      name: 'lowWall', mesh: 'cube', material: MATS.concrete,
      pos: [0, LAYOUT.WALL_H / 2, sign * (LAYOUT.FLOOR_HALF_Z - 0.35)],
      scale: [LAYOUT.FLOOR_HALF_X, LAYOUT.WALL_H / 2, 0.35]
    }));
  });

  /* حواجز الأطراف مع فتحة البوابة في النص */
  [-1, 1].forEach(sign => {
    const x = sign * (LAYOUT.FLOOR_HALF_X - 0.3);
    const segLen = (LAYOUT.FLOOR_HALF_Z - LAYOUT.GATE_HALF_W) / 2;
    [1, -1].forEach(zs => {
      addChild(root, node({
        name: 'endWall', mesh: 'cube', material: MATS.concrete,
        pos: [x, LAYOUT.WALL_H / 2, zs * (LAYOUT.GATE_HALF_W + segLen)],
        scale: [0.3, LAYOUT.WALL_H / 2, segLen]
      }));
    });
  });

  /* كاب ستانلس فوق الحيطة عشان الحواف تبان متشطبة */
  [-1, 1].forEach(sign => {
    addChild(root, node({
      name: 'wallCap', mesh: 'cube', material: MATS.steel,
      pos: [0, LAYOUT.WALL_H + 0.05, sign * (LAYOUT.FLOOR_HALF_Z - 0.35)],
      scale: [LAYOUT.FLOOR_HALF_X, 0.05, 0.38]
    }));
  });
  [-1, 1].forEach(sign => {
    const x = sign * (LAYOUT.FLOOR_HALF_X - 0.3);
    const segLen = (LAYOUT.FLOOR_HALF_Z - LAYOUT.GATE_HALF_W) / 2;
    [1, -1].forEach(zs => {
      addChild(root, node({
        name: 'wallCap', mesh: 'cube', material: MATS.steel,
        pos: [x, LAYOUT.WALL_H + 0.05, zs * (LAYOUT.GATE_HALF_W + segLen)],
        scale: [0.33, 0.05, segLen]
      }));
    });
  });

  /* كشك الحراسة عند بوابة الدخول */
  addChild(root, node({ mesh: 'cube', material: MATS.concrete, pos: [-12.9, 0.95, -4.4], scale: [1.25, 0.95, 1.25] }));
  addChild(root, node({ mesh: 'cube', material: MATS.glass, pos: [-12.9, 1.05, -4.4], scale: [1.27, 0.42, 1.27] }));
  addChild(root, node({ mesh: 'cube', material: MATS.steel, pos: [-12.9, 1.95, -4.4], scale: [1.45, 0.07, 1.45] }));

  /* أعمدة الإنارة الأربعة */
  const lamps = [];
  [[-12.6, -8.6], [12.6, -8.6], [-12.6, 8.6], [12.6, 8.6]].forEach(([x, z]) => {
    addChild(root, node({
      name: 'lampPole', mesh: 'cube', material: MATS.pillar,
      pos: [x, LAYOUT.LAMP_Y / 2, z], scale: [0.22, LAYOUT.LAMP_Y / 2, 0.22]
    }));
    addChild(root, node({
      name: 'lampHead', mesh: 'cube', material: MATS.lampGlass,
      pos: [x, LAYOUT.LAMP_Y - 0.04, z], scale: [0.26, 0.07, 0.26]
    }));
    lamps.push([x, LAYOUT.LAMP_Y - 0.15, z]);
  });

  /* علامات الأماكن: خطين على الجنبين وخط في الآخر + رقم */
  const numberNodes = [];
  SPOTS.forEach(spot => {
    const zSign = spot.row === 'back' ? -1 : 1;   // اتجاه عمق المكان
    const zBack = spot.z + zSign * LAYOUT.BAY_D / 2;
    [-1, 1].forEach(s => {
      addChild(root, node({
        name: 'bayLine', mesh: 'cube', material: MATS.line,
        pos: [spot.x + s * LAYOUT.BAY_W / 2, 0.015, spot.z],
        scale: [0.05, 0.005, LAYOUT.BAY_D / 2]
      }));
    });
    addChild(root, node({
      name: 'bayBackLine', mesh: 'cube', material: MATS.line,
      pos: [spot.x, 0.015, zBack],
      scale: [LAYOUT.BAY_W / 2, 0.005, 0.05]
    }));
    // رقم المكان مرسوم على الأرض (decal شفاف)
    const num = addChild(root, node({
      name: 'bayNumber', mesh: 'plane', material: material({
        color: [1, 1, 1], texture: 'num' + (spot.index + 1), useTexture: 1,
        transparent: true, emissive: 0.25, shininess: 4, specular: 0.02
      }),
      pos: [spot.x, 0.03, spot.z + zSign * 2.25],
      scale: [0.95, 1, 0.95],
      rot: [0, spot.row === 'front' ? Math.PI : 0, 0]
    }));
    numberNodes.push(num);
  });

  /* خط منتصف الحارة (متقطع) + أسهم اتجاه */
  for (let x = -13; x <= 13; x += 2.2) {
    addChild(root, node({
      name: 'laneDash', mesh: 'cube', material: MATS.lineYellow,
      pos: [x, 0.015, LAYOUT.LANE_Z], scale: [0.7, 0.005, 0.06]
    }));
  }
  [[-9, 0.6], [9, Math.PI - 0.6]].forEach(([x, ry]) => {
    addChild(root, node({
      name: 'laneArrow', mesh: 'plane', material: material({
        color: [1, 1, 1], texture: 'arrow', useTexture: 1, transparent: true, emissive: 0.2
      }),
      pos: [x, 0.03, LAYOUT.LANE_Z - 1.6], scale: [1.1, 1, 1.6], rot: [0, ry, 0]
    }));
  });

  /* شجر بره الجراج عشان المشهد ميبقاش فاضي */
  [[-21, 8], [20, -9], [23, 6], [-22, -7]].forEach(([x, z]) => {
    addChild(root, node({ mesh: 'cube', material: MATS.trunk, pos: [x, 0.9, z], scale: [0.16, 0.9, 0.16] }));
    addChild(root, node({ mesh: 'cube', material: MATS.foliage, pos: [x, 2.2, z], scale: [1.15, 0.75, 1.15] }));
    addChild(root, node({ mesh: 'cube', material: MATS.foliage, pos: [x, 3.0, z], scale: [0.8, 0.55, 0.8] }));
  });

  /* لوحة اسم الجراج على الحيطة الأمامية */
  addChild(root, node({
    name: 'signBoard', mesh: 'quadZ', material: material({
      color: [1, 1, 1], texture: 'garageSign', useTexture: 1, emissive: 0.35, shininess: 20
    }),
    pos: [0, 2.05, LAYOUT.FLOOR_HALF_Z - 0.28], scale: [2.3, 0.62, 1]
  }));
  [-2.0, 2.0].forEach(x => addChild(root, node({
    mesh: 'cube', material: MATS.signFrame,
    pos: [x, 1.6, LAYOUT.FLOOR_HALF_Z - 0.32], scale: [0.07, 0.45, 0.07]
  })));

  /* البوابتان */
  const gates = {
    entry: buildGate(root, -1, 'دخول', '#0f766e'),
    exit: buildGate(root, 1, 'خروج', '#9f1239')
  };

  return { root, lamps, gates, numberNodes };
}

/* بوابة: عمودين + ذراع متحركة (pivot) + لوحة */
function buildGate(root, side, label, color) {
  const x = side < 0 ? LAYOUT.GATE_X.entry : LAYOUT.GATE_X.exit;
  const postZ = LAYOUT.GATE_HALF_W + 0.3;

  // عمودين على جنب فتحة البوابة
  [-1, 1].forEach(s => {
    addChild(root, node({
      name: 'gatePost', mesh: 'cube', material: MATS.steel,
      pos: [x, 1.5, s * postZ], scale: [0.14, 1.5, 0.14]
    }));
  });

  // لوحة البوابة فوق
  addChild(root, node({
    name: 'gateSign', mesh: 'quadZ', material: material({
      color: [1, 1, 1], texture: 'sign' + label, useTexture: 1, emissive: 0.35, shininess: 24
    }),
    pos: [x, 2.62, 0], scale: [0.85, 0.32, 1], rot: [0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0]
  }));
  addChild(root, node({
    name: 'gateBeam', mesh: 'cube', material: MATS.signFrame,
    pos: [x, 3.02, 0], scale: [0.1, 0.1, postZ]
  }));

  /* ذراع الحاجز: pivot عند العمود، والمكعب نفسه متزحزح لقدام
     عشان لما نلف الـ pivot الذراع تترفع زي الحاجز الحقيقي */
  const pivot = addChild(root, node({
    name: 'barrierPivot',
    pos: [x, 1.05, side < 0 ? -postZ : postZ],
    rot: [0, 0, 0]
  }));
  const armLen = LAYOUT.GATE_HALF_W + 0.2;
  const dir = side < 0 ? 1 : -1;
  addChild(pivot, node({
    mesh: 'cube', material: MATS.barrier,
    pos: [0, 0, dir * armLen], scale: [0.06, 0.06, armLen]
  }));
  // شرايط بيضا على الذراع
  for (let i = 0; i < 3; i++) {
    addChild(pivot, node({
      mesh: 'cube', material: MATS.barrierW,
      pos: [0, 0, dir * (0.5 + i * 1.35)], scale: [0.075, 0.075, 0.35]
    }));
  }

  return { x, pivot, open: 0 };
}

/* ---------- بناء عربية كاملة ---------- */
function buildCar(colorHex) {
  const body = material({
    color: hexToRgb(colorHex), shininess: 74, specular: 0.62
  });
  const root = node({ name: 'car' });

  // الشاسيه والكبوت والشنطة
  addChild(root, node({ mesh: 'cube', material: body, pos: [0, 0.62, 0], scale: [0.90, 0.30, 2.15] }));
  addChild(root, node({ mesh: 'cube', material: body, pos: [0, 0.86, 1.35], scale: [0.84, 0.10, 0.78] }));
  addChild(root, node({ mesh: 'cube', material: body, pos: [0, 0.86, -1.55], scale: [0.84, 0.10, 0.58] }));

  // الكابينة (زجاج) والسقف + الزجاج الأمامي المايل
  addChild(root, node({ mesh: 'cube', material: MATS.glass, pos: [0, 1.03, -0.18], scale: [0.80, 0.26, 1.05] }));
  addChild(root, node({ mesh: 'cube', material: body, pos: [0, 1.31, -0.20], scale: [0.84, 0.05, 1.12] }));
  addChild(root, node({ mesh: 'cube', material: MATS.glass, pos: [0, 1.00, 0.92], scale: [0.78, 0.02, 0.34], rot: [-0.62, 0, 0] }));
  addChild(root, node({ mesh: 'cube', material: MATS.glass, pos: [0, 1.00, -1.28], scale: [0.78, 0.02, 0.30], rot: [0.55, 0, 0] }));

  // أكصدامات وشبكة
  addChild(root, node({ mesh: 'cube', material: MATS.darkSteel, pos: [0, 0.44, 2.14], scale: [0.90, 0.13, 0.07] }));
  addChild(root, node({ mesh: 'cube', material: MATS.darkSteel, pos: [0, 0.44, -2.14], scale: [0.90, 0.13, 0.07] }));
  addChild(root, node({ mesh: 'cube', material: MATS.darkSteel, pos: [0, 0.66, 2.16], scale: [0.42, 0.10, 0.04] }));

  // كشافات وفلاشر
  [-0.58, 0.58].forEach(x => {
    addChild(root, node({ mesh: 'cube', material: MATS.headlight, pos: [x, 0.80, 2.15], scale: [0.20, 0.09, 0.03] }));
    addChild(root, node({ mesh: 'cube', material: MATS.taillight, pos: [x, 0.80, -2.15], scale: [0.20, 0.08, 0.03] }));
  });

  // مرايات
  [-0.96, 0.96].forEach(x => {
    addChild(root, node({ mesh: 'cube', material: body, pos: [x, 1.02, 0.72], scale: [0.10, 0.05, 0.09] }));
  });

  /* العجلات: العجلة الأمامية جوه node توجيه (steer) والبنتها
     node تانية بتلف حوالين محور X (spin) — ده الهيكل الهرمي */
  const wheels = [], steerNodes = [];
  const wheelPositions = [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]];
  wheelPositions.forEach(([x, z], i) => {
    const isFront = z > 0;
    let parent = root;
    if (isFront) {
      const steer = addChild(root, node({ name: 'steer', pos: [x, 0.34, z] }));
      steerNodes.push(steer);
      parent = steer;
    }
    const wheel = addChild(parent, node({
      name: 'wheel',
      pos: isFront ? [0, 0, 0] : [x, 0.34, z]
    }));
    addChild(wheel, node({ mesh: 'wheel', material: MATS.tire, scale: [0.13, 0.34, 0.34] }));
    addChild(wheel, node({ mesh: 'wheel', material: MATS.rim, scale: [0.138, 0.15, 0.15] }));
    wheels.push(wheel);
  });

  /* ظل ناعم تحت العربية (quad شفاف) */
  const shadow = addChild(root, node({
    mesh: 'plane', material: material({
      color: [1, 1, 1], texture: 'shadow', useTexture: 1,
      transparent: true, alpha: 1, shininess: 1, specular: 0, emissive: 0
    }),
    pos: [0, 0.035, 0], scale: [1.35, 1, 2.5]
  }));
  shadow.material.color = [0, 0, 0];

  return { root, wheels, steerNodes };
}
