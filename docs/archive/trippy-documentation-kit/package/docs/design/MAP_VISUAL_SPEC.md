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
