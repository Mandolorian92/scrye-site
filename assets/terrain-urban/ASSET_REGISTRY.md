# Semi-urban terrain scene — asset registry

Second AOI, used for the "street view" ending of the scroll journey. The
San Juan Mountains AOI (`assets/terrain/`) stays in place for other uses;
this one covers a flat, grid-street small town so the zoom-in sequence
reads as "semi-urban" rather than alpine. No AI-generated imagery is used
anywhere in this registry.

## Area of interest

Hutchinson, Kansas, USA — a residential/semi-urban slice spanning a school
and track complex, tree-lined residential grid blocks, and a strip of
downtown. Center: 38.0685°N, -97.925°W. Bounding box (WGS84):
`[-97.9355, 38.058, -97.9145, 38.079]` (approx. 1.9km × 2.3km).

Chosen for a clear, recognizable street grid and low relief — flat plains
terrain, not mountainous — so the ending of the journey reads as ground
level in a town, not a mountainside.

## Elevation data

| Field | Value |
|---|---|
| Dataset | Copernicus DEM GLO-30 (`cop-dem-glo-30`) |
| Resolution | 30m |
| Source | Microsoft Planetary Computer STAC API (`https://planetarycomputer.microsoft.com/api/stac/v1`) |
| Original producer | European Space Agency (ESA) / Copernicus Programme |
| License | Copernicus DEM is released for free use under terms requiring attribution; see https://spacedata.copernicus.eu/documents/20126/0/CSCDA_ESA_Mission-specific+Annex.pdf. Attribution: "Contains modified Copernicus DEM data, ESA, [year]." |
| Date accessed | 2026-12-18 |
| Item used | `Copernicus_DSM_COG_10_N38_00_W098_00_DEM` |
| Commercial use | Permitted with attribution per license above |
| Processing | Reprojected to EPSG:32614 (UTM 14N), resampled to a 512×512 grid, normalized to an 8-bit grayscale heightmap (`heightmap.png`). Real elevation range: 460.7m–479.4m — a gentle ~19m of relief across the AOI, consistent with flat plains terrain (see `heightmap_meta.json` for exact min/max). |

## Aerial imagery

| Field | Value |
|---|---|
| Dataset | NAIP (National Agriculture Imagery Program) |
| Resolution | Native ~0.6m, resampled to ~1.9m for this use |
| Source | Microsoft Planetary Computer STAC API, `naip` collection |
| Original producer | USDA Farm Production and Conservation Business Center |
| License | Public domain (U.S. Government work) |
| Date of acquisition (real-world photo date) | 2025-05-12 |
| Date accessed | 2026-12-18 |
| Tiles used | `ks_m_3809757_se_14_030_20250512`, `ks_m_3809757_ne_14_030_20250512` |
| Commercial use | Unrestricted (public domain) |
| Processing | Mosaicked, reprojected to the same EPSG:32614 grid as the elevation data (so height and color correspond pixel-for-pixel), saved as `terrain_color.jpg`. |

## Ground-level ("street view") stage

The final stage of the journey (camera descending to street level) is not
a real photo — no licensed street-level imagery of this AOI was available
within this session's network access. It's a procedurally built, generic
low-poly street scene (simple building blocks, road plane, trees), styled
consistently with the rest of the scene and rendered through the same
code-art character style, so it doesn't need to be photoreal or tied to
any specific real building. See `streetscene.js`.

## Reproduction

Fetch scripts are not checked into the repo (one-time data-pull, run
outside the build) — see conversation history / session artifacts for the
exact STAC queries and processing steps if this needs to be re-run.
