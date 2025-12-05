import { Body } from './Body.js';
import { Camera } from './Camera.js';
import { stepPhysics, setGravity, updateParticles } from './Physics.js';
import { Renderer } from './Renderer.js';
import { Input } from './Input.js';

// --- Configuration & State ---

const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d', { alpha: false });

let simTime = 0;
let bodies = [];
let isPaused = false;
let timeSpeed = 1.0;
let trailLength = 600;
let infiniteTrails = true;
let followIndex = -1;

// Interaction State
const state = {
    dragBodyIndex: -1,
    isDraggingBody: false,
    isDraggingCam: false,
    isRotatingCam: false,
    lastMousePos: { x: 0, y: 0 },
    inputConfig: {
        rotateSpeed: 0.005,
        zoomSpeed: 0.001,
        invertY: false,
        invertX: false // Disabled by default (inverted from previous)
    },
    setPaused: (val) => {
        isPaused = val;
        document.getElementById('pauseBtn').innerText = isPaused ? "Play" : "Pause";
        updatePauseButton();
    },
    onResize: () => {
        renderer.resize(window.innerWidth, window.innerHeight);
    },
    updateAutoCenterUI: (val) => {
        document.getElementById('autoCenterCheck').checked = val;
    },
    updateAutoZoomUI: (val) => {
        document.getElementById('autoZoomCheck').checked = val;
    },
    updateQuickBar: updateQuickBar
};

const camera = new Camera();
const renderer = new Renderer(canvas, ctx);
const input = new Input(canvas, camera, bodies, state);

// --- UI Functions ---

window.toggleMenu = function () {
    document.getElementById('controls').classList.toggle('hidden');
}

// Close menu when clicking outside
document.addEventListener('mousedown', (e) => {
    const controls = document.getElementById('controls');
    const toggleBtn = document.getElementById('toggleControls');

    // If controls are open
    if (controls && !controls.classList.contains('hidden')) {
        // If click is NOT inside controls AND NOT inside the toggle button
        if (!controls.contains(e.target) && !toggleBtn.contains(e.target)) {
            controls.classList.add('hidden');
        }
    }
});

window.toggleAutoCenter = function (checked) {
    camera.tracking = checked;
    updateQuickBar();
}

window.toggleAutoCenterFromQuick = function () {
    camera.tracking = !camera.tracking;
    document.getElementById('autoCenterCheck').checked = camera.tracking;
    updateQuickBar();
}

window.toggleAutoZoom = function (checked) {
    camera.autoZoom = checked;
    updateQuickBar();
}

window.toggleAutoZoomFromQuick = function () {
    camera.autoZoom = !camera.autoZoom;
    document.getElementById('autoZoomCheck').checked = camera.autoZoom;
    updateQuickBar();
}

function updateQuickBar() {
    const acBtn = document.getElementById('quickAutoCenter');
    if (camera.tracking) acBtn.classList.add('active');
    else acBtn.classList.remove('active');

    const azBtn = document.getElementById('quickAutoZoom');
    if (camera.autoZoom) azBtn.classList.add('active');
    else azBtn.classList.remove('active');
}

window.toggleInfiniteTrails = function (checked) {
    infiniteTrails = checked;
    document.getElementById('trailSlider').disabled = checked;
    document.getElementById('trailVal').innerText = checked ? "∞" : trailLength;
}

window.toggleInvertX = function (checked) {
    state.inputConfig.invertX = checked;
}

window.toggleInvertY = function (checked) {
    state.inputConfig.invertY = checked;
}

window.setFollow = function (idx) {
    followIndex = idx;
    updateBodyUI();

    const centroidBtn = document.getElementById('centroidBtn');
    if (idx === -1) {
        centroidBtn.classList.add('primary');
        camera.autoZoom = true;
        document.getElementById('autoZoomCheck').checked = true;
    } else {
        centroidBtn.classList.remove('primary');
        camera.autoZoom = false;
        document.getElementById('autoZoomCheck').checked = false;
    }
    camera.tracking = true;
    document.getElementById('autoCenterCheck').checked = true;
    updateQuickBar();
}

