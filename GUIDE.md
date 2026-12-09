# TYPORAFT – Team Guide

*Illustrative Title Creation Skill by Ali*

Make an editable game-title PSD (live text per letter, layer styles, plate) from a reference image in a few minutes.

## What you need
- Photoshop 2021 or newer
- Claude Code with the skill installed (once per computer):
  ```
  python TYPORAFT/scripts/typoraft.py install
  ```
  Then restart Claude Code.

## Make a title
Give Claude three things:
1. **Font file:** a `.ttf`, `.otf` or a `.zip` containing one.
2. **Reference image:** a title whose look you want, such as a screenshot or an old title.
3. **Title name:** e.g. `BAKERS SHOP`. Say where the line break goes if it matters (`BAKERS|SHOP`).

Example: *"Make a title PSD: font lilita-one.zip, reference sweet_mania.png, title BAKERS SHOP"*

Claude then:
1. installs the font (if Photoshop was already open with a brand-new font, it asks you to restart Photoshop);
2. reads the reference and writes a style file next to it;
3. builds the PSD in Photoshop;
4. compares it side by side with the reference and tunes it 1–3 times.

You get `<TITLE>.psd` (1024 x 1024, transparent; ask for the reference size or e.g. 589x321 if the title is used at a fixed size in the game). The reference sits on top as a hidden, locked layer. You also get a compare image in `_typoraft/`.

## What's inside the PSD
```
REFERENCE (hidden)
TITLE <name>              thin dark edge round the whole sticker
  FACE COPY               the letters you see, with a contact shadow on the plate
    <line> > FACES > <letter> group   live text: gradient, rim light (+ sparkles, gloss)
  PLATE                   rings (lit light-top / dark-bottom when the reference is), plate thickness, soft shadow
    PLATE BODY            rounded shapes filling the gaps, following the letter heights
    <line>                base copy of the letters (plain fill): gives the plate its shape
      FACES               3D extrude (stacked drop shadows)
      DEPTH               perspective extrude: text copies pushed back to one point (some styles)
```
- Change a letter: edit its text layer in FACE COPY **and** the base copy in PLATE (or rebuild). Its styles stay on.
- Change a colour: double-click the effect on the letter or group.
- Restyle every letter at once: Copy Layer Style from one letter, select the others, Paste Layer Style.

## Tips
- The presets (`bakers-wonders`, `hexa-house`, `offer-pink`, ...) are good starting points even without a reference. Ask for e.g. *"WEEKLY|QUEST in hexa-house style"*.
- Small hand fixes in Photoshop (nudging a letter, painting a highlight) are expected. The PSD is built to be edited.
- Not generated: icons/objects around the title (candy, gifts, goggles), hand-painted gloss blobs and painted shading on the extrude. Add props as smart objects with a soft shadow clipped onto the TITLE group.
- Want the pushed-back 3D look of SKI Summit? Ask for the `ski-summit` style or "perspective extrude".
