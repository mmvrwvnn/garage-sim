/* ============================================================
   geometry.js — بناء الأشكال الهندسية كبيانات خام (vertices)
   كل شكل بيرجع: positions + normals + uvs + indices
   وكل الرؤوس بالترتيب CCW عشان الـ back-face culling يشتغل صح.
   ============================================================ */

const Geometry = {

  /* مكعب وحدة من -1 لـ 1 — بنعمله scale في الـ model matrix
     عشان نطلع منه أي صندوق (حيطة، عربية، عمود...) */
  cube() {
    const positions = [], normals = [], uvs = [], indices = [];
    const faces = [
      // [النورمال, 4 رؤوس بالترتيب CCW من بره]
      { n: [0, 0, 1],  v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },     // +Z
      { n: [0, 0, -1], v: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] }, // -Z
      { n: [1, 0, 0],  v: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },     // +X
      { n: [-1, 0, 0], v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] }, // -X
      { n: [0, 1, 0],  v: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },     // +Y
      { n: [0, -1, 0], v: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }  // -Y
    ];
    const faceUV = [[0, 1], [1, 1], [1, 0], [0, 0]];

    faces.forEach((f, fi) => {
      const base = fi * 4;
      f.v.forEach((p, i) => {
        positions.push(p[0], p[1], p[2]);
        normals.push(f.n[0], f.n[1], f.n[2]);
        uvs.push(faceUV[i][0], faceUV[i][1]);
      });
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices)
    };
  },

  /* مستطيل أفقي في مستوى XZ، نورماله +Y (أرضية، علامات، ظلال) */
  plane() {
    return {
      positions: new Float32Array([
        -1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1
      ]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      uvs: new Float32Array([0, 0, 0, 1, 1, 1, 1, 0]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3])
    };
  },

  /* مستطيل رأسي في مستوى XY، نورماله +Z (لوحات، إعلانات) */
  quadZ() {
    return {
      positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
      normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
      // ملحوظة: v مقلوب (1 - v) عشان الصورة المرفوعة من canvas تطلع مش مقلوبة
      uvs: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3])
    };
  },

  /* أسطوانة محورها على X — دي عجلة العربية.
     المحور على X عشان نلفها حوالين نفس المحور (rotation.x) = دوران العجلة */
  cylinderX(segments = 20, radius = 1, halfLength = 1) {
    const positions = [], normals = [], uvs = [], indices = [];
    const step = (Math.PI * 2) / segments;

    // السطح الجانبي
    for (let i = 0; i <= segments; i++) {
      const a = i * step;
      const cy = Math.cos(a), cz = Math.sin(a);
      // حلقة عند -X وحلقة عند +X
      positions.push(-halfLength, cy * radius, cz * radius);
      normals.push(0, cy, cz);
      uvs.push(i / segments, 0);
      positions.push(halfLength, cy * radius, cz * radius);
      normals.push(0, cy, cz);
      uvs.push(i / segments, 1);
    }
    for (let i = 0; i < segments; i++) {
      const b = i * 2;
      indices.push(b, b + 2, b + 3, b, b + 3, b + 1);
    }

    // غطا +X
    const capStart = positions.length / 3;
    positions.push(halfLength, 0, 0);
    normals.push(1, 0, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i <= segments; i++) {
      const a = i * step;
      positions.push(halfLength, Math.cos(a) * radius, Math.sin(a) * radius);
      normals.push(1, 0, 0);
      uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 1; i <= segments; i++) {
      indices.push(capStart, capStart + i, capStart + i + 1);
    }

    // غطا -X — نفس اتجاه الزوايا الموجب، وترتيب المثلث معكوس
    // (لفّين كانوا بيلغوا بعض: الزاوية بالسالب + العكس = النورمال طلع +X
    //  فالوش كان بيتشال بالـ culling والعجلة تبان مقصوصة من الجنب ده)
    const capStart2 = positions.length / 3;
    positions.push(-halfLength, 0, 0);
    normals.push(-1, 0, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i <= segments; i++) {
      const a = i * step;
      positions.push(-halfLength, Math.cos(a) * radius, Math.sin(a) * radius);
      normals.push(-1, 0, 0);
      uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 1; i <= segments; i++) {
      indices.push(capStart2, capStart2 + i + 1, capStart2 + i);
    }

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices)
    };
  }
};
