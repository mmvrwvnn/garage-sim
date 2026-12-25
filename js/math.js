/* ============================================================
   math.js — رياضيات المصفوفات والمتجهات (مكتوبة يدوياً)
   كل المصفوفات 4x4 مخزنة عمودياً (column-major) زي ما WebGL بيحب،
   وبنفس ترتيب gl-matrix: العنصر m[col*4 + row].
   ============================================================ */

const M4 = {
  create() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  },

  identity(out) {
    out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = 1; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = 1; out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  },

  /* out = a * b  (الترتيب مهم: التحويل b بيتطبق الأول) */
  multiply(out, a, b) {
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        out[c * 4 + r] = s;
      }
    }
    return out;
  },

  translation(out, x, y, z) {
    M4.identity(out);
    out[12] = x; out[13] = y; out[14] = z;
    return out;
  },

  scaling(out, x, y, z) {
    M4.identity(out);
    out[0] = x; out[5] = y; out[10] = z;
    return out;
  },

  rotationX(out, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    M4.identity(out);
    out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
    return out;
  },

  rotationY(out, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    M4.identity(out);
    out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
    return out;
  },

  rotationZ(out, rad) {
    const c = Math.cos(rad), s = Math.sin(rad);
    M4.identity(out);
    out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
    return out;
  },

  /* منظور (perspective) — نفس معادلة gluPerspective */
  perspective(out, fovyRad, aspect, near, far) {
    const f = 1 / Math.tan(fovyRad / 2);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) / (near - far); out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) / (near - far); out[15] = 0;
    return out;
  },

  /* كاميرا lookAt: بتحول إحداثيات العالم لإحداثيات الكاميرا */
  lookAt(out, eye, center, up) {
    const zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    const fz = [zx / len, zy / len, zz / len];

    let sx = up[1] * fz[2] - up[2] * fz[1];
    let sy = up[2] * fz[0] - up[0] * fz[2];
    let sz = up[0] * fz[1] - up[1] * fz[0];
    len = Math.hypot(sx, sy, sz) || 1;
    const fx = [sx / len, sy / len, sz / len];

    // المتجه الرأسي للكاميرا = fz × fx
    const uy0 = fz[1] * fx[2] - fz[2] * fx[1];
    const uy1 = fz[2] * fx[0] - fz[0] * fx[2];
    const uy2 = fz[0] * fx[1] - fz[1] * fx[0];

    out[0] = fx[0]; out[1] = uy0; out[2] = fz[0]; out[3] = 0;
    out[4] = fx[1]; out[5] = uy1; out[6] = fz[1]; out[7] = 0;
    out[8] = fx[2]; out[9] = uy2; out[10] = fz[2]; out[11] = 0;
    out[12] = -(fx[0] * eye[0] + fx[1] * eye[1] + fx[2] * eye[2]);
    out[13] = -(uy0 * eye[0] + uy1 * eye[1] + uy2 * eye[2]);
    out[14] = -(fz[0] * eye[0] + fz[1] * eye[1] + fz[2] * eye[2]);
    out[15] = 1;
    return out;
  },

  /* معكوس المصفوفة — بنحتاجه بس لو حبينا نرجع من الشاشة للعالم */
  invert(out, a) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return M4.identity(out);
    det = 1 / det;

    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  },

  /* مصفوفة الإضاءة: معكوس منقولة الجزء 3x3 من الموديل
     (لأن الإضاءة بتتحسب على النورمال مش على المكان) */
  normalMatrix(out3, model) {
    const a00 = model[0], a01 = model[1], a02 = model[2];
    const a10 = model[4], a11 = model[5], a12 = model[6];
    const a20 = model[8], a21 = model[9], a22 = model[10];

    const b01 = a22 * a11 - a12 * a21;
    const b11 = -a22 * a10 + a12 * a20;
    const b21 = a21 * a10 - a11 * a20;

    let det = a00 * b01 + a01 * b11 + a02 * b21;
    if (!det) { out3[0] = 1; out3[1] = 0; out3[2] = 0; out3[3] = 0; out3[4] = 1; out3[5] = 0; out3[6] = 0; out3[7] = 0; out3[8] = 1; return out3; }
    det = 1 / det;

    out3[0] = b01 * det;
    out3[1] = (-a22 * a01 + a02 * a21) * det;
    out3[2] = (a12 * a01 - a02 * a11) * det;
    out3[3] = b11 * det;
    out3[4] = (a22 * a00 - a02 * a20) * det;
    out3[5] = (-a12 * a00 + a02 * a10) * det;
    out3[6] = b21 * det;
    out3[7] = (-a21 * a00 + a01 * a20) * det;
    out3[8] = (a11 * a00 - a01 * a10) * det;
    return out3;
  },

  /* تركيب تحويل كامل: T * Ry * Rx * Rz * S */
  compose(out, pos, rot, scale) {
    const t = M4._t, ry = M4._ry, rx = M4._rx, rz = M4._rz, s = M4._s, tmp = M4._tmp;
    M4.translation(t, pos[0], pos[1], pos[2]);
    M4.rotationY(ry, rot[1]);
    M4.rotationX(rx, rot[0]);
    M4.rotationZ(rz, rot[2]);
    M4.scaling(s, scale[0], scale[1], scale[2]);

    M4.multiply(tmp, t, ry);
    M4.multiply(out, tmp, rx);
    M4.multiply(tmp, out, rz);
    M4.multiply(out, tmp, s);
    return out;
  },

  transformPoint(out3, m, p) {
    const x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    out3[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    out3[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    out3[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
    return out3;
  }
};

/* مخازن مؤقتة عشان منعملش allocations كل فريم */
M4._t = new Float32Array(16);
M4._ry = new Float32Array(16);
M4._rx = new Float32Array(16);
M4._rz = new Float32Array(16);
M4._s = new Float32Array(16);
M4._tmp = new Float32Array(16);

const V3 = {
  sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; },
  add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; },
  scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; },
  dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; },
  cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  },
  length(a) { return Math.hypot(a[0], a[1], a[2]); },
  normalize(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
};

/* أدوات مساعدة */
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
/* فرق زوايا مختصر في المدى [-PI, PI] — عشان العربية تلف من أقرب ناحية */
function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}
