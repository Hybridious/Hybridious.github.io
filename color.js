/* color.js — perceptual colour matching.
 *
 * The old version picked blocks by straight RGB distance, which is why two
 * near-identical skin pixels could land on completely different blocks.
 * Everything here works in CIE L*a*b* instead, which tracks how different
 * two colours actually look.
 */
(function (root) {
    'use strict';

    /* --- sRGB -> CIE L*a*b* (D65) --- */
    const _lin = c => {
        c /= 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const _f = t => t > 0.008856451679 ? Math.cbrt(t) : t / 0.1284185493 + 0.1379310345;

    function rgbToLab(r, g, b) {
        const R = _lin(r), G = _lin(g), B = _lin(b);
        const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
        const y = 0.2126729 * R + 0.7151522 * G + 0.0721750 * B;
        const z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
        const fx = _f(x), fy = _f(y), fz = _f(z);
        return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
    }

    /* --- CIE94 difference (graphic-arts weights) ---
     * Handles chroma and hue separately, so saturated colours aren't
     * pulled towards grey the way plain Lab distance pulls them. */
    function deltaE94(l1, l2) {
        const dL = l1[0] - l2[0];
        const da = l1[1] - l2[1];
        const db = l1[2] - l2[2];
        const c1 = Math.sqrt(l1[1] * l1[1] + l1[2] * l1[2]);
        const c2 = Math.sqrt(l2[1] * l2[1] + l2[2] * l2[2]);
        const dC = c1 - c2;
        const dH2 = Math.max(0, da * da + db * db - dC * dC);
        const sC = 1 + 0.045 * c1;
        const sH = 1 + 0.015 * c1;
        return Math.sqrt(dL * dL + (dC / sC) * (dC / sC) + dH2 / (sH * sH));
    }

    /* Matcher over a chosen palette. Caches by packed RGB because a 64x64
     * skin has at most a few hundred distinct colours. */
    function createMatcher(palette) {
        const labs = palette.map(b => rgbToLab(b.c[0], b.c[1], b.c[2]));
        const cache = new Map();

        function match(r, g, b) {
            const key = (r << 16) | (g << 8) | b;
            const hit = cache.get(key);
            if (hit !== undefined) return hit;
            const target = rgbToLab(r, g, b);
            let best = 0, bestD = Infinity;
            for (let i = 0; i < labs.length; i++) {
                const d = deltaE94(target, labs[i]);
                if (d < bestD) { bestD = d; best = i; }
            }
            cache.set(key, best);
            return best;
        }

        /* Error for dithering: how far the chosen block is from the target,
         * in plain RGB, since that is the space the error is carried in. */
        function residual(r, g, b, idx) {
            const c = palette[idx].c;
            return [r - c[0], g - c[1], b - c[2]];
        }

        return { match, residual, palette, size: palette.length };
    }

    /* Floyd–Steinberg over a texture, returning one palette index per texel.
     * `strength` 0..1 scales how much error is pushed to neighbours.
     * Fully transparent texels are skipped and marked -1. */
    function quantize(rgba, w, h, matcher, strength) {
        const out = new Int16Array(w * h).fill(-1);
        const s = strength || 0;
        // Working copy in float so diffused error doesn't clip early.
        const buf = new Float32Array(w * h * 3);
        for (let i = 0, p = 0; i < w * h; i++, p += 3) {
            buf[p] = rgba[i * 4];
            buf[p + 1] = rgba[i * 4 + 1];
            buf[p + 2] = rgba[i * 4 + 2];
        }

        const push = (x, y, er, eg, eb, f) => {
            if (x < 0 || x >= w || y < 0 || y >= h) return;
            if (rgba[(y * w + x) * 4 + 3] < 128) return;
            const p = (y * w + x) * 3;
            buf[p] += er * f; buf[p + 1] += eg * f; buf[p + 2] += eb * f;
        };

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                if (rgba[i * 4 + 3] < 128) continue;
                const p = i * 3;
                const r = Math.max(0, Math.min(255, Math.round(buf[p])));
                const g = Math.max(0, Math.min(255, Math.round(buf[p + 1])));
                const b = Math.max(0, Math.min(255, Math.round(buf[p + 2])));
                const idx = matcher.match(r, g, b);
                out[i] = idx;
                if (s > 0) {
                    const e = matcher.residual(r, g, b, idx);
                    const er = e[0] * s, eg = e[1] * s, eb = e[2] * s;
                    push(x + 1, y, er, eg, eb, 7 / 16);
                    push(x - 1, y + 1, er, eg, eb, 3 / 16);
                    push(x, y + 1, er, eg, eb, 5 / 16);
                    push(x + 1, y + 1, er, eg, eb, 1 / 16);
                }
            }
        }
        return out;
    }

    root.ColorMatch = { rgbToLab, deltaE94, createMatcher, quantize };
})(typeof globalThis !== 'undefined' ? globalThis : this);
