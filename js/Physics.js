export let GRAVITY = 1.0;
export const SOFTENING = 0.15;

export function setGravity(val) {
    GRAVITY = val;
}

// Optimization: Pre-allocate arrays to avoid GC
const MAX_BODIES = 100;
const STATE_SIZE = 6;
let stateBuf = new Float64Array(MAX_BODIES * STATE_SIZE);
let k1Buf = new Float64Array(MAX_BODIES * STATE_SIZE);
let k2Buf = new Float64Array(MAX_BODIES * STATE_SIZE);
let k3Buf = new Float64Array(MAX_BODIES * STATE_SIZE);
let k4Buf = new Float64Array(MAX_BODIES * STATE_SIZE);
let tempStateBuf = new Float64Array(MAX_BODIES * STATE_SIZE);

function getDerivatives(inState, outDerivs, count, bodies) {
    for (let i = 0; i < count; i++) {
        const baseIdx = i * 6;
        const x = inState[baseIdx];
        const y = inState[baseIdx + 1];
        const z = inState[baseIdx + 2];
        const vx = inState[baseIdx + 3];
        const vy = inState[baseIdx + 4];
        const vz = inState[baseIdx + 5];

        let ax = 0, ay = 0, az = 0;

        for (let j = 0; j < count; j++) {
            if (i === j) continue;
            const jIdx = j * 6;
            const dx = inState[jIdx] - x;
            const dy = inState[jIdx + 1] - y;
            const dz = inState[jIdx + 2] - z;
            const distSq = dx * dx + dy * dy + dz * dz;
            const force = (GRAVITY * bodies[j].mass) / Math.pow(distSq + SOFTENING * SOFTENING, 1.5);
            ax += dx * force;
            ay += dy * force;
            az += dz * force;
        }

        outDerivs[baseIdx] = vx;
        outDerivs[baseIdx + 1] = vy;
        outDerivs[baseIdx + 2] = vz;
        outDerivs[baseIdx + 3] = ax;
        outDerivs[baseIdx + 4] = ay;
        outDerivs[baseIdx + 5] = az;
    }
}

export function stepPhysics(dt, bodies, dragBodyIndex, isDraggingBody, infiniteTrails, trailLength) {
    const n = bodies.length;
    if (n === 0) return;

    // Resize buffers if needed (rare)
    if (stateBuf.length < n * STATE_SIZE) {
        const newSize = n * STATE_SIZE * 2;
        stateBuf = new Float64Array(newSize);
        k1Buf = new Float64Array(newSize);
        k2Buf = new Float64Array(newSize);
        k3Buf = new Float64Array(newSize);
        k4Buf = new Float64Array(newSize);
        tempStateBuf = new Float64Array(newSize);
    }

    // Load state
    for (let i = 0; i < n; i++) {
        const idx = i * 6;
        const b = bodies[i];
        stateBuf[idx] = b.x;
        stateBuf[idx + 1] = b.y;
        stateBuf[idx + 2] = b.z;
        stateBuf[idx + 3] = b.vx;
        stateBuf[idx + 4] = b.vy;
        stateBuf[idx + 5] = b.vz;
    }

    // RK4 Integration
    // k1 = getDerivatives(state)
    getDerivatives(stateBuf, k1Buf, n, bodies);

    // stateK2 = state + k1 * 0.5 * dt
    for (let i = 0; i < n * 6; i++) tempStateBuf[i] = stateBuf[i] + k1Buf[i] * dt * 0.5;
    getDerivatives(tempStateBuf, k2Buf, n, bodies);

    // stateK3 = state + k2 * 0.5 * dt
    for (let i = 0; i < n * 6; i++) tempStateBuf[i] = stateBuf[i] + k2Buf[i] * dt * 0.5;
    getDerivatives(tempStateBuf, k3Buf, n, bodies);

    // stateK4 = state + k3 * dt
    for (let i = 0; i < n * 6; i++) tempStateBuf[i] = stateBuf[i] + k3Buf[i] * dt;
    getDerivatives(tempStateBuf, k4Buf, n, bodies);

    // Final Update
    for (let i = 0; i < n; i++) {
        if (isDraggingBody && i === dragBodyIndex) {
            bodies[i].updateTrail(infiniteTrails, trailLength);
            continue;
        }
        const idx = i * 6;
        bodies[i].x += (dt / 6) * (k1Buf[idx] + 2 * k2Buf[idx] + 2 * k3Buf[idx] + k4Buf[idx]);
        bodies[i].y += (dt / 6) * (k1Buf[idx + 1] + 2 * k2Buf[idx + 1] + 2 * k3Buf[idx + 1] + k4Buf[idx + 1]);
        bodies[i].z += (dt / 6) * (k1Buf[idx + 2] + 2 * k2Buf[idx + 2] + 2 * k3Buf[idx + 2] + k4Buf[idx + 2]);
        bodies[i].vx += (dt / 6) * (k1Buf[idx + 3] + 2 * k2Buf[idx + 3] + 2 * k3Buf[idx + 3] + k4Buf[idx + 3]);
        bodies[i].vy += (dt / 6) * (k1Buf[idx + 4] + 2 * k2Buf[idx + 4] + 2 * k3Buf[idx + 4] + k4Buf[idx + 4]);
        bodies[i].vz += (dt / 6) * (k1Buf[idx + 5] + 2 * k2Buf[idx + 5] + 2 * k3Buf[idx + 5] + k4Buf[idx + 5]);

        bodies[i].updateTrail(infiniteTrails, trailLength);
    }
}

export function intersectPlane(ray, planeZ) {
    if (Math.abs(ray.dir.z) < 0.0001) return null;
    const t = (planeZ - ray.origin.z) / ray.dir.z;
    if (t < 0) return null;
    return {
        x: ray.origin.x + ray.dir.x * t,
        y: ray.origin.y + ray.dir.y * t,
        z: planeZ
    };
}

export function updateParticles(bodies, dt) {
    bodies.forEach(b => {
        b.emitParticles();
        for (let i = b.particles.length - 1; i >= 0; i--) {
            const p = b.particles[i];
            p.life -= dt * 0.8; // Faster fade (~1.2s life) to reduce count & lag
            if (p.life <= 0) {
                b.particles.splice(i, 1);
                continue;
            }
            // Slight drag or just simple movement
            p.x += p.vx * dt * 60;
            p.y += p.vy * dt * 60;
            p.z += p.vz * dt * 60;
            // p.size += dt * 0.05; // Disabled expansion to prevent fog
        }
    });
}
