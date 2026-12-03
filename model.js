/* model.js — turns a Minecraft skin into a voxel model.
 *
 * Model space used throughout:
 *   x  0 = the player's right, increasing towards the player's left
 *   y  0 = the soles of the feet, increasing upwards
 *   z  0 = the face, increasing towards the back of the head
 *
 * Face rectangles follow the standard box unwrap:
 *   top (u+d, v)   bottom (u+w+d, v)
 *   right (u, v+d) front (u+d, v+d) left (u+w+d, v+d) back (u+w+2d, v+d)
 * where "right" and "left" are the player's own right and left. Having those
 * two swapped, plus reversed side and top coordinates, is what made the old
 * statues look wrong from every angle except straight on.
 *
 * Usage:
 *   const tex   = SkinModel.prepare(rgba, w, h, { outer, slim });
 *   const idx   = ColorMatch.quantize(tex.data, 64, 64, matcher, dither);
 *   const model = SkinModel.build(tex, idx, { pose, scale, hollow, outer });
 */
(function (root) {
    'use strict';

    const FACE_PRIORITY = ['front', 'back', 'right', 'left', 'top', 'bottom'];

    function faceRects(u, v, w, h, d) {
        return {
            top: [u + d, v],
            bottom: [u + w + d, v],
            right: [u, v + d],
            front: [u + d, v + d],
            left: [u + w + d, v + d],
            back: [u + w + 2 * d, v + d]
        };
    }

    function faceUV(face, x, y, z, w, h, d) {
        switch (face) {
            case 'front': return [x, h - 1 - y];
            case 'back': return [w - 1 - x, h - 1 - y];
            case 'left': return [z, h - 1 - y];           // +x side
            case 'right': return [d - 1 - z, h - 1 - y];  // -x side
            case 'top': return [x, d - 1 - z];
            case 'bottom': return [x, d - 1 - z];
        }
        return [0, 0];
    }

    function buildParts(slim, has64) {
        const aw = slim ? 3 : 4;
        const armRightX = slim ? 1 : 0;
        const P = {
            head: { size: [8, 8, 8], pos: [4, 24, 0], base: [0, 0], over: [32, 0] },
            body: { size: [8, 12, 4], pos: [4, 12, 2], base: [16, 16], over: [16, 32] },
            rightArm: { size: [aw, 12, 4], pos: [armRightX, 12, 2], base: [40, 16], over: [40, 32] },
            leftArm: { size: [aw, 12, 4], pos: [12, 12, 2], base: [32, 48], over: [48, 48] },
            rightLeg: { size: [4, 12, 4], pos: [4, 0, 2], base: [0, 16], over: [0, 32] },
            leftLeg: { size: [4, 12, 4], pos: [8, 0, 2], base: [16, 48], over: [0, 48] }
        };
        if (!has64) {
            // Legacy 64x32 skins: only the hat overlay exists and the left
            // limbs are mirrored copies of the right ones.
            P.body.over = null;
            P.rightArm.over = null;
            P.rightLeg.over = null;
            P.leftArm = { size: [aw, 12, 4], pos: [12, 12, 2], base: [40, 16], over: null, mirror: true };
            P.leftLeg = { size: [4, 12, 4], pos: [8, 0, 2], base: [0, 16], over: null, mirror: true };
        }
        return P;
    }

    const POSE_PARTS = {
        full: ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'],
        tpose: ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'],
        bust: ['head', 'body', 'rightArm', 'leftArm'],
        head: ['head']
    };
    POSE_PARTS.walk = POSE_PARTS.full;

    /* Walking is done as a shear rather than a rotation: every horizontal
     * slice of a limb keeps its shape and just slides forward or back. That
     * costs no resampling, so the texture stays pixel exact, and a staircased
     * limb is what a builder would lay down by hand anyway.
     *
     * Slope is measured from the pivot — the hip for legs, the shoulder for
     * arms. Negative displacement is forwards, because z counts back from the
     * face. The right leg leads while the right arm trails, as in the game. */
    const SWING = {
        rightLeg: { slope: 0.25, dir: -1 },
        leftLeg: { slope: 0.25, dir: 1 },
        rightArm: { slope: 0.20, dir: 1 },
        leftArm: { slope: 0.20, dir: -1 }
    };

    function swingOffset(name, cy, sh) {
        const s = SWING[name];
        if (!s) return 0;
        return Math.round(s.slope * (sh - 1 - cy)) * s.dir;
    }

    function detectSlim(rgba, h) {
        if (h !== 64) return false;
        // These texels belong to the classic right-arm back face and go unused
        // when the arm is only 3 wide.
        for (let y = 20; y < 32; y++) {
            for (let x = 54; x < 56; x++) {
                if (rgba[(y * 64 + x) * 4 + 3] >= 128) return false;
            }
        }
        return true;
    }

    /* Build the texture the statue is sampled from: a 64x64 buffer with the
     * outer layer already composited in when that mode is selected. */
    function prepare(rgba, width, height, opts) {
        opts = opts || {};
        const has64 = height === 64;
        let data;
        if (has64) {
            data = new Uint8ClampedArray(rgba);
        } else {
            data = new Uint8ClampedArray(64 * 64 * 4);
            data.set(rgba.subarray(0, 64 * 32 * 4), 0);
        }
        const slim = (opts.slim === null || opts.slim === undefined)
            ? detectSlim(data, height) : !!opts.slim;
        const parts = buildParts(slim, has64);

        if (opts.outer === 'blend') {
            const src = new Uint8ClampedArray(data);
            for (const name in parts) {
                const p = parts[name];
                if (!p.over) continue;
                const w = p.size[0], h = p.size[1], d = p.size[2];
                const bw = 2 * w + 2 * d, bh = h + d;
                for (let dy = 0; dy < bh; dy++) {
                    for (let dx = 0; dx < bw; dx++) {
                        const si = ((p.over[1] + dy) * 64 + (p.over[0] + dx)) * 4;
                        const a = src[si + 3] / 255;
                        if (a < 0.5) continue;
                        const di = ((p.base[1] + dy) * 64 + (p.base[0] + dx)) * 4;
                        const ba = data[di + 3] / 255;
                        const oa = a + ba * (1 - a);
                        for (let c = 0; c < 3; c++) {
                            data[di + c] = (src[si + c] * a + data[di + c] * ba * (1 - a)) / oa;
                        }
                        data[di + 3] = Math.round(oa * 255);
                    }
                }
            }
        }
        return { data, has64, slim, parts };
    }

    /* opts: pose, scale, hollow, outer */
    function build(tex, indices, opts) {
        const scale = Math.max(1, opts.scale | 0);
        const names = POSE_PARTS[opts.pose] || POSE_PARTS.full;
        const parts = tex.parts;
        const src = tex.data;
        const hollow = !!opts.hollow;
        const voxels = new Map();

        function emitBox(p, rects, expand, tint) {
            const w = p.size[0], h = p.size[1], d = p.size[2];
            const sw = w * scale + expand * 2;
            const sh = h * scale + expand * 2;
            const sd = d * scale + expand * 2;
            const bx = p.pos[0] * scale - expand;
            const by = p.pos[1] * scale - expand;
            const bz = p.pos[2] * scale - expand;

            for (let cy = 0; cy < sh; cy++) {
                for (let cz = 0; cz < sd; cz++) {
                    for (let cx = 0; cx < sw; cx++) {
                        const dFront = cz, dBack = sd - 1 - cz;
                        const dRight = cx, dLeft = sw - 1 - cx;
                        const dTop = sh - 1 - cy, dBottom = cy;
                        let min = dFront;
                        if (dBack < min) min = dBack;
                        if (dRight < min) min = dRight;
                        if (dLeft < min) min = dLeft;
                        if (dTop < min) min = dTop;
                        if (dBottom < min) min = dBottom;
                        if (hollow && min > 0) continue;

                        let face;
                        if (dFront === min) face = 'front';
                        else if (dBack === min) face = 'back';
                        else if (dRight === min) face = 'right';
                        else if (dLeft === min) face = 'left';
                        else if (dTop === min) face = 'top';
                        else face = 'bottom';

                        let tx = Math.floor((cx - expand) / scale);
                        let ty = Math.floor((cy - expand) / scale);
                        let tz = Math.floor((cz - expand) / scale);
                        tx = tx < 0 ? 0 : tx > w - 1 ? w - 1 : tx;
                        ty = ty < 0 ? 0 : ty > h - 1 ? h - 1 : ty;
                        tz = tz < 0 ? 0 : tz > d - 1 ? d - 1 : tz;

                        if (p.mirror) {
                            tx = w - 1 - tx;
                            if (face === 'left') face = 'right';
                            else if (face === 'right') face = 'left';
                        }

                        const uv = faceUV(face, tx, ty, tz, w, h, d);
                        const rect = rects[face];
                        const ti = (rect[1] + uv[1]) * 64 + (rect[0] + uv[0]);
                        if (src[ti * 4 + 3] < 128) continue;
                        const bi = indices[ti];
                        if (bi < 0) continue;

                        let wx, wy, wz;
                        if (tint) {
                            const t = tint(cx, cy, cz, sw, sh, sd);
                            wx = t[0]; wy = t[1]; wz = t[2];
                        } else {
                            wx = bx + cx; wy = by + cy; wz = bz + cz;
                        }
                        voxels.set(wx + ',' + wy + ',' + wz, bi);
                    }
                }
            }
        }

        /* A limb transform maps a cell inside a part's own box to world
         * space. Null means the part sits where it normally would. */
        function limbTransform(name, p) {
            const bx = p.pos[0] * scale, by = p.pos[1] * scale, bz = p.pos[2] * scale;

            if (opts.pose === 'tpose' && (name === 'rightArm' || name === 'leftArm')) {
                // Swing the arm 90 degrees about the front-back axis so it
                // points straight out. Axis aligned, so still pixel exact.
                const isRight = name === 'rightArm';
                const shoulderX = isRight ? 4 * scale : 12 * scale;
                const topY = 24 * scale - 1;
                return function (cx, cy, cz, sw, sh) {
                    return isRight
                        ? [shoulderX - sh + cy, topY - cx, bz + cz]
                        : [shoulderX + (sh - 1 - cy), topY - (sw - 1 - cx), bz + cz];
                };
            }

            if (opts.pose === 'walk' && SWING[name]) {
                return function (cx, cy, cz, sw, sh) {
                    return [bx + cx, by + cy, bz + cz + swingOffset(name, cy, sh)];
                };
            }
            return null;
        }

        for (const name of names) {
            const p = parts[name];
            if (!p) continue;
            const tint = limbTransform(name, p);
            emitBox(p, faceRects(p.base[0], p.base[1], p.size[0], p.size[1], p.size[2]), 0, tint);
            if (opts.outer === 'shell' && p.over) {
                emitBox(p, faceRects(p.over[0], p.over[1], p.size[0], p.size[1], p.size[2]), 1, tint);
            }
        }

        // Held items sit just outside each hand, one texel thick, exactly the
        // way the game hangs a flat item sprite off the arm.
        if (opts.items && names.indexOf('rightArm') !== -1) {
            for (const hand of ['right', 'left']) {
                const item = opts.items[hand];
                if (!item) continue;
                const anchor = handAnchor(hand, opts.pose, scale, parts);
                if (anchor) emitItem(voxels, item, anchor, scale);
            }
        }

        // Parts butt up against each other at the neck, shoulders and hips, so
        // a fair number of shell blocks end up completely buried. Drop them.
        if (hollow) {
            const doomed = [];
            for (const k of voxels.keys()) {
                const c = k.split(',');
                const x = +c[0], y = +c[1], z = +c[2];
                if (voxels.has((x + 1) + ',' + y + ',' + z) &&
                    voxels.has((x - 1) + ',' + y + ',' + z) &&
                    voxels.has(x + ',' + (y + 1) + ',' + z) &&
                    voxels.has(x + ',' + (y - 1) + ',' + z) &&
                    voxels.has(x + ',' + y + ',' + (z + 1)) &&
                    voxels.has(x + ',' + y + ',' + (z - 1))) doomed.push(k);
            }
            for (const k of doomed) voxels.delete(k);
        }

        return normaliseBounds(voxels, tex.slim);
    }

    /* ── held items ───────────────────────────────────────────────────
     * An item is a flat panel one texel thick standing just outside the
     * hand, with its plane facing sideways — the same way the game hangs a
     * sprite off the arm. The sprite's own axes map to forward and up, so a
     * tool drawn corner to corner comes out pointing up and forward without
     * any help. */

    /* Shrink an oversized texture so its longest side is at most `max`
     * texels, averaging over alpha so edges don't pick up halo colours. */
    function fitItem(rgba, w, h, max) {
        max = max || 16;
        const f = Math.max(1, Math.ceil(Math.max(w, h) / max));
        if (f === 1) return { data: new Uint8ClampedArray(rgba), width: w, height: h };
        const nw = Math.max(1, Math.round(w / f)), nh = Math.max(1, Math.round(h / f));
        const out = new Uint8ClampedArray(nw * nh * 4);
        for (let y = 0; y < nh; y++) {
            for (let x = 0; x < nw; x++) {
                let r = 0, g = 0, b = 0, a = 0, n = 0;
                for (let sy = y * f; sy < Math.min(h, (y + 1) * f); sy++) {
                    for (let sx = x * f; sx < Math.min(w, (x + 1) * f); sx++) {
                        const i = (sy * w + sx) * 4, al = rgba[i + 3] / 255;
                        r += rgba[i] * al; g += rgba[i + 1] * al; b += rgba[i + 2] * al;
                        a += al; n++;
                    }
                }
                const o = (y * nw + x) * 4;
                if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; }
                out[o + 3] = n ? Math.round(255 * a / n) : 0;
            }
        }
        return { data: out, width: nw, height: nh };
    }

    /* Opaque bounding box. The bottom-left of it becomes the grip, so an
     * item with transparent padding still sits in the hand. */
    function cropItem(rgba, w, h) {
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (rgba[(y * w + x) * 4 + 3] < 128) continue;
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
            }
        }
        if (x1 < 0) return null;
        return { x0, y0, cw: x1 - x0 + 1, ch: y1 - y0 + 1 };
    }

    /* Where the fist closes, in world cells. The item panel stands just
     * outside the arm, one block thick, the way the game hangs a sprite off
     * the hand rather than burying it in the limb. */
    function handAnchor(hand, pose, scale, parts) {
        const name = hand === 'right' ? 'rightArm' : 'leftArm';
        const p = parts[name];
        if (!p) return null;
        const isRight = hand === 'right';
        const sw = p.size[0] * scale, sh = p.size[1] * scale, sd = p.size[2] * scale;
        const bx = p.pos[0] * scale, by = p.pos[1] * scale, bz = p.pos[2] * scale;

        if (pose === 'tpose') {
            // The arm lies along x, so the hand is out at the fingertips and
            // the item hangs just beyond them.
            const shoulderX = isRight ? 4 * scale : 12 * scale;
            const tipX = isRight ? shoulderX - sh - scale : shoulderX + sh;
            return {
                isRight,
                x0: tipX,
                y: 24 * scale - 1 - Math.floor(sw / 2),
                z: bz + Math.floor(sd / 2),
                fx: tipX,
                fz: bz - scale
            };
        }

        // Arms hang down, so the fist is the bottom of the arm box.
        const swing = pose === 'walk' ? swingOffset(name, 0, sh) : 0;
        return {
            isRight,
            x0: isRight ? bx - scale : bx + sw,
            y: by + Math.floor(scale / 2),
            z: bz + Math.floor(sd / 2) + swing,
            fx: bx + Math.floor(sw / 2),
            fz: bz - scale + swing
        };
    }

    function emitItem(voxels, item, anchor, scale) {
        const w = item.width, rgba = item.data, idx = item.indices;
        const x0 = item.x0, y0 = item.y0, cw = item.cw, ch = item.ch;
        const mirror = !!item.mirror;

        // Sprite coordinates used below are u across and v counted up from
        // the bottom, so a tool drawn corner to corner reads as pointing up.
        const srcIndex = (u, v) => {
            const su = mirror ? cw - 1 - u : u;
            return (y0 + (ch - 1 - v)) * w + (x0 + su);
        };
        const opaque = (u, v) => rgba[srcIndex(u, v) * 4 + 3] >= 128;

        // The grip is the texel the hand closes around. Library items declare
        // it, so a sword is held by its handle. An uploaded image has no idea
        // where its handle is, so fall back to the opaque texel nearest the
        // bottom-left corner, which is where tool handles live by convention.
        let gu, gv;
        if (item.grip) {
            gu = item.grip[0] - x0;
            gv = (ch - 1) - (item.grip[1] - y0);
            if (mirror) gu = cw - 1 - gu;
            gu = Math.max(0, Math.min(cw - 1, gu));
            gv = Math.max(0, Math.min(ch - 1, gv));
        } else {
            let best = Infinity;
            gu = 0; gv = 0;
            for (let v = 0; v < ch; v++) {
                for (let u = 0; u < cw; u++) {
                    if (!opaque(u, v)) continue;
                    const d = u * u + v * v;
                    if (d < best) { best = d; gu = u; gv = v; }
                }
            }
            if (best === Infinity) return;
        }

        const front = item.facing === 'front';
        const rad = (item.angle || 0) * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        const a0 = -gu * scale, a1 = (cw - gu) * scale;
        const b0 = -gv * scale, b1 = (ch - gv) * scale;
        let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
        for (const c of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) {
            const A = c[0] * cos - c[1] * sin, B = c[0] * sin + c[1] * cos;
            if (A < minA) minA = A; if (A > maxA) maxA = A;
            if (B < minB) minB = B; if (B > maxB) maxB = B;
        }

        // Walk the destination cells and look backwards for a source texel, so
        // rotating never punches holes in the panel. (A, B) = (0, 0) is the
        // grip, which lands exactly on the fist.
        for (let A = Math.floor(minA); A <= Math.ceil(maxA); A++) {
            for (let B = Math.floor(minB); B <= Math.ceil(maxB); B++) {
                const ac = A + 0.5, bc = B + 0.5;
                const u = Math.floor((ac * cos + bc * sin) / scale) + gu;
                const v = Math.floor((-ac * sin + bc * cos) / scale) + gv;
                if (u < 0 || u >= cw || v < 0 || v >= ch) continue;
                if (!opaque(u, v)) continue;
                const bi = idx[srcIndex(u, v)];
                if (bi < 0) continue;
                const wy = anchor.y + B;
                if (front) {
                    // A shield and the like hang flat across the body rather
                    // than edge on, so the sprite spans x and the thickness
                    // goes into z.
                    const wx = anchor.fx + (anchor.isRight ? A : -A);
                    for (let k = 0; k < scale; k++) {
                        voxels.set(wx + ',' + wy + ',' + (anchor.fz - k), bi);
                    }
                } else {
                    // z counts back from the face, so forward along the sprite is -z.
                    const wz = anchor.z - A;
                    for (let k = 0; k < scale; k++) {
                        voxels.set((anchor.x0 + k) + ',' + wy + ',' + wz, bi);
                    }
                }
            }
        }
    }

    function normaliseBounds(voxels, slim) {
        if (!voxels.size) return { voxels, size: [0, 0, 0], count: 0, slim };
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (const k of voxels.keys()) {
            const c = k.split(',');
            const x = +c[0], y = +c[1], z = +c[2];
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
            if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        const out = new Map();
        for (const [k, v] of voxels) {
            const c = k.split(',');
            out.set((+c[0] - minX) + ',' + (+c[1] - minY) + ',' + (+c[2] - minZ), v);
        }
        return {
            voxels: out,
            size: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1],
            count: out.size,
            slim
        };
    }

    /* Rotate the finished model about the vertical axis so the statue faces a
     * chosen compass direction. `turns` is quarter turns anticlockwise from
     * south, which is the direction a player stands at yaw 0. */
    function orient(model, turns) {
        turns = ((turns % 4) + 4) % 4;
        const W = model.size[0], H = model.size[1], D = model.size[2];
        const out = new Map();
        let sw = W, sd = D;
        for (const [k, v] of model.voxels) {
            const c = k.split(',');
            let x = +c[0], y = +c[1], z = D - 1 - (+c[2]);
            let w = W, d = D;
            for (let t = 0; t < turns; t++) {
                const nx = z, nz = w - 1 - x;
                x = nx; z = nz;
                const nw = d; d = w; w = nw;
            }
            sw = w; sd = d;
            out.set(x + ',' + y + ',' + z, v);
        }
        return { voxels: out, size: [sw, H, sd], count: out.size, slim: model.slim };
    }

    /* ── gravity ──────────────────────────────────────────────────────
     * Sand, gravel and concrete powder fall the instant they are placed with
     * nothing beneath them, which on a hollow statue is nearly everywhere —
     * the shell is one block thick, so most of it is hanging over air.
     *
     * Walk the model from the ground up. A block that does not fall is always
     * stable. A falling block is stable only if it rests on the ground layer
     * or on something already known to be stable, so an unsupported column of
     * sand goes all the way up rather than just at the bottom. Anything still
     * unstable is swapped for the nearest solid colour, which then counts as
     * stable itself and can hold up whatever sits on top of it.
     *
     * `substitute` maps a palette index to the index of its solid stand-in,
     * or -1 where the palette offers nothing to swap in. */
    function stabilise(model, palette, substitute) {
        let anyFalling = false;
        for (const v of model.voxels.values()) {
            if (palette[v] && palette[v].g) { anyFalling = true; break; }
        }
        if (!anyFalling) return { model, replaced: 0, unfixable: 0 };

        const H = model.size[1];
        const byY = [];
        for (let y = 0; y < H; y++) byY.push([]);
        const coords = new Map();
        for (const k of model.voxels.keys()) {
            const c = k.split(',');
            const y = +c[1];
            coords.set(k, [+c[0], y, +c[2]]);
            if (y >= 0 && y < H) byY[y].push(k);
        }

        const out = new Map(model.voxels);
        const stable = new Set();
        let replaced = 0, unfixable = 0;

        for (let y = 0; y < H; y++) {
            for (const k of byY[y]) {
                const v = out.get(k);
                if (!palette[v] || !palette[v].g) { stable.add(k); continue; }
                const c = coords.get(k);
                // The bottom layer is taken to be resting on the ground.
                if (y === 0 || stable.has(c[0] + ',' + (y - 1) + ',' + c[2])) {
                    stable.add(k);
                    continue;
                }
                const sub = substitute ? substitute[v] : -1;
                if (sub === undefined || sub < 0) unfixable++;
                else { out.set(k, sub); replaced++; }
                stable.add(k);
            }
        }

        return {
            model: { voxels: out, size: model.size, count: out.size, slim: model.slim },
            replaced,
            unfixable
        };
    }

    /* Count blocks that would still drop, for verification and for warning
     * the user when their palette leaves nothing to swap in. */
    function countUnsupported(model, palette) {
        const H = model.size[1];
        const stable = new Set();
        const byY = [];
        for (let y = 0; y < H; y++) byY.push([]);
        const coords = new Map();
        for (const k of model.voxels.keys()) {
            const c = k.split(',');
            coords.set(k, [+c[0], +c[1], +c[2]]);
            if (+c[1] >= 0 && +c[1] < H) byY[+c[1]].push(k);
        }
        let bad = 0;
        for (let y = 0; y < H; y++) {
            for (const k of byY[y]) {
                const v = model.voxels.get(k);
                if (!palette[v] || !palette[v].g) { stable.add(k); continue; }
                const c = coords.get(k);
                if (y === 0 || stable.has(c[0] + ',' + (y - 1) + ',' + c[2])) stable.add(k);
                else bad++;
            }
        }
        return bad;
    }

    root.SkinModel = {
        prepare, build, orient, stabilise, countUnsupported, detectSlim,
        buildParts, faceRects, faceUV, fitItem, cropItem, handAnchor, FACE_PRIORITY
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
