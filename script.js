const vsSource = `
  attribute vec2 p;
  void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const fsSource = `
  precision highp float;
  uniform vec2 u_res;
  uniform float u_time;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  float gnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float a = dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
    float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 0.5 + 0.5;
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 6; i++) {
      v += a * gnoise(p);
      p = rot * p * 2.03 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  float starLayer(vec2 uv, float scale, float t) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    float n = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);

    if (n < 0.94) return 0.0;

    vec2 offset = (vec2(fract(n * 17.3), fract(n * 41.9)) - 0.5) * 0.45;
    vec2 d = gv - offset;
    float dist = length(d);

    float edgeMask = smoothstep(0.5, 0.22, max(abs(gv.x), abs(gv.y)));

    float core = smoothstep(0.09, 0.0, dist);
    float halo = exp(-dist * 26.0) * 0.45;
    float flare = exp(-abs(d.y) * 65.0) * exp(-abs(d.x) * 7.5) * step(0.982, n) * 0.7;

    float twinkle = 0.7 + 0.3 * sin(t * 1.8 + n * 62.8);
    return (core + halo + flare) * twinkle * edgeMask;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
    float t = u_time * 0.04;

    vec2 q = vec2(
      fbm(uv * 1.35 + vec2(t, -t * 0.6)),
      fbm(uv * 1.35 + vec2(5.2, 1.3) - vec2(t * 0.4, -t * 0.5))
    );

    vec2 r = vec2(
      fbm(uv * 1.9 + 2.4 * q + vec2(1.7, 9.2) + t * 0.35),
      fbm(uv * 1.9 + 2.4 * q + vec2(8.3, 2.8) - t * 0.25)
    );

    float f = fbm(uv * 1.6 + 2.2 * r);
    float nebula = smoothstep(0.28, 0.92, f);

    vec3 darkSpace = vec3(0.015, 0.006, 0.035);
    vec3 deepViolet = vec3(0.32, 0.05, 0.62);
    vec3 brightMagenta = vec3(0.88, 0.22, 0.95);
    vec3 softCore = vec3(0.95, 0.82, 1.0);

    vec3 col = mix(darkSpace, deepViolet, smoothstep(0.15, 0.72, nebula));
    col = mix(col, brightMagenta, pow(nebula, 2.4) * 0.72);
    col += softCore * pow(clamp(r.x * nebula, 0.0, 1.0), 4.0) * 0.35;

    float stars = 0.0;
    stars += starLayer(uv * 0.9 + q * 0.03, 28.0, u_time) * 0.85;
    stars += starLayer(uv * 1.2 - r * 0.02, 52.0, u_time) * 0.55;

    col += vec3(0.92, 0.86, 1.0) * stars;

    float vig = smoothstep(1.35, 0.25, length(uv * vec2(0.85, 1.05)));
    col *= mix(0.25, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

function initNebula(canvasId, timeOffset = 0) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) return;

  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSource));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  }

  resize();
  window.addEventListener("resize", resize);

  const start = performance.now();
  function render(now) {
    gl.uniform1f(uTime, (now - start) * 0.001 + timeOffset);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}

initNebula("nebula-canvas", 0);
initNebula("about-nebula-canvas", 17.5);

const WHATSAPP_NUMBER = "966508922074"; // رقمك بصيغة دولية بدون +

const contactForm = document.querySelector(".contact-form");
if (contactForm) {
  contactForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = document.getElementById("contact-name")?.value.trim() || "";
    const message = document.getElementById("contact-message")?.value.trim() || "";

    const text = `رسالة من موقع SubremLine\nالاسم: ${name}\nالرسالة: ${message}`;
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  });
}
const navToggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');

if (navToggle && navLinks) {
  const icon = navToggle.querySelector('i');

  navToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(isOpen));

    if (icon) {
      icon.classList.toggle('fa-bars', !isOpen);
      icon.classList.toggle('fa-xmark', isOpen);
    }
  });

  navLinks.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');

      if (icon) {
        icon.classList.add('fa-bars');
        icon.classList.remove('fa-xmark');
      }
    });
  });
}