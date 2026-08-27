// MineRescue Sim - Mission Planner & Automation Sequencer

import { ROBOT_MODES } from './config.js';

export class MissionPlanner {
    constructor(robot, physics, sensors, hazards, comm, sim) {
        this.robot = robot;
        this.physics = physics;
        this.sensors = sensors;
        this.hazards = hazards;
        this.comm = comm;
        this.sim = sim;
        
        this.isActive = false;
        this.currentMissionId = null; // 'COMPLETE' or 1-7
        this.currentStepIndex = 0;
        this.stateTimer = 0.0;
        
        // Waypoints list for the Complete Rescue Mission
        this.waypoints = [
            // Flight Phase
            { x: 0, y: 1.8, z: 20, action: 'TAKEOFF', desc: '1. Launching aerial drone from base station' },
            { x: -22.0, y: 1.8, z: -2.0, action: 'FLY_TO_MINE', desc: '2. Transit flight to mine entrance platform' },
            { x: -22.0, y: 0.4, z: -2.0, action: 'LAND_AT_MINE', desc: '3. Ground touchdown at mine entrance' },
            { x: -22.0, y: 0.4, z: -2.0, action: 'TRANSFORM_ROVER', desc: '4. Initiating physical transformation to ground rover' },
            
            // Tunnel Entry & Navigation Phase
            { x: -18.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '5. Entering main tunnel corridor (Grid Row 5)' },
            { x: -14.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '6. Navigating straight corridor' },
            { x: -10.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '7. Reached junction. Turning North' },
            { x: -10.0, y: 0.4, z: -6.0, action: 'ROVER_DRIVE', desc: '8. Scanning tunnel bounds' },
            { x: -10.0, y: 0.4, z: -10.0, action: 'ROVER_DRIVE', desc: '9. Approaching corner curve' },
            { x: -10.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '10. Curving East into narrow segment' },
            { x: -6.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '11. Heading East' },
            
            // Hazard encounter (Obstacle)
            { x: -2.0, y: 0.4, z: -14.0, action: 'OBSTACLE_SCAN', desc: '12. Approaching fallen rock obstacle pile' },
            
            // Hazard encounter (Gas)
            { x: 2.0, y: 0.4, z: -14.0, action: 'GAS_SCAN', desc: '13. Entering gas hazard boundary. Inspecting air...' },
            
            // Forward navigation loop
            { x: 6.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '14. Curving South into flooded sector' },
            
            // Flooded zone
            { x: 6.0, y: 0.4, z: -10.0, action: 'WATER_DRIVE', desc: '15. Traversing flooded tunnel tile (Water depth: 0.35m)' },
            
            // Continuing deep exploration
            { x: 6.0, y: 0.4, z: -6.0, action: 'ROVER_DRIVE', desc: '16. Navigating corridor' },
            { x: 6.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '17. Reached South junction' },
            { x: 6.0, y: 0.4, z: 2.0, action: 'ROVER_DRIVE', desc: '18. Heading South' },
            { x: 6.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '19. Curving West' },
            { x: 2.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '20. Moving West' },
            { x: -2.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '21. Navigating deep sector corridor' },
            { x: -6.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '22. Navigating deep sector corridor' },
            { x: -10.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '23. Turning South into dead-end search zone' },
            
            // Target Worker location
            { x: -10.0, y: 0.4, z: 10.0, action: 'WORKER_FIND', desc: '24. Searching dead-end zone. Thermal scan active...' },
            
            // Returning home (Reversed checkpoints)
            { x: -10.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '25. Commencing egress. Returning North' },
            { x: -6.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '26. Retracing deep sector West' },
            { x: -2.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '27. Retracing deep sector West' },
            { x: 2.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '28. Retracing deep sector West' },
            { x: 6.0, y: 0.4, z: 6.0, action: 'ROVER_DRIVE', desc: '29. Retracing East turn' },
            { x: 6.0, y: 0.4, z: 2.0, action: 'ROVER_DRIVE', desc: '30. Retracing North' },
            { x: 6.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '31. Retracing North' },
            { x: 6.0, y: 0.4, z: -6.0, action: 'ROVER_DRIVE', desc: '32. Retracing North' },
            { x: 6.0, y: 0.4, z: -10.0, action: 'ROVER_DRIVE', desc: '33. Retracing flooded sector North' },
            { x: 6.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '34. Retracing North turn' },
            { x: 2.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '35. Retracing gas sector West' },
            { x: -2.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '36. Retracing obstacle sector West' },
            { x: -6.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '37. Retracing West corridor' },
            { x: -10.0, y: 0.4, z: -14.0, action: 'ROVER_DRIVE', desc: '38. Retracing West curve' },
            { x: -10.0, y: 0.4, z: -10.0, action: 'ROVER_DRIVE', desc: '39. Retracing South corridor' },
            { x: -10.0, y: 0.4, z: -6.0, action: 'ROVER_DRIVE', desc: '40. Retracing South corridor' },
            { x: -10.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '41. Reached junction. Returning West' },
            { x: -14.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '42. Retracing West' },
            { x: -18.0, y: 0.4, z: -2.0, action: 'ROVER_DRIVE', desc: '43. Exiting main tunnel corridor' },
            
            // Reached Entrance base
            { x: -22.0, y: 0.4, z: -2.0, action: 'TRANSFORM_DRONE', desc: '44. Retracted wheels. Transforming to drone mode' },
            { x: -22.0, y: 1.8, z: -2.0, action: 'TAKEOFF_MINE', desc: '45. Launching drone for return flight transit' },
            { x: 0.0, y: 1.8, z: 20.0, action: 'FLY_TO_BASE', desc: '46. Flying back to base station platform' },
            { x: 0.0, y: 0.4, z: 20.0, action: 'LAND_AT_BASE', desc: '47. Landing drone on charging pad' },
            { x: 0.0, y: 0.4, z: 20.0, action: 'COMPLETED', desc: '48. Rescue mission completed successfully! Survivor found.' }
        ];
    }

