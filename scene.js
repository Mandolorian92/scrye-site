/* ============================================================
   Scrye — scroll-driven 3D scene
   Space (starfield + satellites) → orbit (wireframe Earth) →
   descent (atmosphere) → ground (wireframe terrain).

   Progressive enhancement: if WebGL is unavailable or the visitor
   has requested reduced motion, this script does nothing and the
   static CSS background (see styles.css, .scene-fallback) is used
   instead. The page is fully readable either way.
   ============================================================ */
import * as THREE from "./assets/vendor/three.module.min.js";

(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  var canvas = document.getElementById("scene");
  if (!canvas) return;

  var gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
  if (!gl) return; // no WebGL → CSS fallback background stays visible

  document.documentElement.classList.add("has-scene");

  /* ---------------------------------------------------------
     Renderer / scene / camera
     --------------------------------------------------------- */
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  var scene = new THREE.Scene();
  var bgDeep = new THREE.Color(0x0a0b0d);
  var bgAtmo = new THREE.Color(0x0e1a26);
  var bgGround = new THREE.Color(0x0a0b0d);
  scene.background = bgDeep.clone();
  scene.fog = new THREE.FogExp2(bgDeep.getHex(), 0);

  var camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 2000);
  camera.position.set(0, 2, 34);

  var ACCENT = 0xe8811c;
  var ACCENT_HI = 0xf2963a;
  var LINE_DIM = 0x3a4452;

  /* ---------------------------------------------------------
     Lights
     --------------------------------------------------------- */
  scene.add(new THREE.AmbientLight(0x6b7280, 0.6));
  var sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(12, 8, 10);
  scene.add(sun);

  /* ---------------------------------------------------------
     Starfield
     --------------------------------------------------------- */
  var STAR_COUNT = 4200;
  var starGeo = new THREE.BufferGeometry();
  var starPos = new Float32Array(STAR_COUNT * 3);
  var starSize = new Float32Array(STAR_COUNT);
  for (var i = 0; i < STAR_COUNT; i++) {
    var r = 120 + Math.random() * 480;
    var theta = Math.random() * Math.PI * 2;
    var phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starSize[i] = Math.random() * 1.6 + 0.3;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("size", new THREE.BufferAttribute(starSize, 1));
  var starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 1, depthWrite: false });
  var stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* ---------------------------------------------------------
     Wireframe Earth (procedural, no textures — avoids any
     trademark/photo concerns, and matches the brand's wireframe
     globe mark).
     --------------------------------------------------------- */
  var EARTH_R = 9;
  var earthGroup = new THREE.Group();
  var earthCore = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 0.992, 48, 32),
    new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 1, metalness: 0 })
  );
  earthGroup.add(earthCore);
  var earthWire = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R, 28, 20),
    new THREE.MeshBasicMaterial({ color: LINE_DIM, wireframe: true, transparent: true, opacity: 0.55 })
  );
  earthGroup.add(earthWire);
  var earthGlow = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 1.045, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x2f6fa8, transparent: true, opacity: 0.12, side: THREE.BackSide })
  );
  earthGroup.add(earthGlow);
  // A handful of accent "activity" rings to suggest monitored sites.
  for (var g = 0; g < 5; g++) {
    var ringLat = (Math.random() - 0.5) * Math.PI * 0.7;
    var ringLon = Math.random() * Math.PI * 2;
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.34, 24),
      new THREE.MeshBasicMaterial({ color: ACCENT_HI, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    var rx = EARTH_R * 1.002 * Math.cos(ringLat) * Math.cos(ringLon);
    var ry = EARTH_R * 1.002 * Math.sin(ringLat);
    var rz = EARTH_R * 1.002 * Math.cos(ringLat) * Math.sin(ringLon);
    ring.position.set(rx, ry, rz);
    ring.lookAt(0, 0, 0);
    earthGroup.add(ring);
  }
  earthGroup.position.set(0, -14, -10);
  scene.add(earthGroup);

  /* ---------------------------------------------------------
     Generic satellites (original geometry — bus + panels +
     antenna — not modeled on any real spacecraft).
     --------------------------------------------------------- */
  function makeSatellite() {
    var sat = new THREE.Group();
    var busMat = new THREE.MeshStandardMaterial({ color: 0xcdd3da, roughness: 0.5, metalness: 0.4 });
    var panelMat = new THREE.MeshStandardMaterial({ color: 0x15314d, roughness: 0.35, metalness: 0.2, emissive: 0x0a1930, emissiveIntensity: 0.4 });
    var trimMat = new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.4, metalness: 0.3 });

    var bus = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.9), busMat);
    sat.add(bus);

    var trim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.94), trimMat);
    trim.position.y = 0.32;
    sat.add(trim);

    [-1, 1].forEach(function (side) {
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), busMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.x = side * 0.46;
      sat.add(arm);

      var panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.7), panelMat);
      panel.position.x = side * (0.46 + 0.3 + 0.85);
      sat.add(panel);

      for (var p = -2; p <= 2; p++) {
        var line = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.66), trimMat);
        line.position.set(side * (0.46 + 0.3 + 0.85) + p * 0.3, 0.025, 0);
        sat.add(line);
      }
    });

    var dish = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 16, 1, true), busMat);
    dish.rotation.x = Math.PI;
    dish.position.set(0, 0.1, 0.62);
    sat.add(dish);

    var antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), busMat);
    antenna.position.set(0, -0.4, -0.3);
    sat.add(antenna);

    return sat;
  }

  var satellites = [];
  var satOrbits = [
    { radius: 15, speed: 0.06, tilt: 0.5, phase: 0, scale: 1.1 },
    { radius: 20, speed: -0.04, tilt: -0.3, phase: 2.1, scale: 0.85 },
    { radius: 24, speed: 0.03, tilt: 0.15, phase: 4.2, scale: 0.7 }
  ];
  satOrbits.forEach(function (o) {
    var sat = makeSatellite();
    sat.scale.setScalar(o.scale);
    scene.add(sat);
    satellites.push({ mesh: sat, cfg: o });
  });

  /* ---------------------------------------------------------
     Wireframe terrain (procedural value-noise displacement —
     echoes the brand's terrain-mesh motif).
     --------------------------------------------------------- */
  function hash(x, y) {
    var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function valueNoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  function fbm(x, y) {
    var total = 0, amp = 0.6, freq = 1, max = 0;
    for (var o = 0; o < 4; o++) {
      total += valueNoise(x * freq, y * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return total / max;
  }

  var TERRAIN_SIZE = 240;
  var TERRAIN_SEG = 110;
  var terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG);
  terrainGeo.rotateX(-Math.PI / 2);
  var tPos = terrainGeo.attributes.position;
  for (var vi = 0; vi < tPos.count; vi++) {
    var vx = tPos.getX(vi), vz = tPos.getZ(vi);
    var h = fbm(vx * 0.02, vz * 0.02) * 9 + fbm(vx * 0.08, vz * 0.08) * 1.6;
    tPos.setY(vi, h);
  }
  terrainGeo.computeVertexNormals();

  var terrainFill = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 1, metalness: 0 })
  );
  var terrainWire = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshBasicMaterial({ color: LINE_DIM, wireframe: true, transparent: true, opacity: 0.5 })
  );
  var terrainGroup = new THREE.Group();
  terrainGroup.add(terrainFill, terrainWire);
  terrainGroup.position.set(0, -24, 0);
  terrainGroup.visible = false;
  scene.add(terrainGroup);

  /* A sparse grid of accent "sensor" pulses on the terrain, echoing
     the change-detection product narrative. */
  var markers = new THREE.Group();
  for (var m = 0; m < 10; m++) {
    var mx = (Math.random() - 0.5) * TERRAIN_SIZE * 0.7;
    var mz = (Math.random() - 0.5) * TERRAIN_SIZE * 0.7;
    var my = fbm(mx * 0.02, mz * 0.02) * 9 + fbm(mx * 0.08, mz * 0.08) * 1.6;
    var marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshBasicMaterial({ color: ACCENT_HI })
    );
    marker.position.set(mx, my + 0.2, mz);
    markers.add(marker);
  }
  terrainGroup.add(markers);

  /* ---------------------------------------------------------
     Scroll progress
     --------------------------------------------------------- */
  function getProgress() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return 0;
    return Math.min(1, Math.max(0, window.scrollY / max));
  }

  var progress = 0;
  var smoothProgress = 0;
  function onScroll() { progress = getProgress(); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(edge0, edge1, x) {
    var t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }
  function lerpColor(out, a, b, t) { out.copy(a).lerp(b, t); return out; }

  var camLookAt = new THREE.Vector3();
  var tmpColor = new THREE.Color();

  /* Keyframes across the journey. Each stop defines camera
     position/target, background/fog color, and layer visibility. */
  var KF = [
    { t: 0.00, cam: [0, 2, 34], look: [0, 0, -12], fogD: 0.0 },
    { t: 0.14, cam: [0, 3, 24], look: [0, -2, -12], fogD: 0.0 },
    { t: 0.30, cam: [2, -2, 15], look: [0, -8, -10], fogD: 0.002 },
    { t: 0.48, cam: [0, -10, 8], look: [0, -16, -6], fogD: 0.01 },
    { t: 0.62, cam: [0, -18, 4], look: [0, -22, -8], fogD: 0.016 },
    { t: 0.80, cam: [0, -19.4, 10], look: [0, -22, -6], fogD: 0.02 },
    { t: 1.00, cam: [0, -19.8, 9], look: [0, -22.4, -6], fogD: 0.022 }
  ];

  function sampleKF(key, p) {
    for (var k = 0; k < KF.length - 1; k++) {
      if (p >= KF[k].t && p <= KF[k + 1].t) {
        var local = smoothstep(KF[k].t, KF[k + 1].t, p);
        var a = KF[k][key], b = KF[k + 1][key];
        if (Array.isArray(a)) {
          return [lerp(a[0], b[0], local), lerp(a[1], b[1], local), lerp(a[2], b[2], local)];
        }
        return lerp(a, b, local);
      }
    }
    return KF[KF.length - 1][key];
  }

  /* ---------------------------------------------------------
     Resize
     --------------------------------------------------------- */
  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener("resize", onResize);

  /* ---------------------------------------------------------
     Render loop
     --------------------------------------------------------- */
  var running = true;
  var lastTime = performance.now();
  var elapsed = 0;
  document.addEventListener("visibilitychange", function () {
    running = document.visibilityState === "visible";
    if (running) lastTime = performance.now();
  });

  function tick() {
    requestAnimationFrame(tick);
    if (!running) return;
    var now = performance.now();
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;
    smoothProgress = lerp(smoothProgress, progress, Math.min(1, dt * 4));

    var p = smoothProgress;
    var camPos = sampleKF("cam", p);
    var lookPos = sampleKF("look", p);
    camera.position.set(camPos[0], camPos[1], camPos[2]);
    camLookAt.set(lookPos[0], lookPos[1], lookPos[2]);
    camera.lookAt(camLookAt);

    var fogD = sampleKF("fogD", p);
    scene.fog.density = fogD;

    var bgT1 = smoothstep(0.18, 0.5, p);
    var bgT2 = smoothstep(0.55, 0.85, p);
    lerpColor(tmpColor, bgDeep, bgAtmo, bgT1);
    lerpColor(tmpColor, tmpColor, bgGround, bgT2);
    scene.background.copy(tmpColor);
    scene.fog.color.copy(tmpColor);

    stars.material.opacity = 1 - smoothstep(0.12, 0.42, p);
    stars.visible = stars.material.opacity > 0.01;

    var satOpacity = 1 - smoothstep(0.1, 0.32, p);
    var t = elapsed;
    satellites.forEach(function (s) {
      var o = s.cfg;
      var ang = o.phase + t * o.speed;
      s.mesh.position.set(
        Math.cos(ang) * o.radius,
        Math.sin(ang * 0.6) * o.radius * o.tilt + 2,
        Math.sin(ang) * o.radius - 8
      );
      s.mesh.lookAt(0, 0, -8);
      s.mesh.visible = satOpacity > 0.02;
      s.mesh.traverse(function (obj) {
        if (obj.material) {
          obj.material.transparent = true;
          obj.material.opacity = satOpacity;
        }
      });
    });

    var earthReveal = smoothstep(0.02, 0.22, p) * (1 - smoothstep(0.42, 0.6, p));
    earthGroup.visible = earthReveal > 0.01;
    earthGroup.traverse(function (obj) {
      if (obj.material && obj.material.transparent !== undefined) {
        if (obj === earthWire) obj.material.opacity = 0.55 * earthReveal;
        else if (obj === earthGlow) obj.material.opacity = 0.12 * earthReveal;
      }
    });
    earthGroup.rotation.y = t * 0.02;

    var terrainReveal = smoothstep(0.38, 0.6, p);
    terrainGroup.visible = terrainReveal > 0.01;
    terrainWire.material.opacity = 0.5 * terrainReveal;
    terrainFill.material.opacity = terrainReveal;
    terrainFill.material.transparent = true;
    markers.children.forEach(function (mk, idx) {
      var pulse = 0.6 + 0.4 * Math.sin(t * 2 + idx);
      mk.scale.setScalar(pulse);
    });

    renderer.render(scene, camera);
  }
  tick();
})();
