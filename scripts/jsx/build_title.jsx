// TYPORAFT - builds an editable title PSD from a job file written by typoraft.py.
// Called as:  var TR_JOB = "<path to job.json>"; $.evalFile("<this file>");
// Prints a JSON result (last expression).
//
// Layer structure (top to bottom):
//   REFERENCE            hidden + locked smart object (the reference image)
//   TITLE <name>         group  fx: plate strokes (dark ring, white ring) + plate shadow
//     [RING n]           optional nested groups, one outside stroke each (plate.nested)
//     <line name>        group  fx: outline stroke(s) + soft shadow + lineShade  (one per text line)
//       FACES            group  fx: extrude = stacked hard drop shadows (depth mode "stack")
//       DEPTH            group  fx: colour overlay (+ gradient, seam stroke); live text copies scaled
//                                   toward a vanishing point (depth mode "perspective")
//         [<word>]       optional group per word (lines[].words)  fx: word outline + extrude
//         <letter>       group  (one per letter, in reading order)
//           gloss        optional ellipse clipped to the letter
//           <letter>     LIVE text layer  fx: gradient overlay, rim/shade inner shadows, inner glow
//     PLATE BODY         group of rounded-rectangle shapes that fill gaps behind the letters
//
// Units: letter positions/sizes in the job are in "main cap" units (1.0 = cap height of the main line).
// Effect sizes/distances are in % of the cap height of the line they belong to (plate: % of main cap).

#include "tr_common.jsxinc"

