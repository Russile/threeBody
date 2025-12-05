export const FOCAL_LENGTH = 800;

export class Camera {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.z = 0;
        this.dist = 6;
        this.yaw = 0;
        this.pitch = Math.PI / 4;
        this.tracking = true;
        this.autoZoom = true;
        this.autoRotate = true;
    }

    project(x, y, z, width, height) {
        const dx = x - this.x;
        const dy = y - this.y;
        const dz = z - this.z;

        // Yaw
        const sinY = Math.sin(-this.yaw);
        const cosY = Math.cos(-this.yaw);
        const x1 = dx * cosY - dy * sinY;
        const y1 = dx * sinY + dy * cosY;
        const z1 = dz;

        // Pitch
        const sinP = Math.sin(this.pitch);
        const cosP = Math.cos(this.pitch);
        const x2 = x1;
        const y2 = y1 * sinP - z1 * cosP;
        const z2 = y1 * cosP + z1 * sinP + this.dist;

        if (z2 < 0.1) return null;

        const scale = FOCAL_LENGTH / z2;
        const projX = (width / 2) + x2 * scale;
        const projY = (height / 2) + y2 * scale;

        if (!Number.isFinite(projX) || !Number.isFinite(projY) || !Number.isFinite(scale)) return null;

        return { x: projX, y: projY, scale: scale, depth: z2 };
    }

    getRay(sx, sy, width, height) {
        const nx = (sx - width / 2) / FOCAL_LENGTH;
        const ny = (sy - height / 2) / FOCAL_LENGTH;
        const vDir = { x: nx, y: ny, z: 1 };

        const sinP = Math.sin(-this.pitch);
        const cosP = Math.cos(-this.pitch);
        const pDir = {
            x: vDir.x,
            y: vDir.y * cosP - vDir.z * sinP,
            z: vDir.y * sinP + vDir.z * cosP
        };

        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const wDir = {
            x: pDir.x * cosY - pDir.y * sinY,
            y: pDir.x * sinY + pDir.y * cosY,
            z: pDir.z
        };

        const vOrigin = { x: 0, y: 0, z: -this.dist };
        const pOrigin = {
            x: vOrigin.x,
            y: vOrigin.y * cosP - vOrigin.z * sinP,
            z: vOrigin.y * sinP + vOrigin.z * cosP
        };
        const wOriginRel = {
            x: pOrigin.x * cosY - pOrigin.y * sinY,
            y: pOrigin.x * sinY + pOrigin.y * cosY,
            z: pOrigin.z
        };
        const wOrigin = {
            x: wOriginRel.x + this.x,
            y: wOriginRel.y + this.y,
            z: wOriginRel.z + this.z
        };

        return { origin: wOrigin, dir: wDir };
    }

    update(dt, bodies, followIndex, isPaused) {
        let targetX = 0, targetY = 0, targetZ = 0;
        let targetDist = this.dist;

        if (followIndex !== -1 && bodies[followIndex]) {
            const b = bodies[followIndex];
            targetX = b.x; targetY = b.y; targetZ = b.z;
            targetDist = 4.0;
        } else if (bodies.length > 0) {
            // Centroid
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
            bodies.forEach(b => {
                if (b.x < minX) minX = b.x; if (b.x > maxX) maxX = b.x;
                if (b.y < minY) minY = b.y; if (b.y > maxY) maxY = b.y;
                if (b.z < minZ) minZ = b.z; if (b.z > maxZ) maxZ = b.z;
            });
            targetX = (minX + maxX) / 2;
            targetY = (minY + maxY) / 2;
            targetZ = (minZ + maxZ) / 2;
            const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 2.0);
            // Tuned for tighter zoom: 1.1x span + 2.0 offset (was 1.5x + 4.0)
            targetDist = maxSpan * 1.1 + 2.0;
        }

        // Smoother lerp factors
        const zoomLerp = 1.0 * dt; // Slower zoom
        const moveLerp = (followIndex !== -1) ? 3.0 * dt : 1.0 * dt; // Smoother follow

        if (this.tracking) {
            this.x += (targetX - this.x) * moveLerp;
            this.y += (targetY - this.y) * moveLerp;
            this.z += (targetZ - this.z) * moveLerp;
        }
        if (this.autoZoom) {
            this.dist += (targetDist - this.dist) * zoomLerp;
        }
        // Only auto-rotate if enabled AND not paused
        if (this.autoRotate && !isPaused) {
            this.yaw += 0.05 * dt;
        }
    }
}
