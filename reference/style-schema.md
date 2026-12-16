# Style JSON

All sizes and distances are **% of cap height**: of the line itself for line styles, of the main (size 100) line for `plate`. Colours are `#rrggbb`. Angles are in degrees: 90 means light/shadow from above, gradient −90 puts the first stop at the top.

```jsonc
{
  "description": "one line, shown by `typoraft.py styles`",
  "source": "where the look comes from",
  "canvas": "1024",       // optional default canvas: "1024", "589x321" or "ref" (--canvas overrides)
  "lineGap": -6,          // vertical gap between lines (negative = overlap)
  "tracking": -2,         // extra space between letters, default for all lines
  "bounce": {"pattern": "alternate", "rotate": 3, "lift": 2, "scale": 0},  // default jitter
  "lines": [              // one entry per title line (the last entry repeats for extra lines)
    {"style": "top",  "size": 82},
    {"style": "connector", "size": 45, "onTop": true},       // drawn above the other lines
    {"style": "main", "size": 100,
     "bounce": {"pattern": "ends", "rotate": 3, "lift": 2, "scale": 16},
     "tracking": -3, "dx": 0, "dy": 0,                       // line nudge in % of main cap
     "letters": [{"rot": -4, "lift": 2, "scale": 118, "dx": 0}, {}, ...]  // explicit per letter (overrides bounce)
    },
    {"style": "line", "size": 100, "words": ["pop", "zoe"], "spaceScale": 0.25}  // a style per word on one line
  ],
  ],
  "styles": {
    "main": {
      "fill": "#ffffff",                                     // text colour under the overlays
      "gradient": {"stops": [["#fcff45", 0], ["#00b3ff", 100]], "angle": -90, "scale": 118},
      "gradients": [ ... ],                                  // several gradient overlays (first = on top)
      "color": "#ffcc00",                                    // flat colour overlay when there is no gradient
      "rim":  {"color": "#fff9d5", "opacity": 100, "angle": 123, "distance": 4, "size": 0, "spread": 4, "contour": "linear",
               "blend": "overlay"},                          // default overlay; "normal" paints a pale line over the face
      "rims": [ ... ],                                       // several light inner shadows
      "shade": {"color": "#a42e2f", "opacity": 80, "angle": -75, "distance": 2, "size": 3},
      "innerGlow": {"color": "#d6008d", "opacity": 100, "size": 4},
      "faceStrokes": [{"size": 2, "color": "#c4002d", "position": "outside"}],  // stroke on the letters: outside|inside|center
      "extraFace": [ {raw effect} ],                         // anything else, raw TR effect objects
      "depth": {"distance": 28, "angle": 90, "steps": 10, "grow": 2,
                "bands": [{"color": "#2b67a0", "until": 35}, {"color": "#1f3a74", "until": 100}]},
      // or perspective depth (SKI Summit): letter copies pushed back toward a vanishing point
      "depth": {"mode": "perspective", "scale": 86, "steps": 10, "color": "#0091c7",
                "vanish": {"x": 0, "y": 36},
                "gradient": {"stops": [["#0091c7", 0, 0], ["#00609e", 100, 100]], "angle": -90, "opacity": 70}},
      "lineShade": {"color": "#0063ae", "opacity": 50, "angle": -95, "distance": 2.6, "size": 4, "contour": "halfRound"},
      "outline": [{"size": 3, "color": "#4d29b5"}],          // word outline, wraps the face but not the extrude
      "shadow": {"color": "#401a67", "opacity": 60, "distance": 7, "size": 24},
      "gloss": {"opacity": 30, "left": 0.12, "right": 0.30, "top": 0.05, "height": 0.32},
      "sparkles": {"density": 16, "min": 1.5, "max": 6, "color": "#ffffff", "blend": "overlay", "soft": 0.8},  // only if the ref shows them
      "bounce": { ... }, "tracking": -2                      // per style defaults
    }
  },
  "plate": {
    "nested": false,      // true: one outside stroke per nested group (PLATE > RING 2 > ...), like SKI Summit
    "strokes": [{"size": 9, "color": "#4a2a93"}, {"size": 16, "color": "#ffffff"}],  // first = inner/top
    // a stroke can carry its own gradient: {"size": 6.2, "color": "#3ea5f6", "stops": [["#0031a3", 0], ["#41b6fb", 100]], "scale": 15}
    "lit": false,         // true / {"dark": 0.25, "light": 0.12, "scale": 15}: make ring gradients from the colours
    "edge": {"size": 1.5, "color": "#0a569c"},           // default on; false = no edge stroke
    "shadow": {"color": "#401a67", "opacity": 35, "distance": 8, "size": 18},
    "body": {"mode": "lines", "color": "#4a2a93", "radius": 30, "insetX": 10, "insetY": 8, "extendDown": 0, "enabled": true,
             "insetTop": 18, "insetBottom": 2,             // override insetY per side
             "stops": [["#0258bc", 0], ["#3baef5", 100]],  // explicit gradient body (angle 90: first stop at the bottom);
                                                           // without it the body copies its ring's gradient, if any
             "level": "outer",                             // "outer" (default when nested) | "inner"
             "follow": 12}                                 // pieces follow the letter heights; false = one flat rect
  },
  "faceCopy": {"shadow": {"color": "#001a55", "opacity": 100, "distance": 2.3, "size": 3.8}},  // default on; false = off
  "seed": 7,              // sparkle placement (same seed = same dots on every rebuild)
  "maxCapPx": 260         // optional: cap the letter size for very short titles
}
```

