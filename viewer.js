/* viewer.js — turntable preview of the voxel model.
 *
 * Plain canvas 2D: every exposed voxel face becomes a shaded quad, sorted back
 * to front. No WebGL and no libraries, so it works offline and degrades
 * predictably. A statue is a couple of thousand quads, which redraws fast
 * enough to drag around smoothly.
 */
(function (root) {
    'use strict';

    // Face definitions: normal, corner offsets, and a shading factor that
    // mimics Minecraft's own directional lighting.
    const FACES = [
        { n: [0, 1, 0], s: 1.00, c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] }, // top
        { n: [0, -1, 0], s: 0.45, c: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] }, // bottom
        { n: [0, 0, 1], s: 0.82, c: [[0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0, 1]] }, // +z
        { n: [0, 0, -1], s: 0.82, c: [[1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 0]] }, // -z
        { n: [1, 0, 0], s: 0.65, c: [[1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]] }, // +x
        { n: [-1, 0, 0], s: 0.65, c: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] }  // -x
    ];

    function create(canvas, opts) {
        opts = opts || {};
        const ctx = canvas.getContext('2d');
        let quads = [];
        let size = [0, 0, 0];
        let yaw = 0.62, pitch = 0.22, zoom = 1;
        let dragging = false, lastX = 0, lastY = 0, moved = false;
        let spin = true, raf = null;
        let last = 0;
        const reduce = root.matchMedia
            && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) spin = false;

        function setModel(model, palette) {
            quads = [];
            size = model.size.slice();
            if (!model.count) { draw(); return; }
            const has = k => model.voxels.has(k);
            for (const [k, vi] of model.voxels) {
                const p = k.split(',');
                const x = +p[0], y = +p[1], z = +p[2];
                const col = palette[vi].c;
                for (let f = 0; f < 6; f++) {
                    const n = FACES[f].n;
                    if (has((x + n[0]) + ',' + (y + n[1]) + ',' + (z + n[2]))) continue;
                    quads.push({ x, y, z, f, r: col[0], g: col[1], b: col[2] });
                }
            }
            draw();
        }

        function project() {
            const cy = Math.cos(yaw), sy = Math.sin(yaw);
            const cp = Math.cos(pitch), sp = Math.sin(pitch);
            // Camera direction (from origin towards the viewer).
            const d = [sy * cp, sp, cy * cp];
            const r = [cy, 0, -sy];
            const u = [-sy * sp, cp, -cy * sp];
            return { d, r, u };
        }

        function draw() {
            const dpr = root.devicePixelRatio || 1;
            const w = canvas.clientWidth || 480, h = canvas.clientHeight || 480;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            if (!quads.length) return;

            const [W, H, D] = size;
            const cx = W / 2, cyy = H / 2, cz = D / 2;
            const basis = project();
            const span = Math.max(W, H, D) || 1;
            const scale = (Math.min(w, h) * 0.82 / span) * zoom;
            const ox = w / 2, oy = h / 2;

            const px = (x, y, z) => {
                const vx = x - cx, vy = y - cyy, vz = z - cz;
                return [
                    ox + (vx * basis.r[0] + vy * basis.r[1] + vz * basis.r[2]) * scale,
                    oy - (vx * basis.u[0] + vy * basis.u[1] + vz * basis.u[2]) * scale
                ];
            };
            const dep = (x, y, z) => (x - cx) * basis.d[0] + (y - cyy) * basis.d[1] + (z - cz) * basis.d[2];

            // Back-face cull, then sort what's left back to front.
            const vis = [];
            for (const q of quads) {
                const n = FACES[q.f].n;
                const facing = n[0] * basis.d[0] + n[1] * basis.d[1] + n[2] * basis.d[2];
                if (facing <= 0.001) continue;
                vis.push([dep(q.x + 0.5 + n[0] * 0.5, q.y + 0.5 + n[1] * 0.5, q.z + 0.5 + n[2] * 0.5), q]);
            }
            vis.sort((a, b) => a[0] - b[0]);

            // Selection box behind the statue.
            drawBox(px, dep, false);

            for (let i = 0; i < vis.length; i++) {
                const q = vis[i][1];
                const F = FACES[q.f];
                const s = F.s;
                const fill = 'rgb(' + (q.r * s | 0) + ',' + (q.g * s | 0) + ',' + (q.b * s | 0) + ')';
                ctx.beginPath();
                for (let c = 0; c < 4; c++) {
                    const o = F.c[c];
                    const pt = px(q.x + o[0], q.y + o[1], q.z + o[2]);
                    if (c === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
                }
                ctx.closePath();
                ctx.fillStyle = fill;
                ctx.fill();
                // Same-colour hairline stroke hides the antialiasing seams
                // between adjacent quads.
                ctx.strokeStyle = fill;
                ctx.lineWidth = 0.7;
                ctx.stroke();
            }

            drawBox(px, dep, true);
        }

        /* WorldEdit-style selection outline around the model bounds. */
        function drawBox(px, dep, front) {
            const [W, H, D] = size;
            const c = [[0, 0, 0], [W, 0, 0], [W, 0, D], [0, 0, D],
            [0, H, 0], [W, H, 0], [W, H, D], [0, H, D]];
            const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
            [0, 4], [1, 5], [2, 6], [3, 7]];
            const mid = [W / 2, H / 2, D / 2];
            ctx.lineWidth = 1;
            for (const [a, b] of edges) {
                const da = dep(c[a][0], c[a][1], c[a][2]);
                const db = dep(c[b][0], c[b][1], c[b][2]);
                const isFront = (da + db) / 2 > dep(mid[0], mid[1], mid[2]);
                if (isFront !== front) continue;
                const pa = px(c[a][0], c[a][1], c[a][2]);
                const pb = px(c[b][0], c[b][1], c[b][2]);
                ctx.strokeStyle = front ? 'rgba(90, 226, 232, 0.55)' : 'rgba(90, 226, 232, 0.18)';
                ctx.beginPath();
                ctx.moveTo(pa[0], pa[1]);
                ctx.lineTo(pb[0], pb[1]);
                ctx.stroke();
            }
        }

        function tick(t) {
            raf = root.requestAnimationFrame(tick);
            if (!spin || dragging) { last = t; return; }
            const dt = Math.min(64, t - last); last = t;
            yaw += dt * 0.00022;
            draw();
        }

        /* --- input --- */
        function pointerDown(e) {
            dragging = true; moved = false;
            lastX = e.clientX; lastY = e.clientY;
            canvas.focus && canvas.focus();
            canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        }
        function pointerMove(e) {
            if (!dragging) return;
            const dx = e.clientX - lastX, dy = e.clientY - lastY;
            if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
            lastX = e.clientX; lastY = e.clientY;
            yaw -= dx * 0.01;
            pitch = Math.max(-1.35, Math.min(1.35, pitch + dy * 0.01));
            spin = false;
            draw();
        }
        function pointerUp(e) {
            dragging = false;
            canvas.releasePointerCapture && canvas.releasePointerCapture(e.pointerId);
        }
        /* Zoom only once the viewport has been clicked into. Otherwise a
         * wheel over the preview would swallow the page scroll. */
        function wheel(e) {
            if (document.activeElement !== canvas) return;
            e.preventDefault();
            zoom = Math.max(0.4, Math.min(4, zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
            draw();
        }
        function key(e) {
            const step = 0.14;
            if (e.key === 'ArrowLeft') { yaw += step; spin = false; }
            else if (e.key === 'ArrowRight') { yaw -= step; spin = false; }
            else if (e.key === 'ArrowUp') { pitch = Math.min(1.35, pitch + step); spin = false; }
            else if (e.key === 'ArrowDown') { pitch = Math.max(-1.35, pitch - step); spin = false; }
            else return;
            e.preventDefault();
            draw();
        }

        canvas.addEventListener('pointerdown', pointerDown);
        canvas.addEventListener('pointermove', pointerMove);
        canvas.addEventListener('pointerup', pointerUp);
        canvas.addEventListener('pointercancel', pointerUp);
        canvas.addEventListener('wheel', wheel, { passive: false });
        canvas.addEventListener('keydown', key);
        root.addEventListener('resize', draw);
        raf = root.requestAnimationFrame(tick);

        return {
            setModel,
            redraw: draw,
            reset() { yaw = 0.62; pitch = 0.22; zoom = 1; spin = !reduce; draw(); },
            toggleSpin() { spin = !spin; return spin; },
            get spinning() { return spin; },
            snapshot() { return canvas.toDataURL('image/png'); },
            destroy() { root.cancelAnimationFrame(raf); }
        };
    }

    root.Viewer = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
