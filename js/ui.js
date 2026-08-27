// MineRescue Sim - UI Bindings & Telemetry Dashboard Controller

import { ROBOT_MODES, GRID_COLS, GRID_ROWS, TILE_SIZE } from './config.js';

export class DashboardUI {
    constructor(robot, physics, sensors, hazards, ai, comm, missions, sim) {
        this.robot = robot;
        this.physics = physics;
        this.sensors = sensors;
        this.hazards = hazards;
        this.ai = ai;
        this.comm = comm;
        this.missions = missions;
        this.sim = sim;
        
        this.minimapCanvas = document.getElementById('minimap-canvas');
        this.minimapCtx = this.minimapCanvas.getContext('2d');
        
        this.setupKeyboardListeners();
        this.setupControlButtons();
        this.setupSettingsModal();
        this.setupEditorModalToggle();
        this.setupCameraToggle();
        this.setupHardwareControls();
        
        // Start system time loop
        setInterval(() => this.updateSystemTime(), 1000);
    }

    updateSystemTime() {
        const timeEl = document.getElementById('system-time');
        if (timeEl) {
            const now = new Date();
            timeEl.textContent = now.toISOString().replace('T', ' ').substring(0, 19);
        }
    }

    // Capture WASD / QE inputs for navigation
    setupKeyboardListeners() {
        const activeKeys = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            up: false,
            down: false
        };

        const checkFocus = () => {
            // Avoid triggers when typing in text inputs (like IP URL)
            return document.activeElement.tagName === 'INPUT';
        };

        window.addEventListener('keydown', (e) => {
            if (checkFocus()) return;
            
            let changed = false;
            switch (e.key.toLowerCase()) {
                case 'w': activeKeys.forward = true; changed = true; break;
                case 's': activeKeys.backward = true; changed = true; break;
                case 'a': activeKeys.left = true; changed = true; break;
                case 'd': activeKeys.right = true; changed = true; break;
                case 'q': activeKeys.up = true; changed = true; break;
                case 'e': activeKeys.down = true; changed = true; break;
                case 'escape': 
                    // Stop on ESC
                    this.physics.stopAllMovement();
                    changed = true;
                    break;
            }

            if (changed) {
                this.physics.setInputs(activeKeys);
            }
        });

