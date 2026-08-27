// MineRescue Sim - 3D Simulation Engine (Three.js Wrapper)

import { DEFAULT_CONFIG } from './config.js';

export class SimulationEngine {
    constructor(containerId, cameraCanvasId) {
        this.container = document.getElementById(containerId);
        this.cameraCanvas = document.getElementById(cameraCanvasId);
        
        this.config = { ...DEFAULT_CONFIG };
        this.isPaused = false;
        this.simSpeed = 1.0;
        this.clock = new THREE.Clock();
        
        this.collidableObjects = []; // Walls & Rock obstacles
        this.waterObjects = [];
        this.gasZones = [];
        this.workerObject = null;
        
        this.updateCallbacks = [];
        
        this.initMainScene();
        this.initCameraFeed();
        this.setupLights();
        this.setupResizeHandler();
    }

    initMainScene() {
        // Scene creation
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x020617); // Dark slate blue void
        this.scene.fog = new THREE.FogExp2(0x020617, 0.05); // Fog to simulate dark dusty mine tunnels

        // Main Camera
        const aspect = this.container.clientWidth / this.container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1000);
        this.camera.position.set(-8, 12, 10);

        // Main WebGL Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.container.appendChild(this.renderer.domElement);

        // Camera Controls
        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.maxPolarAngle = Math.PI / 2.05; // Prevent camera going underground
        this.controls.minDistance = 2;
        this.controls.maxDistance = 60;
    }

    initCameraFeed() {
        // Front-facing camera on the robot
        this.robotFrontCamera = new THREE.PerspectiveCamera(90, this.cameraCanvas.clientWidth / this.cameraCanvas.clientHeight, 0.1, 50);
        
        // Front-facing camera renderer (Bottom Left display panel)
        this.cameraRenderer = new THREE.WebGLRenderer({ 
            canvas: this.cameraCanvas, 
            antialias: true 
        });
        this.cameraRenderer.setSize(this.cameraCanvas.clientWidth, this.cameraCanvas.clientHeight);
    }

    setupLights() {
        // Ambient light (low intensity for coal mine darkness)
        this.ambientLight = new THREE.AmbientLight(0x0a1128, 0.6);
        this.scene.add(this.ambientLight);

        // Directional Light representing surface base area (Entrance) sunlight
        this.sunLight = new THREE.DirectionalLight(0xe0f2fe, 1.2);
        this.sunLight.position.set(-20, 30, -10);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 0.5;
        this.sunLight.shadow.camera.far = 100;
        
        const d = 30;
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.scene.add(this.sunLight);

        // Entrance beacon (glowing base)
        const baseLight = new THREE.PointLight(0x06b6d4, 2, 15);
        baseLight.position.set(0, 3, 20); // Near entrance tile
        this.scene.add(baseLight);
    }

    setupResizeHandler() {
        window.addEventListener('resize', () => {
            // Main renderer resize
            const w = this.container.clientWidth;
            const h = this.container.clientHeight;
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h);

            // Front camera view resize
            const camW = this.cameraCanvas.clientWidth;
            const camH = this.cameraCanvas.clientHeight;
            this.robotFrontCamera.aspect = camW / camH;
            this.robotFrontCamera.updateProjectionMatrix();
            this.cameraRenderer.setSize(camW, camH);
        });
    }

    registerUpdateCallback(fn) {
        this.updateCallbacks.push(fn);
    }

    start() {
        this.clock.getDelta(); // Reset clock
        this.isPaused = false;
        this.animate();
    }

    animate = () => {
        requestAnimationFrame(this.animate);
        
        let delta = this.clock.getDelta();
        if (this.isPaused) {
            delta = 0;
        } else {
            delta *= this.simSpeed;
        }

        // Run updates
        for (const cb of this.updateCallbacks) {
            cb(delta);
        }

        // Render main viewport
        this.controls.update();
        this.renderer.render(this.scene, this.camera);

        // Render front camera feed (Bottom left canvas)
        if (this.robotFrontCamera) {
            this.cameraRenderer.render(this.scene, this.robotFrontCamera);
        }
    }

    pause() {
        this.isPaused = true;
    }

    resume() {
        this.isPaused = false;
    }

    setSpeed(speed) {
        this.simSpeed = speed;
    }

    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
    }

    // Helper to add/remove elements from collision detection list
    addCollidable(mesh) {
        this.collidableObjects.push(mesh);
    }

    clearCollidables() {
        this.collidableObjects = [];
        this.waterObjects = [];
        this.gasZones = [];
        this.workerObject = null;
    }
}