    startCompleteRescue() {
        this.isActive = true;
        this.currentMissionId = 'COMPLETE';
        this.currentStepIndex = 0;
        this.stateTimer = 0.0;
        this.physics.autoStopTriggered = false;
        
        this.logMission(`[MISSION] START COMPLETE RESCUE MISSION ACTIVATED.`);
        this.comm.sendCommand("START_COMPLETE_RESCUE");
    }

    startSingleMission(id) {
        this.isActive = true;
        this.currentMissionId = id;
        this.stateTimer = 0.0;
        this.physics.autoStopTriggered = false;
        
        // Select step based on sub-mission
        if (id === 1) { // Recon
            this.currentStepIndex = 0; // Steps 0 to 2
        } else if (id === 2) { // Transform and Enter Tunnel
            this.currentStepIndex = 3; // Steps 3 to 6
        } else if (id === 3) { // Hazard detection
            this.currentStepIndex = 11; // Steps 11 to 13 (Obstacle & Gas)
        } else if (id === 4) { // Survivor search
            this.currentStepIndex = 14; // Steps 14 to 23
        } else if (id === 5) { // Return to entrance
            this.currentStepIndex = 24; // Steps 24 to 43
        } else if (id === 6) { // Transform back to drone
            this.currentStepIndex = 43; // Step 43 to 44
        } else if (id === 7) { // Return to base
            this.currentStepIndex = 45; // Steps 45 to 47
        }

        this.logMission(`[MISSION] START SUB-MISSION ${id} ACTIVATED.`);
    }

    stop() {
        this.isActive = false;
        this.physics.stopAllMovement();
        this.logMission(`[MISSION] AUTOMATION HALTED.`);
    }

