/* ============================================================
   Scrye — scroll-driven 3D scene
   One continuous flight: starfield + satellites in orbit, descending
   toward a single planet whose near surface deforms, in place, from
   smooth sphere into wireframe terrain as you approach — then a low
   skim over that terrain for the rest of the page. No separate
   objects swap in and out; it's one mesh, one unbroken descent.

   Progressive enhancement: if WebGL is unavailable or the visitor
   has requested reduced motion, this script does nothing and the
   static CSS gradient on <body> (see styles.css) is used instead.
   The page is fully readable either way.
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
  var bgSpace = new THREE.Color(0x0a0b0d);
  var bgAtmo = new THREE.Color(0x0e1a26);
  var bgGround = new THREE.Color(0x0a0b0d);
  scene.background = bgSpace.clone();
  scene.fog = new THREE.FogExp2(bgSpace.getHex(), 0);

  var camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 2000);

  var ACCENT = 0xe8811c;
  var ACCENT_HI = 0xf2963a;
  var LINE_DIM = 0x3a4452;

  /* ---------------------------------------------------------
     Lights
     --------------------------------------------------------- */
  scene.add(new THREE.AmbientLight(0x6b7280, 0.65));
  var sun = new THREE.DirectionalLight(0xffffff, 1.15);
  sun.position.set(14, 20, 16);
  scene.add(sun);

  /* ---------------------------------------------------------
     Starfield
     --------------------------------------------------------- */
  var STAR_COUNT = 4200;
  var starGeo = new THREE.BufferGeometry();
  var starPos = new Float32Array(STAR_COUNT * 3);
  for (var i = 0; i < STAR_COUNT; i++) {
    var r = 150 + Math.random() * 550;
    var theta = Math.random() * Math.PI * 2;
    var phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 40;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  var starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: true, transparent: true, opacity: 1, depthWrite: false });
  var stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* Soft color in the deep-space backdrop so the opening isn't a flat
     black void — two large, low-opacity radial-gradient sprites, far
     behind the planet. Generated on a canvas; no image asset needed. */
  function radialSprite(hex, size) {
    var cv = document.createElement("canvas");
    cv.width = cv.height = size;
    var ctx = cv.getContext("2d");
    var c = new THREE.Color(hex);
    var rgb = Math.round(c.r * 255) + "," + Math.round(c.g * 255) + "," + Math.round(c.b * 255);
    var grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(" + rgb + ",0.55)");
    grad.addColorStop(0.5, "rgba(" + rgb + ",0.16)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    var tex = new THREE.CanvasTexture(cv);
    return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  }
  var nebulaA = new THREE.Sprite(radialSprite(0xb9823c, 256));
  nebulaA.scale.set(420, 420, 1);
  nebulaA.position.set(-140, 60, -380);
  scene.add(nebulaA);
  var nebulaB = new THREE.Sprite(radialSprite(0x2f6fa8, 256));
  nebulaB.scale.set(520, 520, 1);
  nebulaB.position.set(160, -40, -460);
  scene.add(nebulaB);

  /* ---------------------------------------------------------
     Noise (value noise + fbm) — drives both the planet's terrain
     deformation and marker placement, so they stay in sync.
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

  /* ---------------------------------------------------------
     One planet. Far away it's a smooth wireframe sphere; the patch
     facing the camera's final approach deforms into ground terrain
     as scroll progresses — same geometry, same mesh, throughout.
     --------------------------------------------------------- */
  var PLANET_R = 9;
  // Sphere center sits directly below the origin, so world-space
  // point (0,0,0) — our landing/approach target — sits exactly on
  // its surface, with local "up" there matching world +Y.
  var PLANET_CENTER = new THREE.Vector3(0, -PLANET_R, 0);
  var TARGET_DIR = new THREE.Vector3(0, 1, 0); // direction from center to the landing point

  var NOISE_SCALE = 5.5; // shared with terrainHeight() below, so color and height agree

  var SPHERE_SEG = 96;
  var sphereGeo = new THREE.SphereGeometry(PLANET_R, SPHERE_SEG, Math.round(SPHERE_SEG * 0.7));
  sphereGeo.translate(PLANET_CENTER.x, PLANET_CENTER.y, PLANET_CENTER.z);
  var basePos = sphereGeo.attributes.position.array.slice(); // pristine sphere, never mutated
  var liveCount = basePos.length / 3;
  var dirs = new Float32Array(basePos.length); // per-vertex unit direction from center

  // Land/ocean coloring, echoing the brand's amber topographic-contour
  // look (see assets/terrain-mesh.svg) rather than a flat gray ball.
  // Driven by the same noise field as the terrain height below, so
  // high ground reads warm and low ground reads like deep water.
  var OCEAN = new THREE.Color(0x0c2238);
  var SHALLOW = new THREE.Color(0x1f4d63);
  var LAND = new THREE.Color(0x6b5230);
  var HIGHLAND = new THREE.Color(0xd6a24a); // exact brand contour-line color

  var colors = new Float32Array(basePos.length);
  var tmpCol = new THREE.Color();

  for (var vi = 0; vi < liveCount; vi++) {
    var bx = basePos[vi * 3] - PLANET_CENTER.x;
    var by = basePos[vi * 3 + 1] - PLANET_CENTER.y;
    var bz = basePos[vi * 3 + 2] - PLANET_CENTER.z;
    var len = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
    dirs[vi * 3] = bx / len;
    dirs[vi * 3 + 1] = by / len;
    dirs[vi * 3 + 2] = bz / len;

    var n = fbm((bx / len) * NOISE_SCALE, (bz / len) * NOISE_SCALE);
    if (n < 0.42) {
      tmpCol.copy(OCEAN).lerp(SHALLOW, smoothstep(0.2, 0.42, n));
    } else if (n < 0.5) {
      tmpCol.copy(SHALLOW).lerp(LAND, smoothstep(0.42, 0.5, n));
    } else {
      tmpCol.copy(LAND).lerp(HIGHLAND, smoothstep(0.5, 0.82, n));
    }
    colors[vi * 3] = tmpCol.r;
    colors[vi * 3 + 1] = tmpCol.g;
    colors[vi * 3 + 2] = tmpCol.b;
  }
  sphereGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  var planetMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  });
  var planetFill = new THREE.Mesh(sphereGeo, planetMat);
  scene.add(planetFill);

  var wireGeo = sphereGeo.clone(); // separate geometry instance, same vertex layout, so we
  wireGeo.setAttribute("position", sphereGeo.attributes.position); // can share the live buffer each frame
  var wireMat = new THREE.MeshBasicMaterial({ color: 0x8893a3, wireframe: true, transparent: true, opacity: 0.4, depthWrite: false });
  var planetWire = new THREE.Mesh(wireGeo, wireMat);
  planetWire.renderOrder = 1;
  scene.add(planetWire);

  var glowMat = new THREE.MeshBasicMaterial({ color: 0x2f6fa8, transparent: true, opacity: 0.1, side: THREE.BackSide });
  var planetGlow = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R * 1.05, 32, 24), glowMat);
  planetGlow.position.copy(PLANET_CENTER);
  scene.add(planetGlow);

  /* A handful of accent "sensor" markers near the approach patch,
     echoing the product's change-detection narrative. Positioned in
     the same undeformed-direction space as the terrain so they ride
     the surface as it deforms. */
  var MARKER_COUNT = 7;
  var markerDirs = [];
  for (var m = 0; m < MARKER_COUNT; m++) {
    var a1 = (Math.random() - 0.5) * 0.9;
    var a2 = Math.random() * Math.PI * 2;
    var d = new THREE.Vector3(Math.sin(a1) * Math.cos(a2), Math.cos(a1), Math.sin(a1) * Math.sin(a2));
    markerDirs.push(d.normalize());
  }
  var markerMat = new THREE.MeshBasicMaterial({ color: ACCENT_HI });
  var markers = markerDirs.map(function () {
    var mk = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), markerMat);
    scene.add(mk);
    return mk;
  });

  /* Terrain height field, shared by both the deforming planet patch
     and the marker placement above. `localFactor` is how "landed"
     this direction is (1 = dead center of the approach patch, 0 =
     far side of the planet, never deformed). `growth` is how far
     along the overall descent we are (0 = still a smooth sphere). */
  function terrainHeight(dir, localFactor, growth) {
    if (localFactor <= 0 || growth <= 0) return 0;
    var h = fbm(dir.x * NOISE_SCALE, dir.z * NOISE_SCALE) * 1.7 + fbm(dir.x * NOISE_SCALE * 4, dir.z * NOISE_SCALE * 4) * 0.35;
    return h * localFactor * growth;
  }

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

  /* One continuous flight path: far above the planet, in through a
     smooth descent, to a low skim over the now-textured surface. No
     stop is a different "scene" — it's the same point in space, the
     camera just keeps moving toward and then past it. */
  var KF = [
    { t: 0.00, cam: [0, 46, 96], look: [0, -2, 0] },
    { t: 0.18, cam: [0, 24, 54], look: [0, -1, 0] },
    { t: 0.38, cam: [0, 9, 24], look: [0, 0, -2] },
    { t: 0.58, cam: [0, 2.2, 7], look: [0, 0.4, -4] },
    { t: 0.74, cam: [0, 0.9, 1.5], look: [0, 0.5, -8] },
    { t: 1.00, cam: [0, 0.75, -9], look: [0, 0.5, -20] }
  ];

  function sampleKF(key, p) {
    for (var k = 0; k < KF.length - 1; k++) {
      if (p >= KF[k].t && p <= KF[k + 1].t) {
        var local = smoothstep(KF[k].t, KF[k + 1].t, p);
        var a = KF[k][key], b = KF[k + 1][key];
        return [lerp(a[0], b[0], local), lerp(a[1], b[1], local), lerp(a[2], b[2], local)];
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

  var livePos = sphereGeo.attributes.position;
  var lastDeformGrowth = -1;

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

    // How "landed" we are drives: terrain growth, fog, sky color,
    // and star/satellite visibility — all from the same signal, so
    // everything changes together as one continuous approach.
    var growth = smoothstep(0.3, 0.85, p);
    var altitude01 = 1 - smoothstep(0.35, 0.78, p); // 1 = deep space, 0 = on the ground

    scene.fog.density = lerp(0, 0.03, growth);
    var bgT1 = smoothstep(0.15, 0.45, p);
    var bgT2 = smoothstep(0.55, 0.85, p);
    lerpColor(tmpColor, bgSpace, bgAtmo, bgT1);
    lerpColor(tmpColor, tmpColor, bgGround, bgT2);
    scene.background.copy(tmpColor);
    scene.fog.color.copy(tmpColor);

    stars.material.opacity = altitude01;
    stars.visible = altitude01 > 0.01;

    var satOpacity = 1 - smoothstep(0.05, 0.3, p); // visible near the top only
    var t = elapsed;
    satellites.forEach(function (s) {
      var o = s.cfg;
      var ang = o.phase + t * o.speed;
      s.mesh.position.set(
        Math.cos(ang) * o.radius,
        Math.sin(ang * 0.6) * o.radius * o.tilt + 14,
        Math.sin(ang) * o.radius - 30
      );
      s.mesh.lookAt(0, 10, -30);
      s.mesh.visible = satOpacity > 0.02;
      s.mesh.traverse(function (obj) {
        if (obj.material) {
          obj.material.transparent = true;
          obj.material.opacity = satOpacity;
        }
      });
    });

    // Deform only the patch of the sphere facing the approach
    // direction; recompute just often enough to stay smooth without
    // redoing ~7k vertices every frame once settled at an extreme.
    if (Math.abs(growth - lastDeformGrowth) > 0.0008) {
      lastDeformGrowth = growth;
      for (var vi2 = 0; vi2 < liveCount; vi2++) {
        var dx = dirs[vi2 * 3], dy = dirs[vi2 * 3 + 1], dz = dirs[vi2 * 3 + 2];
        var facing = dx * TARGET_DIR.x + dy * TARGET_DIR.y + dz * TARGET_DIR.z;
        var localFactor = smoothstep(0.55, 0.985, facing);
        var h = localFactor > 0 ? terrainHeight({ x: dx, z: dz }, localFactor, growth) : 0;
        var r = PLANET_R + h;
        livePos.array[vi2 * 3] = PLANET_CENTER.x + dx * r;
        livePos.array[vi2 * 3 + 1] = PLANET_CENTER.y + dy * r;
        livePos.array[vi2 * 3 + 2] = PLANET_CENTER.z + dz * r;
      }
      livePos.needsUpdate = true;
      sphereGeo.computeVertexNormals();

      markers.forEach(function (mk, idx) {
        var d = markerDirs[idx];
        var facing2 = d.dot(TARGET_DIR);
        var localFactor2 = smoothstep(0.55, 0.985, facing2);
        var h2 = terrainHeight({ x: d.x, z: d.z }, localFactor2, growth);
        var r2 = PLANET_R + h2 + 0.12;
        mk.position.set(PLANET_CENTER.x + d.x * r2, PLANET_CENTER.y + d.y * r2, PLANET_CENTER.z + d.z * r2);
        mk.visible = localFactor2 > 0.2 && growth > 0.15;
      });
    }
    markers.forEach(function (mk, idx) {
      if (mk.visible) mk.scale.setScalar(0.6 + 0.4 * Math.sin(t * 2 + idx));
    });

    planetWire.material.opacity = 0.55;
    planetGlow.material.opacity = 0.1 * (1 - growth * 0.7);

    renderer.render(scene, camera);
  }
  tick();
})();
