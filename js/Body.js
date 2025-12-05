export class Body {
    constructor(x, y, z, vx, vy, vz, mass, colorHex) {
        this.x = x; this.y = y; this.z = z;
        this.vx = vx; this.vy = vy; this.vz = vz;
        this.mass = mass;
        this.color = colorHex;
        this.history = [];
        this.trail = [];
        this.nudgeMarkers = []; // Stores positions of nudges
        this.particles = [];
    }

    addNudgeMarker() {
        this.nudgeMarkers.push({
            x: this.x,
            y: this.y,
            z: this.z,
            life: 1.0 // Could be used for fading, or just keep them
        });
    }

    updateTrail(infiniteTrails, trailLength) {
        if (this.history.length > 0) {
            const last = this.history[this.history.length - 1];
            const d = (this.x - last.x) ** 2 + (this.y - last.y) ** 2 + (this.z - last.z) ** 2;
            if (d < 0.0001) return;
        }
        this.history.push({ x: this.x, y: this.y, z: this.z });
        let limit = infiniteTrails ? 50000 : trailLength; // Increased limit
        if (this.history.length > limit) this.history.shift();
    }

    emitParticles() {
        // Dense, tight smoke trail (User request)
        // 3 particles per frame for density
        for (let i = 0; i < 3; i++) {
            this.particles.push({
                x: this.x + (Math.random() - 0.5) * 0.01, // Very tight source
                y: this.y + (Math.random() - 0.5) * 0.01,
                z: this.z + (Math.random() - 0.5) * 0.01,
                vx: (Math.random() - 0.5) * 0.0005, // Minimal spread, stays on trail
                vy: (Math.random() - 0.5) * 0.0005,
                vz: (Math.random() - 0.5) * 0.0005,
                life: 1.0,
                size: Math.random() * 0.06 + 0.03 // Varied size
            });
        }
    }
}
