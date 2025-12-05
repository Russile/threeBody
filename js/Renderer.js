export class Renderer {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.width = canvas.width;
        this.height = canvas.height;
        this.stars = [];
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
        this.canvas.width = width;
        this.canvas.height = height;
    }

    generateStars() {
        this.stars = [];
        for (let i = 0; i < 400; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const r = 400 + Math.random() * 200;
            this.stars.push({
                x: r * Math.sin(phi) * Math.cos(theta),
                y: r * Math.sin(phi) * Math.sin(theta),
                z: r * Math.cos(phi),
                size: Math.random() * 1.5,
                opacity: 0.3 + Math.random() * 0.7
            });
        }
    }

    drawStars(camera) {
        this.ctx.fillStyle = '#fff';
        this.stars.forEach(s => {
            const p = camera.project(s.x, s.y, s.z, this.width, this.height);
            if (p) {
                this.ctx.globalAlpha = s.opacity * (1 - Math.min(1, p.depth / 1000));
                this.ctx.beginPath();
                this.ctx.arc(p.x, p.y, s.size, 0, Math.PI * 2);
                this.ctx.fill();
            }
        });
        this.ctx.globalAlpha = 1.0;
    }

    drawAxes(camera) {
        const offset = 60;
        const cx = this.width - offset; // Move to right
        const cy = this.height - offset;
        this.ctx.lineWidth = 2;

        const getGizmoVec = (vx, vy, vz) => {
            const sinY = Math.sin(-camera.yaw);
            const cosY = Math.cos(-camera.yaw);
            const x1 = vx * cosY - vy * sinY;
            const y1 = vx * sinY + vy * cosY;
            const z1 = vz;
            const sinP = Math.sin(camera.pitch);
            const cosP = Math.cos(camera.pitch);
            return { x: x1, y: y1 * sinP - z1 * cosP };
        };

        const xVec = getGizmoVec(1, 0, 0);
        const yVec = getGizmoVec(0, 1, 0);
        const zVec = getGizmoVec(0, 0, 1);
        const len = 40;

        this.ctx.strokeStyle = '#ff3333'; this.ctx.beginPath(); this.ctx.moveTo(cx, cy); this.ctx.lineTo(cx + xVec.x * len, cy + xVec.y * len); this.ctx.stroke();
        this.ctx.strokeStyle = '#33ff33'; this.ctx.beginPath(); this.ctx.moveTo(cx, cy); this.ctx.lineTo(cx + yVec.x * len, cy + yVec.y * len); this.ctx.stroke();
        this.ctx.strokeStyle = '#3333ff'; this.ctx.beginPath(); this.ctx.moveTo(cx, cy); this.ctx.lineTo(cx + zVec.x * len, cy + zVec.y * len); this.ctx.stroke();

        this.ctx.fillStyle = '#fff';
        this.ctx.font = '10px Arial';
        this.ctx.fillText('X', cx + xVec.x * (len + 10), cy + xVec.y * (len + 10));
        this.ctx.fillText('Y', cx + yVec.x * (len + 10), cy + yVec.y * (len + 10));
        this.ctx.fillText('Z', cx + zVec.x * (len + 10), cy + zVec.y * (len + 10));
    }

    drawConnections(drawList) {
        this.ctx.lineCap = 'round';
        this.ctx.globalCompositeOperation = 'lighter'; // Additive blending for glow

        for (let i = 0; i < drawList.length; i++) {
            for (let j = i + 1; j < drawList.length; j++) {
                const item1 = drawList[i];
                const item2 = drawList[j];

                const p1 = item1.proj;
                const p2 = item2.proj;

                if (p1 && p2 && p1.depth > 0 && p2.depth > 0) {
                    const b1 = item1.body;
                    const b2 = item2.body;

                    // Relative Position
                    const dx = b2.x - b1.x;
                    const dy = b2.y - b1.y;
                    const dz = b2.z - b1.z;
                    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

                    // Relative Velocity
                    const dvx = b2.vx - b1.vx;
                    const dvy = b2.vy - b1.vy;
                    const dvz = b2.vz - b1.vz;

                    // Radial Velocity (Rate of change of distance)
                    const dot = dx * dvx + dy * dvy + dz * dvz;
                    const radialSpeed = dot / (dist || 1);

                    // Color Logic
                    let r, g, b;
                    if (radialSpeed > 0) {
                        // Expanding: Red / Hot
                        r = 255; g = 60; b = 60;
                    } else {
                        // Contracting: Ultraviolet / Neon Purple
                        r = 180; g = 0; b = 255;
                    }

                    // Opacity & Width Logic
                    const speed = Math.abs(radialSpeed);
                    // Floaty/Smokey: Lower base opacity, wider lines with blur
                    const opacity = Math.min(0.6, Math.max(0.1, speed * 0.15));
                    const width = Math.min(6, Math.max(1, speed * 0.8));

                    this.ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${opacity})`;
                    this.ctx.lineWidth = width;
                    this.ctx.shadowBlur = width * 5; // Strong blur for smoke effect
                    this.ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${opacity})`;

                    this.ctx.beginPath();
                    this.ctx.moveTo(p1.x, p1.y);
                    this.ctx.lineTo(p2.x, p2.y);
                    this.ctx.stroke();
                }
            }
        }
        // Reset context state
        this.ctx.shadowBlur = 0;
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.lineWidth = 1;
    }

    drawSmoke(bodies, camera) {
        // Disabled per user request
    }

    draw(bodies, camera, simTime, dragBodyIndex, isDraggingBody, followIndex) {
        this.ctx.fillStyle = '#050505';
        this.ctx.fillRect(0, 0, this.width, this.height);

        this.drawStars(camera);

        const drawList = bodies.map((b, i) => ({ body: b, index: i, proj: camera.project(b.x, b.y, b.z, this.width, this.height) }));
        // Stable sort: Depth first, then Index as tie-breaker to prevent Z-fighting flicker
        drawList.sort((a, b) => {
            const depthA = a.proj ? a.proj.depth : 0;
            const depthB = b.proj ? b.proj.depth : 0;
            if (Math.abs(depthB - depthA) < 0.001) {
                return a.index - b.index; // Stable tie-breaker
            }
            return depthB - depthA;
        });

        // Draw Dynamic Connections
        this.drawConnections(drawList);

        this.ctx.globalCompositeOperation = 'screen';

        // Draw Nudge Markers
        for (const body of bodies) {
            if (body.nudgeMarkers) {
                for (const marker of body.nudgeMarkers) {
                    const screenPos = camera.project(marker.x, marker.y, marker.z, this.width, this.height);
                    if (screenPos && screenPos.depth > 0) {
                        const size = 30 * screenPos.scale; // Scale with depth
                        const grad = this.ctx.createRadialGradient(screenPos.x, screenPos.y, 0, screenPos.x, screenPos.y, size);
                        grad.addColorStop(0, `rgba(255, 255, 200, 0.8)`); // Bright yellowish-white center
                        grad.addColorStop(0.4, `rgba(255, 200, 100, 0.4)`); // Orange-ish mid
                        grad.addColorStop(1, 'rgba(255, 200, 100, 0)');

                        this.ctx.fillStyle = grad;
                        this.ctx.beginPath();
                        this.ctx.arc(screenPos.x, screenPos.y, size, 0, Math.PI * 2);
                        this.ctx.fill();
                    }
                }
            }
        }

        this.ctx.globalCompositeOperation = 'source-over';

        drawList.forEach(item => {
            const b = item.body;
            const p = item.proj;
            if (!p) return;

            // --- 1. Trails ---
            if (b.history.length > 1) {
                const hotLength = Math.min(b.history.length, 60);
                const splitIndex = b.history.length - hotLength;

                // A. Base Trail (Old History) - Standard Line
                if (splitIndex > 0) {
                    this.ctx.beginPath();
                    this.ctx.strokeStyle = b.color;
                    this.ctx.lineWidth = 1.5;
                    this.ctx.globalAlpha = 0.4;
                    this.ctx.lineJoin = 'round';
                    this.ctx.lineCap = 'round';

                    let started = false;
                    // Draw up to splitIndex + 1 to connect to the start of hot trail
                    for (let i = 0; i <= splitIndex; i++) {
                        const pt = b.history[i];
                        const proj = camera.project(pt.x, pt.y, pt.z, this.width, this.height);
                        if (proj) {
                            if (!started) { this.ctx.moveTo(proj.x, proj.y); started = true; }
                            else { this.ctx.lineTo(proj.x, proj.y); }
                        }
                    }
                    this.ctx.stroke();
                }

                // B. Hot Trail (Recent History) - Gradient Segments
                if (hotLength > 1) {
                    const hotHistory = b.history.slice(splitIndex);

                    this.ctx.lineCap = 'round';
                    this.ctx.lineJoin = 'round';
                    this.ctx.shadowBlur = 10;
                    this.ctx.shadowColor = b.color;
                    this.ctx.globalAlpha = 1.0; // Solid for the hot part

                    for (let i = 0; i < hotHistory.length - 1; i++) {
                        const pt1 = hotHistory[i];
                        const pt2 = hotHistory[i + 1];

                        const p1 = camera.project(pt1.x, pt1.y, pt1.z, this.width, this.height);
                        const p2 = camera.project(pt2.x, pt2.y, pt2.z, this.width, this.height);

                        if (p1 && p2) {
                            // Progress: 0 (tail of hot) -> 1 (head)
                            const t = i / (hotHistory.length - 1);

                            // Width: 1.5 -> 4.0
                            const width = 1.5 + (2.5 * t);

                            // Draw Segment
                            this.ctx.beginPath();
                            this.ctx.moveTo(p1.x, p1.y);
                            this.ctx.lineTo(p2.x, p2.y);
                            this.ctx.lineWidth = width;

                            // 1. Draw Base Color
                            this.ctx.strokeStyle = b.color;
                            this.ctx.stroke();

                            // 2. Draw White Overlay with increasing opacity
                            // t=0 -> alpha=0 (Pure Body Color)
                            // t=1 -> alpha=1 (Pure White)
                            this.ctx.strokeStyle = `rgba(255, 255, 255, ${t})`;
                            this.ctx.stroke();
                        }
                    }
                    this.ctx.shadowBlur = 0;
                }
                this.ctx.globalAlpha = 1.0;
            }

            const rWorld = Math.max(0.08, Math.sqrt(b.mass) * 0.1);
            const rScreen = Math.max(2, rWorld * p.scale);

            // --- 2. Glow (Atmosphere) ---
            if (Number.isFinite(rScreen) && rScreen > 0) {
                const grad = this.ctx.createRadialGradient(p.x, p.y, rScreen * 0.1, p.x, p.y, rScreen * 1.2);
                grad.addColorStop(0, b.color);
                grad.addColorStop(0.2, b.color);
                grad.addColorStop(1, 'rgba(0,0,0,0)');
                this.ctx.fillStyle = grad;
                this.ctx.beginPath(); this.ctx.arc(p.x, p.y, rScreen * 1.2, 0, Math.PI * 2); this.ctx.fill();
            }

            // --- 3. Body (Pulsing) ---
            const pulsePhase = Math.sin(simTime * 1.0);
            const whiteAlpha = (pulsePhase + 1) / 2;

            // Base Color
            this.ctx.fillStyle = b.color;
            this.ctx.beginPath(); this.ctx.arc(p.x, p.y, rScreen, 0, Math.PI * 2); this.ctx.fill();

            // White Overlay
            this.ctx.fillStyle = `rgba(255, 255, 255, ${whiteAlpha * 0.8})`;
            this.ctx.beginPath(); this.ctx.arc(p.x, p.y, rScreen, 0, Math.PI * 2); this.ctx.fill();

            // Border
            this.ctx.strokeStyle = '#fff';
            this.ctx.lineWidth = 1.5;
            this.ctx.beginPath(); this.ctx.arc(p.x, p.y, rScreen, 0, Math.PI * 2); this.ctx.stroke();

            // Tracking UI
            if ((item.index === dragBodyIndex && isDraggingBody) || item.index === followIndex) {
                this.ctx.strokeStyle = '#fff'; this.ctx.lineWidth = 2;
                this.ctx.beginPath(); this.ctx.arc(p.x, p.y, rScreen + 10, 0, Math.PI * 2); this.ctx.stroke();
                if (item.index === followIndex) {
                    this.ctx.fillStyle = '#fff';
                    this.ctx.font = '10px sans-serif';
                    this.ctx.fillText("TRACKING", p.x + 15, p.y - 15);
                }
            }
        });

        this.drawAxes(camera);
    }
}
