/**
 * PixelScratchEngine
 * Modular HTML5 Canvas pixel-grid scratching engine.
 * Covers a target container in an opaque pixel grid (#1D1D1D) and clears
 * square cells along interpolated pointer/touch paths via requestAnimationFrame.
 */
(function (global) {
    'use strict';

    class PixelScratchEngine {
        constructor(options) {
            this.canvas = options.canvas;
            this.container = options.container;
            this.pixelSize = options.pixelSize || 12;
            this.revealRadius = options.revealRadius || 42;
            this.coverColor = options.coverColor || '#1D1D1D';
            this.edgeChance = options.edgeChance !== undefined ? options.edgeChance : 0.62;
            this.coreRatio = options.coreRatio !== undefined ? options.coreRatio : 0.54;
            this.onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
            this.onFirstScratch = typeof options.onFirstScratch === 'function' ? options.onFirstScratch : null;

            this.ctx = null;
            this.cols = 0;
            this.rows = 0;
            this.width = 0;
            this.height = 0;
            this.dpr = 1;
            this.grid = new Uint8Array(0);
            this.clearedCount = 0;
            this.hasStarted = false;
            this.isFullyRevealed = false;

            this.dirtyCells = [];
            this.rafId = null;
            this.resizeRafId = null;
            this.lastPoint = null;
            this.activeTouchId = null;

            this.reducedMotion = global.matchMedia &&
                global.matchMedia('(prefers-reduced-motion: reduce)').matches;

            this._handlePointerMove = this._handlePointerMove.bind(this);
            this._handlePointerDown = this._handlePointerDown.bind(this);
            this._handlePointerLeave = this._handlePointerLeave.bind(this);
            this._handleTouchStart = this._handleTouchStart.bind(this);
            this._handleTouchMove = this._handleTouchMove.bind(this);
            this._handleTouchEnd = this._handleTouchEnd.bind(this);
            this._handleResize = this._handleResize.bind(this);
            this._flushDirtyCells = this._flushDirtyCells.bind(this);
        }

        init() {
            if (!this.canvas || !this.container) return false;

            this.ctx = this.canvas.getContext('2d', { alpha: true });
            if (!this.ctx) {
                // Graceful fallback if canvas 2D context is unavailable
                this.canvas.style.display = 'none';
                if (this.onProgress) this.onProgress(100);
                return false;
            }

            this._setupGrid(false);
            this._bindEvents();
            return true;
        }

        _bindEvents() {
            // Listen on window for smooth continuous tracking even across nav/HUD edges
            global.addEventListener('pointermove', this._handlePointerMove, { passive: true });
            global.addEventListener('pointerdown', this._handlePointerDown, { passive: true });
            document.addEventListener('pointerleave', this._handlePointerLeave, { passive: true });
            global.addEventListener('blur', this._handlePointerLeave, { passive: true });

            this.container.addEventListener('touchstart', this._handleTouchStart, { passive: true });
            this.container.addEventListener('touchmove', this._handleTouchMove, { passive: true });
            this.container.addEventListener('touchend', this._handleTouchEnd, { passive: true });
            this.container.addEventListener('touchcancel', this._handleTouchEnd, { passive: true });

            global.addEventListener('resize', this._handleResize, { passive: true });
        }

        destroy() {
            global.removeEventListener('pointermove', this._handlePointerMove);
            global.removeEventListener('pointerdown', this._handlePointerDown);
            document.removeEventListener('pointerleave', this._handlePointerLeave);
            global.removeEventListener('blur', this._handlePointerLeave);

            this.container.removeEventListener('touchstart', this._handleTouchStart);
            this.container.removeEventListener('touchmove', this._handleTouchMove);
            this.container.removeEventListener('touchend', this._handleTouchEnd);
            this.container.removeEventListener('touchcancel', this._handleTouchEnd);

            global.removeEventListener('resize', this._handleResize);

            if (this.rafId) cancelAnimationFrame(this.rafId);
            if (this.resizeRafId) cancelAnimationFrame(this.resizeRafId);
        }

        _setupGrid(preserveExisting) {
            const rect = this.container.getBoundingClientRect();
            const newWidth = Math.max(1, Math.ceil(rect.width));
            const newHeight = Math.max(1, Math.ceil(rect.height));

            const oldCols = this.cols;
            const oldRows = this.rows;
            const oldGrid = this.grid;

            this.width = newWidth;
            this.height = newHeight;
            this.dpr = Math.min(global.devicePixelRatio || 1, 2);

            this.canvas.width = Math.ceil(this.width * this.dpr);
            this.canvas.height = Math.ceil(this.height * this.dpr);
            this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

            this.cols = Math.ceil(this.width / this.pixelSize);
            this.rows = Math.ceil(this.height / this.pixelSize);

            const total = this.cols * this.rows;
            const nextGrid = new Uint8Array(total);

            if (this.isFullyRevealed) {
                nextGrid.fill(1);
                this.grid = nextGrid;
                this.clearedCount = total;
                this.ctx.clearRect(0, 0, this.width, this.height);
                this._emitProgress();
                return;
            }

            let nextCleared = 0;
            if (preserveExisting && oldGrid.length > 0 && oldCols > 0 && oldRows > 0) {
                const copyCols = Math.min(oldCols, this.cols);
                const copyRows = Math.min(oldRows, this.rows);

                for (let r = 0; r < copyRows; r++) {
                    const oldRowOffset = r * oldCols;
                    const newRowOffset = r * this.cols;
                    for (let c = 0; c < copyCols; c++) {
                        if (oldGrid[oldRowOffset + c] === 1) {
                            nextGrid[newRowOffset + c] = 1;
                            nextCleared++;
                        }
                    }
                }
            }

            this.grid = nextGrid;
            this.clearedCount = nextCleared;
            this.dirtyCells.length = 0;

            this._drawFullCover();
            this._emitProgress();
        }

        _drawFullCover() {
            const ctx = this.ctx;
            const size = this.pixelSize;

            ctx.clearRect(0, 0, this.width, this.height);
            ctx.fillStyle = this.coverColor;

            // Fill entire canvas once with #1D1D1D
            ctx.fillRect(0, 0, this.width, this.height);

            // Subtle 1px pixel-grid matrix lines for tactile pixel-art depth
            ctx.strokeStyle = '#242424';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = size; x < this.width; x += size) {
                ctx.moveTo(x + 0.5, 0);
                ctx.lineTo(x + 0.5, this.height);
            }
            for (let y = size; y < this.height; y += size) {
                ctx.moveTo(0, y + 0.5);
                ctx.lineTo(this.width, y + 0.5);
            }
            ctx.stroke();

            if (this.clearedCount === 0) return;

            for (let r = 0; r < this.rows; r++) {
                const rowOffset = r * this.cols;
                const y = r * size;
                for (let c = 0; c < this.cols; c++) {
                    if (this.grid[rowOffset + c] === 1) {
                        ctx.clearRect(c * size, y, size, size);
                    }
                }
            }
        }

        _toLocalCoords(clientX, clientY) {
            const rect = this.container.getBoundingClientRect();
            return {
                x: clientX - rect.left,
                y: clientY - rect.top,
                inside: (
                    clientX >= rect.left &&
                    clientX <= rect.right &&
                    clientY >= rect.top &&
                    clientY <= rect.bottom
                )
            };
        }

        _handlePointerMove(e) {
            if (e.pointerType === 'touch') return;
            const pt = this._toLocalCoords(e.clientX, e.clientY);

            if (!pt.inside) {
                this.lastPoint = null;
                return;
            }

            this._scratchMove(pt.x, pt.y);
        }

        _handlePointerDown(e) {
            if (e.pointerType === 'touch') return;
            const pt = this._toLocalCoords(e.clientX, e.clientY);
            if (!pt.inside) return;

            this.lastPoint = { x: pt.x, y: pt.y };
            this._scratchAt(pt.x, pt.y);
            this._scheduleRender();
        }

        _handlePointerLeave() {
            this.lastPoint = null;
        }

        _handleTouchStart(e) {
            if (e.touches.length === 0) return;
            const touch = e.touches[0];
            this.activeTouchId = touch.identifier;
            const pt = this._toLocalCoords(touch.clientX, touch.clientY);
            if (pt.inside) {
                this.lastPoint = { x: pt.x, y: pt.y };
                this._scratchAt(pt.x, pt.y);
                this._scheduleRender();
            }
        }

        _handleTouchMove(e) {
            for (let i = 0; i < e.touches.length; i++) {
                const touch = e.touches[i];
                if (this.activeTouchId === null || touch.identifier === this.activeTouchId) {
                    const pt = this._toLocalCoords(touch.clientX, touch.clientY);
                    if (pt.inside) {
                        this._scratchMove(pt.x, pt.y);
                    } else {
                        this.lastPoint = null;
                    }
                    break;
                }
            }
        }

        _handleTouchEnd() {
            this.activeTouchId = null;
            this.lastPoint = null;
        }

        _handleResize() {
            if (this.resizeRafId) cancelAnimationFrame(this.resizeRafId);
            this.resizeRafId = requestAnimationFrame(() => {
                this.resizeRafId = null;
                this._setupGrid(true);
            });
        }

        _scratchMove(x, y) {
            if (!this.lastPoint) {
                this.lastPoint = { x: x, y: y };
                this._scratchAt(x, y);
                this._scheduleRender();
                return;
            }

            const dx = x - this.lastPoint.x;
            const dy = y - this.lastPoint.y;
            const dist = Math.hypot(dx, dy);

            // Step tightly along cursor trajectory so fast movement leaves zero gaps
            const stepSize = Math.max(4, this.pixelSize * 0.45);
            const steps = Math.max(1, Math.ceil(dist / stepSize));

            for (let i = 1; i <= steps; i++) {
                const t = i / steps;
                this._scratchAt(
                    this.lastPoint.x + dx * t,
                    this.lastPoint.y + dy * t
                );
            }

            this.lastPoint.x = x;
            this.lastPoint.y = y;
            this._scheduleRender();
        }

        _scratchAt(x, y) {
            if (this.isFullyRevealed || this.cols === 0 || this.rows === 0) return;

            const size = this.pixelSize;
            const radius = this.revealRadius;
            const radiusSq = radius * radius;
            const coreDist = radius * this.coreRatio;
            const coreSq = coreDist * coreDist;

            const minCol = Math.max(0, Math.floor((x - radius) / size));
            const maxCol = Math.min(this.cols - 1, Math.floor((x + radius) / size));
            const minRow = Math.max(0, Math.floor((y - radius) / size));
            const maxRow = Math.min(this.rows - 1, Math.floor((y + radius) / size));

            for (let r = minRow; r <= maxRow; r++) {
                const cy = (r + 0.5) * size;
                const dy = cy - y;
                const dySq = dy * dy;
                const rowOffset = r * this.cols;

                for (let c = minCol; c <= maxCol; c++) {
                    const idx = rowOffset + c;
                    if (this.grid[idx] === 1) continue;

                    const cx = (c + 0.5) * size;
                    const dx = cx - x;
                    const dSq = dx * dx + dySq;

                    if (dSq > radiusSq) continue;

                    let shouldClear = false;
                    if (dSq <= coreSq) {
                        shouldClear = true;
                    } else {
                        // Subtle randomness along outer square pixel boundary
                        const distRatio = (Math.sqrt(dSq) - coreDist) / Math.max(1, radius - coreDist);
                        const probability = this.edgeChance * (1 - distRatio * 0.65);
                        shouldClear = Math.random() < probability;
                    }

                    if (shouldClear) {
                        this.grid[idx] = 1;
                        this.clearedCount++;
                        this.dirtyCells.push(c, r);

                        if (!this.hasStarted) {
                            this.hasStarted = true;
                            if (this.onFirstScratch) this.onFirstScratch();
                        }
                    }
                }
            }
        }

        _scheduleRender() {
            if (this.rafId !== null || this.dirtyCells.length === 0) return;
            this.rafId = requestAnimationFrame(this._flushDirtyCells);
        }

        _flushDirtyCells() {
            this.rafId = null;
            if (!this.ctx || this.dirtyCells.length === 0) return;

            const ctx = this.ctx;
            const size = this.pixelSize;
            const dirty = this.dirtyCells;

            for (let i = 0; i < dirty.length; i += 2) {
                const c = dirty[i];
                const r = dirty[i + 1];
                ctx.clearRect(c * size, r * size, size, size);
            }

            dirty.length = 0;
            this._emitProgress();
        }

        _emitProgress() {
            const total = this.cols * this.rows;
            const pct = total > 0 ? Math.min(100, Math.round((this.clearedCount / total) * 100)) : 0;
            if (this.onProgress) this.onProgress(pct);
        }

        revealAll(silent) {
            this.isFullyRevealed = true;
            this.hasStarted = true;
            this.dirtyCells.length = 0;
            this.grid.fill(1);
            this.clearedCount = this.grid.length;

            if (this.ctx) {
                this.ctx.clearRect(0, 0, this.width, this.height);
            }
            if (!silent && this.onFirstScratch) this.onFirstScratch();
            this._emitProgress();
        }

        reset() {
            this.isFullyRevealed = false;
            this.hasStarted = false;
            this.lastPoint = null;
            this.dirtyCells.length = 0;
            this.grid.fill(0);
            this.clearedCount = 0;

            if (this.ctx) {
                this._drawFullCover();
            }
            this._emitProgress();
        }
    }

    global.PixelScratchEngine = PixelScratchEngine;
})(window);
