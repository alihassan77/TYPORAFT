<p align="center">
  <img src="assets/banner.png" alt="TYPORAFT - Illustrative Title Creation Skill by Ali" width="100%">
</p>

# TYPORAFT

*Illustrative Title Creation Skill by Ali*

A Claude Code skill that turns **a font file + a reference image + a title name** into an editable **1024 x 1024 Photoshop PSD** in the team's game-title style. Every letter is its own group with live text, and the look is built from layer styles: gradient face, rim light, 3D extrude, outline, a dark and a white plate ring, and a soft shadow. Vector shapes are used only where styles can't do the job.

It learned the look from the Hexa Sort title PSDs (LAND of WONDERS, RIBBONS & BELLS, ATLANTIS EMPIRE, Glitter Gorge, 1+1 OFFER, FREEDOM BONUS and the stylized headers sheet). The banner above was made with TYPORAFT itself ([assets/TYPORAFT_logo.psd](assets/TYPORAFT_logo.psd)).

- **Team guide (start here):** [GUIDE.md](GUIDE.md)
- **Skill instructions (for Claude):** [SKILL.md](SKILL.md)
- **How the titles are built:** [reference/recipe.md](reference/recipe.md)
- **Style format:** [reference/style-schema.md](reference/style-schema.md)

## Quick install

```
python scripts/typoraft.py install      # once per computer: copies the skill to ~/.claude/skills/typoraft
```

Requires Photoshop 2021+ (tested on 2027), Python 3.8+ with Pillow (fontTools installs itself), Windows or macOS.

## Layout

```
SKILL.md                    skill instructions for Claude
GUIDE.md                    short team guide
assets/                     banner.png, TYPORAFT_logo.psd
reference/                  recipe.md (learned from the PSDs), style-schema.md
styles/                     7 presets: bakers-wonders, ribbons-bells, atlantis-empire,
                            glitter-gorge, offer-pink, freedom-ribbon, hexa-house, brand-brass, ski-summit
scripts/typoraft.py         CLI: font, sample, styles, build, compare, install
scripts/jsx/                Photoshop builder (build_title.jsx, tr_common.jsxinc)
```
