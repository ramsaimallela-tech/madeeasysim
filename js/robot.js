// MineRescue Sim - 3D Robot Model & Transformation Controller

import { ROBOT_MODES } from './config.js';

export class Robot {
    constructor(scene, config) {
        this.scene = scene;
        this.config = config;
        
        // State
        this.mode = ROBOT_MODES.DRONE;
        this.transformProgress = 1.0; // 0.0 to 1.0
        this.propellerSpeed = 20.0;    // current rad/s of blades
        this.wheelSpinAngle = 0.0;
        
        // Group containing the entire robot
        this.group = new THREE.Group();
        this.group.position.set(0, 0.5, 20); // Start outside the mine entrance
        this.scene.add(this.group);
        
        // Arrays for animatable components
        this.propellers = [];
        this.wheelArms = []; // joint arms that pivot
        this.wheels = [];
        this.laserLines = []; // visual LIDAR rays
        
        this.buildModel();
        this.setupFlashlight();
        this.setupLidarRays();
    }

    buildModel() {
        // Material definitions
        const metallicMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.8,
            roughness: 0.2,
            name: 'metallic'
        });
        const carbonFiberMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            metalness: 0.5,
            roughness: 0.5,
            name: 'carbon'
        });
        const glowingCyanMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
        const lensMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 }); // RGB camera blue
        const thermalLensMat = new THREE.MeshBasicMaterial({ color: 0xef4444 }); // Thermal red

        // 1. Central Electronics Body (Chassis)
        const bodyGeo = new THREE.BoxGeometry(0.5, 0.25, 0.6);
        this.chassis = new THREE.Mesh(bodyGeo, metallicMat);
        this.chassis.castShadow = true;
        this.chassis.receiveShadow = true;
        this.group.add(this.chassis);

        // Core status LED on chassis top
        const ledGeo = new THREE.SphereGeometry(0.04, 8, 8);
        this.statusLed = new THREE.Mesh(ledGeo, glowingCyanMat);
        this.statusLed.position.set(0, 0.13, -0.2);
        this.chassis.add(this.statusLed);

        // 2. Drone Arms (4 structural cylinders extending outwards)
        const armLength = 0.45;
        const armGeo = new THREE.CylinderGeometry(0.02, 0.02, armLength, 8);
        armGeo.rotateX(Math.PI / 2); // align cylinders

        const angles = [
            Math.PI / 4,      // Front Left
            -Math.PI / 4,     // Front Right
            (3 * Math.PI) / 4, // Back Left
            (-3 * Math.PI) / 4 // Back Right
        ];
        const armNames = ['LF', 'RF', 'LB', 'RB'];

        angles.forEach((angle, i) => {
            const arm = new THREE.Mesh(armGeo, carbonFiberMat);
            // Position arm radially
            const r = armLength / 2;
            arm.position.set(Math.sin(angle) * r, 0.05, Math.cos(angle) * r);
            arm.rotation.y = angle;
            arm.castShadow = true;
            this.chassis.add(arm);

            // Add motor pod at the tip of the arm
            const motorGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8);
            const motor = new THREE.Mesh(motorGeo, metallicMat);
            motor.position.set(0, 0, armLength / 2);
            motor.rotation.x = Math.PI / 2;
            arm.add(motor);

            // 3. Propeller Blade Group
            const bladeGroup = new THREE.Group();
            bladeGroup.position.set(0, 0.06, 0); // lift slightly above motor pod
            motor.add(bladeGroup);

            // Propeller visual blades
            const bladeGeo = new THREE.BoxGeometry(0.4, 0.01, 0.03);
            const blade = new THREE.Mesh(bladeGeo, carbonFiberMat);
            bladeGroup.add(blade);

            // Centering cap
            const capGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.03, 8);
            const cap = new THREE.Mesh(capGeo, glowingCyanMat);
            cap.position.y = 0.01;
            bladeGroup.add(cap);

            this.propellers.push(bladeGroup);

            // 4. Wheel Arm Deployments (Hinged Joint Mech)
            // The pivot is at the arm tip so it rotates down
            const wheelPivot = new THREE.Group();
            wheelPivot.position.set(0, -0.05, armLength / 2); // under motor pod
            // Orient pivot rotation axis
            wheelPivot.name = `wheelPivot_${armNames[i]}`;
            arm.add(wheelPivot);
            this.wheelArms.push(wheelPivot);

            // Visual shock/hinge arm
            const jointArmLength = 0.35;
            const jointArmGeo = new THREE.CylinderGeometry(0.018, 0.012, jointArmLength, 8);
            jointArmGeo.translate(0, -jointArmLength / 2, 0); // Offset origin to hinge pivot
            const jointArm = new THREE.Mesh(jointArmGeo, metallicMat);
            jointArm.castShadow = true;
            wheelPivot.add(jointArm);

            // Wheel hub assembly at the bottom of joint arm
            const hubGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8);
            hubGeo.rotateZ(Math.PI / 2);
            const hub = new THREE.Mesh(hubGeo, carbonFiberMat);
            hub.position.set(0, -jointArmLength, 0);
            jointArm.add(hub);

            // 5. Wheels
            const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.07, 16);
            wheelGeo.rotateZ(Math.PI / 2);
            const wheel = new THREE.Mesh(wheelGeo, carbonFiberMat);
            wheel.castShadow = true;
            wheel.name = `wheel_${armNames[i]}`;
            hub.add(wheel);
            this.wheels.push(wheel);

            // Add visual tread lines on wheel to show spinning
            const treadGeo = new THREE.BoxGeometry(0.02, 0.17, 0.08);
            const tread = new THREE.Mesh(treadGeo, metallicMat);
            wheel.add(tread);
        });

        // 6. Camera sensors (mounted to the front of chassis)
        // RGB Camera (front center-left)
        const camBoxGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
        const rgbCam = new THREE.Mesh(camBoxGeo, carbonFiberMat);
        rgbCam.position.set(-0.08, 0.05, -0.32);
        const rgbLens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), lensMat);
        rgbLens.rotation.x = Math.PI / 2;
        rgbLens.position.set(0, 0, -0.05);
        rgbCam.add(rgbLens);
        this.chassis.add(rgbCam);

        // Thermal Camera (front center-right)
        const thermalCam = new THREE.Mesh(camBoxGeo, carbonFiberMat);
        thermalCam.position.set(0.08, 0.05, -0.32);
        const thermalLens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), thermalLensMat);
        thermalLens.rotation.x = Math.PI / 2;
        thermalLens.position.set(0, 0, -0.05);
        thermalCam.add(thermalLens);
        this.chassis.add(thermalCam);

        // Gas Sensor Mesh (metallic top dome)
        const gasSensGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8);
        const gasSensor = new THREE.Mesh(gasSensGeo, metallicMat);
        gasSensor.position.set(0, 0.15, 0.1);
        
        const meshDome = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), carbonFiberMat);
        meshDome.position.y = 0.04;
        gasSensor.add(meshDome);
        this.chassis.add(gasSensor);
    }

    setupFlashlight() {
        // Spotlight acting as front payload flashlight (pointing forward, -Z)
        this.flashlight = new THREE.SpotLight(0xffffff, 4.0, 15, Math.PI / 4, 0.5, 1);
        this.flashlight.position.set(0, 0, -0.3);
        this.chassis.add(this.flashlight);

        // Create target mesh so spot light points forward relative to the robot
        this.flashlightTarget = new THREE.Object3D();
        this.flashlightTarget.position.set(0, 0, -5);
        this.chassis.add(this.flashlightTarget);
        this.flashlight.target = this.flashlightTarget;

        this.flashlight.castShadow = true;
        this.flashlight.shadow.mapSize.width = 512;
        this.flashlight.shadow.mapSize.height = 512;
    }

    setupLidarRays() {
        // LIDAR Ray visualization
        // 8 lines radiating horizontally from chassis center
        const rayMaterial = new THREE.LineBasicMaterial({
            color: 0x06b6d4,
            transparent: true,
            opacity: 0.15
        });

        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            const points = [];
            points.push(new THREE.Vector3(0, 0, 0));
            points.push(new THREE.Vector3(Math.sin(angle) * 3, 0, Math.cos(angle) * 3));
            
            const geo = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(geo, rayMaterial);
            line.position.y = -0.05; // horizontal scanner line
            this.chassis.add(line);
            this.laserLines.push(line);
        }
    }

    // Set LIDAR visualization ray lengths based on actual reading values
    updateLidarRays(distances) {
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            const len = Math.min(distances[i] || 3.0, 4.0); // caps laser length visually
            const positions = this.laserLines[i].geometry.attributes.position.array;
            
            positions[3] = Math.sin(angle) * len;
            positions[5] = Math.cos(angle) * len;
            
            this.laserLines[i].geometry.attributes.position.needsUpdate = true;
            
            // Adjust laser line color slightly based on alert closeness
            if (len < 1.0) {
                this.laserLines[i].material.color.setHex(0xef4444); // Red warning
                this.laserLines[i].material.opacity = 0.5;
            } else {
                this.laserLines[i].material.color.setHex(0x06b6d4); // Cyan normal
                this.laserLines[i].material.opacity = 0.15;
            }
        }
    }

    transformTo(targetMode) {
        if (targetMode === ROBOT_MODES.ROVER && this.mode === ROBOT_MODES.DRONE) {
            this.mode = ROBOT_MODES.TRANSFORMING_TO_ROVER;
            this.transformProgress = 0.0;
        } else if (targetMode === ROBOT_MODES.DRONE && this.mode === ROBOT_MODES.ROVER) {
            this.mode = ROBOT_MODES.TRANSFORMING_TO_DRONE;
            this.transformProgress = 0.0;
        }
    }

    update(delta, currentSpeed = 0) {
        const timeScale = delta / this.config.transformationTime;

        if (this.mode === ROBOT_MODES.TRANSFORMING_TO_ROVER) {
            this.transformProgress += timeScale;
            if (this.transformProgress >= 1.0) {
                this.transformProgress = 1.0;
                this.mode = ROBOT_MODES.ROVER;
            }
            this.animateTransformation(this.transformProgress);
        } 
        else if (this.mode === ROBOT_MODES.TRANSFORMING_TO_DRONE) {
            this.transformProgress += timeScale;
            if (this.transformProgress >= 1.0) {
                this.transformProgress = 1.0;
                this.mode = ROBOT_MODES.DRONE;
            }
            this.animateTransformation(1.0 - this.transformProgress);
        }

        // Normal spinning animations based on final modes
        if (this.mode === ROBOT_MODES.DRONE) {
            // Spin propellers at high speeds
            this.propellerSpeed = 25.0; 
            this.propellers.forEach(prop => {
                prop.rotation.y += this.propellerSpeed * delta;
            });
            // Keep wheel joints retracted upwards
            this.animateTransformation(0.0);
        } 
        else if (this.mode === ROBOT_MODES.ROVER) {
            // Stop propellers
            this.propellerSpeed = Math.max(0, this.propellerSpeed - 15 * delta);
            this.propellers.forEach(prop => {
                prop.rotation.y += this.propellerSpeed * delta;
            });

            // Spin wheels based on movement speed
            if (Math.abs(currentSpeed) > 0.01) {
                const spinDir = currentSpeed > 0 ? 1 : -1;
                this.wheelSpinAngle += spinDir * (currentSpeed / 0.16) * delta; // speed / radius
                this.wheels.forEach(wheel => {
                    wheel.rotation.x = this.wheelSpinAngle;
                });
            }

            // Keep wheel joints deployed downwards
            this.animateTransformation(1.0);
        }
        else if (this.mode === ROBOT_MODES.TRANSFORMING_TO_ROVER || this.mode === ROBOT_MODES.TRANSFORMING_TO_DRONE) {
            // Spin propellers intermediately during transformation states
            const activeSpeed = (1.0 - this.transformProgress) * 25.0;
            this.propellers.forEach(prop => {
                prop.rotation.y += activeSpeed * delta;
            });
        }
    }

    animateTransformation(progress) {
        // Interpolate wheel arm pivots:
        // In Drone mode (progress = 0): Arm is folded backwards/upwards along the arm line.
        // Pivot angle around pivot X/Z axis is set to tuck the wheels close.
        // Let's say:
        // droneAngle = -Math.PI / 2.3 (retracted upwards close to arms)
        // roverAngle = Math.PI / 6 (deployed downwards so wheels touch floor)
        
        const droneAngle = -1.25; 
        const roverAngle = 0.5; // radians
        
        const currentAngle = droneAngle + (roverAngle - droneAngle) * progress;

        this.wheelArms.forEach((pivot, i) => {
            // Rotate pivot around local x-axis to project downwards
            pivot.rotation.x = currentAngle;
        });

        // Update indicator LEDs based on state
        if (progress === 0.0) {
            this.statusLed.material.color.setHex(0x06b6d4); // Cyan (Drone Mode)
        } else if (progress === 1.0) {
            this.statusLed.material.color.setHex(0x10b981); // Green (Rover Mode)
        } else {
            // Blinking yellow LED during transition
            const pulse = Math.floor(Date.now() / 250) % 2 === 0;
            this.statusLed.material.color.setHex(pulse ? 0xeab308 : 0x78350f); // Pulsing Amber
        }
    }
}