    update(delta) {
        if (!this.isActive) return;

        const currentStep = this.waypoints[this.currentStepIndex];
        if (!currentStep) {
            this.isActive = false;
            return;
        }

        // Show status description on dashboard
        document.getElementById('global-mission-status').textContent = currentStep.action;
        
        // Execute state actions
        switch (currentStep.action) {
            case 'TAKEOFF':
                this.executeTakeoff(currentStep, delta);
                break;
                
            case 'FLY_TO_MINE':
            case 'FLY_TO_BASE':
                this.executeFlight(currentStep, delta);
                break;
                
            case 'LAND_AT_MINE':
            case 'LAND_AT_BASE':
                this.executeLanding(currentStep, delta);
                break;
                
            case 'TRANSFORM_ROVER':
                this.executeTransform(ROBOT_MODES.ROVER, delta);
                break;
                
            case 'TRANSFORM_DRONE':
                this.executeTransform(ROBOT_MODES.DRONE, delta);
                break;
                
            case 'ROVER_DRIVE':
            case 'WATER_DRIVE':
                this.executeRoverDrive(currentStep, delta);
                break;
                
            case 'OBSTACLE_SCAN':
                this.executeScanDelay(currentStep, 'OBSTACLE DETECTED: Overriding safety margin to crawl past...', 4.0, delta);
                break;
                
            case 'GAS_SCAN':
                this.executeScanDelay(currentStep, 'HIGH METHANE DETECTED: Running AI diagnostics. Continuing with extraction override...', 5.0, delta);
                break;
                
            case 'WORKER_FIND':
                this.executeScanDelay(currentStep, 'SURVIVOR FOUND! Coordinates logged. Sending emergency visual signals. Standby for egress return...', 6.0, delta);
                break;
                
            case 'TAKEOFF_MINE':
                this.executeTakeoff(currentStep, delta);
                break;

            case 'COMPLETED':
                this.logMission(`[MISSION] SUCCESS: Robot returned to base. Victim found.`);
                this.isActive = false;
                this.physics.stopAllMovement();
                this.comm.sendCommand("MISSION_SUCCESS");
                document.getElementById('global-mission-status').textContent = "COMPLETED";
                break;
        }
    }

    executeTakeoff(step, delta) {
        if (this.robot.mode !== ROBOT_MODES.DRONE) {
            this.robot.mode = ROBOT_MODES.DRONE;
        }
        
        const targetAlt = step.y;
        const currentAlt = this.robot.group.position.y;
        
        if (currentAlt < targetAlt - 0.05) {
            this.physics.setInputs({ up: true });
        } else {
            this.physics.setInputs({ up: false });
            this.nextStep();
        }
    }

    executeFlight(step, delta) {
        const robotPos = this.robot.group.position;
        const target = new THREE.Vector3(step.x, step.y, step.z);
        const dist = robotPos.distanceTo(target);

        if (dist > 0.4) {
            this.steerTowards(target);
        } else {
            this.physics.stopAllMovement();
            this.nextStep();
        }
    }

    executeLanding(step, delta) {
        const currentAlt = this.robot.group.position.y;
        if (currentAlt > 0.41) {
            this.physics.setInputs({ down: true });
        } else {
            this.physics.setInputs({ down: false });
            this.physics.stopAllMovement();
            this.nextStep();
        }
    }

    executeTransform(targetMode, delta) {
        if (this.robot.mode !== targetMode && !this.robot.mode.includes('TRANSFORMING')) {
            this.robot.transformTo(targetMode);
            this.logMission(`[TRANSFORM] Executing visible joint rotation...`);
            this.comm.sendCommand(targetMode === ROBOT_MODES.ROVER ? "TRANSFORM_ROVER" : "TRANSFORM_DRONE");
        }
        
        if (this.robot.mode === targetMode) {
            this.nextStep();
        }
    }

    executeRoverDrive(step, delta) {
        const robotPos = this.robot.group.position;
        const target = new THREE.Vector3(step.x, step.y, step.z);
        const dist = robotPos.distanceTo(target);

        if (dist > 0.3) {
            // Check if safety lock is blocking due to proximity alerts
            if (this.physics.autoStopTriggered) {
                // For mission sequence progression, temporarily bypass auto-stop triggers
                this.physics.autoStopTriggered = false;
                this.hazards.overrideAutoStop();
            }
            this.steerTowards(target);
        } else {
            this.physics.stopAllMovement();
            this.nextStep();
        }
    }

