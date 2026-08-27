// MineRescue Sim - Kinematic Physics & Collision Engine

import { ROBOT_MODES } from './config.js';

export class PhysicsEngine {
    constructor(robot, simEngine) {
        this.robot = robot;
        this.sim = simEngine;
        
        // Kinematic states
        this.velocity = new THREE.Vector3();
        this.yawVelocity = 0.0;
        this.speed = 0.0; // scalar forward speed
        
        // Battery status
        this.battery = 100.0; // percent (0-100)
        
        // Input state
        this.inputs = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            up: false,     // Drone altitude
            down: false    // Drone altitude
        };

        // Obstacle auto-stop flag
        this.autoStopTriggered = false;
        
        // Raycaster for tunnel/obstacle collisions
        this.raycaster = new THREE.Raycaster();
    }

    setInputs(inputs) {
        this.inputs = { ...this.inputs, ...inputs };
    }

    stopAllMovement() {
        this.inputs = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            up: false,
            down: false
        };
        this.speed = 0;
        this.yawVelocity = 0;
        this.velocity.set(0, 0, 0);
    }

    update(delta) {
        if (delta <= 0) return;

        // 1. Drain battery
        this.updateBattery(delta);

        // If battery dead, force descending (drone crash) or stop (rover)
        const hasBattery = this.battery > 0;
        
        // 2. Compute Target Speeds based on current mode and inputs
        let targetSpeed = 0.0;
        let targetYawSpeed = 0.0;
        let targetVerticalSpeed = 0.0;

        if (hasBattery && !this.autoStopTriggered) {
            const config = this.sim.config;
            if (this.robot.mode === ROBOT_MODES.DRONE) {
                // Drone movement speed limit
                const maxSpd = config.maxFlightSpeed;
                if (this.inputs.forward) targetSpeed = maxSpd * 0.5; // fly forward
                if (this.inputs.backward) targetSpeed = -maxSpd * 0.3; // fly backward
                
                if (this.inputs.left) targetYawSpeed = 1.8;  // rad/s turn
                if (this.inputs.right) targetYawSpeed = -1.8;
                
                if (this.inputs.up) targetVerticalSpeed = 2.0;    // m/s climb
                if (this.inputs.down) targetVerticalSpeed = -2.0;  // m/s descend
            } 
            else if (this.robot.mode === ROBOT_MODES.ROVER) {
                // Rover movement speed limit
                const maxSpd = config.maxRoverSpeed;
                if (this.inputs.forward) targetSpeed = maxSpd * 0.6;
                if (this.inputs.backward) targetSpeed = -maxSpd * 0.4;
                
                if (this.inputs.left) targetYawSpeed = 1.2;
                if (this.inputs.right) targetYawSpeed = -1.2;
            }
        } else if (!hasBattery && this.robot.mode === ROBOT_MODES.DRONE && this.robot.group.position.y > 0.4) {
            // Drone crash descent on battery drainage
            targetVerticalSpeed = -4.0; 
            targetSpeed = 0.0;
            targetYawSpeed = 0.0;
        }

        // Apply simple inertia (lerp)
        this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 8 * delta);
        this.yawVelocity = THREE.MathUtils.lerp(this.yawVelocity, targetYawSpeed, 8 * delta);
        
        // Update yaw rotation
        this.robot.group.rotation.y += this.yawVelocity * delta;

        // Forward vector in world space
        const forwardDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(this.robot.group.quaternion);
        
        // Translation vector
        const translation = forwardDirection.clone().multiplyScalar(this.speed * delta);
        
        // Vertical translation (Altitude)
        let newY = this.robot.group.position.y;
        if (this.robot.mode === ROBOT_MODES.DRONE) {
            newY += targetVerticalSpeed * delta;
            // Floor and ceiling constraints (inside tunnels)
            const minHeight = 0.4; // height of landing pad / floor
            const maxHeight = 3.6; // height of tunnel roof
            if (newY < minHeight) {
                newY = minHeight;
            } else if (newY > maxHeight) {
                newY = maxHeight;
            }
        } else if (this.robot.mode === ROBOT_MODES.ROVER) {
            // Rover is locked to the floor
            newY = 0.4; 
        } else {
            // During transitions
            if (this.robot.mode === ROBOT_MODES.TRANSFORMING_TO_ROVER) {
                // Land the robot slowly if transforming
                newY = THREE.MathUtils.lerp(newY, 0.4, 5 * delta);
            }
        }
        
        // 3. Collision Checks & Move
        const nextPosition = this.robot.group.position.clone().add(translation);
        nextPosition.y = newY;
        
        const collisionDetected = this.checkCollisions(nextPosition, translation);
        
        if (!collisionDetected) {
            this.robot.group.position.copy(nextPosition);
        } else {
            // Stop forward speed on collision
            this.speed = 0.0;
        }

        // 4. Pitch & Roll tilting animations (Aesthetic)
        if (this.robot.chassis) {
            let targetPitch = 0.0;
            let targetRoll = 0.0;

            if (this.robot.mode === ROBOT_MODES.DRONE) {
                // Tilt forward on forward movement, backward on reverse
                targetPitch = (this.speed / this.sim.config.maxFlightSpeed) * 0.3;
                // Tilt side to side when turning
                targetRoll = -this.yawVelocity * 0.08;
            }

            this.robot.chassis.rotation.x = THREE.MathUtils.lerp(this.robot.chassis.rotation.x, targetPitch, 5 * delta);
            this.robot.chassis.rotation.z = THREE.MathUtils.lerp(this.robot.chassis.rotation.z, targetRoll, 5 * delta);
        }

        // Update internal robot animations
        this.robot.update(delta, this.speed);
    }

    checkCollisions(pos, dir) {
        // Cast rays in direction of movement to check for wall / rock collision
        if (this.sim.collidableObjects.length === 0) return false;

        // Use a sphere check or raycasts in 4 directions around chassis perimeter
        const wingspan = this.sim.config.wingspan;
        const radius = wingspan / 2 + 0.15; // collision cylinder
        const checkDirections = [
            new THREE.Vector3(0, 0, -1), // Front
            new THREE.Vector3(0, 0, 1),  // Back
            new THREE.Vector3(-1, 0, 0), // Left
            new THREE.Vector3(1, 0, 0)   // Right
        ];

        for (const rayDir of checkDirections) {
            // Orient ray relative to robot orientation
            const worldDir = rayDir.clone().applyQuaternion(this.robot.group.quaternion);
            
            // Set ray origin at robot height
            const origin = pos.clone();
            origin.y = pos.y + 0.05; // look slightly above ground
            
            this.raycaster.set(origin, worldDir);
            const intersections = this.raycaster.intersectObjects(this.sim.collidableObjects, true);

            if (intersections.length > 0) {
                const dist = intersections[0].distance;
                if (dist < radius) {
                    return true; // Collision!
                }
            }
        }

        // Check if out of tunnel boundaries (prevent clipping out of bounds completely)
        // Ensure robot coordinates are within the grid
        const tileSize = 4.0;
        const halfSize = (12 * tileSize) / 2;
        if (Math.abs(pos.x) > halfSize || Math.abs(pos.z) > halfSize) {
            return true;
        }

        return false;
    }

    updateBattery(delta) {
        const config = this.sim.config;
        let burnRate = config.batteryBurnRateIdle;

        if (this.robot.mode === ROBOT_MODES.DRONE) {
            if (this.inputs.forward || this.inputs.backward || this.inputs.up) {
                burnRate = config.batteryBurnRateDrone;
            } else {
                burnRate = config.batteryBurnRateIdle * 2.0; // hovering
            }
        } 
        else if (this.robot.mode === ROBOT_MODES.ROVER) {
            if (this.inputs.forward || this.inputs.backward || this.inputs.left || this.inputs.right) {
                burnRate = config.batteryBurnRateRover;
            }
        } 
        else if (this.robot.mode === ROBOT_MODES.TRANSFORMING_TO_ROVER || this.robot.mode === ROBOT_MODES.TRANSFORMING_TO_DRONE) {
            burnRate = config.batteryBurnRateRover * 2; // high power transition
        }

        this.battery = Math.max(0, this.battery - burnRate * delta);
    }

    reset() {
        this.battery = 100.0;
        this.autoStopTriggered = false;
        this.stopAllMovement();
        this.robot.group.position.set(0, 0.4, 20); // Reset to base station
        this.robot.group.rotation.set(0, 0, 0);
        this.robot.mode = ROBOT_MODES.DRONE;
        this.robot.animateTransformation(0.0);
    }
}
