/* ============================================================
   shaders.js — شادر الرؤوس وشادر البكسل (GLSL ES 1.00)
   ملحوظة: GLSL ES 1.00 بيشتغل على WebGL1 وWebGL2 الاتنين،
   فالملف واحد للاتنين.
   ============================================================ */

const SHADERS = {

  vertex: `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUV;

    uniform mat4 uModel;        // مصفوفة الموديل: من إحداثيات الجسم للعالم
    uniform mat4 uView;         // مصفوفة الكاميرا: من العالم لكاميرا
    uniform mat4 uProj;         // مصفوفة المنظور: من الكاميرا للشاشة
    uniform mat3 uNormalMatrix; // معكوس منقولة الموديل — للنورمال

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUV;

    void main() {
      vec4 world = uModel * vec4(aPosition, 1.0);
      vWorldPos = world.xyz;
      vNormal = uNormalMatrix * aNormal;
      vUV = aUV;
      gl_Position = uProj * uView * world;
    }
  `,

  fragment: `
    precision mediump float;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUV;

    uniform vec3  uBaseColor;      // لون المادة
    uniform sampler2D uTexture;    // صورة (لو uUseTexture = 1)
    uniform float uUseTexture;
    uniform vec3  uAmbientColor;   // ضوء البيئة (من كل الاتجاهات)
    uniform float uAmbientStrength;
    uniform vec3  uSunDir;         // اتجاه الشمس (الضوء الاتجاهي)
    uniform vec3  uSunColor;
    uniform float uSunStrength;
    uniform vec3  uLampPos[4];     // 4 لمبات سقف (ضوء نقطي)
    uniform float uLampStrength;
    uniform vec3  uCameraPos;
    uniform float uShininess;      // لمعان المادة
    uniform float uSpecular;       // قوة اللمعة
    uniform float uEmissive;       // إضاءة ذاتية (لمبات، كشافات)
    uniform float uAlpha;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 base = uBaseColor;
      float outAlpha = uAlpha;
      if (uUseTexture > 0.5) {
        vec4 tex = texture2D(uTexture, vUV);
        base = tex.rgb * uBaseColor;
        outAlpha = uAlpha * tex.a;   // الشفافية بتيجي من الصورة (ظل / أرقام)
      }

      vec3 V = normalize(uCameraPos - vWorldPos);
      vec3 color = base * uAmbientColor * uAmbientStrength;

      // ---- ضوء اتجاهي (الشمس بالنهار / القمر بالليل) ----
      vec3 L = normalize(-uSunDir);
      float ndl = max(dot(N, L), 0.0);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), uShininess) * uSpecular;
      color += (base * ndl + vec3(spec)) * uSunColor * uSunStrength;

      // ---- 4 لمبات نقطية (تشتغل بالليل) ----
      for (int i = 0; i < 4; i++) {
        vec3 toLamp = uLampPos[i] - vWorldPos;
        float d = length(toLamp);
        vec3 Ld = toLamp / max(d, 0.001);
        // تلاشي المسافة: كل ما بعدنا عن اللمبة الضوء يقل
        float att = 1.0 / (1.0 + 0.10 * d + 0.035 * d * d);
        float nl = max(dot(N, Ld), 0.0);
        vec3 Hh = normalize(Ld + V);
        float sp = pow(max(dot(N, Hh), 0.0), uShininess) * uSpecular;
        color += (base * nl + vec3(sp)) * att * uLampStrength * vec3(1.0, 0.93, 0.8);
      }

      // ---- إضاءة ذاتية ----
      color += base * uEmissive;

      gl_FragColor = vec4(color, outAlpha);
    }
  `
};

/* ============================================================
   شادر السماء — بيترسم كأول حاجة في المشهد (خلفية ثلاثية الأبعاد)
   الشعاع بيتحسب من اتجاه الكاميرا الفعلي (عكس مصفوفة View×Proj)،
   فالسما بتتحرك مع تدوير الكاميرا. تدرّج لوني بسيط + نجوم نقاط.
   ============================================================ */
const SKY_SHADERS = {

  vertex: `
    attribute vec2 aPos;
    varying vec2 vNdc;
    void main() {
      vNdc = aPos;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `,

  fragment: `
    precision mediump float;

    varying vec2 vNdc;

    uniform mat4  uInvVP;        // معكوس (Projection × View)
    uniform float uNight;        // 1 = ليل، 0 = نهار
    uniform vec3  uDayHorizon;
    uniform vec3  uDayZenith;
    uniform vec3  uNightHorizon;
    uniform vec3  uNightZenith;

    // رقم عشوائي ثابت لكل خلية (دالة hash بسيطة)
    float hash2(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      // الشعاع: بنفك نقطتين على نفس البكسل (قريب/بعيد) ونطرحهم
      vec4 p0 = uInvVP * vec4(vNdc, -1.0, 1.0);
      vec4 p1 = uInvVP * vec4(vNdc,  1.0, 1.0);
      vec3 dir = normalize(p1.xyz / p1.w - p0.xyz / p0.w);

      float up = clamp(dir.y, -1.0, 1.0);
      float h = clamp(up * 6.0 + 0.06, 0.0, 1.0);

      // ---- تدرّج لوني بسيط بين لون الأفق ولون السما ----
      vec3 dayCol   = mix(uDayHorizon, uDayZenith, pow(h, 0.85));
      vec3 nightCol = mix(uNightHorizon, uNightZenith, pow(h, 0.7));
      vec3 col = mix(dayCol, nightCol, uNight);

      // ---- نجوم بسيطة: نقطة في كل خلية لو رقم الخلية كبير ----
      vec2 sph = vec2(atan(dir.z, dir.x) / 6.2831853, asin(up) / 3.1415926);
      vec2 g = sph * vec2(120.0, 70.0);
      vec2 cell = floor(g);
      vec2 f = fract(g) - 0.5;
      float star = step(0.965, hash2(cell)) * smoothstep(0.16, 0.02, length(f));
      float aboveHorizon = smoothstep(0.0, 0.08, up);
      col += vec3(0.95, 0.97, 1.0) * star * uNight * aboveHorizon;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};
