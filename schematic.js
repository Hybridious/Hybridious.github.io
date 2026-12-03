/* schematic.js — NBT writing and the three schematic formats.
 *
 *   .litematic  Litematica, 1.13+           (block state palette, packed longs)
 *   .schem      Sponge v2, WorldEdit 1.13+  (block state palette, varints)
 *   .schematic  MCEdit legacy, 1.12.2       (numeric ids + data bytes)
 *
 * All three are gzipped NBT. Block order is the same in every one:
 * index = (y * Length + z) * Width + x, with y up.
 */
(function (root) {
    'use strict';

    /* ---------- tagged values ---------- */
    const T = {
        END: 0, BYTE: 1, SHORT: 2, INT: 3, LONG: 4, FLOAT: 5, DOUBLE: 6,
        BYTE_ARRAY: 7, STRING: 8, LIST: 9, COMPOUND: 10, INT_ARRAY: 11, LONG_ARRAY: 12
    };
    const tag = (t, v) => ({ t, v });
    const NBT = {
        byte: v => tag(T.BYTE, v),
        short: v => tag(T.SHORT, v),
        int: v => tag(T.INT, v),
        long: v => tag(T.LONG, v),
        string: v => tag(T.STRING, v),
        byteArray: v => tag(T.BYTE_ARRAY, v),
        intArray: v => tag(T.INT_ARRAY, v),
        longArray: v => tag(T.LONG_ARRAY, v),
        list: (itemType, items) => tag(T.LIST, { itemType, items }),
        compound: obj => tag(T.COMPOUND, obj),
        T
    };

    /* ---------- writer ---------- */
    function Writer() {
        this.buf = new Uint8Array(1 << 16);
        this.len = 0;
    }
    Writer.prototype._need = function (n) {
        if (this.len + n <= this.buf.length) return;
        let cap = this.buf.length;
        while (cap < this.len + n) cap *= 2;
        const nb = new Uint8Array(cap);
        nb.set(this.buf.subarray(0, this.len));
        this.buf = nb;
    };
    Writer.prototype.u8 = function (v) { this._need(1); this.buf[this.len++] = v & 0xff; };
    Writer.prototype.u16 = function (v) { this.u8(v >> 8); this.u8(v); };
    Writer.prototype.u32 = function (v) { this.u8(v >> 24); this.u8(v >> 16); this.u8(v >> 8); this.u8(v); };
    Writer.prototype.u64 = function (v) {
        let b = BigInt.asUintN(64, BigInt(v));
        this._need(8);
        for (let i = 7; i >= 0; i--) { this.buf[this.len + i] = Number(b & 0xffn); b >>= 8n; }
        this.len += 8;
    };
    Writer.prototype.str = function (s) {
        const bytes = new TextEncoder().encode(s);
        this.u16(bytes.length);
        this._need(bytes.length);
        this.buf.set(bytes, this.len);
        this.len += bytes.length;
    };
    Writer.prototype.payload = function (node) {
        const v = node.v;
        switch (node.t) {
            case T.BYTE: this.u8(v); break;
            case T.SHORT: this.u16(v); break;
            case T.INT: this.u32(v); break;
            case T.LONG: this.u64(v); break;
            case T.STRING: this.str(v); break;
            case T.BYTE_ARRAY:
                this.u32(v.length);
                this._need(v.length);
                for (let i = 0; i < v.length; i++) this.buf[this.len + i] = v[i] & 0xff;
                this.len += v.length;
                break;
            case T.INT_ARRAY:
                this.u32(v.length);
                for (let i = 0; i < v.length; i++) this.u32(v[i]);
                break;
            case T.LONG_ARRAY:
                this.u32(v.length);
                for (let i = 0; i < v.length; i++) this.u64(v[i]);
                break;
            case T.LIST:
                this.u8(v.items.length ? v.itemType : T.END);
                this.u32(v.items.length);
                for (const it of v.items) {
                    const inner = (it && typeof it === 'object' && it.t !== undefined) ? it.v : it;
                    this.payload({ t: v.itemType, v: inner });
                }
                break;
            case T.COMPOUND:
                for (const k in v) {
                    const child = v[k];
                    if (child === null || child === undefined) continue;
                    this.u8(child.t);
                    this.str(k);
                    this.payload(child);
                }
                this.u8(T.END);
                break;
        }
    };
    function writeNBT(rootName, compound) {
        const w = new Writer();
        w.u8(T.COMPOUND);
        w.str(rootName);
        w.payload(compound);
        return w.buf.slice(0, w.len);
    }

    /* ---------- shared helpers ---------- */
    function gzip(bytes) {
        if (typeof pako !== 'undefined') return pako.gzip(bytes);
        if (root.__gzip) return root.__gzip(bytes);
        throw new Error('No gzip available');
    }

    /* Counts of each palette entry actually used by the model. */
    function tally(model, palette) {
        const counts = new Map();
        for (const v of model.voxels.values()) counts.set(v, (counts.get(v) || 0) + 1);
        const rows = [...counts.entries()]
            .map(([i, n]) => ({ block: palette[i], count: n }))
            .sort((a, b) => b.count - a.count);
        return rows;
    }

    /* Map model palette indices -> a compact per-file palette. */
    function compact(model, palette) {
        const used = new Map();     // model index -> file index
        const order = [];
        for (const v of model.voxels.values()) {
            if (!used.has(v)) { used.set(v, order.length); order.push(palette[v]); }
        }
        return { used, order };
    }

    /* ---------- Litematica ---------- */
    function toLitematic(model, palette, opts) {
        const [W, H, L] = model.size;
        const c = compact(model, palette);
        // Litematica expects air to exist in the palette; index 0 is the norm.
        const names = ['minecraft:air'].concat(c.order.map(b => 'minecraft:' + b.n));
        const nbits = Math.max(2, Math.ceil(Math.log2(names.length)));
        const volume = W * H * L;
        const longCount = Math.ceil((volume * nbits) / 64);
        const arr = new Array(longCount).fill(0n);
        const mask = (1n << BigInt(nbits)) - 1n;
        const M64 = (1n << 64n) - 1n;

        function setAt(index, value) {
            const startOffset = index * nbits;
            const startArr = Math.floor(startOffset / 64);
            const endArr = Math.floor((index * nbits + nbits - 1) / 64);
            const startBit = BigInt(startOffset % 64);
            const val = BigInt(value) & mask;
            arr[startArr] = (arr[startArr] & ~(mask << startBit) | (val << startBit)) & M64;
            if (startArr !== endArr) {
                const endOffset = 64n - startBit;
                const j1 = BigInt(nbits) - endOffset;
                arr[endArr] = (((arr[endArr] >> j1) << j1) | (val >> endOffset)) & M64;
            }
        }

        for (const [k, v] of model.voxels) {
            const p = k.split(',');
            const x = +p[0], y = +p[1], z = +p[2];
            setAt(y * W * L + z * W + x, c.used.get(v) + 1);
        }

        const now = BigInt(Date.now());
        const region = NBT.compound({
            Position: NBT.compound({ x: NBT.int(0), y: NBT.int(0), z: NBT.int(0) }),
            Size: NBT.compound({ x: NBT.int(W), y: NBT.int(H), z: NBT.int(L) }),
            BlockStatePalette: NBT.list(T.COMPOUND,
                names.map(n => NBT.compound({ Name: NBT.string(n) }))),
            Entities: NBT.list(T.COMPOUND, []),
            TileEntities: NBT.list(T.COMPOUND, []),
            PendingBlockTicks: NBT.list(T.COMPOUND, []),
            PendingFluidTicks: NBT.list(T.COMPOUND, []),
            BlockStates: NBT.longArray(arr)
        });

        const rootTag = NBT.compound({
            Version: NBT.int(6),
            SubVersion: NBT.int(1),
            MinecraftDataVersion: NBT.int(opts.dataVersion),
            Metadata: NBT.compound({
                EnclosingSize: NBT.compound({ x: NBT.int(W), y: NBT.int(H), z: NBT.int(L) }),
                Author: NBT.string(opts.author || ''),
                Description: NBT.string(opts.description || ''),
                Name: NBT.string(opts.name || 'statue'),
                RegionCount: NBT.int(1),
                TimeCreated: NBT.long(now),
                TimeModified: NBT.long(now),
                TotalBlocks: NBT.int(model.count),
                TotalVolume: NBT.int(volume)
            }),
            Regions: NBT.compound({ [opts.name || 'statue']: region })
        });
        return gzip(writeNBT('', rootTag));
    }

    /* ---------- Sponge v2 (.schem) ---------- */
    function toSponge(model, palette, opts) {
        const [W, H, L] = model.size;
        const c = compact(model, palette);
        const names = ['minecraft:air'].concat(c.order.map(b => 'minecraft:' + b.n));
        const paletteTag = {};
        names.forEach((n, i) => { paletteTag[n] = NBT.int(i); });

        const grid = new Int32Array(W * H * L); // 0 = air
        for (const [k, v] of model.voxels) {
            const p = k.split(',');
            grid[(+p[1] * L + (+p[2])) * W + (+p[0])] = c.used.get(v) + 1;
        }

        const data = [];
        for (let i = 0; i < grid.length; i++) {
            let val = grid[i];
            while (true) {
                if ((val & ~0x7f) === 0) { data.push(val); break; }
                data.push((val & 0x7f) | 0x80);
                val >>>= 7;
            }
        }

        const rootTag = NBT.compound({
            Version: NBT.int(2),
            DataVersion: NBT.int(opts.dataVersion),
            Metadata: NBT.compound({
                Name: NBT.string(opts.name || 'statue'),
                Author: NBT.string(opts.author || '')
            }),
            Width: NBT.short(W),
            Height: NBT.short(H),
            Length: NBT.short(L),
            Offset: NBT.intArray([0, 0, 0]),
            PaletteMax: NBT.int(names.length),
            Palette: NBT.compound(paletteTag),
            BlockData: NBT.byteArray(data)
        });
        return gzip(writeNBT('Schematic', rootTag));
    }

    /* ---------- Legacy MCEdit (.schematic) ---------- */
    function toLegacy(model, palette, opts) {
        const [W, H, L] = model.size;
        const total = W * H * L;
        const blocks = new Uint8Array(total);
        const data = new Uint8Array(total);
        let skipped = 0;
        for (const [k, v] of model.voxels) {
            const p = k.split(',');
            const b = palette[v];
            if (!b.lg) { skipped++; continue; }
            const i = ((+p[1]) * L + (+p[2])) * W + (+p[0]);
            blocks[i] = b.lg[0];
            data[i] = b.lg[1];
        }
        const rootTag = NBT.compound({
            Width: NBT.short(W),
            Height: NBT.short(H),
            Length: NBT.short(L),
            Materials: NBT.string('Alpha'),
            Blocks: NBT.byteArray(blocks),
            Data: NBT.byteArray(data),
            Entities: NBT.list(T.COMPOUND, []),
            TileEntities: NBT.list(T.COMPOUND, [])
        });
        return { bytes: gzip(writeNBT('Schematic', rootTag)), skipped };
    }

    /* ---------- Material list ---------- */
    function materialList(model, palette, title) {
        const rows = tally(model, palette);
        const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
        const lines = [];
        lines.push(title);
        lines.push('='.repeat(title.length));
        lines.push('');
        lines.push(pad('Block', 30) + pad('Count', 10) + 'Stacks');
        lines.push('-'.repeat(52));
        for (const r of rows) {
            const stacks = Math.floor(r.count / 64), rem = r.count % 64;
            const sb = stacks >= 27
                ? Math.floor(stacks / 27) + ' SB + ' + (stacks % 27) + 'x64'
                : (stacks ? stacks + 'x64' : '');
            lines.push(pad(r.block.l + ' (' + r.block.n + ')', 30) +
                pad(String(r.count), 10) + (sb ? sb + (rem ? ' + ' + rem : '') : rem));
        }
        lines.push('-'.repeat(52));
        lines.push(pad('Total', 30) + String(model.count));
        return lines.join('\n');
    }

    root.Schematic = { NBT, writeNBT, toLitematic, toSponge, toLegacy, materialList, tally };
})(typeof globalThis !== 'undefined' ? globalThis : this);
