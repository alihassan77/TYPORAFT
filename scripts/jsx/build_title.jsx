// TYPORAFT - builds an editable title PSD from a job file written by typoraft.py.
// Called as:  var TR_JOB = "<path to job.json>"; $.evalFile("<this file>");
// Prints a JSON result (last expression).
//
// Layer structure (top to bottom):
//   REFERENCE            hidden + locked smart object (the reference image)
//   TITLE <name>         group  fx: edge = thin inside stroke round the finished sticker (plate.edge)
//     FACE COPY          group  the visible letters, stacked above the plate (faceCopy, default on with a plate)
//       <line name>      group  fx: lineShade + outline + contact shadow that falls on the rings
//         FACES > [word] > letter > LIVE text (+ sparkles, gloss)
//     PLATE              group  fx: outer ring (lit gradient stroke) + plate thickness + soft shadow
//                               (without a face copy or edge, TITLE itself is this group)
//       [PLATE BODY]     body.level "outer": only the outer ring goes round it
//       [RING n]         optional nested groups, one outside stroke each (plate.nested)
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
        var copy = !!job.faceCopy;
        // the plate gets its own group when something has to sit above it (face copy) or round it (edge)
        var plateRoot = (copy || p.edge) ? TR.addGroup(title, "PLATE") : title;
        var wantBody = p.body && p.body.enabled !== false;
        // body.level "outer": the body sits outside the inner ring groups (Ski Summit 2), so only the outer ring
        // goes round it and the inner ring keeps following the letters. Added first = lowest.
        var bodyGroup = (wantBody && p.body.level === "outer") ? TR.addGroup(plateRoot, "PLATE BODY") : null;
        // nested rings: the plate group holds the outermost ring, each RING group inside holds the next one in
        var rings = p.rings || null, ringGroups = [plateRoot], inner = plateRoot;
        if (rings) for (var ri = 1; ri < rings.length; ri++) { inner = TR.addGroup(inner, "RING " + (ri + 1)); ringGroups.push(inner); }
        // body group before the lines, so every line group added later sits above it
        if (wantBody && !bodyGroup) bodyGroup = TR.addGroup(inner, "PLATE BODY");
        var lines = job.lines;
        var bodyShapes = [];
        var lineGroups = [];
        // create in reverse z order so that index 0 ends up on top
        var order = [];
        for (var i = 0; i < lines.length; i++) order.push(i);
        order.sort(function (a, b) { return (lines[b].z || 0) - (lines[a].z || 0); });
        // layerSets.add() puts the new group on top, so add bottom-most first
        for (var oi = order.length - 1; oi >= 0; oi--) {
            var ln = lines[order[oi]];
            lineGroups[order[oi]] = buildLine(inner, ln, cap, copy ? "base" : "full");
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
                if (gr > gl && gb > gt) bodyShapes.push(TR.addShape(bodyGroup, "body " + lines[gj].name + " / " + lines[gj + 1].name, "rect", gl, gt, gr, gb, (p.body.radius || 30) / 100 * gc, p.body.color || "#2b2b6e"));
            }
        }
        // plate body, default mode "lines": rounded rects behind every line. The top follows the letter heights:
        // letters of about the same height (tolerance body.follow, % of cap) share one piece, so a short run
        // like "umm" between tall letters gets a lower piece instead of a flat bar above it. follow: false = one rect.
        else if (wantBody) {
            for (var j = 0; j < lines.length; j++) {
                var lb = TR.boundsById(lineGroups[j].facesId).noFx; // ink of the faces only
                var lc = cap * (lines[j].capRel || 1);
                var ix = (p.body.insetX || 12) / 100 * lc, iy = (p.body.insetY || 10) / 100 * lc;
                var itop = (p.body.insetTop === undefined ? iy : p.body.insetTop / 100 * lc);
                var ibot = (p.body.insetBottom === undefined ? iy : p.body.insetBottom / 100 * lc);
                var rad = (p.body.radius || 30) / 100 * lc;
                var down = (p.body.extendDown || 0) / 100 * lc;
                var pieces = bodyPieces(lineGroups[j].textIds, lb, p.body.follow === false ? 1e9 : (p.body.follow || 12) / 100 * lc);
                for (var pj = 0; pj < pieces.length; pj++) {
                    var pc = pieces[pj];
                    // at a join the LOWER piece reaches under the taller one (hidden there), the taller one stops
                    // halfway, so no rounded corner of a tall piece shows above a short letter
                    var pl = pc.l, pr = pc.r;
                    if (pj === 0) pl = lb[0] + ix; else if (pc.t >= pieces[pj - 1].t) pl = pc.l - rad;
                    if (pj === pieces.length - 1) pr = lb[2] - ix; else if (pc.t >= pieces[pj + 1].t) pr = pc.r + rad;
                    var nm = "body " + lines[j].name + (pieces.length > 1 ? " " + (pj + 1) : "");
                    bodyShapes.push(TR.addShape(bodyGroup, nm, "rect", pl, pc.t + itop, pr, lb[3] - ibot + down, rad, p.body.color || "#2b2b6e"));
                }
            }
            // bridge between stacked lines (JOLLY / BUNDLES): the pieces stop insetBottom above a line's bottom and
            // insetTop below the next line's top, which can leave a small hole where the ring draws a ring of its own.
            // One rect from the middle of each line to the middle of the next, as wide as both overlap minus insetX.
            if (p.body.bridge !== false) {
                for (var bj = 0; bj < lines.length - 1; bj++) {
                    var ba = TR.boundsById(lineGroups[bj].facesId).noFx, bn = TR.boundsById(lineGroups[bj + 1].facesId).noFx;
                    var bc = cap * Math.min(lines[bj].capRel || 1, lines[bj + 1].capRel || 1);
                    var bix = (p.body.insetX || 12) / 100 * bc;
                    var bl = Math.max(ba[0], bn[0]) + bix, br = Math.min(ba[2], bn[2]) - bix;
                    var bt = (ba[1] + ba[3]) / 2, bbm = (bn[1] + bn[3]) / 2;
                    if (br > bl && bbm > bt) bodyShapes.push(TR.addShape(bodyGroup, "body " + lines[bj].name + " / " + lines[bj + 1].name,
                        "rect", bl, bt, br, bbm, (p.body.radius || 30) / 100 * bc, p.body.color || "#2b2b6e"));
                }
            }
        }
        if (rings) {
            for (var rj = 0; rj < rings.length; rj++) TR.setEffects(ringGroups[rj], scaleFx(rings[rj], cap / 100));
        } else {
            TR.setEffects(plateRoot, scaleFx(p.effects, cap / 100));
        }
        // body effects. matchRing: the ring's own gradient, re-scaled and shifted from the ring group's box to each
        // body piece's box, so at every height the body has the colour the ring has there (one surface).
        if (bodyShapes.length) {
            var mr = p.body.matchRing, rb = null;
            if (mr) {
                var rg = p.body.level === "outer" ? ringGroups[0] : ringGroups[ringGroups.length - 1];
                rb = TR.boundsById(rg.id).noFx;
            }
            for (var bs = 0; bs < bodyShapes.length; bs++) {
                if (mr && rb) {
                    var sb = TR.boundsById(bodyShapes[bs].id).noFx;
                    var hb = Math.max(1, sb[3] - sb[1]), hr = rb[3] - rb[1];
                    var off = ((rb[1] + rb[3]) / 2 - (sb[1] + sb[3]) / 2) / hb * 100;
                    TR.setEffects(bodyShapes[bs], [{ type: "gradientOverlay", stops: mr.stops, angle: mr.angle,
                        scale: Math.max(10, Math.min(150, mr.scale * hr / hb)), offsetY: off }]);
                } else TR.setEffects(bodyShapes[bs], p.body.effects);
            }
        }
        // face copy: the visible letters again, above the plate, so their contact shadow lands ON the rings
        // (a shadow inside the plate group would only make the rings grow). Added last = on top.
        if (copy) {
            var fcg = TR.addGroup(title, "FACE COPY");
            for (var ci = order.length - 1; ci >= 0; ci--) buildLine(fcg, lines[order[ci]], cap, "copy");
        }
        if (p.edge) TR.setEffects(title, scaleFx([p.edge], cap / 100));
        return title;
    }

    // Splits a line into runs of letters with about the same top. Each run: {l, r, t}; t = the lowest top in the run
    // (so the piece never shows above a letter of the run); l/r = halfway to the neighbouring run.
    function bodyPieces(ids, lb, tol) {
        var boxes = [];
        for (var i = 0; i < ids.length; i++) if (ids[i] !== undefined) boxes.push(TR.boundsById(ids[i]).noFx);
        if (!boxes.length) return [{ l: lb[0], r: lb[2], t: lb[1] }];
        var runs = [], cur = null;
        for (var b = 0; b < boxes.length; b++) {
            var x = boxes[b];
            if (cur && Math.abs(x[1] - cur.ref) <= tol) {
                cur.r = Math.max(cur.r, x[2]); cur.t = Math.max(cur.t, x[1]); cur.minL = Math.min(cur.minL, x[0]);
            } else {
                cur = { l: x[0], r: x[2], t: x[1], ref: x[1], minL: x[0] };
                runs.push(cur);
            }
        }
        for (var k = 0; k + 1 < runs.length; k++) {     // meet halfway in the gap between two runs
            var mid = (runs[k].r + runs[k + 1].minL) / 2;
            runs[k].r = mid; runs[k + 1].l = mid;
        }
        return runs;
    }

    // mode "full": the only copy of the line. "base": the silhouette under the plate (plain fills: the rings,
    // body and plate shadow are computed from it; the face copy covers it). "copy": the visible faces above the plate.
    function buildLine(parent, ln, cap, mode) {
        mode = mode || "full";
        var lineCap = cap * (ln.capRel || 1);
        var f = lineCap / 100;
        var g = TR.addGroup(parent, ln.name);
        if (ln.persp && mode !== "copy") buildPerspectiveDepth(g, ln, cap, f); // added first = sits under FACES
        var faces = TR.addGroup(g, "FACES");
        // per-word groups (lines[].words): the last word is added first so the first word ends on top
        var wordGroups = [], textIds = [];
        if (ln.words) for (var w = ln.words.length - 1; w >= 0; w--) wordGroups[w] = TR.addGroup(faces, ln.words[w].name);
        // letters: add last letter first so that reading order is top->bottom in the panel
        for (var i = ln.letters.length - 1; i >= 0; i--) {
            var L = ln.letters[i];
            var W = ln.words ? ln.words[Math.min(L.w || 0, ln.words.length - 1)] : null;
            var lg = TR.addGroup(W ? wordGroups[Math.min(L.w || 0, ln.words.length - 1)] : faces, L.name || L.ch);
            var t = TR.addText(lg, L.ch, L.ch, ln.psFont || job.psFont, L.size * cap, L.x * cap, L.y * cap, (W && W.fill) || ln.fill || "#FFFFFF");
            textIds[i] = t.id;
            var tb = t.bounds; // ink box before rotation (sparkles are placed in it)
            if (L.rot) t.rotate(L.rot, AnchorPosition.MIDDLECENTER);
            if (mode === "base") continue; // silhouette only: plain fill
            TR.setEffects(t, scaleFx(L.effects || (W && W.faceEffects) || ln.faceEffects, f));
            if (L.sparkles && L.sparkles.length) addSparkles(lg, t, L, tb, cap);
            if (ln.gloss && ln.gloss.enabled !== false) addGloss(lg, t, ln.gloss);
        }
        for (var wj = 0; wj < wordGroups.length; wj++) TR.setEffects(wordGroups[wj], scaleFx(ln.words[wj].groupEffects, f));
        TR.setEffects(faces, scaleFx(ln.faceGroupEffects, f));
        // (plain if/else: ExtendScript mis-evaluates chained ?: and gave the base copy the face copy's effects)
        var lfx = ln.lineEffects;
        if (mode === "base" && ln.lineEffectsBase) lfx = ln.lineEffectsBase;
        if (mode === "copy" && ln.lineEffectsCopy) lfx = ln.lineEffectsCopy;
        TR.setEffects(g, scaleFx(lfx, f));
        return { group: g, facesId: faces.id, textIds: textIds };
    }

    // Sparkles (learned from Ski Summit 2): small ellipses in Overlay above the letter, soft edge, positions picked
    // inside the glyph by typoraft.py as fractions of the unrotated ink box, then turned with the letter.
    function addSparkles(lg, textLayer, L, tb, cap) {
        var S = L.sparkleStyle || {};
        var l = tb[0].as("px"), t = tb[1].as("px"), r = tb[2].as("px"), b = tb[3].as("px");
        var cx = (l + r) / 2, cy = (t + b) / 2;
        var a = (L.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        for (var i = L.sparkles.length - 1; i >= 0; i--) {
            var d = L.sparkles[i];
            var px = l + d.u * (r - l) - cx, py = t + d.v * (b - t) - cy;
            var x = cx + px * ca - py * sa, y = cy + px * sa + py * ca;   // Photoshop rotates clockwise for +deg
            var w = Math.max(1.5, d.w * cap), h = Math.max(1.2, d.h * cap);
            app.activeDocument.activeLayer = textLayer;
            var e = TR.addShape(lg, "sparkle " + (i + 1), "ellipse", x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0, S.color || "#FFFFFF");
            e.blendMode = BlendMode.OVERLAY;
            if (S.blend && String(S.blend).toLowerCase() === "normal") e.blendMode = BlendMode.NORMAL;
            e.opacity = S.opacity || 100;
            e.move(textLayer, ElementPlacement.PLACEBEFORE);
            if (S.soft) TR.featherVectorMask(e, Math.max(0.3, S.soft / 100 * cap * 0.5));
        }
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