### depth
`distance` is the total extrude length. It is split into `steps` hard drop shadows (default `ceil(distance/3)`, max 10) with spread 100. `grow` (size) slightly dilates each copy so curved edges don't show steps. `bands` colour each step by how far it is from the face (`until` in % of `distance`). The near band is drawn on top.

### lines[].words
Gives each word of one line its own style (PopZoe: yellow "Pop", blue "ZOE"). `words` lists style names in word order; the last one repeats. Inside FACES each word gets its own group. The face effects of the word style go on its letters. Its `outline` strokes and its `depth` extrude go on the word group, so each word has its own edge and its own extrude colour. The line style (`style`) still gives the line-level effects (outline, shadow, `lineShade`). `spaceScale` (default 0.6) sets the gap between words as a share of the font's space width.

### plate.shadow and the ring
A drop shadow is drawn from a group's contents and does **not** include that group's own stroke. So a plate shadow on TITLE starts under the rings. A hard "plate edge" shadow (spread 100) must have a `distance` larger than the ring, or it shows only where the plate body is. Fix: `plate.nested: true`, so the rings sit on inner groups and the TITLE shadow follows the whole ringed plate (`two-tone-pop` does this). **A plate with a hard shadow (spread 100) is nested automatically** unless `nested` is set: otherwise the thickness shows as dark "feet" under each letter instead of one band under the ring.

### depth, mode "perspective"
Learned from SKI Summit. Under FACES the line gets a `DEPTH` group of `steps` live-text copies of its letters. Each copy is scaled a bit more toward one **vanishing point**, until the last is at `scale` % (86 in the source). Every word shows depth on the side that faces away from the point, as if the title is pushed back in 3D: the top word gets depth below, the bottom word above, outer letters toward the middle.
- `vanish` moves the point from the title centre, in % of the main cap (`y: 36` = a bit below the centre, the source value). All lines use the same point.
- `color` is the colour of the copies. Without `gradient` it is also a Color Overlay on `DEPTH`, so you recolour it in one place.
- `gradient` is optional soft shading over the depth (stops can carry opacity: `["#a020d8", 0, 85]`). Photoshop draws Color Overlay above Gradient Overlay, so with a gradient the colour comes from the text fill only.
- A thin stroke in `color` is added automatically to close the gaps between copies.
- The copies are separate text layers: after changing a letter, rebuild (or edit the copies too).

### lineShade
An inner shadow on the whole line group (face + depth together), from below (angle -95), so the bottom inside edge of the word goes darker. Use the dark tone of the extrude. `contour` defaults to `halfRound` here, which is what the source used.

### contour
`rim`, `shade` and `lineShade` take `"contour": "linear"` (default) or `"halfRound"` (softer rounded edge).

### plate.body.mode
- `lines` (default): one rounded rect behind every line, inset by `insetX`/`insetY`. When a line starts or ends with a thin stem under a wide top (T, Y, V), raise `insetX` or the ring shows a bump.
- `gaps`: one rect from the middle of each line to the middle of the next, only as wide as both lines overlap minus `insetX`. It fills the space between lines and never sticks out at the sides. A single-line title gets no body.