window.updateColor = function (idx, val) {
    if (bodies[idx]) bodies[idx].color = val;
}

window.updateMass = function (idx, val) {
    if (bodies[idx]) bodies[idx].mass = parseFloat(val);
}

function updateBodyUI() {
    const container = document.getElementById('bodyListContainer');
    container.innerHTML = '';

    bodies.forEach((b, i) => {
        // --- Settings Menu List ---
        const row = document.createElement('div');
        row.className = `body-row ${i === followIndex ? 'active-follow' : ''}`;

        const trackBtn = document.createElement('button');
        trackBtn.className = 'follow-btn';
        trackBtn.innerHTML = '🎯';
        trackBtn.title = "Follow this body";
        trackBtn.onclick = () => window.setFollow(i);
        if (i === followIndex) trackBtn.style.color = '#fff';

        const colorWrap = document.createElement('div');
        colorWrap.className = 'color-picker-wrapper';
        colorWrap.style.backgroundColor = b.color;

        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.value = b.color;
        colorInput.oninput = (e) => {
            b.color = e.target.value;
            colorWrap.style.backgroundColor = e.target.value;
            // Force status board rebuild to update colors
            const board = document.getElementById('status-board');
            if (board) board.innerHTML = '';
        };
        colorWrap.appendChild(colorInput);

        const massContainer = document.createElement('div');
        massContainer.className = 'mass-slider-container';

        const massLabel = document.createElement('div');
        massLabel.className = 'mass-label';
        massLabel.innerText = `Mass: ${b.mass.toFixed(1)}`;

        const massSlider = document.createElement('input');
        massSlider.type = 'range';
        massSlider.min = 0.1;
        massSlider.max = 5.0;
        massSlider.step = 0.1;
        massSlider.value = b.mass;
        massSlider.oninput = (e) => {
            const val = parseFloat(e.target.value);
            b.mass = val;
            massLabel.innerText = `Mass: ${val.toFixed(1)}`;
        };

        massContainer.appendChild(massLabel);
        massContainer.appendChild(massSlider);

        row.appendChild(trackBtn);
        row.appendChild(colorWrap);
        row.appendChild(massContainer);
        container.appendChild(row);
    });

    const centroidBtn = document.getElementById('centroidBtn');
    if (followIndex === -1) centroidBtn.classList.add('primary');
    else centroidBtn.classList.remove('primary');
}

window.resetCamera = function () {
    camera.pitch = Math.PI / 4;
    camera.yaw = 0;
    camera.dist = 6;
    camera.tracking = true;
    camera.autoZoom = true;
    camera.autoRotate = true;

    document.getElementById('autoCenterCheck').checked = true;
    document.getElementById('autoZoomCheck').checked = true;
    updateQuickBar();
    state.isDraggingCam = false;
    state.isRotatingCam = false;

    const camBtn = document.getElementById('quickCamera');
    if (camBtn) camBtn.classList.add('active');
}

window.resetSim = function (type) {
    let savedConfigs = [];
    if (bodies.length > 0) {
        savedConfigs = bodies.map(b => ({ color: b.color, mass: b.mass }));
    }

    bodies.length = 0;

    isPaused = false;
    followIndex = -1;
    document.getElementById('pauseBtn').innerText = "Pause";
    updatePauseButton();
    document.getElementById('distanceWarning').classList.add('hidden');

    const palette = ['#FF00FF', '#0000FF', '#00FFFF']; // Magenta, Blue, Cyan

    if (type === 'figure8') {
        const x1 = 0.97000436, y1 = -0.24308753;
        const vx1 = 0.46620368, vy1 = 0.43236573;
        const vx3 = -2 * vx1, vy3 = -2 * vy1;
        bodies.push(new Body(x1, y1, 0, vx1, vy1, 0, 1, palette[0]));
        bodies.push(new Body(-x1, -y1, 0, vx1, vy1, 0, 1, palette[1]));
        bodies.push(new Body(0, 0, 0, vx3, vy3, 0, 1, palette[2]));
        setGravity(1.0);
    } else if (type === 'random') {
        for (let i = 0; i < 3; i++) {
            const x = (Math.random() - 0.5) * 3;
            const y = (Math.random() - 0.5) * 3;
            const z = (Math.random() - 0.5) * 3;
            const vx = (Math.random() - 0.5) * 0.5;
            const vy = (Math.random() - 0.5) * 0.5;
            const vz = (Math.random() - 0.5) * 0.5;
            bodies.push(new Body(x, y, z, vx, vy, vz, 1.0, palette[i]));
        }
    }

    if (savedConfigs.length > 0) {
        bodies.forEach((b, i) => {
            if (savedConfigs[i]) {
                b.color = savedConfigs[i].color;
                b.mass = savedConfigs[i].mass;
            }
        });
    } else {
        renderer.generateStars();
    }

    document.getElementById('gSlider').value = 1;
    updateBodyUI();

    input.bodies = bodies;
}

