// MineRescue Sim - Sensor Simulation Layer & RGB/Thermal Renderer

import { ROBOT_MODES } from './config.js';

export class SensorManager {
    constructor(robot, simEngine) {
        this.robot = robot;
        this.sim = simEngine;
        
        // Active Camera state: 'RGB' or 'THERMAL'
        this.cameraMode = 'RGB';
        
        // Sensor Telemetry Cache
        this.data = {
            methane: 0.04,        // % vol
            co: 1.5,              // ppm
            smoke: 0.01,          // mg/m3
            temp: 24.5,           // °C
            humidity: 62.0,       // %
            waterLevel: 0.00,     // meters
            altimeter: 0.0,       // meters
            odometer: 0.0,        // meters
            gpsX: 0.0,            // meters
            gpsZ: 0.0,            // meters
            
            // IMU orientation
            pitch: 0.0,
            roll: 0.0,
            yaw: 0.0,
            
            // LiDAR arrays
            lidarDistances: [6.0, 6.0, 6.0, 6.0, 6.0, 6.0, 6.0, 6.0], // 8 angles
            
            // Object Detection
            workerDetected: false,
            workerDistance: 0.0,
            workerDirection: 'NONE',
            workerConfidence: 0.0,
            workerThermalHotspot: false
        };

        // Create thermal material replacements to avoid garbage collection
        this.thermalMats = {
            hotspot: new THREE.MeshBasicMaterial({ color: 0xff3300 }), // Red hot core
            warm: new THREE.MeshBasicMaterial({ color: 0xffaa00 }),    // Orange shell
            coldWall: new THREE.MeshBasicMaterial({ color: 0x050022 }), // Dark indigo background
            coldWater: new THREE.MeshBasicMaterial({ color: 0x001133 }), // Deep blue
            coldIron: new THREE.MeshBasicMaterial({ color: 0x0f0b44 }), // Purple-blue structures
        };

        this.raycaster = new THREE.Raycaster();
    }

    update(delta) {
        if (delta <= 0) return;

        // 1. GPS Position
        this.data.gpsX = parseFloat(this.robot.group.position.x.toFixed(2));
        this.data.gpsZ = parseFloat(this.robot.group.position.z.toFixed(2));
        
        // 2. Altimeter (height relative to floor height y=0.4)
        this.data.altimeter = parseFloat(Math.max(0.0, this.robot.group.position.y - 0.4).toFixed(2));

        // 3. IMU Readings (pitch, roll, yaw in degrees)
        this.data.yaw = parseFloat(((this.robot.group.rotation.y * 180) / Math.PI % 360).toFixed(1));
        if (this.robot.chassis) {
            this.data.pitch = parseFloat(((this.robot.chassis.rotation.x * 180) / Math.PI).toFixed(1));
            this.data.roll = parseFloat(((this.robot.chassis.rotation.z * 180) / Math.PI).toFixed(1));
        }

        // 4. Odometer (Integrate speed over time)
        if (this.robot.mode === ROBOT_MODES.ROVER || this.robot.mode === ROBOT_MODES.DRONE) {
            const currentSpeed = Math.abs(this.sim.clock.oldTime ? (this.robot.group.position.clone().sub(this.robot.group.position)).length() / delta : 0);
            // Rather than diff position which is noisy, integrate the speed from physical variables
            const speed = this.robot.mode === ROBOT_MODES.ROVER ? Math.abs(this.sim.physics?.speed || 0) : Math.abs(this.sim.physics?.speed || 0);
            this.data.odometer = parseFloat((this.data.odometer + speed * delta).toFixed(2));
        }

        // 5. Gas Proximity Sensors
        this.simulateGasConcentrations(delta);

        // 6. Environmental Sensors
        this.simulateEnvironmentSensors(delta);

        // 7. LiDAR Raycasting (8 directions)
        this.simulateLidarScanner();

        // 8. Vision-based Worker Detection
        this.simulateWorkerCameraDetection();
        
        // 9. Camera render pipeline based on mode
        this.renderFrontCameraView();
    }

