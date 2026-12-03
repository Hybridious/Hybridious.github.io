/* script.js — ties the page together.
 *
 * Pipeline, re-run whenever anything changes:
 *   skin pixels -> prepare (outer layer) -> quantize (palette) ->
 *   build voxels -> orient -> preview + stats + export
 */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);

    const el = {
        uploadArea: $('uploadArea'), fileInput: $('fileInput'),
        usernameInput: $('usernameInput'), fetchBtn: $('fetchBtn'),
        skinStrip: $('skinStrip'), skinCanvas: $('skinCanvas'),
        skinName: $('skinName'), skinInfo: $('skinInfo'), clearSkin: $('clearSkin'),
        pose: $('pose'), modelType: $('modelType'), outerLayer: $('outerLayer'),
        outerHint: $('outerHint'), scale: $('scale'), scaleOut: $('scaleOut'),
        scaleHint: $('scaleHint'), facing: $('facing'), hollowSel: $('hollowSel'),
        presetChips: $('presetChips'), blockSearch: $('blockSearch'),
        mcVersion: $('mcVersion'),
        paletteCount: $('paletteCount'), dither: $('dither'),
        blockList: $('blockList'), thinBtn: $('thinBtn'), clearBlocks: $('clearBlocks'),
        gravity: $('gravity'), gravityNote: $('gravityNote'), gravityHint: $('gravityHint'),
        itemPicker: $('itemPicker'), itemGrid: $('itemGrid'), itemSearch: $('itemSearch'),
        itemNone: $('itemNone'), pickerFor: $('pickerFor'), pickerClose: $('pickerClose'),
        handsPanel: $('handsPanel'), handsTally: $('handsTally'), handsNote: $('handsNote'),
        format: $('format'), formatHint: $('formatHint'),
        downloadBtn: $('downloadBtn'), materialBtn: $('materialBtn'), status: $('status'),
        preview: $('preview'), emptyState: $('emptyState'),
        spinBtn: $('spinBtn'), resetViewBtn: $('resetViewBtn'),
        statDims: $('statDims'), statBlocks: $('statBlocks'),
        statHeight: $('statHeight'), statKinds: $('statKinds'), matBody: $('matBody')
    };

    const state = {
        skin: null,           // { data, width, height }
        name: 'statue',
        selected: new Set(),
        version: 21,
        items: { right: null, left: null },
        pickerHand: null,
        rows: [],
        exportModel: null,
        exportPalette: null,
        lastRows: []
    };

    // Per-hand DOM, looked up once so the two hands share one code path.
    const HANDS = ['right', 'left'].map(hand => {
        const cap = hand[0].toUpperCase() + hand.slice(1);
        return {
            hand,
            slot: $('slot' + cap), file: $('file' + cap), thumb: $('thumb' + cap),
            name: $('name' + cap), upload: $('upload' + cap), clear: $('clear' + cap),
            angle: $('angle' + cap), angleOut: $('angleOut' + cap), mirror: $('mirror' + cap)
        };
    });

    const viewer = Viewer.create(el.preview);

    /* ── palette helpers ─────────────────────────────────────────── */

    function availableBlocks() {
        const legacyOnly = el.format.value === 'schematic';
        const noFalling = el.gravity.value === 'exclude';
        const out = [];
        for (const fam of Blocks.FAMILIES) {
            for (const b of fam.blocks) {
                if (b.v > state.version) continue;
                if (legacyOnly && !b.lg) continue;
                if (noFalling && b.g) continue;
                out.push(b);
            }
        }
        return out;
    }

    function activePalette() {
        return availableBlocks().filter(b => state.selected.has(b.n));
    }

    /* For each falling block in the palette, the index of the closest solid
     * block to stand in for it. -1 when the palette has no solid block at all. */
    function fallbackMap(palette) {
        const solid = [];
        for (let i = 0; i < palette.length; i++) if (!palette[i].g) solid.push(i);
        const sub = new Int16Array(palette.length).fill(-1);
        if (!solid.length) return sub;
        const m = ColorMatch.createMatcher(solid.map(i => palette[i]));
        for (let i = 0; i < palette.length; i++) {
            if (!palette[i].g) continue;
            const c = palette[i].c;
            sub[i] = solid[m.match(c[0], c[1], c[2])];
        }
        return sub;
    }

    function applyPreset(key) {
        const p = Blocks.PRESETS[key];
        state.selected = new Set();
        if (p.families) {
            for (const fam of Blocks.FAMILIES) {
                if (p.families.indexOf(fam.id) === -1) continue;
                for (const b of fam.blocks) state.selected.add(b.n);
            }
        }
        if (p.blocks) for (const n of p.blocks) state.selected.add(n);
        syncSwatches();
        schedule();
    }

    /* ── block picker ─────────────────────────────────────────────── */

    function buildPicker() {
        // Presets
        el.presetChips.innerHTML = '';
        for (const key in Blocks.PRESETS) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip';
            btn.dataset.preset = key;
            btn.textContent = Blocks.PRESETS[key].label;
            btn.addEventListener('click', () => applyPreset(key));
            el.presetChips.appendChild(btn);
        }

        // Version select
        el.mcVersion.innerHTML = '';
        for (const v of Blocks.MC_VERSIONS) {
            const o = document.createElement('option');
            o.value = String(v.v);
            o.textContent = v.label;
            if (v.v === state.version) o.selected = true;
            el.mcVersion.appendChild(o);
        }

        // One row per colour, every block on it labelled. Built from the whole
        // catalogue so the layout never jumps around when the target version
        // or file format narrows what's usable.
        const everything = [];
        for (const fam of Blocks.FAMILIES) for (const b of fam.blocks) everything.push(b);
        state.rows = Blocks.colourRows(everything);

        el.blockList.innerHTML = '';
        for (const row of state.rows) {
            const wrap = document.createElement('div');
            wrap.className = 'crow';
            wrap.dataset.row = row.id;

            const bar = document.createElement('div');
            bar.className = 'crow-bar';
            bar.innerHTML =
                '<span class="crow-swatch" aria-hidden="true"></span>' +
                '<span class="crow-name"></span>' +
                '<span class="crow-count"></span>';
            bar.querySelector('.crow-swatch').style.background = 'rgb(' + row.swatch.join(',') + ')';
            bar.querySelector('.crow-name').textContent = row.name;

            const acts = document.createElement('span');
            acts.className = 'crow-acts';
            for (const [act, label, title] of [
                ['one', 'Just one', 'Keep only the most typical block of this colour'],
                ['all', 'All', 'Use every block of this colour'],
                ['none', 'None', 'Use no block of this colour']
            ]) {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'crow-act';
                b.textContent = label;
                b.title = title;
                b.setAttribute('aria-label', label + ' — ' + row.name);
                b.addEventListener('click', () => {
                    applyRowAction(row, act);
                    syncSwatches();
                    schedule();
                });
                acts.appendChild(b);
            }
            bar.appendChild(acts);

            const chips = document.createElement('div');
            chips.className = 'crow-chips';
            for (const b of row.blocks) {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'bchip';
                chip.dataset.block = b.n;
                chip.setAttribute('aria-pressed', 'false');
                chip.innerHTML = '<span class="bchip-sw" aria-hidden="true"></span>' +
                    '<span class="bchip-name"></span>';
                chip.querySelector('.bchip-sw').style.background = 'rgb(' + b.c.join(',') + ')';
                chip.querySelector('.bchip-name').textContent = displayName(b);
                chip.title = b.n + (b.g ? ' — falls if unsupported' : '') +
                    (b.t ? ' — see-through' : '');
                chip.addEventListener('click', () => {
                    if (chip.classList.contains('unavailable')) return;
                    if (state.selected.has(b.n)) state.selected.delete(b.n);
                    else state.selected.add(b.n);
                    syncSwatches();
                    schedule();
                });
                chips.appendChild(chip);
            }

            wrap.appendChild(bar);
            wrap.appendChild(chips);
            el.blockList.appendChild(wrap);
        }
    }

    function usableInRow(row) {
        const legacyOnly = el.format.value === 'schematic';
        const noFalling = el.gravity.value === 'exclude';
        return row.blocks.filter(b => b.v <= state.version &&
            (!legacyOnly || b.lg) && !(noFalling && b.g));
    }

    /* Which block of a row to keep when thinning. The row's most typical
     * colour is a fair default, but if a statue is already built, the block it
     * leans on hardest is the better answer — collapsing a row of near-blacks
     * to a generic black turns a purple robe brown. */
    function representative(candidates) {
        if (!candidates.length) return null;
        const counts = new Map();
        for (const r of state.lastRows) counts.set(r.block.n, r.count);
        let best = candidates[0], bestN = counts.get(best.n) || 0;
        for (const b of candidates) {
            const n = counts.get(b.n) || 0;
            if (n > bestN) { bestN = n; best = b; }
        }
        return best;
    }

    function applyRowAction(row, act) {
        const usable = usableInRow(row);
        const keep = act === 'one'
            ? representative(usable.filter(b => state.selected.has(b.n))) || representative(usable)
            : null;
        for (const b of usable) state.selected.delete(b.n);
        if (act === 'all') for (const b of usable) state.selected.add(b.n);
        else if (keep) state.selected.add(keep.n);
    }

    function syncSwatches() {
        const legacyOnly = el.format.value === 'schematic';
        const noFalling = el.gravity.value === 'exclude';
        const q = el.blockSearch.value.trim().toLowerCase();
        let visibleRows = 0;

        for (const row of state.rows) {
            const wrap = el.blockList.querySelector('[data-row="' + row.id + '"]');
            let shown = 0, on = 0, usable = 0;
            for (const b of row.blocks) {
                const chip = wrap.querySelector('[data-block="' + b.n + '"]');
                const ok = b.v <= state.version && (!legacyOnly || b.lg) && !(noFalling && b.g);
                chip.classList.toggle('unavailable', !ok);
                if (ok) usable++;
                const label = displayName(b).toLowerCase();
                const hit = !q || label.indexOf(q) !== -1 || b.n.indexOf(q) !== -1 ||
                    row.name.toLowerCase().indexOf(q) !== -1;
                chip.classList.toggle('gone', !hit);
                if (hit) shown++;
                const picked = ok && state.selected.has(b.n);
                chip.classList.toggle('on', picked);
                chip.setAttribute('aria-pressed', picked ? 'true' : 'false');
                if (picked) on++;
            }
            wrap.classList.toggle('hidden', shown === 0 || usable === 0);
            if (shown > 0 && usable > 0) visibleRows++;
            wrap.querySelector('.crow-count').textContent = on + '/' + usable;
            wrap.classList.toggle('empty-row', on === 0);
        }

        let none = el.blockList.querySelector('.no-results');
        if (visibleRows === 0) {
            if (!none) {
                none = document.createElement('p');
                none.className = 'no-results';
                el.blockList.appendChild(none);
            }
            none.textContent = q
                ? 'No blocks match "' + el.blockSearch.value.trim() + '".'
                : 'No blocks are available for these settings.';
        } else if (none) {
            none.remove();
        }

        const n = activePalette().length;
        el.paletteCount.textContent = n + (n === 1 ? ' block' : ' blocks');

        // Light up a preset chip when the selection matches it exactly.
        for (const chip of el.presetChips.children) {
            const p = Blocks.PRESETS[chip.dataset.preset];
            const want = new Set();
            if (p.families) {
                for (const fam of Blocks.FAMILIES) {
                    if (p.families.indexOf(fam.id) === -1) continue;
                    for (const b of fam.blocks) want.add(b.n);
                }
            }
            if (p.blocks) for (const bn of p.blocks) want.add(bn);
            const same = want.size === state.selected.size &&
                [...want].every(bn => state.selected.has(bn));
            chip.classList.toggle('on', same);
        }
    }

    /* Trim the palette to one block per colour. Fewer materials to gather and
     * a calmer surface, at some cost in colour accuracy — a row of near-blacks
     * collapsing to one loses the difference between them. */
    function thinPalette() {
        let dropped = 0;
        for (const row of state.rows) {
            const chosen = usableInRow(row).filter(b => state.selected.has(b.n));
            if (chosen.length < 2) continue;
            const keep = representative(chosen);
            for (const b of chosen) if (b !== keep) { state.selected.delete(b.n); dropped++; }
        }
        syncSwatches();
        say(dropped ? 'Dropped ' + dropped + ' blocks, one kept per colour.' : 'Already one per colour.');
        schedule();
    }

    /* ── skin loading ─────────────────────────────────────────────── */

    function readImage(img, label) {
        if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) {
            say('That PNG is ' + img.width + '×' + img.height + '. Skins need to be 64×64 or 64×32.', 'err');
            return;
        }
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const cx = c.getContext('2d');
        cx.drawImage(img, 0, 0);
        const id = cx.getImageData(0, 0, img.width, img.height);
        state.skin = { data: id.data, width: img.width, height: img.height };
        state.name = label || 'statue';

        el.skinCanvas.width = img.width;
        el.skinCanvas.height = img.height;
        const pc = el.skinCanvas.getContext('2d');
        pc.imageSmoothingEnabled = false;
        pc.clearRect(0, 0, img.width, img.height);
        pc.drawImage(img, 0, 0);

        el.skinStrip.hidden = false;
        el.skinName.textContent = state.name;
        el.emptyState.classList.add('gone');
        say('');
        schedule(0);
    }

    function handleFile(file) {
        if (!file) return;
        if (!/\.png$/i.test(file.name) && file.type !== 'image/png') {
            say('Skins have to be PNG files.', 'err');
            return;
        }
        const r = new FileReader();
        r.onload = e => {
            const img = new Image();
            img.onload = () => readImage(img, file.name.replace(/\.[^/.]+$/, ''));
            img.onerror = () => say('That file could not be read as an image.', 'err');
            img.src = e.target.result;
        };
        r.readAsDataURL(file);
    }

    /* ── skin lookup ──────────────────────────────────────────────────
     * Looking a skin up by username is the fragile path, and not because of
     * anything this page does. Mojang deprecated username-based skin lookups
     * and rate limits the name-to-UUID endpoint hard, so every avatar service
     * is guessing on the caller's behalf. MCHeads' own docs say to prefer
     * UUIDs because usernames "are more likely to fail".
     *
     * So: accept whatever the person has. A username, a UUID either way round,
     * a Mojang texture id, or a URL with one of those buried in it. */
    function classifyId(raw) {
        let s = (raw || '').trim();

        const tex = s.match(/textures\.minecraft\.net\/texture\/([0-9a-f]{32,64})/i);
        if (tex) return { kind: 'texture', id: tex[1].toLowerCase(), label: 'texture' };

        const namemc = s.match(/namemc\.com\/(?:profile|search\?q=)\/?([^/?#&]+)/i);
        if (namemc) s = decodeURIComponent(namemc[1]).replace(/\.\d+$/, '');

        const inUrl = s.match(/^https?:\/\/[^/]+\/(?:[a-z_]+\/)*([0-9a-zA-Z_-]{1,64})(?:\.png)?(?:[?#].*)?$/i);
        if (inUrl) s = inUrl[1];

        if (/^[0-9a-f]{64}$/i.test(s)) return { kind: 'texture', id: s.toLowerCase(), label: 'texture' };

        const plain = s.replace(/-/g, '');
        if (/^[0-9a-f]{32}$/i.test(plain)) return { kind: 'uuid', id: plain.toLowerCase(), label: 'UUID' };

        // Java usernames are 3-16 of [A-Za-z0-9_]. Bedrock gamertags allow
        // spaces, which MCHeads resolves through Floodgate when prefixed.
        if (/^[A-Za-z0-9_]{1,16}$/.test(s)) return { kind: 'name', id: s, label: 'username' };

        return { kind: 'bad', id: s, label: 'that' };
    }

    // Tried in order, skipping any that can't take the kind of id we have.
    // Crafatar dropped username support when Mojang disabled it, so it only
    // gets a look in for UUIDs.
    const SKIN_SOURCES = [
        {
            name: 'MCHeads', kinds: ['name', 'uuid', 'texture'],
            url: id => 'https://mc-heads.net/skin/' + encodeURIComponent(id)
        },
        {
            name: 'Crafatar', kinds: ['uuid'],
            url: id => 'https://crafatar.com/skins/' + encodeURIComponent(id) + '?default=404'
        },
        {
            name: 'Minotar', kinds: ['name'],
            url: id => 'https://minotar.net/skin/' + encodeURIComponent(id)
        }
    ];

    function decodeBlob(blob) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => { resolve(img); URL.revokeObjectURL(url); };
            img.onerror = () => { reject(new Error('not an image')); URL.revokeObjectURL(url); };
            img.src = url;
        });
    }

    /* The default skins, fetched rather than bundled — they're Mojang's
     * artwork, not ours to ship. Used only to spot a silent fallback. */
    let defaultSkins = null;
    async function loadDefaultSkins() {
        if (defaultSkins) return defaultSkins;
        defaultSkins = [];
        for (const n of ['MHF_Steve', 'MHF_Alex']) {
            try {
                const r = await fetch('https://mc-heads.net/skin/' + n);
                if (!r.ok) continue;
                const img = await decodeBlob(await r.blob());
                const c = document.createElement('canvas');
                c.width = img.width; c.height = img.height;
                const cx = c.getContext('2d');
                cx.drawImage(img, 0, 0);
                defaultSkins.push(cx.getImageData(0, 0, img.width, img.height));
            } catch (e) { /* not worth failing the lookup over */ }
        }
        return defaultSkins;
    }

    function samePixels(a, b) {
        if (!a || !b || a.width !== b.width || a.height !== b.height) return false;
        for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
        return true;
    }

    async function fetchSkin() {
        const raw = el.usernameInput.value.trim();
        if (!raw) { say('Type a username or UUID first.', 'err'); return; }

        const who = classifyId(raw);
        if (who.kind === 'bad') {
            say("That isn't a username, a UUID or a skin URL. Usernames are up to 16 letters, " +
                'digits and underscores.', 'err');
            return;
        }

        const sources = SKIN_SOURCES.filter(s => s.kinds.indexOf(who.kind) !== -1);
        el.fetchBtn.disabled = true;
        say('Looking up that ' + who.label + '…');

        let reached = false, lastStatus = 0;
        try {
            for (const src of sources) {
                let res;
                try {
                    res = await fetch(src.url(who.id));
                } catch (netErr) {
                    continue;                      // service unreachable, try the next
                }
                reached = true;
                if (!res.ok) { lastStatus = res.status; continue; }
                let img;
                try {
                    img = await decodeBlob(await res.blob());
                } catch (decodeErr) {
                    continue;                      // served something that wasn't a PNG
                }
                readImage(img, who.kind === 'name' ? who.id : raw.slice(0, 24));
                if (!state.skin) return;           // readImage rejected the size
                if (who.kind === 'name') await flagDefaultSkin(who);
                return;
            }

            if (!reached) {
                say('Could not reach any skin service. Check your connection, or an ad blocker ' +
                    'or privacy extension may be blocking it.', 'err');
            } else if (who.kind === 'name') {
                say('No skin came back for "' + who.id + '". Mojang limits username lookups, so ' +
                    'this fails even for real players — paste their UUID instead, or download ' +
                    'the PNG and drop it above.', 'err');
            } else {
                say('No skin found for that ' + who.label +
                    (lastStatus ? ' (' + lastStatus + ')' : '') + '.', 'err');
            }
        } finally {
            el.fetchBtn.disabled = false;
        }
    }

    /* Avatar services hand back Steve or Alex when they can't resolve a name,
     * with a perfectly happy 200, so a typo looks like a success. */
    async function flagDefaultSkin(who) {
        const c = document.createElement('canvas');
        c.width = state.skin.width; c.height = state.skin.height;
        const cx = c.getContext('2d');
        const mine = cx.createImageData(state.skin.width, state.skin.height);
        mine.data.set(state.skin.data);
        for (const d of await loadDefaultSkins()) {
            if (samePixels(d, mine)) {
                say('That came back as the default skin — either "' + who.id +
                    '" uses it, or the name did not resolve. Their UUID would be certain.', 'warn');
                return;
            }
        }
    }

    /* ── item picker ──────────────────────────────────────────────── */

    function drawThumb(canvas, sprite) {
        canvas.width = sprite.width;
        canvas.height = sprite.height;
        const cx = canvas.getContext('2d');
        cx.clearRect(0, 0, sprite.width, sprite.height);
        const id = cx.createImageData(sprite.width, sprite.height);
        id.data.set(sprite.data);
        cx.putImageData(id, 0, 0);
    }

    function buildItemPicker() {
        el.itemGrid.innerHTML = '';
        for (const group of Items.GROUPS) {
            const head = document.createElement('p');
            head.className = 'picker-group';
            head.textContent = group;
            head.dataset.group = group;
            el.itemGrid.appendChild(head);

            const row = document.createElement('div');
            row.className = 'picker-row';
            row.dataset.group = group;
            for (const def of Items.LIST) {
                if (def.group !== group) continue;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'pick';
                b.dataset.item = def.id;
                b.title = def.label;
                b.setAttribute('aria-label', def.label);
                const c = document.createElement('canvas');
                drawThumb(c, Items.sprite(def.id));
                b.appendChild(c);
                b.addEventListener('click', () => {
                    if (state.pickerHand) setLibraryItem(state.pickerHand, def.id);
                });
                row.appendChild(b);
            }
            el.itemGrid.appendChild(row);
        }
    }

    function setLibraryItem(hand, id) {
        const def = Items.get(id);
        const sprite = Items.sprite(id);
        if (!def || !sprite) return;
        const crop = SkinModel.cropItem(sprite.data, sprite.width, sprite.height);
        if (!crop) return;
        state.items[hand] = {
            fit: { data: sprite.data, width: sprite.width, height: sprite.height },
            crop,
            angle: def.angle || 0,
            mirror: false,
            label: def.label,
            id: def.id,
            grip: def.grip,
            facing: def.facing || 'side'
        };
        const ui = HANDS.find(h => h.hand === hand);
        ui.angle.value = String(def.angle || 0);
        ui.mirror.checked = false;
        say('');
        closePicker();
        syncHands();
        schedule(0);
    }

    function openPicker(hand) {
        state.pickerHand = hand;
        el.itemPicker.hidden = false;
        el.pickerFor.textContent = hand === 'right' ? 'Right hand' : 'Left hand';
        const held = state.items[hand];
        for (const b of el.itemGrid.querySelectorAll('.pick')) {
            b.classList.toggle('on', !!held && b.dataset.item === held.id);
        }
        el.itemSearch.value = '';
        filterPicker();
        el.itemSearch.focus();
    }

    function closePicker() {
        state.pickerHand = null;
        el.itemPicker.hidden = true;
    }

    function filterPicker() {
        const q = el.itemSearch.value.trim().toLowerCase();
        let shown = 0;
        for (const group of Items.GROUPS) {
            const row = el.itemGrid.querySelector('.picker-row[data-group="' + group + '"]');
            const head = el.itemGrid.querySelector('.picker-group[data-group="' + group + '"]');
            let hits = 0;
            for (const b of row.querySelectorAll('.pick')) {
                const def = Items.get(b.dataset.item);
                const hit = !q || def.label.toLowerCase().indexOf(q) !== -1 ||
                    def.id.indexOf(q.replace(/\s+/g, '_')) !== -1 ||
                    group.toLowerCase().indexOf(q) !== -1;
                b.classList.toggle('gone', !hit);
                if (hit) hits++;
            }
            row.hidden = hits === 0;
            head.hidden = hits === 0;
            shown += hits;
        }
        el.itemNone.hidden = shown > 0;
    }

    /* ── held items ───────────────────────────────────────────────── */

    function readItem(hand, img) {
        if (!img.width || !img.height) { say('That item texture is empty.', 'err'); return; }
        if (img.width > 256 || img.height > 256) {
            say('Item textures need to be 256×256 or smaller.', 'err');
            return;
        }
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const cx = c.getContext('2d');
        cx.drawImage(img, 0, 0);
        const raw = cx.getImageData(0, 0, img.width, img.height).data;

        // Bring anything oversized down to the 16 texels the game uses, so a
        // high-res pack texture doesn't produce a 60 block sword.
        const fit = SkinModel.fitItem(raw, img.width, img.height, 16);
        const crop = SkinModel.cropItem(fit.data, fit.width, fit.height);
        if (!crop) { say('That texture is completely transparent.', 'err'); return; }

        state.items[hand] = {
            fit, crop, angle: 0, mirror: false,
            label: 'Custom texture', grip: null, facing: 'side'
        };
        closePicker();
        const ui = HANDS.find(h => h.hand === hand);
        ui.angle.value = '0';
        ui.mirror.checked = false;
        say('');
        syncHands();
        schedule(0);
    }

    function handleItemFile(hand, file) {
        if (!file) return;
        if (!/\.png$/i.test(file.name) && file.type !== 'image/png') {
            say('Item textures have to be PNG files.', 'err');
            return;
        }
        const r = new FileReader();
        r.onload = e => {
            const img = new Image();
            img.onload = () => readItem(hand, img);
            img.onerror = () => say('That item texture could not be read.', 'err');
            img.src = e.target.result;
        };
        r.readAsDataURL(file);
    }

    function syncHands() {
        const armless = el.pose.value === 'head';
        if (armless) closePicker();
        el.handsPanel.classList.toggle('off', armless);
        el.handsNote.hidden = !armless;

        let held = 0;
        for (const ui of HANDS) {
            const it = state.items[ui.hand];
            ui.clear.hidden = !it;
            ui.slot.classList.toggle('filled', !!it);
            ui.thumb.hidden = !it;
            ui.name.textContent = it ? it.label : 'Choose an item';
            ui.angle.disabled = !it || armless;
            ui.mirror.disabled = !it || armless;
            ui.slot.disabled = armless;
            ui.upload.disabled = armless;
            ui.angleOut.textContent = (it ? it.angle : 0) + '°';
            if (!it) continue;
            held++;
            ui.thumb.width = it.fit.width;
            ui.thumb.height = it.fit.height;
            const tc = ui.thumb.getContext('2d');
            tc.clearRect(0, 0, it.fit.width, it.fit.height);
            const id = tc.createImageData(it.fit.width, it.fit.height);
            id.data.set(it.fit.data);
            tc.putImageData(id, 0, 0);
        }
        el.handsTally.textContent = armless ? 'no hands'
            : held === 0 ? 'nothing held'
                : held === 1 ? '1 item' : '2 items';
    }

    function itemsForBuild(matcher, dither) {
        if (el.pose.value === 'head') return null;
        const out = {};
        let any = false;
        for (const hand of ['right', 'left']) {
            const it = state.items[hand];
            if (!it) continue;
            any = true;
            out[hand] = {
                data: it.fit.data, width: it.fit.width, height: it.fit.height,
                indices: ColorMatch.quantize(it.fit.data, it.fit.width, it.fit.height, matcher, dither),
                x0: it.crop.x0, y0: it.crop.y0, cw: it.crop.cw, ch: it.crop.ch,
                angle: it.angle, mirror: it.mirror,
                grip: it.grip, facing: it.facing
            };
        }
        return any ? out : null;
    }

    /* ── build ────────────────────────────────────────────────────── */

    let timer = null;
    function schedule(delay) {
        clearTimeout(timer);
        timer = setTimeout(rebuild, delay === undefined ? 160 : delay);
    }

    function rebuild() {
        if (!state.skin) return;

        let palette = activePalette();
        let paletteNote = '';
        if (!palette.length) {
            palette = availableBlocks().filter(b => b.family === 'concrete');
            if (!palette.length) palette = availableBlocks().slice(0, 16);
            paletteNote = 'No blocks picked, so this is using concrete.';
        }

        const slim = el.modelType.value === 'auto' ? null : el.modelType.value === 'slim';
        const outer = el.outerLayer.value;
        const hollow = el.hollowSel.value === '1';
        let scale = parseInt(el.scale.value, 10);
        if (!hollow && scale > 4) {
            scale = 4;
            el.scale.value = '4';
            paletteNote = 'Filled statues are capped at 4× so your browser survives.';
        }
        el.scaleOut.textContent = scale + '×';

        const matcher = ColorMatch.createMatcher(palette);
        const tex = SkinModel.prepare(state.skin.data, state.skin.width, state.skin.height,
            { outer, slim });
        const dither = parseFloat(el.dither.value);
        const idx = ColorMatch.quantize(tex.data, 64, 64, matcher, dither);
        const items = itemsForBuild(matcher, dither);

        // Anything that falls and has nothing under it gets swapped for a
        // solid colour, so the statue does not collapse on paste. The preview
        // gets the same treatment or it would be showing a lie.
        const settle = el.gravity.value === 'fix'
            ? m => SkinModel.stabilise(m, palette, fallbackMap(palette))
            : m => ({ model: m, replaced: 0, unfixable: 0 });

        // Preview is always 1x and hollow — it looks identical from outside
        // and stays responsive to drag.
        const preview = settle(
            SkinModel.build(tex, idx, { pose: el.pose.value, scale: 1, hollow: true, outer, items }));
        const previewModel = SkinModel.orient(preview.model, 0);
        viewer.setModel(previewModel, palette);

        // The export model only differs from the preview when it is scaled,
        // filled, or turned to face another direction.
        const turns = parseInt(el.facing.value, 10);
        let fixed = preview;
        if (scale === 1 && hollow && turns === 0) {
            state.exportModel = previewModel;
        } else {
            fixed = settle(
                SkinModel.build(tex, idx, { pose: el.pose.value, scale, hollow, outer, items }));
            state.exportModel = SkinModel.orient(fixed.model, turns);
        }
        state.exportPalette = palette;
        reportGravity(fixed, palette);

        el.skinInfo.textContent =
            (tex.slim ? 'Slim arms' : 'Wide arms') + ' · ' +
            (tex.has64 ? '64×64' : '64×32 (legacy)');

        updateStats(state.exportModel, palette, scale);

        if (paletteNote) say(paletteNote, 'warn');
        else if (el.status.classList.contains('warn')) say('');

        el.downloadBtn.disabled = false;
        el.materialBtn.disabled = false;
    }

    function reportGravity(result, palette) {
        const mode = el.gravity.value;
        let msg = '', warn = false;
        if (mode === 'fix') {
            if (result.unfixable) {
                msg = result.unfixable.toLocaleString() +
                    ' falling blocks had no solid stand-in — everything you picked falls. Add a solid block.';
                warn = true;
            } else if (result.replaced) {
                msg = 'Swapped ' + result.replaced.toLocaleString() +
                    ' blocks that had nothing holding them up.';
            }
        } else if (mode === 'allow') {
            const bad = state.exportModel
                ? SkinModel.countUnsupported(state.exportModel, palette) : 0;
            if (bad) {
                msg = bad.toLocaleString() + ' blocks will drop out of the statue when you paste it.';
                warn = true;
            }
        }
        el.gravityNote.textContent = msg;
        el.gravityNote.className = warn ? 'hint hint-warn' : 'hint';
    }

    function updateStats(model, palette, scale) {
        const [W, H, L] = model.size;
        el.statDims.textContent = W + ' × ' + L;
        el.statHeight.textContent = H;
        el.statBlocks.textContent = model.count.toLocaleString();

        const rows = Schematic.tally(model, palette);
        state.lastRows = rows;
        el.statKinds.textContent = rows.length;

        el.matBody.innerHTML = '';
        if (!rows.length) {
            el.matBody.innerHTML = '<tr class="mat-empty"><td colspan="4">Nothing to build.</td></tr>';
            return;
        }
        for (const r of rows) {
            const tr = document.createElement('tr');
            const stacks = Math.floor(r.count / 64), rem = r.count % 64;
            const sb = stacks >= 27
                ? (Math.floor(stacks / 27) + ' box, ' + (stacks % 27) + '×64')
                : (stacks ? stacks + '×64' : '—');
            tr.innerHTML = '<td><span class="mat-name"><span class="mat-swatch"></span>' +
                '<span class="mat-label"></span></span></td>' +
                '<td class="mat-count"></td><td class="mat-stacks"></td>' +
                '<td class="mat-drop"><button type="button" class="mat-x">&times;</button></td>';
            tr.querySelector('.mat-swatch').style.background = 'rgb(' + r.block.c.join(',') + ')';
            tr.querySelector('.mat-label').textContent = displayName(r.block);
            tr.querySelector('.mat-count').textContent = r.count.toLocaleString();
            tr.querySelector('.mat-stacks').textContent = sb + (stacks && rem ? ' +' + rem : '');
            // Dropping a block here is the quickest way to get rid of something
            // you don't like: it leaves the palette and the statue re-picks.
            const x = tr.querySelector('.mat-x');
            x.title = 'Stop using ' + displayName(r.block);
            x.setAttribute('aria-label', 'Stop using ' + displayName(r.block));
            x.addEventListener('click', () => {
                state.selected.delete(r.block.n);
                syncSwatches();
                say('Dropped ' + displayName(r.block) + ' — the statue has re-picked around it.');
                schedule(0);
            });
            el.matBody.appendChild(tr);
        }
    }

    // Colour families name their blocks by shade only ("Cyan"), so they need
    // the family appended. The rest already read as full block names.
    const SELF_NAMING = { stone: 1, nature: 1, nether: 1, wood: 1 };
    function displayName(b) {
        if (SELF_NAMING[b.family]) return b.l;
        const f = Blocks.FAMILIES.find(x => x.id === b.family);
        return b.l + ' ' + (f ? f.label.toLowerCase() : '');
    }

    /* ── export ───────────────────────────────────────────────────── */

    function save(bytes, filename, mime) {
        const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    function download() {
        const model = state.exportModel;
        if (!model || !model.count) { say('Nothing to export yet.', 'err'); return; }
        const palette = state.exportPalette;
        const ver = Blocks.MC_VERSIONS.find(v => v.v === state.version) || Blocks.MC_VERSIONS[Blocks.MC_VERSIONS.length - 1];
        const opts = {
            dataVersion: ver.data,
            name: state.name,
            author: 'iTwistin yo Statue',
            description: 'Statue of ' + state.name
        };
        try {
            const fmt = el.format.value;
            if (fmt === 'litematic') {
                save(Schematic.toLitematic(model, palette, opts), state.name + '.litematic');
                say('Saved ' + state.name + '.litematic — ' + model.count.toLocaleString() + ' blocks.', 'ok');
            } else if (fmt === 'schem') {
                save(Schematic.toSponge(model, palette, opts), state.name + '.schem');
                say('Saved ' + state.name + '.schem — ' + model.count.toLocaleString() + ' blocks.', 'ok');
            } else {
                const r = Schematic.toLegacy(model, palette, opts);
                save(r.bytes, state.name + '.schematic');
                say(r.skipped
                    ? 'Saved, but ' + r.skipped + ' blocks had no 1.12 equivalent and were left out.'
                    : 'Saved ' + state.name + '.schematic — ' + model.count.toLocaleString() + ' blocks.',
                    r.skipped ? 'warn' : 'ok');
            }
        } catch (err) {
            say('Export failed: ' + err.message, 'err');
        }
    }

    function downloadMaterials() {
        if (!state.exportModel) return;
        const txt = Schematic.materialList(state.exportModel, state.exportPalette,
            'Materials for ' + state.name);
        save(new TextEncoder().encode(txt), state.name + '-materials.txt', 'text/plain');
        say('Saved the material list.', 'ok');
    }

    function say(msg, kind) {
        el.status.textContent = msg || '';
        el.status.className = 'status' + (kind ? ' ' + kind : '');
    }

    /* ── hints ────────────────────────────────────────────────────── */

    function updateHints() {
        const o = el.outerLayer.value;
        el.outerHint.textContent = o === 'blend'
            ? "Hats, jackets and sleeves become part of the statue's surface. Keeps the proportions right."
            : o === 'off'
                ? 'Builds the base skin only. Anything drawn on the second layer is dropped.'
                : 'Builds the second layer as a separate shell one block out, like the game renders it. Bulkier.';

        const s = parseInt(el.scale.value, 10);
        el.scaleHint.textContent = s === 1
            ? 'One block per skin pixel — 32 blocks tall.'
            : s + ' blocks per skin pixel — ' + (32 * s) + ' blocks tall.';

        const f = el.format.value;
        const g = el.gravity.value;
        el.gravityHint.textContent = g === 'fix'
            ? 'Sand, gravel and concrete powder can still be used, but any that would fall are replaced with a solid block of the closest colour.'
            : g === 'exclude'
                ? 'Leaves sand, gravel and concrete powder out of the palette entirely.'
                : 'Places them as drawn. Anything with air beneath it will fall when you paste the statue.';

        el.formatHint.innerHTML = f === 'litematic'
            ? 'Drop it in <span class="mono">.minecraft/schematics</span> and load it from the Litematica menu.'
            : f === 'schem'
                ? 'Put it in your server\'s <span class="mono">plugins/WorldEdit/schematics</span> folder, then <span class="mono">//schem load</span>.'
                : 'The old MCEdit format. Only blocks that existed in 1.12.2 can be written.';
    }

    /* ── events ───────────────────────────────────────────────────── */

    el.uploadArea.addEventListener('click', () => el.fileInput.click());
    el.uploadArea.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.fileInput.click(); }
    });
    el.uploadArea.addEventListener('dragover', e => {
        e.preventDefault();
        el.uploadArea.classList.add('dragover');
    });
    el.uploadArea.addEventListener('dragleave', () => el.uploadArea.classList.remove('dragover'));
    el.uploadArea.addEventListener('drop', e => {
        e.preventDefault();
        e.stopPropagation();
        el.uploadArea.classList.remove('dragover');
        handleFile(e.dataTransfer.files[0]);
    });
    el.fileInput.addEventListener('change', e => handleFile(e.target.files[0]));

    el.fetchBtn.addEventListener('click', fetchSkin);
    el.usernameInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); fetchSkin(); }
    });

    el.clearSkin.addEventListener('click', () => {
        state.skin = null;
        state.exportModel = null;
        el.skinStrip.hidden = true;
        el.emptyState.classList.remove('gone');
        el.fileInput.value = '';
        viewer.setModel({ voxels: new Map(), size: [0, 0, 0], count: 0 }, []);
        el.downloadBtn.disabled = true;
        el.materialBtn.disabled = true;
        el.statDims.textContent = el.statBlocks.textContent =
            el.statHeight.textContent = el.statKinds.textContent = '—';
        el.matBody.innerHTML =
            '<tr class="mat-empty"><td colspan="3">Load a skin to see what it takes to build.</td></tr>';
        say('');
    });

    for (const ui of HANDS) {
        ui.slot.addEventListener('click', () => {
            if (state.pickerHand === ui.hand) closePicker();
            else openPicker(ui.hand);
        });
        ui.upload.addEventListener('click', () => ui.file.click());
        // Dropping a PNG straight onto the slot still works.
        ui.slot.addEventListener('dragover', e => {
            e.preventDefault();
            e.stopPropagation();
            ui.slot.classList.add('dragover');
        });
        ui.slot.addEventListener('dragleave', () => ui.slot.classList.remove('dragover'));
        ui.slot.addEventListener('drop', e => {
            e.preventDefault();
            e.stopPropagation();
            ui.slot.classList.remove('dragover');
            handleItemFile(ui.hand, e.dataTransfer.files[0]);
        });
        ui.file.addEventListener('change', e => handleItemFile(ui.hand, e.target.files[0]));
        ui.clear.addEventListener('click', () => {
            state.items[ui.hand] = null;
            ui.file.value = '';
            if (state.pickerHand === ui.hand) closePicker();
            syncHands();
            schedule(0);
        });
        ui.angle.addEventListener('input', () => {
            const it = state.items[ui.hand];
            ui.angleOut.textContent = ui.angle.value + '°';
            if (!it) return;
            it.angle = parseInt(ui.angle.value, 10);
            schedule(120);
        });
        ui.mirror.addEventListener('change', () => {
            const it = state.items[ui.hand];
            if (!it) return;
            it.mirror = ui.mirror.checked;
            schedule(0);
        });
    }

    el.itemSearch.addEventListener('input', filterPicker);
    el.pickerClose.addEventListener('click', closePicker);
    el.itemPicker.addEventListener('keydown', e => {
        if (e.key === 'Escape') { closePicker(); }
    });

    for (const c of [el.pose, el.modelType, el.outerLayer, el.facing, el.hollowSel, el.dither]) {
        c.addEventListener('change', () => { updateHints(); syncHands(); schedule(); });
    }
    el.scale.addEventListener('input', () => {
        el.scaleOut.textContent = el.scale.value + '×';
        updateHints();
        schedule(220);
    });

    el.gravity.addEventListener('change', () => {
        updateHints();
        syncSwatches();
        schedule();
    });

    el.format.addEventListener('change', () => {
        updateHints();
        syncSwatches();
        schedule();
    });

    el.mcVersion.addEventListener('change', () => {
        state.version = parseInt(el.mcVersion.value, 10);
        syncSwatches();
        schedule();
    });

    el.blockSearch.addEventListener('input', syncSwatches);
    el.thinBtn.addEventListener('click', thinPalette);
    el.clearBlocks.addEventListener('click', () => {
        state.selected = new Set();
        syncSwatches();
        schedule();
    });

    el.downloadBtn.addEventListener('click', download);
    el.materialBtn.addEventListener('click', downloadMaterials);

    el.spinBtn.addEventListener('click', () => {
        const on = viewer.toggleSpin();
        el.spinBtn.textContent = on ? 'Pause' : 'Rotate';
        el.spinBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    el.resetViewBtn.addEventListener('click', () => {
        viewer.reset();
        el.spinBtn.textContent = viewer.spinning ? 'Pause' : 'Rotate';
    });

    // Dropping a skin anywhere on the page works too.
    document.addEventListener('dragover', e => e.preventDefault());
    document.addEventListener('drop', e => {
        e.preventDefault();
        if (e.dataTransfer && e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
    });

    /* ── go ───────────────────────────────────────────────────────── */
    buildPicker();
    buildItemPicker();
    applyPreset('balanced');
    // Respects prefers-reduced-motion, so read the real state back.
    el.spinBtn.textContent = viewer.spinning ? 'Pause' : 'Rotate';
    el.spinBtn.setAttribute('aria-pressed', viewer.spinning ? 'true' : 'false');
    updateHints();
    syncHands();
    say('');
})();
