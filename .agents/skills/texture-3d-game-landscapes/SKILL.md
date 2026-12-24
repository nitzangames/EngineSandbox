---
name: texture-3d-game-landscapes
description: Texture navigable 3D landscapes and lake surfaces. Use when terrain shows repeating bands, water highlights form a grid, biome edges look painted on or shader and gameplay terrain drift apart.
license: MIT
---

# 3D landscape textures

Define the physical reason for each surface. Use terrain height relative to the waterline for the wet bank, slope for exposed rock, traffic for the path and exposure for snow retention. Sample these from the same terrain coordinates used by movement, water and placement.

### Separate three scales of detail

- At town scale, lay out large patches of color and material. The riverbank should follow the river when viewed from across the valley.
- At building scale, break up boundaries using low-frequency variation fixed in world space. Keep the core of the path continuous so it still reads from the gameplay camera.
- At foot scale, add grain, small stones and restrained normal or roughness variation. Filter detail that becomes finer than a pixel at the current zoom.

If grass reads as a checkerboard from above, inspect the broad color layer first. Crossing sine bands can remain visible through several layers of fine grain. Replace them with irregular patches anchored in world metres. Displace the patch coordinates with a slower noise field and let moisture, slope exposure and woodland cover influence the color. Use the same verge mask for longer grass and the soil tint beneath it so clumps blend into the mown lawn.

For a shoreline, compute signed vertical distance from the local water surface, or distance to the bank if that is available. Blend from wet silt through exposed gravel to drier grass across overlapping bands. Disturb the edges slightly with spatial noise. Keep the waterline itself tied to the water surface. Use a slope-aware mapping such as triplanar projection on steep banks when a horizontal texture stretches.

### Break up repeating lake highlights

If bright spots march across the lake in rows, inspect the wave normals. Several rotated copies of one small ripple tile can still share a visible beat. Sample a continuous noise field in world metres, stretch the ripples along the prevailing crests, and move broad and fine waves at different speeds. Vary their direction and strength across gusts. Derive normals from the wave slopes and fade fine bands as their spacing approaches a pixel.

At a low viewing angle, use a reflected post or tree to judge distortion. If its reflection smears sideways, perturb the reflected view ray with the ripple normal before projecting it into the mirror texture. For depth-colored shallows on a triangulated heightfield, interpolate bed depth on the same grid and triangle diagonals as the visible ground. This keeps the gravel edge, reeds and waterline together on steep banks.

The Kingfisher implementation shows the [meadow color and grass placement](../../../src/coaster/meadow.js), [lake shading](../../../src/coaster/lake.js) and [shared ground sampling](../../../src/coaster/ground.js).

### Let weather change the material

Darken wet earth and adjust its roughness. Accumulate snow on upward-facing, exposed patches, with thinner cover on traveled paths. Use a persistent coverage value so a weather change can stop the falling flakes while snow stays on the ground.

### Check the terrain at both distances

Orbit a shoreline at low sun, then zoom out until paths are only a few pixels wide. Check for repeated tile outlines, sparkling gravel and grass on steep rock. Reload the site and pan across chunk boundaries. Patch positions and texel scale should stay stable.

For a repetition fix, capture the same high overview and low crossing before and after, with matching light, camera path and simulation time. Hold the shoreline view long enough to see several ripples pass a fixed object, then replay the crossing at normal speed. The overview exposes broad bands; the moving view exposes repeating highlights and distant shimmer.
