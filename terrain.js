/* ============================================================
   Real terrain mesh — built from actual elevation and aerial
   imagery data (see assets/terrain/ASSET_REGISTRY.md for sources
   and licenses). Not procedural, not a photo pasted on a flat
   plane: real heightmap-driven displacement, real aerial photo
   texture, same geometry underneath both.

   Exposes two materials over one geometry — "colored" (the real
   aerial photo) and "analytical" (wireframe/contour, matching the
   product's own decision-intelligence visual language) — so the
   scene can flip between them as a hidden cut at the point of
   closest zoom, echoing the product's actual imagery → 3D-terrain
   workflow.
   ============================================================ */
import * as THREE from "./assets/vendor/three.module.min.js";

export function loadRealTerrain(basePath) {
  basePath = basePath || "assets/terrain/";

  return Promise.all([
    fetch(basePath + "heightmap_meta.json").then(function (r) { return r.json(); }),
    loadImageData(basePath + "heightmap.png"),
    loadTexture(basePath + "terrain_color.jpg")
  ]).then(function (results) {
    var meta = results[0];
    var heightData = results[1]; // { data, width, height } grayscale
    var colorTex = results[2];

    // Real-world scale: AOI width in meters -> world units. One
    // consistent factor for X/Z and Y, so relief isn't exaggerated —
    // what you see is the terrain's actual proportions.
    var bbox = meta.bbox_wgs84;
    var lonSpanDeg = bbox[2] - bbox[0];
    var metersPerDegLon = 111320 * Math.cos((bbox[1] + bbox[3]) / 2 * Math.PI / 180);
    var aoiWidthMeters = lonSpanDeg * metersPerDegLon;
    var WORLD_SIZE = 40; // world units spanning the AOI
    var metersToUnits = WORLD_SIZE / aoiWidthMeters;
    var reliefUnits = (meta.elevation_max_m - meta.elevation_min_m) * metersToUnits;

    var SEG = 180;
    var geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var hw = heightData.width, hh = heightData.height, hd = heightData.data;

    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var u = (x / WORLD_SIZE) + 0.5;
      var v = 1 - ((z / WORLD_SIZE) + 0.5);
      var px = Math.min(hw - 1, Math.max(0, Math.round(u * (hw - 1))));
      var py = Math.min(hh - 1, Math.max(0, Math.round(v * (hh - 1))));
      var g = hd[(py * hw + px) * 4] / 255; // 0..1 normalized elevation
      pos.setY(i, g * reliefUnits);
    }
    geo.computeVertexNormals();

    var colored = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: colorTex, roughness: 1, metalness: 0 })
    );

    var analyticalFillGeo = geo; // shares the same live geometry/positions
    var analyticalFill = new THREE.Mesh(
      analyticalFillGeo,
      new THREE.MeshStandardMaterial({
        color: 0x0c1016, roughness: 1, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
      })
    );
    var analyticalWire = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0xd6a24a, wireframe: true, transparent: true, opacity: 0.5 })
    );
    var analytical = new THREE.Group();
    analytical.add(analyticalFill, analyticalWire);

    colored.visible = true;
    analytical.visible = false;

    var group = new THREE.Group();
    group.add(colored, analytical);

    function heightAt(x, z) {
      var u = (x / WORLD_SIZE) + 0.5;
      var v = 1 - ((z / WORLD_SIZE) + 0.5);
      var px = Math.min(hw - 1, Math.max(0, Math.round(u * (hw - 1))));
      var py = Math.min(hh - 1, Math.max(0, Math.round(v * (hh - 1))));
      return (hd[(py * hw + px) * 4] / 255) * reliefUnits;
    }

    // The highest point on this patch — a real, known-good spot to aim
    // the camera at for a close approach, instead of a guessed position
    // that might sit above or below the actual surface.
    var peak = { x: 0, z: 0, y: -Infinity };
    for (var py2 = 0; py2 < hh; py2 += 4) {
      for (var px2 = 0; px2 < hw; px2 += 4) {
        var g2 = hd[(py2 * hw + px2) * 4] / 255;
        if (g2 * reliefUnits > peak.y) {
          peak.y = g2 * reliefUnits;
          peak.x = ((px2 / (hw - 1)) - 0.5) * WORLD_SIZE;
          peak.z = -(((py2 / (hh - 1)) - 0.5) * WORLD_SIZE);
        }
      }
    }

    return {
      group: group,
      reliefUnits: reliefUnits,
      worldSize: WORLD_SIZE,
      peak: peak,
      heightAt: heightAt,
      setMode: function (mode) {
        // mode: "colored" | "analytical"
        colored.visible = mode === "colored";
        analytical.visible = mode === "analytical";
      }
    };
  });
}

function loadTexture(url) {
  return new Promise(function (resolve, reject) {
    new THREE.TextureLoader().load(url, function (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      resolve(tex);
    }, undefined, reject);
  });
}

function loadImageData(url) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function () {
      var cv = document.createElement("canvas");
      cv.width = img.width;
      cv.height = img.height;
      var ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0);
      var imgData = ctx.getImageData(0, 0, img.width, img.height);
      resolve({ data: imgData.data, width: img.width, height: img.height });
    };
    img.onerror = reject;
    img.src = url;
  });
}
