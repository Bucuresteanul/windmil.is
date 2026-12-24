# Transport and crawler shots

The equipment is a conceptual model made for this preview. It is not manufacturer CAD, a construction record or an approved lifting plan. The lighting and terrain are artistic references, not a site survey.

## Material provenance

These [Poly Haven assets are CC0](https://polyhaven.com/license).

| Asset | Author | Use |
|---|---|---|
| [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) | Dario Barresi | Compacted track, 2.48 m repeat. Part of the [Namaqualand scanning project](https://blog.polyhaven.com/namaqualand/) |
| [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) | Amal Kumar | Surrounding terrain, 90 m repeat |
| [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky) | Greg Zaal and Jarod Guest | Environment, reflections and background |

Vehicle metal, paint, glazing, rubber and individual loose stones use authored shading. The ground materials use diffuse, OpenGL normal and roughness maps. The ground height field is procedural.

## Rebuild

Place the two sets of 2K JPGs (diff, nor_gl, rough) and the 2K HDR in the output directory using the original Poly Haven filenames. Run Blender 4.5 from the repository root.

```sh
blender -b -P design/cycles.py -- OUTPUT arrival 1920 32 96
blender -b -P design/cycles.py -- OUTPUT crawler 1920 32 72
```

The arrival run exports the evaluated meshes of both machines via export_site.py. Copy site.bin unchanged into public/film. This binary is already gzip packed and the viewer decompresses it. Keep the 1K version of the same HDR as sky.hdr. Resize the six ground maps to 1024 px WebP using the lane and rock prefixes. Encode the shots at 24 fps with 6-frame keyframe intervals in H.264 MP4 and VP9 WebM. Rebuild the viewer with node design/build.cjs.

The renderer uses the original camera track and gate. While the camera turns, a projected video frame fades into the interactive material response. With data saving enabled or unavailable assets, the lightweight procedural model remains available.

Keep the media revision and byte lengths pinned in cloudflare/worker.mjs. Only the workers.dev host may serve the preview.

## Interactive operations

The preview supports direct links to `/#anchors`, `/#pour` and `/#hoist`. Each operation shares its geometry with the construction timeline. The controls support manual scrubbing, playback, orbit and two camera framings. Reduced motion disables automated camera changes and scroll playback. Visitors can still explicitly play an operation.

The interactive assemblies in design/operations.js are procedural WebGL models. The concrete surface follows a variable-radius fill profile with local displacement at the outlet. The hose stream and droplets are visual approximations. The slewing crane uses the hook target and a fixed boom length. All timing, rigging, terrain and dimensions are illustrative. The existing Blender shots remain available through the comparison control in the construction sequence.

Edit design/stage.css for the secondary styles. Run `node design/build.cjs` after changing the viewer or these styles. It embeds both compressed payloads in public/index.html. The Worker serves the same pinned photographic environment and scanned ground maps used by the yard. With data saving enabled the viewer uses its local materials and a plain sky.
