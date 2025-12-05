import { intersectPlane } from './Physics.js';

export class Input {
    constructor(canvas, camera, bodies, state) {
        this.canvas = canvas;
        this.camera = camera;
        this.bodies = bodies;
        this.state = state; // { dragBodyIndex, isDraggingBody, isDraggingCam, isRotatingCam, lastMousePos, isPaused, inputConfig }

        this.setupListeners();
    }

    setupListeners() {
        window.addEventListener('resize', () => this.state.onResize());

        this.canvas.addEventListener('mousedown', e => this.onMouseDown(e));
        this.canvas.addEventListener('mousemove', e => this.onMouseMove(e));
        this.canvas.addEventListener('mouseup', () => this.onMouseUp());
        this.canvas.addEventListener('wheel', e => this.onWheel(e), { passive: false });
    }

    onMouseDown(e) {
        if (e.button === 2) {
            this.camera.autoRotate = false;
            this.state.isRotatingCam = true;
            this.state.lastMousePos.screenX = e.clientX;
            this.state.lastMousePos.screenY = e.clientY;
            return;
        }

        const ray = this.camera.getRay(e.clientX, e.clientY, this.canvas.width, this.canvas.height);
        let minDist = 0.5;
        let idx = -1;
        this.bodies.forEach((b, i) => {
            const obx = b.x - ray.origin.x;
            const oby = b.y - ray.origin.y;
            const obz = b.z - ray.origin.z;
            const dot = obx * ray.dir.x + oby * ray.dir.y + obz * ray.dir.z;
            const cx = ray.origin.x + ray.dir.x * dot;
            const cy = ray.origin.y + ray.dir.y * dot;
            const cz = ray.origin.z + ray.dir.z * dot;
            const d = Math.sqrt((cx - b.x) ** 2 + (cy - b.y) ** 2 + (cz - b.z) ** 2);
            if (dot > 0 && d < minDist) { minDist = d; idx = i; }
        });

        if (idx !== -1) {
            this.state.dragBodyIndex = idx;
            this.state.isDraggingBody = true;
            this.state.setPaused(true);
        } else {
            this.state.isDraggingCam = true;
            this.camera.tracking = false;
            this.state.updateAutoCenterUI(false);
            this.state.updateQuickBar();

            this.state.lastMousePos.screenX = e.clientX;
            this.state.lastMousePos.screenY = e.clientY;
        }
        this.state.lastMousePos.screenX = e.clientX;
        this.state.lastMousePos.screenY = e.clientY;
    }

    onMouseMove(e) {
        if (this.state.isDraggingBody && this.state.dragBodyIndex !== -1) {
            const ray = this.camera.getRay(e.clientX, e.clientY, this.canvas.width, this.canvas.height);
            const targetZ = this.bodies[this.state.dragBodyIndex].z;
            const hit = intersectPlane(ray, targetZ);
            if (hit) {
                this.bodies[this.state.dragBodyIndex].x = hit.x;
                this.bodies[this.state.dragBodyIndex].y = hit.y;
                this.bodies[this.state.dragBodyIndex].vx = 0;
                this.bodies[this.state.dragBodyIndex].vy = 0;
                this.bodies[this.state.dragBodyIndex].vz = 0;
                this.bodies[this.state.dragBodyIndex].history = [];
            }
        } else if (this.state.isRotatingCam) {
            const dx = e.clientX - this.state.lastMousePos.screenX;
            const dy = e.clientY - this.state.lastMousePos.screenY;

            const xMult = this.state.inputConfig.invertX ? -1 : 1;
            const yMult = this.state.inputConfig.invertY ? -1 : 1;

            this.camera.yaw -= dx * 0.005 * xMult;
            this.camera.pitch -= dy * 0.005 * yMult;
            this.camera.pitch = Math.max(0.1, Math.min(Math.PI - 0.1, this.camera.pitch));
            this.state.lastMousePos.screenX = e.clientX;
            this.state.lastMousePos.screenY = e.clientY;
        } else if (this.state.isDraggingCam) {
            const dx = e.clientX - this.state.lastMousePos.screenX;
            const dy = e.clientY - this.state.lastMousePos.screenY;
            const scale = this.camera.dist * 0.002;

            const sinY = Math.sin(this.camera.yaw);
            const cosY = Math.cos(this.camera.yaw);
            const sinP = Math.sin(this.camera.pitch);
            const cosP = Math.cos(this.camera.pitch);

            // New Panning Logic
            const Rx = cosY;
            const Ry = sinY;
            const Fx = -sinY;
            const Fy = cosY;

            // Screen X moves along Right Vector (Rx, Ry)
            this.camera.x -= dx * Rx * scale;
            this.camera.y -= dx * Ry * scale;

            // Screen Y moves along Forward/Up projected vector
            // dy>0 (Down) -> move camera Up (Forward) on plane
            this.camera.x += dy * Fx * scale * sinP;
            this.camera.y += dy * Fy * scale * sinP;
            this.camera.z += dy * scale * cosP;

            this.state.lastMousePos.screenX = e.clientX;
            this.state.lastMousePos.screenY = e.clientY;
        }
    }

    onMouseUp() {
        if (this.state.isDraggingBody) {
            this.state.isDraggingBody = false;
            this.state.dragBodyIndex = -1;
            this.state.setPaused(false);
        }
        this.state.isDraggingCam = false;
        this.state.isRotatingCam = false;
    }

    onWheel(e) {
        e.preventDefault();
        // this.camera.autoRotate = false; // Kept active on zoom
        this.camera.autoZoom = false;
        this.state.updateAutoZoomUI(false);
        this.state.updateQuickBar();
        this.camera.dist *= Math.exp(e.deltaY * 0.001);
        this.camera.dist = Math.max(1, Math.min(this.camera.dist, 200));
    }
}