(function () {
    var result = { ok: false };
    var saved = TR.pushPrefs();
    try {
        var job = TR.parseJSON(TR.readText(TR_JOB));
        if (!TR.fontExists(job.psFont)) {
            throw new Error("Photoshop does not see the font '" + job.psFont + "'. Install it (typoraft.py does this) and restart Photoshop if it was already open.");
        }
        // A rebuild overwrites the output PSD. If an earlier build of it is still open, app.open() below would hand back
        // that old document (stale preview, old file saved again), so close it first.
        var outF = new File(job.outPsd);
        for (var di = app.documents.length - 1; di >= 0; di--) {
            try {
                if (app.documents[di].fullName.fsName.toLowerCase() === outF.fsName.toLowerCase()) app.documents[di].close(SaveOptions.DONOTSAVECHANGES);
            } catch (eDoc) { } // never-saved documents have no fullName
        }
        var W = job.canvasW || job.canvas || 1024, H = job.canvasH || job.canvas || 1024;
        var doc = app.documents.add(W, H, 72, job.docName || "title", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);

        // --- pass 1 at a probe size, measure, pass 2 at the fitted size
        var cap = job.capPx0 || 200;
        var title = buildTitle(doc, job, cap);
        var m = measure(doc, title);
        var mg = (job.margin === undefined) ? 64 : job.margin;
        var k = Math.min((W - 2 * mg) / (m[2] - m[0]), (H - 2 * mg) / (m[3] - m[1]));
        if (job.maxCapPx) k = Math.min(k, job.maxCapPx / cap);
        if (Math.abs(k - 1) > 0.01) {
            title.remove();
            cap = cap * k;
            title = buildTitle(doc, job, cap);
            m = measure(doc, title);
        }
        // centre (optical: plate included)
        var dx = Math.round(W / 2 - (m[0] + m[2]) / 2);
        var dy = Math.round(H / 2 - (m[1] + m[3]) / 2);
        title.translate(new UnitValue(dx, "px"), new UnitValue(dy, "px"));
        m = measure(doc, title);

        // remove the default empty layer if Photoshop created one
        for (var i = doc.artLayers.length - 1; i >= 0; i--) {
            var L = doc.artLayers[i];
            if (L.name === "Layer 1" && L.kind === LayerKind.NORMAL && L.bounds[2].as("px") - L.bounds[0].as("px") <= 0) L.remove();
        }
        doc.activeLayer = title;
        // branding in File > File Info (no visible layer is added)
        try {
            doc.info.caption = "Made with " + (job.brand || "TYPORAFT - Illustrative Title Creation Skill by Ali");
            doc.info.keywords = ["TYPORAFT", "title"];
        } catch (eInfo) { }
        TR.savePSD(doc, job.outPsd);
        // Photoshop's scripted render can lag behind (gradient overlays show flat, visibility flags get lost),
        // so reopen the saved file for the preview and the reference step.
        doc.close(SaveOptions.DONOTSAVECHANGES);
        doc = app.open(new File(job.outPsd));
        if (job.previewPng) TR.savePNG(doc, job.previewPng);
        if (job.reference) {
            addReference(doc, job.reference);
            TR.savePSD(doc, job.outPsd);
            doc.close(SaveOptions.DONOTSAVECHANGES);
            doc = app.open(new File(job.outPsd));
            var ref = doc.layers[0];
            if (ref.name.indexOf("REFERENCE") === 0) { ref.allLocked = false; ref.visible = false; ref.allLocked = true; }
            doc.activeLayer = doc.layers[1];
            TR.savePSD(doc, job.outPsd);
        }
        result = { ok: true, psd: job.outPsd, preview: job.previewPng || null, capPx: Math.round(cap * 10) / 10, bounds: m, margin: [m[0], m[1], W - m[2], H - m[3]], canvas: [W, H] };
        if (job.closeDoc) doc.close(SaveOptions.DONOTSAVECHANGES);
    } catch (e) {
        result = { ok: false, error: String(e.message || e) + (e.line ? " (line " + e.line + ")" : "") };
    }
    TR.popPrefs(saved);
    return TR.toJSON(result);

    // ------------------------------------------------------------------ helpers
    function scaleFx(list, f) {
        var out = [];
        if (!list) return out;
        for (var i = 0; i < list.length; i++) {
            var e = {}, s = list[i];
            for (var k in s) if (s.hasOwnProperty(k)) e[k] = s[k];
            if (e.size !== undefined) e.size = Math.max(e.type === "stroke" ? 1 : 0, e.size * f);
            if (e.distance !== undefined) e.distance = e.distance * f;
            out.push(e);
        }
        return out;
    }

    function measure(doc, group) {
        var dup = group.duplicate();
        var merged = dup.merge();
        var b = merged.bounds;
        var r = [b[0].as("px"), b[1].as("px"), b[2].as("px"), b[3].as("px")];
        merged.remove();
        doc.activeLayer = group; // keep a valid selection for the next DOM call
        return r;
    }

    function buildTitle(doc, job, cap) {
        var title = TR.addGroup(doc, "TITLE " + (job.title || ""));
        var p = job.plate || {};
        // nested rings: TITLE holds the outermost ring, each RING group inside holds the next one in
        var rings = p.rings || null, ringGroups = [title], inner = title;
        if (rings) for (var ri = 1; ri < rings.length; ri++) { inner = TR.addGroup(inner, "RING " + (ri + 1)); ringGroups.push(inner); }
        var wantBody = p.body && p.body.enabled !== false;
        // body group first, so every line group added later sits above it
        var bodyGroup = wantBody ? TR.addGroup(inner, "PLATE BODY") : null;
        var lines = job.lines;
        var lineGroups = [];
        // create in reverse z order so that index 0 ends up on top
        var order = [];
        for (var i = 0; i < lines.length; i++) order.push(i);
        order.sort(function (a, b) { return (lines[b].z || 0) - (lines[a].z || 0); });
        // layerSets.add() puts the new group on top, so add bottom-most first
        for (var oi = order.length - 1; oi >= 0; oi--) {
            var ln = lines[order[oi]];
            lineGroups[order[oi]] = buildLine(inner, ln, cap);
        }
        // plate body, mode "gaps": one rounded rect from the middle of each line to the middle of the next,
        // only as wide as both lines overlap (fills the space between lines, never sticks out at the sides)
        if (wantBody && p.body.mode === "gaps") {
            for (var gj = 0; gj + 1 < lines.length; gj++) {
                var a = TR.boundsById(lineGroups[gj].facesId).noFx, bb = TR.boundsById(lineGroups[gj + 1].facesId).noFx;
                var gc = cap * Math.min(lines[gj].capRel || 1, lines[gj + 1].capRel || 1);
                var gix = (p.body.insetX === undefined ? 12 : p.body.insetX) / 100 * gc;
                var gl = Math.max(a[0], bb[0]) + gix, gr = Math.min(a[2], bb[2]) - gix;
                var gt = (a[1] + a[3]) / 2, gb = (bb[1] + bb[3]) / 2;
                if (gr > gl && gb > gt) TR.addShape(bodyGroup, "body " + lines[gj].name + " / " + lines[gj + 1].name, "rect", gl, gt, gr, gb, (p.body.radius || 30) / 100 * gc, p.body.color || "#2b2b6e");
            }
        }
        // plate body, default mode "lines": rounded rects behind every line
        else if (wantBody) {
            for (var j = 0; j < lines.length; j++) {
                var lb = TR.boundsById(lineGroups[j].facesId).noFx; // ink of the faces only
                var lc = cap * (lines[j].capRel || 1);
                var ix = (p.body.insetX || 12) / 100 * lc, iy = (p.body.insetY || 10) / 100 * lc;
                var rad = (p.body.radius || 30) / 100 * lc;
                var down = (p.body.extendDown || 0) / 100 * lc;
                TR.addShape(bodyGroup, "body " + lines[j].name, "rect", lb[0] + ix, lb[1] + iy, lb[2] - ix, lb[3] - iy + down, rad, p.body.color || "#2b2b6e");
            }
        }
        if (rings) {
            for (var rj = 0; rj < rings.length; rj++) TR.setEffects(ringGroups[rj], scaleFx(rings[rj], cap / 100));
        } else {
            TR.setEffects(title, scaleFx(p.effects, cap / 100));
        }
        return title;
    }

    function buildLine(parent, ln, cap) {
        var lineCap = cap * (ln.capRel || 1);
        var f = lineCap / 100;
        var g = TR.addGroup(parent, ln.name);
        if (ln.persp) buildPerspectiveDepth(g, ln, cap, f); // added first = sits under FACES
        var faces = TR.addGroup(g, "FACES");
        // per-word groups (lines[].words): the last word is added first so the first word ends on top
        var wordGroups = [];
        if (ln.words) for (var w = ln.words.length - 1; w >= 0; w--) wordGroups[w] = TR.addGroup(faces, ln.words[w].name);
        // letters: add last letter first so that reading order is top->bottom in the panel
        for (var i = ln.letters.length - 1; i >= 0; i--) {
            var L = ln.letters[i];
            var W = ln.words ? ln.words[Math.min(L.w || 0, ln.words.length - 1)] : null;
            var lg = TR.addGroup(W ? wordGroups[Math.min(L.w || 0, ln.words.length - 1)] : faces, L.name || L.ch);
            var t = TR.addText(lg, L.ch, L.ch, ln.psFont || job.psFont, L.size * cap, L.x * cap, L.y * cap, (W && W.fill) || ln.fill || "#FFFFFF");
            if (L.rot) t.rotate(L.rot, AnchorPosition.MIDDLECENTER);
            TR.setEffects(t, scaleFx(L.effects || (W && W.faceEffects) || ln.faceEffects, f));
            if (ln.gloss && ln.gloss.enabled !== false) addGloss(lg, t, ln.gloss);
        }
        for (var wj = 0; wj < wordGroups.length; wj++) TR.setEffects(wordGroups[wj], scaleFx(ln.words[wj].groupEffects, f));
        TR.setEffects(faces, scaleFx(ln.faceGroupEffects, f));
        TR.setEffects(g, scaleFx(ln.lineEffects, f));
        return { group: g, facesId: faces.id };
    }

    // Perspective depth (learned from SKI Summit): copies of the letters scaled toward one vanishing point
    // behind the title, so each word shows depth on its outer sides as if pushed back in 3D.
    // Every copy is live text; the DEPTH group's colour overlay sets the colour, a thin stroke closes the seams.
    function buildPerspectiveDepth(g, ln, cap, f) {
        var P = ln.persp;
        var dg = TR.addGroup(g, "DEPTH");
        var vx = P.vx * cap, vy = P.vy * cap;
        var steps = Math.max(1, P.steps || 10), s0 = P.scale || 0.86;
        var maxD = 0;
        for (var st = 1; st <= steps; st++) {          // nearest step first, farthest ends on top of the list
            var s = 1 - (1 - s0) * st / steps;
            var sg = TR.addGroup(dg, "step " + st);
            for (var i = ln.letters.length - 1; i >= 0; i--) {
                var L = ln.letters[i];
                var x = vx + s * (L.x * cap - vx), y = vy + s * (L.y * cap - vy);
                var t = TR.addText(sg, L.name || L.ch, L.ch, ln.psFont || job.psFont, L.size * cap * s, x, y, P.color || "#000000");
                if (L.rot) t.rotate(L.rot, AnchorPosition.MIDDLECENTER);
                if (st === 1) {
                    var d = Math.sqrt(Math.pow(L.x * cap - vx, 2) + Math.pow(L.y * cap - vy, 2)) + L.size * cap * 0.5;
                    if (d > maxD) maxD = d;
                }
            }
        }
        var fx = scaleFx(P.fx, f);
        var gap = (1 - s0) * maxD / steps;               // biggest jump between two copies
        fx.push({ type: "stroke", size: Math.max(1, Math.ceil(gap * 0.6)), color: P.color || "#000000", position: "outside" });
        TR.setEffects(dg, fx);
    }

    function addGloss(lg, textLayer, gl) {
        var b = textLayer.bounds;
        var l = b[0].as("px"), t = b[1].as("px"), r = b[2].as("px"), bt = b[3].as("px");
        var w = r - l, h = bt - t;
        app.activeDocument.activeLayer = textLayer;
        var e = TR.addShape(lg, "gloss", "ellipse",
            l + w * (gl.left || 0.12), t - h * (gl.top || 0.05), r - w * (gl.right || 0.30), t + h * (gl.height || 0.32), 0, gl.color || "#FFFFFF");
        e.opacity = gl.opacity || 35;
        e.move(textLayer, ElementPlacement.PLACEBEFORE);
        e.grouped = true; // clip to the letter
    }

    function addReference(doc, path) {
        var d = new ActionDescriptor();
        d.putPath(TR.c("null"), new File(path));
        d.putEnumerated(TR.c("FTcs"), TR.c("QCSt"), TR.c("Qcsa"));
        executeAction(TR.c("Plc "), d, TR.NO);
        var L = doc.activeLayer;
        L.name = "REFERENCE (hidden)";
        // fit inside the canvas
        var b = L.bounds;
        var w = b[2].as("px") - b[0].as("px"), h = b[3].as("px") - b[1].as("px");
        var sc = Math.min(doc.width.as("px") / w, doc.height.as("px") / h) * 100;
        L.resize(sc, sc, AnchorPosition.MIDDLECENTER);
        b = L.bounds;
        L.translate(new UnitValue(doc.width.as("px") / 2 - (b[0].as("px") + b[2].as("px")) / 2, "px"),
                    new UnitValue(doc.height.as("px") / 2 - (b[1].as("px") + b[3].as("px")) / 2, "px"));
        L.move(doc, ElementPlacement.PLACEATBEGINNING);
    }
})();