        window.addEventListener('keyup', (e) => {
            if (checkFocus()) return;

            let changed = false;
            switch (e.key.toLowerCase()) {
                case 'w': activeKeys.forward = false; changed = true; break;
                case 's': activeKeys.backward = false; changed = true; break;
                case 'a': activeKeys.left = false; changed = true; break;
                case 'd': activeKeys.right = false; changed = true; break;
                case 'q': activeKeys.up = false; changed = true; break;
                case 'e': activeKeys.down = false; changed = true; break;
            }

            if (changed) {
                this.physics.setInputs(activeKeys);
            }
        });
    }

    setupControlButtons() {
        // Manual control buttons mapping
        const buttons = [
            { id: 'ctrl-forward-btn', key: 'forward' },
            { id: 'ctrl-reverse-btn', key: 'backward' },
            { id: 'ctrl-left-btn', key: 'left' },
            { id: 'ctrl-right-btn', key: 'right' },
            { id: 'ctrl-up-btn', key: 'up' },
            { id: 'ctrl-down-btn', key: 'down' }
        ];

        // Press and hold logic for button controls
        buttons.forEach(btn => {
            const el = document.getElementById(btn.id);
            if (!el) return;

            const startPress = (e) => {
                e.preventDefault();
                const inputs = {};
                inputs[btn.key] = true;
                this.physics.setInputs(inputs);
            };

            const endPress = (e) => {
                e.preventDefault();
                const inputs = {};
                inputs[btn.key] = false;
                this.physics.setInputs(inputs);
            };

            el.addEventListener('mousedown', startPress);
            el.addEventListener('mouseup', endPress);
            el.addEventListener('touchstart', startPress);
            el.addEventListener('touchend', endPress);
        });

        // Action Buttons
        document.getElementById('ctrl-stop-btn').addEventListener('click', () => {
            this.physics.stopAllMovement();
            this.missions.stop();
        });
        
        document.getElementById('takeoff-btn').addEventListener('click', () => {
            if (this.robot.mode === ROBOT_MODES.DRONE) {
                this.physics.setInputs({ up: true });
                setTimeout(() => this.physics.setInputs({ up: false }), 1000);
                this.comm.sendCommand("TAKEOFF");
            }
        });

        document.getElementById('land-btn').addEventListener('click', () => {
            if (this.robot.mode === ROBOT_MODES.DRONE) {
                this.physics.setInputs({ down: true });
                setTimeout(() => this.physics.setInputs({ down: false }), 1200);
                this.comm.sendCommand("LAND");
            }
        });

        document.getElementById('transform-rover-btn').addEventListener('click', () => {
            this.robot.transformTo(ROBOT_MODES.ROVER);
        });

        document.getElementById('transform-drone-btn').addEventListener('click', () => {
            this.robot.transformTo(ROBOT_MODES.DRONE);
        });

        document.getElementById('estop-btn').addEventListener('click', () => {
            this.physics.stopAllMovement();
            this.missions.stop();
            this.physics.autoStopTriggered = true;
            this.logAlert("CRITICAL: EMERGENCY HARDWARE STOP DISPATCHED.");
            this.comm.sendCommand("EMERGENCY_STOP");
        });

        document.getElementById('reset-sim-btn').addEventListener('click', () => {
            this.physics.reset();
            this.missions.stop();
            this.logAlert("SYSTEM: Simulation workspace reset to default start layout.");
            this.comm.sendCommand("RESET_SIMULATION");
        });

        // Play / Pause Simulation
        const playPauseBtn = document.getElementById('sim-play-pause-btn');
        const playPauseIcon = document.getElementById('sim-play-pause-icon');
        const playPauseText = document.getElementById('sim-play-pause-text');

        playPauseBtn.addEventListener('click', () => {
            if (this.sim.isPaused) {
                this.sim.resume();
                playPauseIcon.className = "fa-solid fa-pause";
                playPauseText.textContent = "PAUSE";
            } else {
                this.sim.pause();
                playPauseIcon.className = "fa-solid fa-play";
                playPauseText.textContent = "RESUME";
            }
        });

        // Predefined Missions
        document.getElementById('mission-complete-btn').addEventListener('click', () => {
            this.missions.startCompleteRescue();
        });

        document.querySelectorAll('.mission-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const mid = parseInt(btn.dataset.mission);
                this.missions.startSingleMission(mid);
            });
        });
    }

    setupCameraToggle() {
        const rgbBtn = document.getElementById('toggle-rgb-btn');
        const thermalBtn = document.getElementById('toggle-thermal-btn');
        const lensMode = document.getElementById('cam-lens-mode');

        rgbBtn.addEventListener('click', () => {
            this.sensors.setCameraMode('RGB');
            rgbBtn.className = "px-2 py-0.5 bg-cyan-900 text-white font-bold transition";
            thermalBtn.className = "px-2 py-0.5 bg-gray-800 text-gray-400 hover:text-white transition";
            lensMode.textContent = "MODE: RGB";
        });

        thermalBtn.addEventListener('click', () => {
            this.sensors.setCameraMode('THERMAL');
            thermalBtn.className = "px-2 py-0.5 bg-cyan-900 text-white font-bold transition";
            rgbBtn.className = "px-2 py-0.5 bg-gray-800 text-gray-400 hover:text-white transition";
            lensMode.textContent = "MODE: THERMAL";
        });
    }

    setupHardwareControls() {
        const toggle = document.getElementById('hardware-mode-toggle');
        const urlInput = document.getElementById('ws-url-input');
        const connectBtn = document.getElementById('ws-connect-btn');

        toggle.addEventListener('change', () => {
            this.comm.setHardwareMode(toggle.checked);
        });

        connectBtn.addEventListener('click', () => {
            this.comm.connect(urlInput.value);
        });
    }

    setupSettingsModal() {
        const modal = document.getElementById('settings-modal');
        const openBtn = document.getElementById('open-settings-btn');
        const closeBtn = document.getElementById('close-settings-btn');
        const saveBtn = document.getElementById('save-settings-btn');
        const resetDefaults = document.getElementById('reset-settings-defaults');

        openBtn.addEventListener('click', () => {
            modal.classList.remove('hidden');
            this.loadSettingsToSliders();
        });

        closeBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
        });

        // Live value displays on slider slide
        const sliders = [
            { id: 'slider-weight', valId: 'val-weight', suffix: ' kg' },
            { id: 'slider-dimensions', valId: 'val-dimensions', suffix: ' m' },
            { id: 'slider-max-flight-speed', valId: 'val-max-flight-speed', suffix: ' m/s' },
            { id: 'slider-max-rover-speed', valId: 'val-max-rover-speed', suffix: ' m/s' },
            { id: 'slider-battery-capacity', valId: 'val-battery-capacity', suffix: ' mAh' },
            { id: 'slider-thresh-methane', valId: 'val-thresh-methane', suffix: ' % vol' },
            { id: 'slider-thresh-co', valId: 'val-thresh-co', suffix: ' ppm' },
            { id: 'slider-thresh-water', valId: 'val-thresh-water', suffix: ' m' },
            { id: 'slider-thresh-obstacle', valId: 'val-thresh-obstacle', suffix: ' m' },
            { id: 'slider-sensor-range', valId: 'val-sensor-range', suffix: ' m' }
        ];

        sliders.forEach(slide => {
            const el = document.getElementById(slide.id);
            const valEl = document.getElementById(slide.valId);
            el.addEventListener('input', () => {
                valEl.textContent = el.value + slide.suffix;
            });
        });

        saveBtn.addEventListener('click', () => {
            // Read values and update config
            const newConfig = {
                mass: parseFloat(document.getElementById('slider-weight').value),
                wingspan: parseFloat(document.getElementById('slider-dimensions').value),
                maxFlightSpeed: parseFloat(document.getElementById('slider-max-flight-speed').value),
                maxRoverSpeed: parseFloat(document.getElementById('slider-max-rover-speed').value),
                batteryCapacity: parseInt(document.getElementById('slider-battery-capacity').value),
                methaneThreshold: parseFloat(document.getElementById('slider-thresh-methane').value),
                coThreshold: parseFloat(document.getElementById('slider-thresh-co').value),
                waterThreshold: parseFloat(document.getElementById('slider-thresh-water').value),
                obstacleThreshold: parseFloat(document.getElementById('slider-thresh-obstacle').value),
                sensorRange: parseFloat(document.getElementById('slider-sensor-range').value)
            };

            this.sim.updateConfig(newConfig);
            this.logAlert("SYSTEM: Configuration settings updated dynamically.");
            modal.classList.add('hidden');
        });

        resetDefaults.addEventListener('click', () => {
            this.sim.config = { ...this.sim.defaultConfig }; // revert to defaults
            this.loadSettingsToSliders();
            this.logAlert("SYSTEM: Configuration settings reverted to manufacturing defaults.");
        });
    }

    loadSettingsToSliders() {
        const config = this.sim.config;
        
        document.getElementById('slider-weight').value = config.mass;
        document.getElementById('val-weight').textContent = config.mass + " kg";

        document.getElementById('slider-dimensions').value = config.wingspan;
        document.getElementById('val-dimensions').textContent = config.wingspan + " m";

        document.getElementById('slider-max-flight-speed').value = config.maxFlightSpeed;
        document.getElementById('val-max-flight-speed').textContent = config.maxFlightSpeed + " m/s";

        document.getElementById('slider-max-rover-speed').value = config.maxRoverSpeed;
        document.getElementById('val-max-rover-speed').textContent = config.maxRoverSpeed + " m/s";

        document.getElementById('slider-battery-capacity').value = config.batteryCapacity;
        document.getElementById('val-battery-capacity').textContent = config.batteryCapacity + " mAh";

        document.getElementById('slider-thresh-methane').value = config.methaneThreshold;
        document.getElementById('val-thresh-methane').textContent = config.methaneThreshold + " % vol";

        document.getElementById('slider-thresh-co').value = config.coThreshold;
        document.getElementById('val-thresh-co').textContent = config.coThreshold + " ppm";

        document.getElementById('slider-thresh-water').value = config.waterThreshold;
        document.getElementById('val-thresh-water').textContent = config.waterThreshold + " m";

        document.getElementById('slider-thresh-obstacle').value = config.obstacleThreshold;
        document.getElementById('val-thresh-obstacle').textContent = config.obstacleThreshold + " m";

        document.getElementById('slider-sensor-range').value = config.sensorRange;
        document.getElementById('val-sensor-range').textContent = config.sensorRange + " m";
    }

    setupEditorModalToggle() {
        const modal = document.getElementById('editor-modal');
        const openBtn = document.getElementById('open-editor-btn');
        const closeBtn = document.getElementById('close-editor-btn');

        openBtn.addEventListener('click', () => {
            modal.classList.remove('hidden');
            // Force redraw of cells inside modal grid
            this.sim.mineManager.renderEditorGrid();
        });

        closeBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
        });
    }

    // Refresh telemetry displays in sidebars
    updateTelemetryPanels() {
        const data = this.sensors.data;
        const config = this.sim.config;
        
        // Mode indicator text
        const modeEl = document.getElementById('dashboard-mode-indicator');
        modeEl.textContent = this.robot.mode;
        
        modeEl.className = "text-2xl font-extrabold tracking-wider transition duration-200 ";
        if (this.robot.mode === ROBOT_MODES.DRONE) {
            modeEl.classList.add('text-cyan-400');
        } else if (this.robot.mode === ROBOT_MODES.ROVER) {
            modeEl.classList.add('text-emerald-400');
        } else {
            // TRANSFORMING
            modeEl.classList.add('text-yellow-400');
        }

        // Altimeter & speed
        document.getElementById('telemetry-altitude').textContent = data.altimeter.toFixed(2);
        
        const speedVal = this.robot.mode === ROBOT_MODES.DRONE ? (this.physics.speed) : (this.physics.speed);
        document.getElementById('telemetry-speed').textContent = Math.abs(speedVal).toFixed(1);
        
        document.getElementById('telemetry-distance').textContent = data.odometer.toFixed(1);
        
        // Coordinates
        document.getElementById('telemetry-x').textContent = data.gpsX.toFixed(1);
        document.getElementById('telemetry-z').textContent = data.gpsZ.toFixed(1);

        // Env
        document.getElementById('telemetry-temp').textContent = data.temp.toFixed(1);
        document.getElementById('telemetry-humidity').textContent = Math.round(data.humidity);
        document.getElementById('telemetry-water').textContent = data.waterLevel.toFixed(2);

        // HUD Pitch and rolls
        document.getElementById('hud-pitch').textContent = data.pitch.toFixed(1) + "°";
        document.getElementById('hud-roll').textContent = data.roll.toFixed(1) + "°";
        document.getElementById('hud-yaw').textContent = data.yaw.toFixed(1) + "°";

        // Battery
        const battPct = Math.round(this.physics.battery);
        const battEl = document.getElementById('telemetry-battery');
        const battBar = document.getElementById('telemetry-battery-bar');
        const battIcon = document.getElementById('telemetry-battery-icon');

        battEl.textContent = `${battPct}%`;
        battBar.style.width = `${battPct}%`;
        
        battEl.className = "text-lg font-bold ";
        battBar.className = "h-full ";
        battIcon.className = "fa-solid pb-1 ";
        
        if (battPct > 50) {
            battEl.classList.add('text-green-400');
            battBar.classList.add('bg-green-500');
            battIcon.classList.add('fa-battery-full', 'text-green-400');
        } else if (battPct > 20) {
            battEl.classList.add('text-yellow-400');
            battBar.classList.add('bg-yellow-500');
            battIcon.classList.add('fa-battery-three-quarters', 'text-yellow-400');
        } else {
            battEl.classList.add('text-red-500', 'animate-pulse');
            battBar.classList.add('bg-red-600');
            battIcon.classList.add('fa-battery-quarter', 'text-red-500', 'animate-pulse');
        }

        // Methane & CO Gauges
        document.getElementById('telemetry-methane').textContent = data.methane.toFixed(2);
        const methBar = document.getElementById('telemetry-methane-bar');
        const methBadge = document.getElementById('methane-badge');
        
        // Methane scaling bar (explosive around 5%)
        const ch4Percent = Math.min(100, (data.methane / 5.0) * 100);
        methBar.style.width = `${ch4Percent}%`;

        if (data.methane > config.methaneThreshold) {
            methBadge.textContent = "EXPLOSIVE CRITICAL";
            methBadge.className = "text-[8px] bg-red-950 border border-red-800 text-red-400 px-1 rounded font-bold uppercase animate-pulse";
            methBar.className = "bg-red-600 h-full";
        } else if (data.methane > config.methaneThreshold * 0.5) {
            methBadge.textContent = "WARNING LEVEL";
            methBadge.className = "text-[8px] bg-yellow-950 border border-yellow-800 text-yellow-400 px-1 rounded font-bold uppercase";
            methBar.className = "bg-yellow-500 h-full";
        } else {
            methBadge.textContent = "SAFE";
            methBadge.className = "text-[8px] bg-emerald-950 border border-emerald-800 text-emerald-400 px-1 rounded font-bold uppercase";
            methBar.className = "bg-emerald-500 h-full";
        }

        document.getElementById('telemetry-co').textContent = Math.round(data.co);
        const coBar = document.getElementById('telemetry-co-bar');
        const coBadge = document.getElementById('co-badge');
        
        const coPercent = Math.min(100, (data.co / 120.0) * 100);
        coBar.style.width = `${coPercent}%`;

        if (data.co > config.coThreshold) {
            coBadge.textContent = "TOXIC ALARM";
            coBadge.className = "text-[8px] bg-red-950 border border-red-800 text-red-400 px-1 rounded font-bold uppercase animate-pulse";
            coBar.className = "bg-red-600 h-full";
        } else if (data.co > config.coThreshold * 0.5) {
            coBadge.textContent = "ELEVATED";
            coBadge.className = "text-[8px] bg-yellow-950 border border-yellow-800 text-yellow-400 px-1 rounded font-bold uppercase";
            coBar.className = "bg-yellow-500 h-full";
        } else {
            coBadge.textContent = "SAFE";
            coBadge.className = "text-[8px] bg-emerald-950 border border-emerald-800 text-emerald-400 px-1 rounded font-bold uppercase";
            coBar.className = "bg-emerald-500 h-full";
        }

        // Camera Detection HUD Overlay
        const overlay = document.getElementById('vision-bounding-box');
        if (data.workerDetected) {
            overlay.classList.remove('hidden');
            document.getElementById('det-distance').textContent = `${data.workerDistance}m`;
            document.getElementById('det-confidence').textContent = `${data.workerConfidence}%`;
            document.getElementById('det-thermal').textContent = "98.6°F HOT";
        } else {
            overlay.classList.add('hidden');
        }

        // Active HUD Alerts Panel overlay in 3D center
        this.renderHUDAlerts();
    }

    renderHUDAlerts() {
        const hudContainer = document.getElementById('hud-alert-container');
        hudContainer.innerHTML = '';

        this.hazards.activeAlerts.forEach(alert => {
            const card = document.createElement('div');
            card.className = "px-3 py-1.5 rounded border text-[9px] font-bold uppercase tracking-wider animate-pulse flex items-center justify-between space-x-2 pointer-events-none ";
            
            if (alert.severity === 'CRITICAL') {
                card.className += "bg-red-950/70 border-red-700 text-red-400";
            } else if (alert.severity === 'WARNING') {
                card.className += "bg-yellow-950/70 border-yellow-700 text-yellow-400";
            } else if (alert.severity === 'SUCCESS') {
                card.className += "bg-emerald-950/70 border-emerald-700 text-emerald-400";
            }

            card.innerHTML = `
                <span><i class="fa-solid fa-triangle-exclamation mr-1.5"></i>${alert.message}</span>
                <span class="bg-black/40 px-1 rounded">${alert.val}</span>
            `;
            hudContainer.appendChild(card);
        });
    }

    // Refresh AI Assessment text logs
    updateAIEngineDisplay(aiResult) {
        const banner = document.getElementById('ai-status-banner');
        const badge = document.getElementById('ai-safety-state');
        const reason = document.getElementById('ai-reason-text');
        const recommend = document.getElementById('ai-action-text');

        badge.textContent = aiResult.status;
        reason.textContent = aiResult.reason;
        recommend.textContent = aiResult.recommendation;

        banner.className = "border rounded p-2 flex items-center justify-between text-xs ";
        badge.className = "font-extrabold px-2 py-0.5 rounded ";

        if (aiResult.status === 'SAFE') {
            banner.classList.add('bg-emerald-950/40', 'border-emerald-700/40', 'text-emerald-500');
            badge.classList.add('bg-emerald-900/60', 'text-emerald-400');
        } else if (aiResult.status === 'WARNING') {
            banner.classList.add('bg-yellow-950/40', 'border-yellow-700/40', 'text-yellow-500');
            badge.classList.add('bg-yellow-900/60', 'text-yellow-400');
        } else {
            // CRITICAL
            banner.classList.add('bg-red-950/40', 'border-red-700/40', 'text-red-500');
            badge.classList.add('bg-red-900/60', 'text-red-400', 'animate-pulse');
        }
    }

    // Draw the 2D Mini-Map
    drawMinimap() {
        const canvas = this.minimapCanvas;
        const ctx = this.minimapCtx;
        
        // Resize canvas to match box
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;

        ctx.fillStyle = '#020617'; // background
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const grid = this.sim.mineManager.grid;
        
        // Calculate cell sizes
        const padX = 20;
        const padY = 10;
        const mapWidth = canvas.width - padX * 2;
        const mapHeight = canvas.height - padY * 2;
        
        const cellSize = Math.min(mapWidth / GRID_COLS, mapHeight / GRID_ROWS);
        const startX = (canvas.width - cellSize * GRID_COLS) / 2;
        const startY = (canvas.height - cellSize * GRID_ROWS) / 2;

        // 1. Draw Mine Grid Layout
        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                const cell = grid[r][c];
                const cx = startX + c * cellSize;
                const cy = startY + r * cellSize;

                if (cell.type === 'empty') {
                    ctx.fillStyle = '#0f172a'; // solid rock
                    ctx.fillRect(cx, cy, cellSize - 1, cellSize - 1);
                } else {
                    ctx.fillStyle = '#1e293b'; // tunnel floor
                    ctx.fillRect(cx, cy, cellSize - 1, cellSize - 1);
                    
                    // Draw features
                    if (cell.type === 'entrance') {
                        ctx.fillStyle = '#06b6d4'; // teal runway
                        ctx.fillRect(cx + 2, cy + 2, cellSize - 5, cellSize - 5);
                    } else if (cell.type === 'obstacle') {
                        ctx.fillStyle = '#b45309'; // orange rocks
                        ctx.beginPath();
                        ctx.arc(cx + cellSize/2, cy + cellSize/2, cellSize/4, 0, Math.PI*2);
                        ctx.fill();
                    } else if (cell.type === 'gas') {
                        ctx.fillStyle = 'rgba(34, 197, 94, 0.25)'; // green haze
                        ctx.fillRect(cx + 1, cy + 1, cellSize - 3, cellSize - 3);
                    } else if (cell.type === 'water') {
                        ctx.fillStyle = 'rgba(29, 78, 216, 0.4)'; // blue pool
                        ctx.fillRect(cx + 1, cy + 1, cellSize - 3, cellSize - 3);
                    } else if (cell.type === 'worker') {
                        ctx.fillStyle = '#dc2626'; // red target worker
                        ctx.fillRect(cx + cellSize/3, cy + cellSize/3, cellSize/3, cellSize/3);
                    }
                }
            }
        }

        // 2. Draw Robot Position & heading direction pointer
        const robPos = this.robot.group.position;
        // Translate world XZ coordinate back to grid float indices
        // x = (col - 5.5) * TILE_SIZE -> col = x / TILE_SIZE + 5.5
        const gridCol = robPos.x / TILE_SIZE + (GRID_COLS - 1) / 2;
        const gridRow = robPos.z / TILE_SIZE + (GRID_ROWS - 1) / 2;

        const rx = startX + gridCol * cellSize;
        const ry = startY + gridRow * cellSize;

        // Draw LiDAR scanning cone field
        ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
        ctx.beginPath();
        ctx.arc(rx, ry, cellSize * 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Draw heading arrow pointer
        const headingAngle = this.robot.group.rotation.y;
        
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(-headingAngle); // canvas rotation coordinates

        ctx.fillStyle = '#06b6d4'; // Robot cyan dot
        ctx.beginPath();
        ctx.moveTo(0, -6); // Tip
        ctx.lineTo(-4, 4); // base left
        ctx.lineTo(4, 4);  // base right
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Update zoom status coordinate feedback
        document.getElementById('minimap-grid-coord').textContent = `COORDS: [${gridCol.toFixed(1)}, ${gridRow.toFixed(1)}]`;
    }

    logAlert(msg) {
        this.comm.log(msg);
    }
}
