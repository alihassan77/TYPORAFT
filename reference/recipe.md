# How the team's titles are built (learned from the source PSDs)

Sources studied (Box > UI_UX & ART > UI UX team - Data backup > HexaSort):
- `Meta Flows/Special Meta/BakersShop/BakersShop.psd` – LAND of WONDERS, RIBBONS & BELLS
- `Meta Flows/Special Meta/ATLANTIS EMPIRE/ATLANTIS_EMPIRE-Title 2.psd`
- `Meta Flows/Special Meta/GlitterGorge/GlitterGorge.psd`
- `Meta Flows/Special Meta/BUNNY'S ATELIER/Title-Learning.psd` – BUNNY'S ATELIER + "stylized headers" sheet (~30 titles: HEXA LEAGUES, WEEKLY QUEST, PIGGY BANK, DAILY REWARD, ...)
- `Hexa Offer Bundles/1+1 Offer/1+1 Mothers Day`, `.../Generic` – 1+1 OFFER
- `Hexa Offer Bundles/1+2 Offer/4thJuly/4th July.psd` – FREEDOM BONUS
- `BattlePass/Themes/Christmas Pass/Revamp/title.psb` – SKI Summit (589×321, made at its in-game size)

All of them use **Lilita One** (`LilitaOne`) and have a cap height of about 100 px, so their pixel values below read almost 1:1 as % of cap.

## The stack (bottom → top)

| Part | How the artists did it | TYPORAFT field |
|---|---|---|
| **Plate**: dark ring | Stroke 9–14 px on the title group, or a merged smart-object silhouette with a colour overlay | `plate.strokes[0]` |
| **Plate**: white ring | 2nd stroke on the same group, 4–8 px wider than the dark ring (13–18 px total). Offers use only a thick white ring (sticker) | `plate.strokes[1]` |
| Plate shadow | Soft drop shadow on the title group: dark hue of the background, 35–60 %, distance 4–8, size 8–18 | `plate.shadow` |
| Plate body | Shapes ("Shape 22/23", "Title bg") filling the gaps between letters/lines. SKI Summit: one navy polygon only between the two lines | `plate.body` (`mode` `lines` or `gaps`) |
| Ring groups | SKI Summit puts each ring on its own nested group: 14 px navy on the inner group, 6 px white on the outer one | `plate.nested` |
| **Extrude** | (a) a text copy offset 10–34 px down with a darker gradient and hand-drawn side shapes (BakersShop), or (b) hard drop shadows: spread 100, size 0–4, distance 4–8, 1–2 stacked (offers, FREEDOM, Glitter) | `depth` (b: up to 10 stacked shadows, colour bands near → far) |
| **Perspective extrude** | SKI Summit: a copy of the text scaled to 86 % toward one vanishing point behind the title (just below its centre), hand-drawn side shapes joining it to the face, one Color Overlay on the group, painted soft shading clipped on top | `depth.mode: "perspective"` (scaled live-text copies, optional shading `gradient`) |
| Line bottom shade | SKI Summit: inner shadow on the line group (face + extrude), angle −95, distance 4, size 6, Half Round contour, dark extrude colour at 40–50 % | `lineShade` |
| **Word outline** | Stroke 2–6 px on the word group, dark tone of the plate or extrude | `outline` |
| Line soft shadow | Drop shadow on a small word ("of": distance 7, size 24) | `shadow` |
| **Face** | White text fill + Gradient Overlay, linear, ±90°, scale 100–118, 2–3 stops (light top → saturated bottom, or the reverse) | `gradient` / `gradients` |
| **Rim light** | Inner Shadow in a light tint of the face colour, 72–100 %, angle 87–127°, distance 2–4, size 0–6, choke 0–47 | `rim` / `rims` |
| Shade | 2nd inner shadow, darker, angle −75…−111 (from below), 40–80 % | `shade` |
| Gloss | Clipped ellipses/shapes at 50–70 % opacity on the top of the letters (Atlantis) | `gloss` |
| Props | SKI Summit: goggles and a snowboard as smart objects resting on the title, with contact shadows (vector shapes, 60 %) clipped onto the title group | not generated, added by hand (see below) |

## Layout habits

- **2 lines** are the norm. The key word is big. The second word is 70–85 % of its size, or bigger when it is the hero word (WONDERS, BELLS, OFFER).
- **Connector words** (`of`, `&`, `+`) are 40–50 % size, white/lilac, put on top and overlapping both lines. They get their own small extrude and soft shadow.
- **Bounce:** letters tilt ±2–5° and lift ±2–3 % of cap. Hero words often have bigger first/last letters (WONDERS: W and S about 115–118 %).
- Lines overlap: the vertical gap is −2 … −12 % of cap.
- Tracking is tight (−1 … −3 %). Offer numbers are looser (+4).
- Letters are often typed lowercase with All Caps on (SKI Summit). TYPORAFT types the characters as given, so type the title in capitals.
- SKI Summit: each letter of the top word tilts on its own (S +8°, K −6°, I −7.5°). In the bottom word the first and last letters are about 38 % bigger, with no tilt. The middle letters of the bottom word are about 60 % of the top word's size.
- Not every title is square: SKI Summit was made at 589×321, its size in the game. Use `--canvas ref` (the reference image size) or `--canvas WxH` when the team wants that.

## Finishing by hand (tell the user)

These are in the source titles but TYPORAFT does not make them:
- **Props** (goggles, skis, gifts): place them as smart objects above the title. Make the contact shadow a soft dark shape at about 60 % opacity, clipped onto the TITLE group so it only shows on the title.
- **Painted shading on the extrude:** soft brush layers at about 80 % opacity clipped onto the DEPTH group (a purple glow on SUMMIT). The `gradient` on a perspective depth is the automatic stand-in.
- **Spare colour options:** artists sometimes keep a second gradient or colour overlay hidden under the active one as a quick alternative. Add one in Photoshop if the team wants a colour variant.

## Colour habits

- The plate ring is a dark, saturated version of the event colour (purple #390893–#4a2a93, navy #2b347a, blue #1b77d7). The white ring is always pure #ffffff.
- The extrude is the face hue made darker and more saturated (yellow → orange → brown; cyan → blue → navy). Deep extrudes go darker the farther they are from the face.
- The rim is a pale tint of the face (#fff7c1 on yellow, #aef6ff on cyan, #ffcbdd on pink).

## Presets in `styles/`

| preset | look |
|---|---|
| `bakers-wonders` | 3 lines with connector, deep blue extrude, purple ring + white ring |
| `ribbons-bells` | red/gold with lilac `&`, navy ring + white ring |
| `atlantis-empire` | cyan/gold, blue ring + thick white ring, gloss |
| `glitter-gorge` | mint outlined top word, orange main word, dark ring only |
| `offer-pink` | candy-pink numbers + gold word, thin dark-red outline, white sticker plate |
| `freedom-ribbon` | pale blue + gold, hard red extrude + red outline, **no plate** (sits on a ribbon) |
| `hexa-house` | gold + lilac, purple extrude, purple ring + white ring (the stylized headers sheet) |
| `brand-brass` | cream-to-brass face, dark bronze extrude, charcoal plate with a brass ring (the TYPORAFT / TYVO brand look) |
| `two-tone-pop` | one line, two words in two colour schemes (yellow-orange + cyan-blue), inside edge + pale inner line, own extrude per word, blue plate with a dark blue edge (PopZoe look) |
| `ski-summit` | cyan top word + cream/pink bottom word, **perspective** extrude toward one vanishing point, bottom-edge line shade, nested navy + white rings, plate body only between the lines |
