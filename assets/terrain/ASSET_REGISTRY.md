# Terrain scene — asset registry

Documents provenance for every real-world data asset used in the homepage's
3D terrain sequence, per licensing requirements. No AI-generated imagery is
used anywhere in this registry.

## Area of interest

San Juan Mountains, Colorado, USA — near Ouray/Silverton.
Center: 37.97°N, -107.68°W. Bounding box (WGS84): approximately
[-107.77, 37.88, -107.59, 38.06].

Chosen for dramatic alpine relief (ridgelines, cirques, valleys) without
being a single globally-iconic landmark.

## Elevation data

| Field | Value |
|---|---|
| Dataset | Copernicus DEM GLO-30 (`cop-dem-glo-30`) |
| Resolution | 30m |
| Source | Microsoft Planetary Computer STAC API (`https://planetarycomputer.microsoft.com/api/stac/v1`) |
| Original producer | European Space Agency (ESA) / Copernicus Programme |
| License | Copernicus DEM is released for free use under terms requiring attribution; see https://spacedata.copernicus.eu/documents/20126/0/CSCDA_ESA_Mission-specific+Annex.pdf. Attribution: "Contains modified Copernicus DEM data, ESA, [year]." |
| Date accessed | 2026-12-17 |
| Items used | `Copernicus_DSM_COG_10_N38_00_W108_00_DEM`, `Copernicus_DSM_COG_10_N37_00_W108_00_DEM` |
| Commercial use | Permitted with attribution per license above |
| Processing | Mosaicked, reprojected to EPSG:32613 (UTM 13N), resampled to a 1024×1024 grid, normalized to an 8-bit grayscale heightmap (`heightmap.png`). Real elevation range: 2263.5m–4191.6m (see `heightmap_meta.json` for exact min/max to reconstruct true elevation from the normalized map). |

## Aerial imagery

| Field | Value |
|---|---|
| Dataset | NAIP (National Agriculture Imagery Program) |
| Resolution | Native ~0.6m, resampled to ~1.5m for this use |
| Source | Microsoft Planetary Computer STAC API, `naip` collection |
| Original producer | USDA Farm Production and Conservation Business Center |
| License | Public domain (U.S. Government work) |
| Date of acquisition (real-world photo date) | 2023-09-08 |
| Date accessed | 2026-12-17 |
| Tiles used | 16 adjacent quarter-quad tiles from the same acquisition date, covering the AOI (see fetch script for exact item IDs) |
| Commercial use | Unrestricted (public domain) |
| Processing | Mosaicked, reprojected to the same EPSG:32613 grid as the elevation data (so height and color correspond pixel-for-pixel), saved as `terrain_color.jpg`. |

## Not yet sourced

- **Stage 5 (soldier + ruggedized tablet, outdoor field photo):** no licensed asset identified yet. This session has no access to DVIDS, Unsplash, or Pexels. Pending either a user-supplied licensed photo, a manual archive.org search for genuine public-domain DVIDS-mirrored imagery, or an illustrative (non-photographic) placeholder per the brief's own fallback allowance.

## Reproduction

Fetch script: `assets/terrain/fetch_terrain_data.py` (documents the exact
STAC queries and processing steps used to produce the files in this
directory; not run as part of the site build — it's a one-time data-pull
record, kept for reproducibility and audit).
