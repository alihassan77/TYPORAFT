---
name: typoraft
description: TYPORAFT, Illustrative Title Creation Skill by Ali. Takes a font file (.ttf/.otf), a reference image of a styled title and the title text, and builds a Photoshop PSD (1024x1024 by default, or the reference size) where every letter is its own group with LIVE text and the look is made of layer styles (gradient face, rim light inner shadow, extrude from stacked drop shadows or a perspective extrude toward a vanishing point, outline, dark + white plate rings, soft shadow), plus vector shapes only where styles can't do it (plate body, gloss). Learned from the Hexa Sort title PSDs (LAND of WONDERS, RIBBONS & BELLS, ATLANTIS EMPIRE, Glitter Gorge, 1+1 OFFER, FREEDOM BONUS, Hexa stylized headers, SKI Summit). Use whenever someone wants a title/logo/header/event name/offer title made in Photoshop from a reference, an editable title PSD, "make this title with my font", a game logo text effect, or to restyle a title like an existing one.
---

# TYPORAFT – Illustrative Title Creation Skill by Ali

Input from the user: **font file**, **reference image**, **TitleName**. Output: `<TitleName>.psd`, 1024 x 1024 (or `--canvas WxH` / `--canvas ref` for the reference size), transparent, title centred and fitted with a 64 px margin (`--margin`), the reference as a hidden locked layer on top.

Everything runs through `scripts/typoraft.py`, which lays out the letters with the font's real metrics (fontTools) and drives **Photoshop** over COM (Windows) / AppleScript (macOS) with `scripts/jsx/build_title.jsx`.

```
<skill>/
  SKILL.md                    this file
  reference/recipe.md         how the team's titles are built (read once per session before styling)
  reference/style-schema.md   every field of a style JSON
  styles/*.json               presets learned from real PSDs (start from the closest one)
  scripts/typoraft.py         CLI: font, sample, styles, build, compare, install
  scripts/jsx/                build_title.jsx, tr_common.jsxinc
```
`TR="python <skill>/scripts/typoraft.py"` below.

## Workflow

1. **Collect the three inputs.** If one is missing ask for it. TitleName: ask how it splits into lines if the reference doesn't make it obvious; lines are separated by `|` (e.g. `LAND|of|WONDERS`). Keep the user's capitalisation.
2. **Font:** `$TR font --font <file> --check-photoshop`. It installs the font for the current user if needed and prints the PostScript name. If `photoshopSeesFont` is false after a fresh install, ask the user to save their work and restart Photoshop. Don't close it yourself.
3. **Read `reference/recipe.md`** (once per session). Then **look at the reference image yourself** and name what you see per line: face gradient (top → bottom colours), rim light, extrude (straight offset or **perspective**: does each word show depth on its outer sides, toward one point?), extrude colour bands, a darker bottom edge on the whole word (`lineShade`), word outline, plate (dark ring, white ring, soft shadow), connector words (`of`, `&`, `+`), letter bounce (tilt, lift, bigger first/last letters), gloss, props (only to mention: they are added by hand).
4. **Pick the closest preset** (`$TR styles`) and copy it next to the reference as `<TitleName>.style.json`. Never edit the presets for one title. Set colours from the image: `$TR sample --image ref.png --palette 10`, and `--at x,y` / `--column x` on the letters for exact gradient stops and extrude/ring colours. Match the number of `lines` entries to the title lines (sizes, which style each line uses, `onTop` for connectors).
5. **Build:** `$TR build --font <file> --title "<A|B>" --style <TitleName>.style.json --ref <ref.png> --out <folder>`
   It writes `<folder>/<TitleName>.psd`, plus `_typoraft/<TitleName>_preview.png` and `_compare.png` (reference left, result right, on the reference's background colour).
6. **Compare and tune:** read `_compare.png`. Fix the biggest difference first: proportions (line `size`, `lineGap`, `tracking`, bounce), then extrude depth/colours, then the plate rings, then fine colour. Rebuild (it overwrites). Usually 1–3 rounds. Then show the user the compare image and the PSD path, and take feedback in their words.
7. Leave the PSD open in Photoshop unless the user asks otherwise (`--close` closes it). A rebuild closes the open copy of the same PSD first (without saving) and overwrites it, so warn the user before rebuilding a PSD they have edited.

## Rules (what makes the PSD "editable")

- **Every letter is its own group with a live text layer** (`TITLE > line > FACES > letter > text`). Never rasterise, never convert text to shapes.
- Styles go where they work in the source PSDs:
  - **Letter text layer:** gradient overlay, rim (light inner shadow), shade (dark inner shadow), inner glow.
  - **FACES group of a line:** extrude, as stacked hard drop shadows (spread 100). This puts each word's depth behind all its letters, so no hand-drawn side shapes are needed.
  - **DEPTH group of a line** (`depth.mode: "perspective"`, from SKI Summit): live-text copies of the letters scaled toward one vanishing point, one colour overlay (or a shading gradient), a thin seam stroke.
  - **Word groups** (`lines[].words`, one style per word on one line, e.g. two-colour titles): word outline + its own extrude.
  - **Line group:** word outline stroke(s), the soft line shadow and `lineShade` (inner shadow from below = dark bottom edge on face + depth).
  - **TITLE group:** the plate, i.e. the dark ring stroke, the white ring stroke and a soft shadow. With `plate.nested` each ring gets its own group (TITLE > RING 2 > lines), like SKI Summit.
- **Vector shapes only where styles can't do it:** `PLATE BODY` rounded rectangles (they fill the gaps between letters and lines so the plate reads as one sticker; `"mode": "gaps"` fills only between lines) and optional clipped `gloss` ellipses. Turn the body off (`"body": {"enabled": false}`) for titles without a closed plate.
- Effect sizes in a style are **% of that line's cap height**, plate values % of the main line's cap. The builder converts them to pixels after fitting, so a style works at any title length.
- One reference = one style file next to it. Presets change only when the team agrees a look should be reused. In that case save a new preset in `styles/` with `description` and `source`.

## Known limits (tell the user when relevant)

- The extrude is made of up to 10 stacked shadows, so very deep (> 35 % of cap) slanted extrudes show slight steps. Raise `grow`, or accept it.
- Fancy per-letter art (bubbles, icons inside letters, hand-painted highlights) is not generated. Leave room and tell the user what to add by hand.
- Props (goggles, skis, gifts) and painted shading on the extrude are not generated. `reference/recipe.md` > "Finishing by hand" says how the artists add them (smart object + a contact shadow clipped onto TITLE).
- The perspective extrude is made of live-text copies (10 steps by default). After changing a letter in Photoshop, rebuild or edit the copies in `DEPTH` too.
- Text is typed as given (no All Caps setting). Type titles in capitals.
- Kerning is from advance widths only (no GPOS pairs). Use `tracking` and per-letter `dx` in `lines[].letters` to fix gaps.
- Photoshop must be installed. If Photoshop runs a modal dialog, COM calls wait until it is closed.

## Setup / install

- Needs Python 3.8+ with Pillow and fontTools (`typoraft.py` installs fontTools with `pip --user` if missing), and Photoshop 2021 or newer.
- `$TR install` copies the skill to `~/.claude/skills/typoraft`.
