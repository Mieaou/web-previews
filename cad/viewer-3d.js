// Zero-dependency offline WebGL STL Viewer (Orbit, Pan, Deep-Zoom, Finish Presets, Auto-Rotate)
// Mouse: Left-drag Orbit (or Pan when Pan mode ON), Right/Middle/Shift+drag Pan, Wheel zooms to cursor, DblClick resets.
// Touch: 1-finger Orbit (or Pan mode), 2-finger Pinch-to-Zoom + Two-Finger Pan.
(function () {
  var FINISHES = {
    ral9005: { rgb: [0.22, 0.24, 0.27], spec: 0.46, shininess: 24.0, rim: [0.68, 0.76, 0.86], rimAmt: 0.42 },
    aisi304: { rgb: [0.74, 0.77, 0.81], spec: 0.68, shininess: 56.0, rim: [0.85, 0.90, 0.96], rimAmt: 0.24 },
    galv:    { rgb: [0.56, 0.61, 0.66], spec: 0.44, shininess: 32.0, rim: [0.74, 0.80, 0.86], rimAmt: 0.22 },
    copper:  { rgb: [0.74, 0.44, 0.30], spec: 0.62, shininess: 48.0, rim: [0.95, 0.72, 0.54], rimAmt: 0.26 },
    brass:   { rgb: [0.78, 0.64, 0.34], spec: 0.62, shininess: 48.0, rim: [0.96, 0.84, 0.55], rimAmt: 0.24 },
    slate:   { rgb: [0.36, 0.42, 0.48], spec: 0.42, shininess: 30.0, rim: [0.68, 0.76, 0.86], rimAmt: 0.24 },
  };

  function parseSTL(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    var isBinary = false;
    if (arrayBuffer.byteLength >= 84) {
      var triCountCheck = dv.getUint32(80, true);
      if (arrayBuffer.byteLength === 84 + triCountCheck * 50) {
        isBinary = true;
      }
    }

    var positions, normals, triCount = 0;
    if (isBinary) {
      triCount = dv.getUint32(80, true);
      positions = new Float32Array(triCount * 9);
      normals = new Float32Array(triCount * 9);
      var off = 84;
      for (var i = 0; i < triCount; i++) {
        off += 12;
        var p = i * 9;
        var ax = dv.getFloat32(off, true), ay = dv.getFloat32(off + 4, true), az = dv.getFloat32(off + 8, true); off += 12;
        var bx = dv.getFloat32(off, true), by = dv.getFloat32(off + 4, true), bz = dv.getFloat32(off + 8, true); off += 12;
        var cx = dv.getFloat32(off, true), cy = dv.getFloat32(off + 4, true), cz = dv.getFloat32(off + 8, true); off += 14;
        positions[p] = ax; positions[p + 1] = ay; positions[p + 2] = az;
        positions[p + 3] = bx; positions[p + 4] = by; positions[p + 5] = bz;
        positions[p + 6] = cx; positions[p + 7] = cy; positions[p + 8] = cz;
        var ux = bx - ax, uy = by - ay, uz = bz - az;
        var vx = cx - ax, vy = cy - ay, vz = cz - az;
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        var l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        for (var k = 0; k < 3; k++) {
          normals[p + k * 3] = nx; normals[p + k * 3 + 1] = ny; normals[p + k * 3 + 2] = nz;
        }
      }
    } else {
      var text = new TextDecoder('utf-8').decode(arrayBuffer);
      var re = /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/g;
      var pts = [];
      var m;
      while ((m = re.exec(text)) !== null) {
        pts.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
      }
      triCount = Math.floor(pts.length / 9);
      positions = new Float32Array(pts.slice(0, triCount * 9));
      normals = new Float32Array(triCount * 9);
      for (var j = 0; j < triCount; j++) {
        var pj = j * 9;
        var x1 = positions[pj], y1 = positions[pj + 1], z1 = positions[pj + 2];
        var x2 = positions[pj + 3], y2 = positions[pj + 4], z2 = positions[pj + 5];
        var x3 = positions[pj + 6], y3 = positions[pj + 7], z3 = positions[pj + 8];
        var ux2 = x2 - x1, uy2 = y2 - y1, uz2 = z2 - z1;
        var vx2 = x3 - x1, vy2 = y3 - y1, vz2 = z3 - z1;
        var nx2 = uy2 * vz2 - uz2 * vy2, ny2 = uz2 * vx2 - ux2 * vz2, nz2 = ux2 * vy2 - uy2 * vx2;
        var l2 = Math.hypot(nx2, ny2, nz2) || 1;
        nx2 /= l2; ny2 /= l2; nz2 /= l2;
        for (var k2 = 0; k2 < 3; k2++) {
          normals[pj + k2 * 3] = nx2; normals[pj + k2 * 3 + 1] = ny2; normals[pj + k2 * 3 + 2] = nz2;
        }
      }
    }

    var minX = Infinity, minY = Infinity, minZ = Infinity;
    var maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (var t = 0; t < positions.length; t += 3) {
      var px = positions[t], py = positions[t + 1], pz = positions[t + 2];
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
    }
    var mcx = (minX + maxX) * 0.5;
    var mcy = (minY + maxY) * 0.5;
    var mcz = (minZ + maxZ) * 0.5;
    var dx = maxX - minX, dy = maxY - minY, dz = maxZ - minZ;
    var radius = Math.max(Math.hypot(dx, dy, dz) * 0.5, 1e-3);

    for (var s = 0; s < positions.length; s += 3) {
      positions[s] -= mcx;
      positions[s + 1] -= mcy;
      positions[s + 2] -= mcz;
    }

    var maxWireTris = 18000;
    var wire = new Float32Array(Math.min(triCount, maxWireTris) * 18);
    var step = Math.max(1, Math.floor(triCount / maxWireTris));
    var wOff = 0;
    for (var wi = 0; wi < triCount && wOff + 18 <= wire.length; wi += step) {
      var wp = wi * 9;
      wire[wOff++] = positions[wp]; wire[wOff++] = positions[wp + 1]; wire[wOff++] = positions[wp + 2];
      wire[wOff++] = positions[wp + 3]; wire[wOff++] = positions[wp + 4]; wire[wOff++] = positions[wp + 5];
      wire[wOff++] = positions[wp + 3]; wire[wOff++] = positions[wp + 4]; wire[wOff++] = positions[wp + 5];
      wire[wOff++] = positions[wp + 6]; wire[wOff++] = positions[wp + 7]; wire[wOff++] = positions[wp + 8];
      wire[wOff++] = positions[wp + 6]; wire[wOff++] = positions[wp + 7]; wire[wOff++] = positions[wp + 8];
      wire[wOff++] = positions[wp]; wire[wOff++] = positions[wp + 1]; wire[wOff++] = positions[wp + 2];
    }

    return {
      positions: positions,
      normals: normals,
      wire: wire.subarray(0, wOff),
      triCount: triCount,
      bounds: { dx: dx, dy: dy, dz: dz, radius: radius },
      format: isBinary ? 'Binary STL' : 'ASCII STL',
    };
  }

  function mat4Perspective(fov, aspect, near, far) {
    var f = 1.0 / Math.tan(fov / 2);
    var nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function computeBasis(eye, target, up) {
    var zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz);
    if (xl < 1e-4) {
      xx = -zz; xy = 0; xz = zx;
      xl = Math.hypot(xx, xy, xz) || 1;
    }
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return { right: [xx, xy, xz], up: [yx, yy, yz], fwd: [zx, zy, zz] };
  }

  function mat4LookAt(eye, target, up) {
    var b = computeBasis(eye, target, up);
    var xx = b.right[0], xy = b.right[1], xz = b.right[2];
    var yx = b.up[0], yy = b.up[1], yz = b.up[2];
    var zx = b.fwd[0], zy = b.fwd[1], zz = b.fwd[2];
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function mat4Mul(a, b) {
    var out = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        out[j * 4 + i] =
          a[0 * 4 + i] * b[j * 4 + 0] +
          a[1 * 4 + i] * b[j * 4 + 1] +
          a[2 * 4 + i] * b[j * 4 + 2] +
          a[3 * 4 + i] * b[j * 4 + 3];
      }
    }
    return out;
  }

  var MIN_ZOOM = 0.45;
  var MAX_ZOOM = 7.0;
  var FOV_DEG = 40;

  function Viewer3D(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.bg = opts.bg || [0.95, 0.96, 0.965, 1.0];
    this.wireColor = opts.wireColor || [0.11, 0.15, 0.19, 0.42];
    this.onStats = typeof opts.onStats === 'function' ? opts.onStats : null;
    this.onError = typeof opts.onError === 'function' ? opts.onError : null;
    this.onRotateChange = typeof opts.onRotateChange === 'function' ? opts.onRotateChange : null;

    this.yaw = Math.PI * 0.22;
    this.pitch = 0.42;
    this.zoom = 3.15;
    this.target = [0, 0, 0];
    this.panMode = false;
    this.wireframe = false;
    this.autoRotate = opts.autoRotate !== false;
    this.finish = FINISHES[opts.finish] || FINISHES.ral9005;
    this.mesh = null;
    this.pointers = new Map();
    this.lastPinch = null;
    this.lastView = 'iso';
    this.rafId = 0;
    this.lastFrameTs = 0;

    this.gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true }) ||
              canvas.getContext('experimental-webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.useGL = !!this.gl;

    if (this.useGL) this.initGL();
    this.bindEvents();
    this.resize();
    var self = this;
    window.addEventListener('resize', function () { self.resize(); });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () { self.resize(); }).observe(canvas.parentElement || canvas);
    }
    this.startLoop();
  }

  Viewer3D.FINISHES = FINISHES;

  Viewer3D.prototype.initGL = function () {
    var gl = this.gl;
    var vsSrc = [
      'attribute vec3 aPos;',
      'attribute vec3 aNorm;',
      'uniform mat4 uMVP;',
      'uniform mat4 uMV;',
      'varying vec3 vNorm;',
      'varying vec3 vViewPos;',
      'void main() {',
      '  vec4 mv = uMV * vec4(aPos, 1.0);',
      '  vViewPos = -mv.xyz;',
      '  vNorm = mat3(uMV) * aNorm;',
      '  gl_Position = uMVP * vec4(aPos, 1.0);',
      '}'
    ].join('\n');

    var fsSrc = [
      'precision mediump float;',
      'uniform vec3 uColor;',
      'uniform vec3 uRimColor;',
      'uniform float uSpec;',
      'uniform float uShininess;',
      'uniform float uRimAmt;',
      'uniform vec4 uWireColor;',
      'uniform float uWire;',
      'varying vec3 vNorm;',
      'varying vec3 vViewPos;',
      'void main() {',
      '  if (uWire > 0.5) {',
      '    gl_FragColor = uWireColor;',
      '    return;',
      '  }',
      '  vec3 N = normalize(vNorm);',
      '  if (!gl_FrontFacing) N = -N;',
      '  vec3 V = normalize(vViewPos);',
      '  vec3 L1 = normalize(vec3(0.60, 0.78, 0.62));',
      '  vec3 L2 = normalize(vec3(-0.72, 0.25, 0.55));',
      '  vec3 L3 = normalize(vec3(0.10, -0.65, -0.75));',
      '  float d1 = max(dot(N, L1), 0.0);',
      '  float d2 = max(dot(N, L2), 0.0);',
      '  float d3 = max(dot(N, L3), 0.0);',
      '  vec3 H1 = normalize(L1 + V);',
      '  vec3 H2 = normalize(L2 + V);',
      '  float s1 = pow(max(dot(N, H1), 0.0), uShininess) * uSpec;',
      '  float s2 = pow(max(dot(N, H2), 0.0), uShininess * 0.6) * (uSpec * 0.35);',
      '  float rim = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.4) * uRimAmt;',
      '  float hemi = 0.5 + 0.5 * N.y;',
      '  vec3 ambient = uColor * (0.20 + 0.14 * hemi);',
      '  vec3 col = ambient + uColor * (0.66 * d1 + 0.28 * d2 + 0.16 * d3) + vec3(s1 + s2) + uRimColor * rim;',
      '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
      '}'
    ].join('\n');

    var compile = function (type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      uMVP: gl.getUniformLocation(prog, 'uMVP'),
      uMV: gl.getUniformLocation(prog, 'uMV'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
      uRimColor: gl.getUniformLocation(prog, 'uRimColor'),
      uSpec: gl.getUniformLocation(prog, 'uSpec'),
      uShininess: gl.getUniformLocation(prog, 'uShininess'),
      uRimAmt: gl.getUniformLocation(prog, 'uRimAmt'),
      uWireColor: gl.getUniformLocation(prog, 'uWireColor'),
      uWire: gl.getUniformLocation(prog, 'uWire'),
    };
    this.posBuf = gl.createBuffer();
    this.normBuf = gl.createBuffer();
    this.wireBuf = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  };

  Viewer3D.prototype.pauseAutoRotate = function () {
    if (this.autoRotate) {
      this.autoRotate = false;
      if (this.onRotateChange) this.onRotateChange(false);
    }
  };

  Viewer3D.prototype.toggleAutoRotate = function () {
    this.autoRotate = !this.autoRotate;
    if (this.onRotateChange) this.onRotateChange(this.autoRotate);
    return this.autoRotate;
  };

  Viewer3D.prototype.startLoop = function () {
    var self = this;
    function tick(ts) {
      if (!self.lastFrameTs) self.lastFrameTs = ts;
      var dt = Math.min(0.05, (ts - self.lastFrameTs) / 1000);
      self.lastFrameTs = ts;
      if (self.autoRotate && self.mesh && self.pointers.size === 0) {
        self.yaw += dt * 0.34;
        self.render();
      }
      self.rafId = requestAnimationFrame(tick);
    }
    this.rafId = requestAnimationFrame(tick);
  };

  Viewer3D.prototype.getCameraEye = function () {
    var r = this.mesh ? this.mesh.bounds.radius : 1;
    var dist = r * this.zoom;
    return [
      this.target[0] + dist * Math.cos(this.pitch) * Math.sin(this.yaw),
      this.target[1] + dist * Math.sin(this.pitch),
      this.target[2] + dist * Math.cos(this.pitch) * Math.cos(this.yaw),
    ];
  };

  Viewer3D.prototype.panByPixels = function (dx, dy) {
    if (!this.mesh) return;
    var rect = this.canvas.getBoundingClientRect();
    var vh = Math.max(rect.height, 100);
    var dist = this.mesh.bounds.radius * this.zoom;
    var worldPerPx = (2 * dist * Math.tan((FOV_DEG * Math.PI) / 360)) / vh;
    var b = computeBasis(this.getCameraEye(), this.target, [0, 1, 0]);
    this.target[0] -= (b.right[0] * dx - b.up[0] * dy) * worldPerPx;
    this.target[1] -= (b.right[1] * dx - b.up[1] * dy) * worldPerPx;
    this.target[2] -= (b.right[2] * dx - b.up[2] * dy) * worldPerPx;
    this.render();
  };

  Viewer3D.prototype.getPinchState = function () {
    var pts = Array.from(this.pointers.values());
    if (pts.length < 2) return null;
    return {
      dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
      mx: (pts[0].x + pts[1].x) * 0.5,
      my: (pts[0].y + pts[1].y) * 0.5,
    };
  };

  Viewer3D.prototype.bindEvents = function () {
    var self = this;
    var c = this.canvas;
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    c.addEventListener('pointerdown', function (e) {
      self.pauseAutoRotate();
      var isPanDrag = self.panMode || e.button === 2 || e.button === 1 || e.shiftKey;
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, isPan: isPanDrag });
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      if (self.pointers.size === 2) self.lastPinch = self.getPinchState();
    });

    c.addEventListener('pointermove', function (e) {
      if (!self.pointers.has(e.pointerId)) return;
      var prev = self.pointers.get(e.pointerId);
      var cur = { x: e.clientX, y: e.clientY, isPan: prev.isPan };
      self.pointers.set(e.pointerId, cur);

      if (self.pointers.size === 1) {
        var dx = cur.x - prev.x;
        var dy = cur.y - prev.y;
        if (cur.isPan || e.shiftKey || (e.buttons & 2) || (e.buttons & 4)) {
          self.panByPixels(dx, dy);
        } else {
          self.yaw -= dx * 0.0085;
          self.pitch = Math.max(-1.46, Math.min(1.46, self.pitch + dy * 0.0085));
          self.render();
        }
      } else if (self.pointers.size === 2) {
        var pinch = self.getPinchState();
        if (pinch && self.lastPinch && pinch.dist > 8) {
          var ratio = self.lastPinch.dist / pinch.dist;
          self.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, self.zoom * ratio));
          self.panByPixels(pinch.mx - self.lastPinch.mx, pinch.my - self.lastPinch.my);
        }
        self.lastPinch = pinch;
      }
    });

    var stop = function (e) {
      self.pointers.delete(e.pointerId);
      if (self.pointers.size < 2) self.lastPinch = null;
    };
    c.addEventListener('pointerup', stop);
    c.addEventListener('pointercancel', stop);
    c.addEventListener('pointerleave', stop);

    c.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (!self.mesh) return;
      self.pauseAutoRotate();
      var factor = e.deltaY > 0 ? 1.12 : 0.89;
      var oldZoom = self.zoom;
      var newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZoom * factor));
      if (newZoom !== oldZoom) {
        var rect = c.getBoundingClientRect();
        var ox = e.clientX - (rect.left + rect.width * 0.5);
        var oy = e.clientY - (rect.top + rect.height * 0.5);
        var r = self.mesh.bounds.radius;
        var oldW = (2 * (r * oldZoom) * Math.tan((FOV_DEG * Math.PI) / 360)) / Math.max(rect.height, 100);
        var newW = (2 * (r * newZoom) * Math.tan((FOV_DEG * Math.PI) / 360)) / Math.max(rect.height, 100);
        var shift = oldW - newW;
        var b = computeBasis(self.getCameraEye(), self.target, [0, 1, 0]);
        self.target[0] += (b.right[0] * ox - b.up[0] * oy) * shift;
        self.target[1] += (b.right[1] * ox - b.up[1] * oy) * shift;
        self.target[2] += (b.right[2] * ox - b.up[2] * oy) * shift;
        self.zoom = newZoom;
        self.render();
      }
    }, { passive: false });

    c.addEventListener('dblclick', function () { self.resetView(); });
  };

  Viewer3D.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(rect.width * dpr);
    var h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.render();
  };

  Viewer3D.prototype.setFinish = function (name) {
    if (FINISHES[name]) {
      this.finish = FINISHES[name];
      this.render();
    }
  };

  Viewer3D.prototype.setView = function (name, keepAuto) {
    if (!keepAuto) this.pauseAutoRotate();
    this.lastView = name;
    this.target = [0, 0, 0];
    if (name === 'iso') { this.yaw = Math.PI * 0.22; this.pitch = 0.42; this.zoom = 3.15; }
    else if (name === 'front') { this.yaw = 0; this.pitch = 0; this.zoom = 3.05; }
    else if (name === 'top') { this.yaw = 0; this.pitch = 1.46; this.zoom = 3.15; }
    else if (name === 'side') { this.yaw = Math.PI * 0.5; this.pitch = 0; this.zoom = 3.05; }
    else if (name === 'back') { this.yaw = Math.PI; this.pitch = 0; this.zoom = 3.05; }
    this.render();
  };

  Viewer3D.prototype.resetView = function () {
    this.target = [0, 0, 0];
    this.setView('iso', true);
  };

  Viewer3D.prototype.toggleWireframe = function () {
    this.wireframe = !this.wireframe;
    this.render();
    return this.wireframe;
  };

  Viewer3D.prototype.setPanMode = function (on) {
    this.panMode = !!on;
    this.canvas.style.cursor = this.panMode ? 'move' : 'grab';
    return this.panMode;
  };

  Viewer3D.prototype.loadURL = async function (url, preserveCamera) {
    try {
      var res = await fetch(url, { cache: 'default' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var buf = await res.arrayBuffer();
      var mesh = parseSTL(buf);
      this.mesh = mesh;
      if (this.useGL) {
        var gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.wireBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.wire, gl.STATIC_DRAW);
      }
      if (!preserveCamera) {
        this.setView('iso', true);
      } else {
        this.render();
      }
      if (this.onStats) {
        this.onStats({
          triCount: mesh.triCount,
          dx: mesh.bounds.dx,
          dy: mesh.bounds.dy,
          dz: mesh.bounds.dz,
          format: mesh.format,
          bytes: buf.byteLength,
        });
      }
      return mesh;
    } catch (err) {
      if (this.onError) this.onError(err);
      throw err;
    }
  };

  Viewer3D.prototype.render = function () {
    var w = this.canvas.width;
    var h = this.canvas.height;
    if (!this.useGL || w < 2 || h < 2) return;
    var gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(this.bg[0], this.bg[1], this.bg[2], this.bg[3]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.mesh || this.mesh.triCount === 0) return;

    var r = this.mesh.bounds.radius;
    var eye = this.getCameraEye();
    var mv = mat4LookAt(eye, this.target, [0, 1, 0]);
    var proj = mat4Perspective((FOV_DEG * Math.PI) / 180, w / h, r * 0.01, r * 28);
    var mvp = mat4Mul(proj, mv);

    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.loc.uMVP, false, mvp);
    gl.uniformMatrix4fv(this.loc.uMV, false, mv);
    gl.uniform3fv(this.loc.uColor, this.finish.rgb);
    gl.uniform3fv(this.loc.uRimColor, this.finish.rim);
    gl.uniform1f(this.loc.uSpec, this.finish.spec);
    gl.uniform1f(this.loc.uShininess, this.finish.shininess);
    gl.uniform1f(this.loc.uRimAmt, this.finish.rimAmt);
    gl.uniform4fv(this.loc.uWireColor, this.wireColor);
    gl.uniform1f(this.loc.uWire, 0.0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
    gl.enableVertexAttribArray(this.loc.aNorm);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.TRIANGLES, 0, this.mesh.triCount * 3);

    if (this.wireframe && this.mesh.wire.length > 0) {
      gl.uniform1f(this.loc.uWire, 1.0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.wireBuf);
      gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(this.loc.aNorm);
      gl.drawArrays(gl.LINES, 0, this.mesh.wire.length / 3);
    }
  };

  window.Viewer3D = Viewer3D;
})();