    simulateGasConcentrations(delta) {
        // Accumulate baseline
        let methaneVal = 0.04; // 0.04% baseline
        let coVal = 1.5;       // 1.5 ppm baseline
        let smokeVal = 0.01;

        const pos = this.robot.group.position;

        // Proximity calculation to gas zones
        for (const zone of this.sim.gasZones) {
            const d = Math.sqrt(Math.pow(pos.x - zone.x, 2) + Math.pow(pos.z - zone.z, 2));
            if (d < zone.radius) {
                // Quadratic falloff from peak
                const ratio = 1.0 - (d / zone.radius);
                methaneVal += zone.methaneMax * ratio * ratio;
                coVal += zone.coMax * ratio * ratio;
                smokeVal += 1.2 * ratio;
            }
        }

        // Add small random noise for realism
        methaneVal += (Math.random() - 0.5) * 0.01;
        coVal += (Math.random() - 0.5) * 0.2;
        
        this.data.methane = parseFloat(Math.max(0.01, methaneVal).toFixed(2));
        this.data.co = parseFloat(Math.max(0.0, coVal).toFixed(1));
        this.data.smoke = parseFloat(Math.max(0.0, smokeVal).toFixed(2));
    }

    simulateEnvironmentSensors(delta) {
        let tempVal = 24.5; // baseline temp
        let humidityVal = 62.0; // baseline hum
        let waterVal = 0.00;

        const pos = this.robot.group.position;

        // Water checks
        for (const water of this.sim.waterObjects) {
            const d = Math.sqrt(Math.pow(pos.x - water.x, 2) + Math.pow(pos.z - water.z, 2));
            if (d < water.radius && pos.y < 0.6) {
                // Robot is inside water zone and close to floor
                waterVal = water.depth;
                humidityVal = 88.0; // Humid wet atmosphere
            }
        }

        // Gas zones raise temp slightly due to mine stuff
        for (const zone of this.sim.gasZones) {
            const d = Math.sqrt(Math.pow(pos.x - zone.x, 2) + Math.pow(pos.z - zone.z, 2));
            if (d < zone.radius) {
                tempVal += 5.5 * (1.0 - d / zone.radius);
            }
        }

        // Worker emits body heat slightly
        if (this.sim.workerObject) {
            const workerPos = new THREE.Vector3();
            this.sim.workerObject.getWorldPosition(workerPos);
            const d = pos.distanceTo(workerPos);
            if (d < 3.0) {
                tempVal += 1.2 * (1.0 - d / 3.0); // local heat
            }
        }

        // Base noise
        tempVal += (Math.random() - 0.5) * 0.2;
        humidityVal += (Math.random() - 0.5) * 0.5;

        this.data.temp = parseFloat(tempVal.toFixed(1));
        this.data.humidity = parseFloat(Math.max(0, Math.min(100, humidityVal)).toFixed(1));
        this.data.waterLevel = parseFloat(waterVal.toFixed(2));
    }

    simulateLidarScanner() {
        if (this.sim.collidableObjects.length === 0) return;

        const pos = this.robot.group.position.clone();
        pos.y += 0.05; // LiDAR height offset from floor
        
        const sensorRange = this.sim.config.sensorRange;

        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            
            // Raycast vector relative to robot yaw
            const rayDir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).applyQuaternion(this.robot.group.quaternion);
            
            this.raycaster.set(pos, rayDir);
            const intersections = this.raycaster.intersectObjects(this.sim.collidableObjects, true);

