# Map Visual Specification

## Globe target

The first reference image is the primary visual target.

Required characteristics:

- Large globe occupying the visual focus.
- Soft atmospheric edge glow.
- Slightly desaturated, calm Earth treatment.
- Glass-like integration with the surrounding UI.
- Smooth drag, rotation, tilt, and zoom.
- Clear destination dots with selected-state glow.
- Elegant curved arcs representing trip relationships.
- Labels limited by zoom and relevance.
- Strong performance fallback for low-power devices.

“Transparent” means visually softened/glassy, not literally seeing through the planet.

## Globe interactions

- Idle auto-rotation may be used only if subtle and disabled after interaction.
- Selecting a trip emphasizes its destinations and fades others.
- Selecting a destination rotates/zooms toward it.
- Transition to 2D should appear continuous through coordinated camera/fade animation even though renderers change.
- Respect reduced-motion preferences.

### Dashboard framing exception

Reference 01 uses a composed initial dashboard camera rather than a static globe. On `/v2`, the globe opens at `2.55` with the Europe-facing reference center and uses responsive camera padding to bias the rendered planet right and slightly down behind the information rail. Dashboard zoom is bounded from `2.45` to `3.85`: the far limit is only slightly wider than the reference and deliberately retains asymmetric edge cropping, while the desktop near limit provides one closer global inspection step before the detailed trip map becomes the appropriate surface. From the opening zoom to the near limit, the padding progressively increases along the same down-right axis so added scale exits primarily through the right and bottom edges while the left globe edge remains beneath the cards. The live canvas spans the full dashboard stage. Single-pointer dashboard drag performs a live, bounded two-axis geographic orbit. Dashboard constraints operate on normalized apparent zoom, allowing MapLibre's raw Mercator zoom to compensate by latitude so the visible globe scale stays stable. Mouse wheel and double-click zoom are dashboard-owned interactions that animate the same apparent zoom and padding together, so the globe never briefly exceeds its bounds before settling. The directional pad uses the same north/south and east/west orbit model, while pinch, keyboard, destination focus, and the reference-style zoom controls retain their normal roles. Reset always restores the composed center, offset, and zoom. Selecting a dashboard destination rotates to a nearby south/east camera center so the destination itself appears slightly higher and left in the composed view, preserving the global stage placement rather than recentering the whole planet. The satellite palette should keep the center of the globe clear and life-like: restrained contrast, modest saturation, shallow blue water hints, readable green landmass detail, and warm desert definition. Atmosphere and veil effects belong mainly around the limb and top blend, not as a cloudy wash over the central terrain.

Dashboard atmosphere combines MapLibre horizon blending with two restrained canvas treatments: a localized feathered cap masks the Web Mercator polar cutoff, while low-opacity radial side/perimeter veils merge the remaining globe edge into the pale page surface. These treatments must stay around the limb and page transition; they should not read as a horizontal fog band or rectangular overlay across the central landmass.

The dashboard satellite treatment lifts only the deepest raster shadows, retains modest blue/cyan chroma, and restores moderate source contrast with a restrained final saturation pass. Terrain and water detail must remain crisp without returning either surface to deep or exaggerated satellite tones.

The dashboard becomes interactive as soon as the MapLibre style is available; live satellite tiles may continue filling progressively. Provider failure still switches to the documented static fallback after the readiness timeout.

## Two-dimensional map

- Google Maps JavaScript API.
- Top-down or modest tilt only.
- Show only places relevant to the selected trip/context.
- Use custom Trippy markers while respecting provider requirements.
- Keep labels and controls visually calm.
- Traffic layer is optional and user-controlled.
- No Street View or immersive city mode in the initial scope.
- Actual navigation opens externally in Google Maps.

## Failure modes

- If WebGL/globe fails, show a polished 2D/list overview.
- If Google map fails, show place list, addresses, coordinates, and external map links.
- If place search fails, allow manual/custom location entry.
- Never block ticket/timeline access because a map provider is unavailable.