### Plate lighting, edge and face copy (learned from Ski Summit 2)
Edge and face copy are **on by default for every title with a plate** (`plate.strokes`); switch one off only when the reference clearly doesn't have it. Ring and body gradients come **only from the reference**.
- **Lit rings** — only when the reference shows them (rings lighter at the top, darker at the bottom). Give the stroke `stops` sampled from the reference: angle 90, first stop = bottom. The small `scale` (10–15 %) makes it split into a light top half and a dark bottom half with a short blend. `plate.lit: true` (or `{dark, light, scale}`) makes the stops from each ring's `color` instead. Without either, rings are flat solid colours, as in most team titles.
- **Body gradient follows its ring.** The body gets a gradient only when the ring round it has one (`stops` or `lit`). It then uses **the same stops**, and the builder stretches and shifts that gradient from the ring group's box to each body piece's box, so at every height body and ring have the same colour and read as one surface. The ring round an `outer` body is the outermost ring, round an `inner` body the innermost. Explicit `body.stops` (sampled from the reference) are used as given instead. `"gradient": false` keeps the body flat.
- **Edge** (`plate.edge`): a thin **inside** stroke on TITLE, i.e. round the finished sticker including its hard bottom thickness. Default on, 1.5 % of cap, colour = the darkest ring darkened.
- **Face copy** (`faceCopy`): the plate is built from a **base** copy of the letters (plain fills, under the plate; the rings, body and plate shadow are computed from it). The visible letters are a **second live-text copy in `FACE COPY`, above the plate**, with a dark **contact shadow** (2.3 % down, 3.8 % soft) that falls on the rings. A shadow inside the plate group can't do this: it would only make the rings grow. Default on, colour = the outer ring darkened. Editing the text: change it in both copies (or rebuild). Perspective `DEPTH` stays in the base copy only.
- **White stays white:** a near-white ring or body (the team's pure `#ffffff` sticker ring) gets no automatic lighting, and a plate whose outer ring is white gets no automatic edge (the white ring already is the edge). A plate whose rings are **all** white (offer stickers) gets no face copy / contact shadow either. Give `stops` or `edge` explicitly to override.

### plate.body follow
In `lines` mode with several lines, a **bridge** rect also joins each line to the next (middle to middle, as wide as both overlap minus `insetX`), so no hole is left between stacked lines for the ring to outline; `"bridge": false` turns it off. In `lines` mode the body is split into pieces by letter height. Letters whose tops are within `follow` % of cap share a piece, and each piece starts `insetTop` below the lowest top of its letters. So in "Summit" the short "umm" gets a lower piece than "S" and "it", and the plate edge follows the letters instead of running flat above them. Where two pieces meet, the lower one reaches under the taller one.

### sparkles
Small ellipses inside each letter (Overlay, white, soft edge), on the letters' face copy, above the text layer, as vector shapes (move or delete them by hand). Count = `density` × letter area / cap² (between `minCount` 2 and `maxCount` 12), size between `min` and `max` % of cap (mostly small), at least `spacing` % apart and `margin` % away from the glyph edge. **Add them only when the reference shows sparkles.** Each sparkle is a separate shape, so a sparkly title builds slower.

### plate.nested
With `true`, each entry of `strokes` becomes its own group with one outside stroke: the outermost on the plate group (`PLATE`, or TITLE when there is no face copy and no edge), the next on `RING 2` inside it, and so on. Sizes stay the total distance from the letters (9.2 then 13.2 = a 9.2 ring plus a 4 ring), so a style looks the same nested or not. The plate shadow goes on the outermost ring group.

### bounce patterns
- `alternate`: tilt and lift alternate per letter, with varied amplitude (playful).
- `wave`: one sine wave across the word.
- `ends`: only the first and last letters are scaled/tilted/lifted (WONDERS).
`rotate` is in degrees, `lift` in % of cap, `scale` in % added (16 → 116 %).

### Raw effect objects (`extraFace`)
`{"type": "gradientOverlay|colorOverlay|stroke|dropShadow|innerShadow|innerGlow|outerGlow", ...}` with the same fields as above (`size`, `distance` in % of cap).