            if (intersections.length > 0) {
                const dist = intersections[0].distance;
                this.data.lidarDistances[i] = parseFloat(Math.min(dist, sensorRange).toFixed(2));
            } else {
                this.data.lidarDistances[i] = sensorRange;
            }
        }

        // Draw laser lines in 3D
        this.robot.updateLidarRays(this.data.lidarDistances);
    }

    simulateWorkerCameraDetection() {
        if (!this.sim.workerObject) {
            this.data.workerDetected = false;
            return;
        }

        // Get relative vector to worker
        const robotPos = this.robot.group.position;
        const workerPos = new THREE.Vector3();
        this.sim.workerObject.getWorldPosition(workerPos);

        const d = robotPos.distanceTo(workerPos);
        
        // Check distance limit for optical visibility
        const visualLimit = 7.0; 
        if (d > visualLimit) {
            this.data.workerDetected = false;
            return;
        }

        // Camera FOV angle check:
        // Angle between robot forward vector (-Z) and worker vector
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.robot.group.quaternion).normalize();
        const toWorker = workerPos.clone().sub(robotPos).normalize();
        const dot = forward.dot(toWorker);
        const angle = Math.acos(dot); // radians

        const fovLimit = (55 * Math.PI) / 180; // +/- 55 degrees FOV

        if (angle < fovLimit) {
            // Worker is in front of the camera, check line of sight (no walls between)
            this.raycaster.set(robotPos, toWorker);
            const intersections = this.raycaster.intersectObjects([...this.sim.collidableObjects, this.sim.workerObject], true);
            
            if (intersections.length > 0 && intersections[0].object.name !== 'trapped_worker' && !intersections[0].object.parent?.name?.includes('worker') && !intersections[0].object.parent?.parent?.name?.includes('worker')) {
                // Ray hit a wall first
                this.data.workerDetected = false;
                return;
            }

            // Object successfully seen
            this.data.workerDetected = true;
            this.data.workerDistance = parseFloat(d.toFixed(2));
            
            // Set direction text
            const rightVector = new THREE.Vector3(1, 0, 0).applyQuaternion(this.robot.group.quaternion).normalize();
            const angleRight = rightVector.dot(toWorker);
            
            if (angleRight > 0.3) {
                this.data.workerDirection = 'RIGHT';
            } else if (angleRight < -0.3) {
                this.data.workerDirection = 'LEFT';
            } else {
                this.data.workerDirection = 'CENTER';
            }

            // Confidence maps to distance (closer = higher conf)
            const conf = 0.98 - (d / visualLimit) * 0.35;
            this.data.workerConfidence = parseFloat((conf * 100).toFixed(0));
            this.data.workerThermalHotspot = true; // human heat source
        } else {
            this.data.workerDetected = false;
        }
    }

    renderFrontCameraView() {
        if (!this.sim.robotFrontCamera) return;

        // Position camera exactly at the robot camera bracket height
        this.sim.robotFrontCamera.position.copy(this.robot.group.position);
        this.sim.robotFrontCamera.position.y += 0.08; // offset elevation
        this.sim.robotFrontCamera.rotation.copy(this.robot.group.rotation);
        
        // Tilt camera slightly downwards
        this.sim.robotFrontCamera.rotation.x -= 0.12; 

        if (this.cameraMode === 'RGB') {
            // Standard render pass
            this.sim.cameraRenderer.render(this.sim.scene, this.sim.robotFrontCamera);
        } 
        else if (this.cameraMode === 'THERMAL') {
            // Custom Thermal pass using a material override mapping
            const originalMaterials = new Map();
            
            this.sim.scene.traverse((child) => {
                if (child.isMesh) {
                    originalMaterials.set(child, child.material);
                    
                    // Replace materials based on components
                    const name = child.name || '';
                    const parentName = child.parent?.name || '';
                    const grandparentName = child.parent?.parent?.name || '';

                    if (name === 'trapped_worker' || parentName === 'trapped_worker' || grandparentName === 'trapped_worker') {
                        // Body heat signature (glowing red-yellow hotspots)
                        if (name.includes('head') || name.includes('Helmet')) {
                            child.material = this.thermalMats.hotspot;
                        } else {
                            child.material = this.thermalMats.warm;
                        }
                    } 
                    else if (name.includes('wall') || name.includes('coal') || name.includes('column')) {
                        // Cold rock walls (dark indigo)
                        child.material = this.thermalMats.coldWall;
                    } 
                    else if (name.includes('boulder') || name.includes('rock') || name.includes('stone') || child.material?.name === 'rock') {
                        child.material = this.thermalMats.coldIron;
                    }
                    else if (child.geometry?.type === 'PlaneGeometry' && child.material.transparent) {
                        // Water (cold blue)
                        child.material = this.thermalMats.coldWater;
                    }
                    else {
                        // General mechanical structures / chassis
                        child.material = this.thermalMats.coldIron;
                    }
                }
            });

            // Perform camera render
            this.sim.cameraRenderer.render(this.sim.scene, this.sim.robotFrontCamera);

            // Restore original materials immediately
            this.sim.scene.traverse((child) => {
                if (child.isMesh && originalMaterials.has(child)) {
                    child.material = originalMaterials.get(child);
                }
            });
        }
    }

    setCameraMode(mode) {
        if (mode === 'RGB' || mode === 'THERMAL') {
            this.cameraMode = mode;
        }
    }
}
