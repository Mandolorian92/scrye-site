/* ============================================================
   Procedural semi-urban street scene — the "ground level" end of
   the scroll journey. Generic, non-trademarked, primitive-built
   geometry (boxes, cylinders, cones), same approach already used
   for the satellite: no real street-level photo was available
   within this session's network access, so this is an illustrative
   stand-in rather than a specific real place, styled to match the
   rest of the scene and rendered through the same code-art pass.
   ============================================================ */
import * as THREE from "./assets/vendor/three.module.min.js";

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var BUILDING_COLORS = [0x8a8f98, 0x6e7580, 0x9c8a6a, 0x5a6b78, 0xa3936f, 0x7a7f87, 0x8f7a5c];
var WINDOW_LIT = 0xf2b24a;
var WINDOW_DARK = 0x2a3038;

export function createStreetScene(opts) {
  opts = opts || {};
  var length = opts.length || 220; // extent along Z, scene centered at origin, running from -length/2 to +length/2
  var roadWidth = 9;
  var sidewalkWidth = 2.2;
  var rand = mulberry32(opts.seed || 20260102);

  var group = new THREE.Group();

  // Road surface
  var road = new THREE.Mesh(
    new THREE.PlaneGeometry(roadWidth, length, 1, 60),
    new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 1, metalness: 0 })
  );
  road.rotation.x = -Math.PI / 2;
  group.add(road);

  // Dashed centerline -- a periodic bright marker reads clearly
  // through the code-art character quantization even when continuous
  // color gradients get muddied, so it's the strongest "this is a
  // street" cue in the final render.
  var dashMat = new THREE.MeshBasicMaterial({ color: 0xe8d9a0 });
  var dashLen = 2.2, dashGap = 2.4;
  for (var z = -length / 2; z < length / 2; z += dashLen + dashGap) {
    var dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, dashLen), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.01, z + dashLen / 2);
    group.add(dash);
  }

  // Sidewalks
  [-1, 1].forEach(function (side) {
    var sw = new THREE.Mesh(
      new THREE.PlaneGeometry(sidewalkWidth, length),
      new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 1 })
    );
    sw.rotation.x = -Math.PI / 2;
    sw.position.set(side * (roadWidth / 2 + sidewalkWidth / 2), 0.005, 0);
    group.add(sw);
  });

  // Lot/grass beyond the sidewalk
  [-1, 1].forEach(function (side) {
    var lot = new THREE.Mesh(
      new THREE.PlaneGeometry(40, length),
      new THREE.MeshStandardMaterial({ color: 0x33432f, roughness: 1 })
    );
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(side * (roadWidth / 2 + sidewalkWidth + 20), -0.01, 0);
    group.add(lot);
  });

  function addWindows(building, w, h, d, cols, rows) {
    var faceZ = d / 2 + 0.02;
    var pad = 0.18;
    var cw = (w - pad * 2) / cols, rh = (h - pad * 2) / rows;
    for (var c = 0; c < cols; c++) {
      for (var r = 0; r < rows; r++) {
        var lit = rand() > 0.55;
        var win = new THREE.Mesh(
          new THREE.PlaneGeometry(cw * 0.6, rh * 0.55),
          new THREE.MeshStandardMaterial({
            color: lit ? WINDOW_LIT : WINDOW_DARK,
            emissive: lit ? WINDOW_LIT : 0x000000,
            emissiveIntensity: lit ? 0.9 : 0,
            roughness: 0.6
          })
        );
        win.position.set(
          -w / 2 + pad + cw * (c + 0.5),
          rh * (r + 0.5) + pad,
          faceZ
        );
        building.add(win);
      }
    }
  }

  function makeBuilding() {
    var w = 5 + rand() * 4;
    var d = 5 + rand() * 4;
    var h = 4 + rand() * 11;
    var color = BUILDING_COLORS[Math.floor(rand() * BUILDING_COLORS.length)];
    var b = new THREE.Group();
    var box = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: color, roughness: 0.9, metalness: 0.05 })
    );
    box.position.y = h / 2;
    b.add(box);
    var cols = Math.max(2, Math.round(w / 1.6));
    var rows = Math.max(2, Math.round(h / 2.2));
    var windowGroup = new THREE.Group();
    windowGroup.position.y = h / 2;
    addWindows(windowGroup, w, h, d, cols, rows);
    b.add(windowGroup);
    return { group: b, w: w, d: d, h: h };
  }

  function makeTree() {
    var t = new THREE.Group();
    var trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 })
    );
    trunk.position.y = 0.8;
    t.add(trunk);
    var canopy = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1 + rand() * 0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0x3f5a35, roughness: 0.95, flatShading: true })
    );
    canopy.position.y = 2.1;
    t.add(canopy);
    return t;
  }

  function makeStreetlight() {
    var s = new THREE.Group();
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.6, metalness: 0.4 })
    );
    pole.position.y = 2.1;
    s.add(pole);
    var head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffdd99, emissive: 0xe8a93a, emissiveIntensity: 0.8 })
    );
    head.position.y = 4.25;
    s.add(head);
    return s;
  }

  // Lay buildings out along both sides of the street, each row offset
  // back from the sidewalk by a lot-depth gap, with trees and
  // streetlights interspersed along the sidewalk edge.
  var buildingsFront = roadWidth / 2 + sidewalkWidth + 1.5;
  [-1, 1].forEach(function (side) {
    var z = -length / 2 + 6;
    while (z < length / 2 - 6) {
      var b = makeBuilding();
      var gap = 1.5 + rand() * 2.5;
      b.group.position.set(side * (buildingsFront + b.d / 2), 0, z + b.d / 2);
      group.add(b.group);

      if (rand() > 0.5) {
        var tree = makeTree();
        tree.position.set(side * (roadWidth / 2 + sidewalkWidth * 0.5), 0, z - gap * 0.3);
        group.add(tree);
      }
      if (rand() > 0.6) {
        var light = makeStreetlight();
        light.position.set(side * (roadWidth / 2 + 0.3), 0, z + b.d + gap * 0.5);
        group.add(light);
      }

      z += b.d + gap;
    }
  });

  return { group: group, length: length };
}