window.clearTrails = function () { bodies.forEach(b => b.history = []); }

window.togglePause = function () {
    state.setPaused(!isPaused);
}

function updatePauseButton() {
    const btn = document.getElementById('quickPause');
    btn.innerHTML = isPaused ? '<span>▶</span>' : '<span>⏸</span>';
}

window.nudgeBodies = function () {
    if (bodies.length === 0) return;
    let cx = 0, cy = 0, cz = 0;
    bodies.forEach(b => { cx += b.x; cy += b.y; cz += b.z; });
    cx /= bodies.length; cy /= bodies.length; cz /= bodies.length;

    bodies.forEach(b => {
        // Apply impulse towards center
        b.vx += (cx - b.x) * 0.05;
        b.vy += (cy - b.y) * 0.05;
        b.vz += (cz - b.z) * 0.05;
    });
    document.getElementById('distanceWarning').classList.add('hidden');
}

// Loop
let lastTime = 0;

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.1) * timeSpeed;
    lastTime = timestamp;
    if (!isPaused) {
        // Sub-stepping for smoother trails and better physics stability
        const steps = 4;
        const subDt = dt / steps;
        for (let i = 0; i < steps; i++) {
            stepPhysics(subDt, bodies, state.dragBodyIndex, state.isDraggingBody, infiniteTrails, trailLength);
        }
        // updateParticles(bodies, dt); // Disabled smoke effect per user request
        simTime += dt;

        // Check drift
        let maxDist = 0;
        for (let i = 0; i < bodies.length; i++) {
            for (let j = i + 1; j < bodies.length; j++) {
                const d = Math.sqrt(
                    (bodies[i].x - bodies[j].x) ** 2 +
                    (bodies[i].y - bodies[j].y) ** 2 +
                    (bodies[i].z - bodies[j].z) ** 2
                );
                if (d > maxDist) maxDist = d;
            }
        }
        const warnBtn = document.getElementById('distanceWarning');
        if (maxDist > 20) warnBtn.classList.remove('hidden');
        else warnBtn.classList.add('hidden');

        updateStatusBoard();

        // Update Auto-Cam button state
        const camBtn = document.getElementById('quickCamera');
        if (camBtn) {
            if (camera.autoRotate) camBtn.classList.add('active');
            else camBtn.classList.remove('active');
        }
    }
    camera.update(dt, bodies, followIndex, isPaused);
    renderer.draw(bodies, camera, simTime, state.dragBodyIndex, state.isDraggingBody, followIndex);
    requestAnimationFrame(loop);
}

// Status Board State
let statusCollapsed = true; // Default to collapsed

window.toggleStatusBoard = function () {
    statusCollapsed = !statusCollapsed;
    const board = document.getElementById('status-board');
    if (statusCollapsed) {
        board.classList.add('collapsed');
        document.getElementById('statusToggleIcon').innerText = "▶"; // Show expand icon
    } else {
        board.classList.remove('collapsed');
        document.getElementById('statusToggleIcon').innerText = "◀"; // Show collapse icon
    }
}

