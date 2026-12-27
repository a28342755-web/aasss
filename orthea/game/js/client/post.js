// WebGL post-processing for the pixel scene: crisp nearest-neighbour upscale of the pixel art, soft two-level bloom on
// bright light, cinematic grading (lift / gamma / gain, saturation, contrast), vignette, film grain, and transient hit
// effects (flash, chromatic aberration, zoom punch, comic impact frame). Returns false from init() when WebGL is unavailable so the renderer
// falls back to a plain canvas.
var O = globalThis.O || (globalThis.O = {});

O.post = (function () {
  var gl = null, cv = null, P = {}, sceneTex = null, quad = null, fb = [], sw = 0, sh = 0;
  var VS = 'attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  var BRIGHT = 'precision mediump float; varying vec2 v; uniform sampler2D t; uniform float th;' +
    'void main(){ vec3 c = texture2D(t, v).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(c * smoothstep(th, th + 0.2, l), 1.0); }';
  var BLUR = 'precision mediump float; varying vec2 v; uniform sampler2D t; uniform vec2 d;' +
    'void main(){ vec3 c = texture2D(t, v).rgb * 0.227; c += (texture2D(t, v + d * 1.385).rgb + texture2D(t, v - d * 1.385).rgb) * 0.316;' +
    ' c += (texture2D(t, v + d * 3.231).rgb + texture2D(t, v - d * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }';
  var FINAL = [
    'precision mediump float; varying vec2 v; uniform sampler2D s, b1, b2; uniform vec2 res, zc;',
    'uniform float time, bloom, sat, con, vig, grain, ca, flash, zoom, ink; uniform vec3 lift, gain, gam, tint;',
    'vec3 grade(vec3 c){ c = pow(max(c, 0.0), gam); c = c * gain + lift * (1.0 - c); float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, sat); return (c - 0.5) * con + 0.5; }',
    'vec3 px(vec2 uv){ return texture2D(s, (floor(uv * res) + 0.5) / res).rgb; }', // snap to texel centres: crisp pixels at any scale
    'void main(){',
    '  vec2 uv = (v - zc) / zoom + zc;',
    '  vec3 c = px(uv);',
    '  if (ca > 0.001) { vec2 dd = (uv - 0.5) * ca * 0.012; c.r = px(uv + dd).r; c.b = px(uv - dd).b; }',
    '  c += (texture2D(b1, uv).rgb * 0.55 + texture2D(b2, uv).rgb * 0.9) * bloom * (1.0 - min(c, 1.0) * 0.85);',
    '  c = grade(c) * tint;',
    '  vec2 q = v - 0.5; c *= 1.0 - vig * dot(q, q) * 1.7;',
    '  if (ink > 0.5) { float l = dot(c, vec3(0.299, 0.587, 0.114));', // comic impact frame: paper and ink, only true reds (not wood or skin) kept as the spot colour
    '    c = c.r - max(c.g, c.b) > 0.4 ? vec3(0.86, 0.07, 0.11) : vec3(0.98, 0.95, 0.88) * step(0.36, l); }',
    '  c += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;',
    '  gl_FragColor = vec4(mix(c, vec3(1.0), flash), 1.0);',
    '}'].join('\n');

  function compile(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  function program(fs) {
    var v = compile(gl.VERTEX_SHADER, VS), f = compile(gl.FRAGMENT_SHADER, fs); if (!v || !f) return null;
    var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    p.u = {}; return p;
  }
  function tex(filter) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(w, h) {
    var t = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { f: f, t: t, w: w, h: h };
  }
  function init(canvas, forced) { // forced: the player asks for it, so even where there is no graphics chip and it takes 50 to 100 ms a picture
    if (gl) return true;
    cv = canvas;
    try { gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    var who = gl && !forced && gl.getExtension('WEBGL_debug_renderer_info');
    if (who && /swiftshader|llvmpipe|basic render|software/i.test(gl.getParameter(who.UNMASKED_RENDERER_WEBGL))) gl = null;
    if (!gl) return false;
    P.bright = program(BRIGHT); P.blur = program(BLUR); P.final = program(FINAL);
    if (!P.bright || !P.blur || !P.final) { gl = null; return false; }
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    sceneTex = tex(gl.NEAREST);
    return true;
  }
  function run(p, out, texs, uni) {
    gl.useProgram(p);
    if (out) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.f); gl.viewport(0, 0, out.w, out.h); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); }
    var unit = 0;
    for (var k in texs) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texs[k]); gl.uniform1i(loc(p, k), unit); unit++; }
    for (var n in uni) { var v = uni[n], l = loc(p, n); if (l == null) continue; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else gl.uniform3fv(l, v); }
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function loc(p, n) { if (!(n in p.u)) p.u[n] = gl.getUniformLocation(p, n); return p.u[n]; }
  function frame(src, g) {
    if (!gl) return;
    if (sw !== src.width || sh !== src.height) { sw = src.width; sh = src.height; fb = [target(sw >> 1, sh >> 1), target(sw >> 1, sh >> 1), target(sw >> 2, sh >> 2), target(sw >> 2, sh >> 2)]; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    // bloom: bright pass at 1/2, blurred; then 1/4 for a wide soft halo
    run(P.bright, fb[0], { t: sceneTex }, { th: g.th });
    run(P.blur, fb[1], { t: fb[0].t }, { d: [1 / fb[0].w, 0] });
    run(P.blur, fb[0], { t: fb[1].t }, { d: [0, 1 / fb[1].h] });
    run(P.blur, fb[2], { t: fb[0].t }, { d: [2 / fb[0].w, 0] });
    run(P.blur, fb[3], { t: fb[2].t }, { d: [0, 1 / fb[2].h] });
    run(P.blur, fb[2], { t: fb[3].t }, { d: [1.6 / fb[3].w, 0] });
    run(P.blur, fb[3], { t: fb[2].t }, { d: [0, 1.6 / fb[2].h] });
    run(P.final, null, { s: sceneTex, b1: fb[0].t, b2: fb[3].t }, { res: [sw, sh], zc: g.zc || [0.5, 0.5], time: g.time % 100, bloom: g.bloom, sat: g.sat, con: g.con,
      vig: g.vig, grain: g.grain, ca: g.ca || 0, flash: g.flash || 0, zoom: g.zoom || 1, ink: g.ink || 0, lift: g.lift, gain: g.gain, gam: g.gam, tint: g.tint });
  }
  return { init: init, frame: frame, ok: function () { return !!gl; } };
})();
