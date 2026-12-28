# Asmoday Chibi — Dot asset package

## Included
- `01_Asmoday_Chibi_Base.png`: primary generated full-body chibi base.
- `02_...` and `03_...`: alternate generated base poses.
- `04_...` and `05_...`: generated contact-sheet explorations for visual reference.

## Integration status
This is a **starter asset package**, not a finished production sprite pack.
The contact sheets are exploratory compositions; they are NOT validated animation strips and should not be sliced automatically into the final rig.
The requested nine animation strips, four directional anchor poses, and two 8-frame look-direction strips have not yet been delivered as individually validated files.

## Important rig notes
- Preserve the bangs/temple hair roots as a stable shared mesh.
- Keep the six independent fringe response zones in the rig rather than treating every lock as an independent rigid part.
- Validate alpha edges, consistent frame bounds, scale, and baseline before importing.
- Final target sheet spec supplied by user: 1536 × 2288 px, cells 192 × 208 px.

The PNGs are saved in RGBA format. Check alpha edges in the target engine before production use.
