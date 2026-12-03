/* items.js — the built-in item library.
 *
 * Sprites are drawn here rather than shipped as image files: Mojang's
 * textures are not ours to redistribute, and drawing them means every item
 * can declare where the fist closes around it. Each is 16x16, the same grid
 * the game uses, so one texel becomes one block at 1x.
 *
 * Each entry carries:
 *   grip   [u, v] texel the hand holds, measured from the top-left
 *   angle  degrees of extra roll on top of the sprite's own diagonal
 */
(function (root) {
    'use strict';

    const S = 16;

    /* ── tiny drawing kit ─────────────────────────────────────────── */
    function blank() { return new Uint8ClampedArray(S * S * 4); }

    function hex(h) {
        return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    }

    function px(img, x, y, c) {
        x = Math.round(x); y = Math.round(y);
        if (x < 0 || x >= S || y < 0 || y >= S) return;
        const i = (y * S + x) * 4;
        img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; img[i + 3] = 255;
    }

    function line(img, x0, y0, x1, y1, c, w) {
        w = w || 1;
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 3 + 1;
        const off = (w - 1) / 2;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
            for (let dy = 0; dy < w; dy++) {
                for (let dx = 0; dx < w; dx++) px(img, x - off + dx, y - off + dy, c);
            }
        }
    }

    function rect(img, x, y, w, h, c) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(img, x + i, y + j, c);
    }

    function poly(img, pts, c) {
        let minY = Infinity, maxY = -Infinity;
        for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
        for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
            const xs = [];
            for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length];
                if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) {
                    xs.push(a[0] + (y + 0.5 - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
                }
            }
            xs.sort((u, v) => u - v);
            for (let i = 0; i + 1 < xs.length; i += 2) {
                for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]) - 1; x++) px(img, x, y, c);
            }
        }
    }

    /* Chain of line segments, for curved tool heads. */
    function path(img, pts, c, w) {
        for (let i = 0; i + 1 < pts.length; i++) {
            line(img, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c, w);
        }
    }

    function disc(img, cx, cy, r, c) {
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
            for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
                const dx = x - cx, dy = y - cy;
                if (dx * dx + dy * dy <= r * r) px(img, x, y, c);
            }
        }
    }

    /* Darken the lower-right rim of every shape, which is what gives
     * Minecraft's own sprites their sense of volume. */
    function shade(img) {
        const out = new Uint8ClampedArray(img);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const i = (y * S + x) * 4;
                if (img[i + 3] < 128) continue;
                const right = x + 1 < S && img[(y * S + x + 1) * 4 + 3] >= 128;
                const below = y + 1 < S && img[((y + 1) * S + x) * 4 + 3] >= 128;
                if (right && below) continue;
                out[i] = Math.round(img[i] * 0.7);
                out[i + 1] = Math.round(img[i + 1] * 0.7);
                out[i + 2] = Math.round(img[i + 2] * 0.7);
            }
        }
        return out;
    }

    /* ── palettes ─────────────────────────────────────────────────── */
    const STICK = hex('#7A5A32'), STICK_D = hex('#53381C');

    const MATERIALS = [
        { id: 'wooden', label: 'Wooden', main: '#A2814F', dark: '#6E5433' },
        { id: 'stone', label: 'Stone', main: '#9B9B9B', dark: '#6C6C6C' },
        { id: 'iron', label: 'Iron', main: '#DCDCDC', dark: '#9E9E9E' },
        { id: 'golden', label: 'Golden', main: '#F7DF55', dark: '#BE922A' },
        { id: 'diamond', label: 'Diamond', main: '#54E5D8', dark: '#2FAFA5' },
        { id: 'netherite', label: 'Netherite', main: '#54494E', dark: '#332C31' }
    ];

    /* ── tool shapes ──────────────────────────────────────────────── *
     * All five follow the game's convention: handle at the bottom-left,
     * business end at the top-right, so the diagonal already points the way
     * the tool should sit in a fist. */
    const TOOLS = [
        {
            id: 'sword', label: 'Sword', grip: [3, 13], angle: 20,
            draw(img, m, d) {
                line(img, 2.5, 14.5, 6, 11, STICK, 2);
                line(img, 3, 9.5, 7.5, 14, m, 2);          // cross guard
                line(img, 6, 10, 13, 3, m, 3);             // blade
                line(img, 13, 3, 14, 2, m, 2);             // point
            }
        },
        {
            id: 'pickaxe', label: 'Pickaxe', grip: [3, 13], angle: 20,
            draw(img, m, d) {
                line(img, 2.5, 14.5, 11, 6, STICK, 2);
                // Shallow crescent across the top with both tips dipping down.
                path(img, [[4, 6], [6, 3], [9, 1.5], [12, 2], [14, 5]], m, 2);
            }
        },
        {
            id: 'axe', label: 'Axe', grip: [3, 13], angle: 20,
            draw(img, m, d) {
                line(img, 2.5, 14.5, 11, 6, STICK, 2);
                // Wedge hanging off the left of the haft.
                // Flat cutting edge outboard, tapering back to the haft.
                poly(img, [[5, 2], [5, 8], [9, 7], [11, 6], [11, 3], [9, 1]], m);
            }
        },
        {
            id: 'shovel', label: 'Shovel', grip: [3, 13], angle: 20,
            draw(img, m, d) {
                line(img, 2.5, 14.5, 11, 6, STICK, 2);
                poly(img, [[9, 2], [12, 1], [14, 3], [14, 5], [11, 7], [9, 5]], m);
            }
        },
        {
            id: 'hoe', label: 'Hoe', grip: [3, 13], angle: 20,
            draw(img, m, d) {
                line(img, 2.5, 14.5, 11, 6, STICK, 2);
                line(img, 10, 5, 14, 2.5, m, 2);           // blade bar
                line(img, 10.5, 3, 10.5, 6, m, 2);         // neck
            }
        }
    ];

    /* ── everything else ──────────────────────────────────────────── */
    const OTHERS = [
        {
            id: 'stick', label: 'Stick', group: 'Materials', grip: [4, 13], angle: 0,
            draw(img) { line(img, 3.5, 13.5, 11.5, 5.5, STICK, 2); }
        },
        {
            id: 'bone', label: 'Bone', group: 'Materials', grip: [4, 13], angle: 0,
            draw(img) {
                const w = hex('#E5E3D4');
                line(img, 4, 13, 12, 5, w, 2);
                disc(img, 3.5, 13.5, 1.6, w); disc(img, 12.5, 4.5, 1.6, w);
            }
        },
        {
            id: 'blaze_rod', label: 'Blaze Rod', group: 'Materials', grip: [4, 13], angle: 0,
            draw(img) {
                line(img, 4, 13.5, 12, 4, hex('#F0B22C'), 3);
                line(img, 5, 12.5, 11.5, 5, hex('#FFE36B'), 1);
            }
        },
        {
            id: 'feather', label: 'Feather', group: 'Materials', grip: [4, 13], angle: 0,
            draw(img) {
                line(img, 4, 13.5, 12, 3.5, hex('#DCDCDC'), 1);
                for (let i = 0; i < 6; i++) {
                    line(img, 5 + i * 1.2, 12 - i * 1.2, 7.5 + i * 1.1, 12.5 - i * 1.3, hex('#F2F2F2'), 1);
                }
            }
        },
        {
            id: 'torch', label: 'Torch', group: 'Utility', grip: [7, 13], angle: 0,
            draw(img) {
                rect(img, 7, 7, 3, 8, STICK);
                rect(img, 6, 3, 4, 4, hex('#F2A020'));
                rect(img, 7, 2, 2, 2, hex('#FFDF6B'));
            }
        },
        {
            id: 'lantern', label: 'Lantern', group: 'Utility', grip: [7, 12], angle: 0,
            draw(img) {
                line(img, 8, 1, 8, 4, hex('#8A8A8A'), 1);
                rect(img, 5, 5, 6, 7, hex('#9A9A9A'));
                rect(img, 6, 6, 4, 5, hex('#FFD255'));
                rect(img, 5, 12, 6, 1, hex('#6E6E6E'));
            }
        },
        {
            id: 'bucket', label: 'Bucket', group: 'Utility', grip: [7, 13], angle: 0,
            draw(img) {
                poly(img, [[4, 6], [12, 6], [11, 13], [5, 13]], hex('#B4B4B4'));
                rect(img, 3, 5, 10, 2, hex('#D2D2D2'));
                path(img, [[4, 5], [6, 2], [10, 2], [12, 5]], hex('#8E8E8E'), 1);
            }
        },
        {
            id: 'book', label: 'Book', group: 'Utility', grip: [7, 12], angle: 0,
            draw(img) {
                rect(img, 3, 3, 10, 11, hex('#8A5A2B'));
                rect(img, 5, 4, 7, 9, hex('#E8E2CE'));
                rect(img, 3, 3, 2, 11, hex('#6B4520'));
            }
        },
        {
            id: 'compass', label: 'Compass', group: 'Utility', grip: [7, 12], angle: 0,
            draw(img) {
                disc(img, 8, 8, 6, hex('#9A9A9A'));
                disc(img, 8, 8, 4, hex('#31456E'));
                rect(img, 7, 5, 2, 3, hex('#C63A3A'));
                rect(img, 7, 9, 2, 3, hex('#E4E4E4'));
            }
        },
        {
            id: 'clock', label: 'Clock', group: 'Utility', grip: [7, 12], angle: 0,
            draw(img) {
                disc(img, 8, 8, 6, hex('#C49A26'));
                disc(img, 8, 8, 4, hex('#2B4C86'));
                disc(img, 8, 7, 2, hex('#F5E27A'));
            }
        },
        {
            id: 'bow', label: 'Bow', group: 'Combat', grip: [5, 9], angle: 0,
            draw(img) {
                const w = hex('#8A5A2B');
                line(img, 5, 2, 10, 4, w, 2);
                line(img, 10, 4, 11, 8, w, 2);
                line(img, 11, 8, 10, 12, w, 2);
                line(img, 10, 12, 5, 14, w, 2);
                line(img, 5, 2, 4, 14, hex('#D8D8D8'), 1);  // string
                line(img, 3, 8, 12, 8, STICK, 1);           // nocked arrow
                line(img, 12, 8, 14, 8, hex('#B0B0B0'), 1);
            }
        },
        {
            id: 'arrow', label: 'Arrow', group: 'Combat', grip: [4, 13], angle: 20,
            draw(img) {
                line(img, 3.5, 13.5, 12, 5, STICK, 1);
                line(img, 11, 5, 13.5, 2.5, hex('#B0B0B0'), 2);
                line(img, 3, 13, 5, 11, hex('#E0E0E0'), 1);
                line(img, 4, 14, 6, 12, hex('#E0E0E0'), 1);
            }
        },
        {
            id: 'trident', label: 'Trident', group: 'Combat', grip: [4, 13], angle: 20,
            draw(img) {
                const t = hex('#5C8F8C');
                line(img, 3, 14, 10, 7, t, 2);          // shaft
                line(img, 7.5, 4.5, 12.5, 9.5, t, 1);   // bar, square to the shaft
                line(img, 7.5, 4.5, 10.5, 1.5, t, 1);   // three prongs, parallel
                line(img, 10, 7, 13, 4, t, 1);
                line(img, 12.5, 9.5, 15, 7, t, 1);
            }
        },
        {
            id: 'shield', label: 'Shield', group: 'Combat', grip: [7, 7], angle: 0, facing: 'front',
            draw(img) {
                rect(img, 3, 2, 10, 9, hex('#9A9A9A'));
                for (let i = 0; i < 3; i++) rect(img, 4 + i, 11 + i, 8 - i * 2, 1, hex('#9A9A9A'));
                rect(img, 4, 3, 8, 7, hex('#A33C3C'));
                rect(img, 7, 3, 2, 9, hex('#7A5A32'));
            }
        },
        {
            id: 'apple', label: 'Apple', group: 'Food', grip: [7, 12], angle: 0,
            draw(img) {
                disc(img, 8, 9, 5, hex('#D2352F'));
                rect(img, 8, 3, 1, 3, hex('#6B4520'));
                line(img, 9, 3, 12, 4, hex('#4E8B34'), 2);
            }
        },
        {
            id: 'golden_apple', label: 'Golden Apple', group: 'Food', grip: [7, 12], angle: 0,
            draw(img) {
                disc(img, 8, 9, 5, hex('#F2C438'));
                rect(img, 8, 3, 1, 3, hex('#6B4520'));
                line(img, 9, 3, 12, 4, hex('#4E8B34'), 2);
            }
        },
        {
            id: 'bread', label: 'Bread', group: 'Food', grip: [7, 11], angle: 0,
            draw(img) {
                rect(img, 3, 6, 11, 6, hex('#B87A3C'));
                rect(img, 4, 5, 9, 1, hex('#CE9450'));
                rect(img, 4, 12, 9, 1, hex('#96602C'));
                for (let i = 0; i < 3; i++) rect(img, 5 + i * 3, 7, 2, 1, hex('#DEB070'));
            }
        },
        {
            id: 'carrot', label: 'Carrot', group: 'Food', grip: [5, 13], angle: 0,
            draw(img) {
                line(img, 4.5, 13.5, 10, 8, hex('#E07A1E'), 3);
                line(img, 3.5, 14.5, 5, 13, hex('#E07A1E'), 1);
                line(img, 10, 7, 13, 4, hex('#4E8B34'), 2);
                line(img, 11, 8, 13, 6, hex('#66A845'), 1);
            }
        },
        {
            id: 'cookie', label: 'Cookie', group: 'Food', grip: [7, 11], angle: 0,
            draw(img) {
                disc(img, 8, 8, 5.5, hex('#C08A4E'));
                for (const p of [[6, 6], [10, 7], [7, 10], [10, 10]]) px(img, p[0], p[1], hex('#5A3A1E'));
            }
        },
        {
            id: 'ender_pearl', label: 'Ender Pearl', group: 'Utility', grip: [7, 11], angle: 0,
            draw(img) {
                disc(img, 8, 8, 5.5, hex('#177667'));
                disc(img, 7, 7, 2.5, hex('#4FC7B0'));
            }
        },
        {
            id: 'potion', label: 'Potion', group: 'Utility', grip: [7, 12], angle: 0,
            draw(img) {
                rect(img, 6, 2, 4, 3, hex('#C0B49A'));
                disc(img, 8, 10, 4.5, hex('#D8D4C8'));
                disc(img, 8, 11, 3.2, hex('#C2397F'));
                rect(img, 6, 1, 4, 2, hex('#8A7A5A'));
            }
        }
    ];

    /* ── assemble ─────────────────────────────────────────────────── */
    const LIST = [];
    for (const t of TOOLS) {
        for (const mat of MATERIALS) {
            LIST.push({
                id: mat.id + '_' + t.id,
                label: mat.label + ' ' + t.label,
                group: 'Tools',
                grip: t.grip,
                angle: t.angle,
                facing: 'side',
                _draw: t.draw,
                _mat: mat
            });
        }
    }
    for (const o of OTHERS) {
        LIST.push({
            id: o.id, label: o.label, group: o.group || 'Utility',
            grip: o.grip, angle: o.angle, facing: o.facing || 'side',
            _draw: o.draw, _mat: null
        });
    }

    const cache = new Map();
    function sprite(id) {
        if (cache.has(id)) return cache.get(id);
        const def = LIST.find(i => i.id === id);
        if (!def) return null;
        const img = blank();
        def._draw(img, def._mat ? hex(def._mat.main) : null,
            def._mat ? hex(def._mat.dark) : null);
        const res = { data: shade(img), width: S, height: S };
        cache.set(id, res);
        return res;
    }

    function get(id) { return LIST.find(i => i.id === id) || null; }

    const GROUPS = [];
    for (const i of LIST) if (GROUPS.indexOf(i.group) === -1) GROUPS.push(i.group);

    root.Items = { LIST, GROUPS, MATERIALS, sprite, get, SIZE: S };
})(typeof globalThis !== 'undefined' ? globalThis : this);