function updateStatusBoard() {
    const board = document.getElementById('status-board');
    if (!board) return;

    // Initial setup for collapsed state
    if (statusCollapsed && !board.classList.contains('collapsed')) {
        board.classList.add('collapsed');
    }

    // Rebuild if body count changes OR if we detect the board is empty
    // Note: We add 2 to bodies.length for Header + All Row
    if (board.children.length === 0 || board.querySelectorAll('.body-status-row').length !== bodies.length + 1) {
        board.innerHTML = '';

        // Header
        const header = document.createElement('div');
        header.className = 'status-header';
        header.innerHTML = `
            <div class="status-title">System Status</div>
            <div style="display:flex; gap:10px; align-items:center;">
                <button class="status-toggle" onclick="window.toggleStatusBoard()">
                    <span id="statusToggleIcon">${statusCollapsed ? '▶' : '◀'}</span>
                </button>
            </div>
        `;
        board.appendChild(header);

        // "All" Row (Always visible)
        const allRow = document.createElement('div');
        allRow.className = 'status-row body-status-row';
        allRow.id = `status-row-all`;

        const allLabel = document.createElement('div');
        allLabel.className = 'status-label';
        allLabel.onclick = () => window.setFollow(-1);
        allLabel.title = "Track All";

        const allDot = document.createElement('div');
        allDot.className = 'status-dot';
        allDot.style.backgroundColor = '#fff';
        allDot.style.boxShadow = '0 0 8px #fff';
        allDot.style.width = '14px';
        allDot.style.height = '14px';
        allDot.style.borderRadius = '50%';

        // Galaxy/Centroid Icon
        allDot.innerHTML = '<div style="width:4px; height:4px; background:#000; border-radius:50%; position:absolute; top:50%; left:50%; transform:translate(-50%, -50%);"></div>';
        allDot.style.position = 'relative';

        const allName = document.createElement('span');
        allName.innerText = "All Bodies";

        allLabel.appendChild(allDot);
        allLabel.appendChild(allName);

        // Values (Hidden in collapsed)
        const allValues = document.createElement('div');
        allValues.className = 'status-values';
        allValues.innerHTML = `<span>Centroid</span>`;

        // Track Button (Icon now)
        const allTrackBtn = document.createElement('button');
        allTrackBtn.className = 'status-track-icon';
        allTrackBtn.innerHTML = '🎯';
        allTrackBtn.title = "Track Centroid";
        allTrackBtn.onclick = (e) => {
            e.stopPropagation(); // Prevent row click
            window.setFollow(-1);
        };
        allTrackBtn.id = `track-btn-all`;

        allRow.appendChild(allLabel);
        allRow.appendChild(allValues);
        allRow.appendChild(allTrackBtn);
        board.appendChild(allRow);

        // Body Rows
        bodies.forEach((b, i) => {
            const row = document.createElement('div');
            row.className = 'status-row body-status-row';
            row.id = `status-row-${i}`;

            // Color Picker & Name
            const label = document.createElement('div');
            label.className = 'status-label';
            label.onclick = (e) => {
                if (e.target.tagName === 'INPUT') return;
                window.setFollow(i);
            };
            label.title = "Click to Track";

            const dotWrapper = document.createElement('div');
            dotWrapper.className = 'status-dot-wrapper';

            const dot = document.createElement('div');
            dot.className = 'status-dot';
            dot.style.backgroundColor = b.color;
            dot.style.color = b.color;
            dot.id = `status-dot-${i}`;

            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.className = 'status-dot-input';
            colorInput.value = b.color;
            colorInput.oninput = (e) => {
                b.color = e.target.value;
                dot.style.backgroundColor = b.color;
                dot.style.color = b.color;
                window.updateBodyUI();
            };

            dotWrapper.appendChild(dot);
            dotWrapper.appendChild(colorInput);

            const name = document.createElement('span');
            name.innerText = `Body ${i + 1}`;

            label.appendChild(dotWrapper);
            label.appendChild(name);

            // Values
            const values = document.createElement('div');
            values.className = 'status-values';
            values.innerHTML = `
                <span id="vel-${i}">0.0v</span>
                <span id="dist-${i}">0.0d</span>
            `;

            // Track Button (Icon now)
            const trackBtn = document.createElement('button');
            trackBtn.className = 'status-track-icon';
            trackBtn.innerHTML = '🎯';
            trackBtn.title = "Track Body";
            trackBtn.onclick = (e) => {
                e.stopPropagation();
                window.setFollow(i);
            };
            trackBtn.id = `track-btn-${i}`;

            row.appendChild(label);
            row.appendChild(values);
            row.appendChild(trackBtn);
            board.appendChild(row);
        });
    }

    // Update All Row Active State
    const allBtn = document.getElementById('track-btn-all');
    const allRow = document.getElementById('status-row-all');
    if (followIndex === -1) {
        if (allBtn) allBtn.classList.add('active');
        if (allRow) allRow.style.background = 'rgba(79, 172, 254, 0.1)';
    } else {
        if (allBtn) allBtn.classList.remove('active');
        if (allRow) allRow.style.background = 'transparent';
    }

    // Calculate Centroid
    let cx = 0, cy = 0, cz = 0;
    let cvx = 0, cvy = 0, cvz = 0;
    let totalMass = 0;

    if (bodies.length > 0) {
        bodies.forEach(b => {
            cx += b.x * b.mass;
            cy += b.y * b.mass;
            cz += b.z * b.mass;
            cvx += b.vx * b.mass;
            cvy += b.vy * b.mass;
            cvz += b.vz * b.mass;
            totalMass += b.mass;
        });
        cx /= totalMass; cy /= totalMass; cz /= totalMass;
        cvx /= totalMass; cvy /= totalMass; cvz /= totalMass;
    }

    // Update values every frame
    bodies.forEach((b, i) => {
        // Relative to Centroid
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dz = b.z - cz;
        const dvx = b.vx - cvx;
        const dvy = b.vy - cvy;
        const dvz = b.vz - cvz;

        const vel = Math.sqrt(dvx ** 2 + dvy ** 2 + dvz ** 2).toFixed(2);
        const dist = Math.sqrt(dx ** 2 + dy ** 2 + dz ** 2).toFixed(1);

        const velEl = document.getElementById(`vel-${i}`);
        const distEl = document.getElementById(`dist-${i}`);

        if (velEl) velEl.innerText = `${vel}v`;
        if (distEl) distEl.innerText = `${dist}d`;

        // Update active buttons & row styling
        const btn = document.getElementById(`track-btn-${i}`);
        const row = document.getElementById(`status-row-${i}`);

        if (i === followIndex) {
            if (btn) btn.classList.add('active');
            if (row) row.style.background = 'rgba(79, 172, 254, 0.1)';
        } else {
            if (btn) btn.classList.remove('active');
            if (row) row.style.background = 'transparent';
        }
    });
}

