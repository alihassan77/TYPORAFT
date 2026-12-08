# Style JSON

All sizes and distances are **% of cap height**: of the line itself for line styles, of the main (size 100) line for `plate`. Colours are `#rrggbb`. Angles are in degrees: 90 means light/shadow from above, gradient −90 puts the first stop at the top.

```jsonc
{
  "description": "one line, shown by `typoraft.py styles`",
  "source": "where the look comes from",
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
    }
  ],
  "styles": {
    "main": {
      "fill": "#ffffff",                                     // text colour under the overlays
      "gradient": {"stops": [["#fcff45", 0], ["#00b3ff", 100]], "angle": -90, "scale": 118},
      "gradients": [ ... ],                                  // several gradient overlays (first = on top)
      "color": "#ffcc00",                                    // flat colour overlay when there is no gradient
      "rim":  {"color": "#fff9d5", "opacity": 100, "angle": 123, "distance": 4, "size": 0, "spread": 4},
      "rims": [ ... ],                                       // several light inner shadows
      "shade": {"color": "#a42e2f", "opacity": 80, "angle": -75, "distance": 2, "size": 3},
      "innerGlow": {"color": "#d6008d", "opacity": 100, "size": 4},
      "faceStrokes": [{"size": 2, "color": "#c4002d"}],      // stroke directly on the letters
      "extraFace": [ {raw effect} ],                         // anything else, raw TR effect objects
      "depth": {"distance": 28, "angle": 90, "steps": 10, "grow": 2,
                "bands": [{"color": "#2b67a0", "until": 35}, {"color": "#1f3a74", "until": 100}]},
      "outline": [{"size": 3, "color": "#4d29b5"}],          // word outline, wraps the face but not the extrude
      "shadow": {"color": "#401a67", "opacity": 60, "distance": 7, "size": 24},
      "gloss": {"opacity": 30, "left": 0.12, "right": 0.30, "top": 0.05, "height": 0.32},
      "bounce": { ... }, "tracking": -2                      // per style defaults
    }
  },
  "plate": {
    "strokes": [{"size": 9, "color": "#4a2a93"}, {"size": 16, "color": "#ffffff"}],  // first = inner/top
    "shadow": {"color": "#401a67", "opacity": 35, "distance": 8, "size": 18},
    "body": {"color": "#4a2a93", "radius": 30, "insetX": 10, "insetY": 8, "extendDown": 0, "enabled": true}
  },
  "maxCapPx": 260         // optional: cap the letter size for very short titles
}
```

### depth
`distance` is the total extrude length. It is split into `steps` hard drop shadows (default `ceil(distance/3)`, max 10) with spread 100. `grow` (size) slightly dilates each copy so curved edges don't show steps. `bands` colour each step by how far it is from the face (`until` in % of `distance`). The near band is drawn on top.

### bounce patterns
- `alternate`: tilt and lift alternate per letter, with varied amplitude (playful).
- `wave`: one sine wave across the word.
- `ends`: only the first and last letters are scaled/tilted/lifted (WONDERS).
`rotate` is in degrees, `lift` in % of cap, `scale` in % added (16 → 116 %).

### Raw effect objects (`extraFace`)
`{"type": "gradientOverlay|colorOverlay|stroke|dropShadow|innerShadow|innerGlow|outerGlow", ...}` with the same fields as above (`size`, `distance` in % of cap).