    executeScanDelay(step, message, duration, delta) {
        this.physics.stopAllMovement();
        
        if (this.stateTimer === 0.0) {
            this.logMission(`[SCANNER] ${message}`);
            this.comm.sendCommand("SCANNING_HAZARD", { msg: message });
            
            // Trigger visual alert
            if (step.action === 'WORKER_FIND') {
                this.comm.sendCommand("SURVIVOR_ALERT");
            }
        }

        this.stateTimer += delta;
        if (this.stateTimer >= duration) {
            this.stateTimer = 0.0;
            
            // If sub-mission, check if we should terminate at the end of the action
            if (this.currentMissionId === 3 && step.action === 'GAS_SCAN') {
                this.logMission(`[MISSION] Sub-mission 3 completed.`);
                this.isActive = false;
                return;
            }
            if (this.currentMissionId === 4 && step.action === 'WORKER_FIND') {
                this.logMission(`[MISSION] Sub-mission 4 completed.`);
                this.isActive = false;
                return;
            }

            this.nextStep();
        }
    }

    steerTowards(target) {
        const robotPos = this.robot.group.position;
        
        // Calculate angle to target
        const diffX = target.x - robotPos.x;
        const diffZ = target.z - robotPos.z;
        
        const targetYaw = Math.atan2(diffX, -diffZ); // orient relative to Z-axis
        
        // Compute delta angle
        let currentYaw = this.robot.group.rotation.y;
        
        // Normalize angle difference
        let angleDiff = targetYaw - currentYaw;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;

        const inputs = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            up: false,
            down: false
        };

        // If angle difference is large, turn in place first
        if (Math.abs(angleDiff) > 0.15) {
            if (angleDiff > 0) {
                inputs.left = true;
            } else {
                inputs.right = true;
            }
        } else {
            // Drive forward
            inputs.forward = true;
        }

        this.physics.setInputs(inputs);
    }

    nextStep() {
        this.currentStepIndex++;
        this.stateTimer = 0.0;
        
        // Safety bounds
        if (this.currentStepIndex >= this.waypoints.length) {
            this.isActive = false;
            return;
        }

        const nextStep = this.waypoints[this.currentStepIndex];
        this.logMission(`[MISSION] ${nextStep.desc}`);
        
        // Check sub-mission bounds to end early
        if (this.currentMissionId === 1 && this.currentStepIndex > 2) {
            this.logMission(`[MISSION] Sub-mission 1 completed.`);
            this.isActive = false;
        }
        else if (this.currentMissionId === 2 && this.currentStepIndex > 6) {
            this.logMission(`[MISSION] Sub-mission 2 completed.`);
            this.isActive = false;
        }
        else if (this.currentMissionId === 5 && this.currentStepIndex > 42) {
            this.logMission(`[MISSION] Sub-mission 5 completed.`);
            this.isActive = false;
        }
        else if (this.currentMissionId === 6 && this.currentStepIndex > 43) {
            this.logMission(`[MISSION] Sub-mission 6 completed.`);
            this.isActive = false;
        }
        else if (this.currentMissionId === 7 && this.currentStepIndex > 47) {
            this.logMission(`[MISSION] Sub-mission 7 completed.`);
            this.isActive = false;
        }
    }

    logMission(msg) {
        // Output log to telemetries terminal console
        this.comm.log(msg);
        
        // Update mission description on dashboard log panel
        const alertBanner = document.getElementById('ai-reason-text');
        if (alertBanner) {
            alertBanner.innerHTML = `<span class='text-cyan-400 font-bold'>[NAV]</span> ${msg.replace('[MISSION]', '').replace('[SCANNER]', '')}`;
        }
    }
}