// Init
// Speed slider listener moved to sync block
document.getElementById('trailSlider').addEventListener('input', e => {
    trailLength = parseInt(e.target.value);
    if (!infiniteTrails) document.getElementById('trailVal').innerText = trailLength;
});
document.getElementById('gSlider').addEventListener('input', e => setGravity(parseFloat(e.target.value)));

// Sync sliders
const speedSlider = document.getElementById('speedSlider');

window.adjustSpeed = function (delta) {
    timeSpeed = Math.max(0.1, Math.min(10, timeSpeed + delta));
    document.getElementById('quickSpeedDisplay').innerText = timeSpeed.toFixed(1) + "x";
    if (speedSlider) speedSlider.value = timeSpeed;
    document.getElementById('speedVal').innerText = timeSpeed.toFixed(1) + "x";
}

if (speedSlider) {
    speedSlider.oninput = (e) => {
        timeSpeed = parseFloat(e.target.value);
        document.getElementById('quickSpeedDisplay').innerText = timeSpeed.toFixed(1) + "x";
        document.getElementById('speedVal').innerText = timeSpeed.toFixed(1) + "x";
    };
    // Set initial default
    timeSpeed = 1.5;
    speedSlider.value = 1.5;
    document.getElementById('quickSpeedDisplay').innerText = "1.5x";
    document.getElementById('speedVal').innerText = "1.5x";
}

renderer.resize(window.innerWidth, window.innerHeight);
renderer.generateStars();
window.resetSim('random');
window.resetCamera(); // Ensure default camera state
requestAnimationFrame(loop);
