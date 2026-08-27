// MineRescue Sim - Application Entry Point (Module Orchestration)

import { SimulationEngine } from './simulation.js';
import { Robot } from './robot.js';
import { PhysicsEngine } from './physics.js';
import { MineManager } from './mine.js';
import { SensorManager } from './sensors.js';
import { HazardEngine } from './hazards.js';
import { AIEngine } from './ai.js';
import { CommunicationLayer } from './comm.js';
import { MissionPlanner } from './missions.js';
import { DashboardUI } from './ui.js';
import { ROBOT_MODES } from './config.js';

document.addEventListener('DOMContentLoaded', () => {
    // 1. Instantiate Core Engine
    const simEngine = new SimulationEngine('canvas-container', 'camera-viewport-canvas');
    
    // Save configuration backup for resets
    simEngine.defaultConfig = JSON.parse(JSON.stringify(simEngine.config));

    // 2. Instantiate Robot Model
    const robot = new Robot(simEngine.scene, simEngine.config);

    // 3. Instantiate Physics
    const physicsEngine = new PhysicsEngine(robot, simEngine);
    simEngine.physics = physicsEngine; // register cross-ref

    // 4. Instantiate Mine Environment
    const mineManager = new MineManager(simEngine);
    simEngine.mineManager = mineManager; // register cross-ref

    // 5. Instantiate Sensors & Cameras
    const sensorManager = new SensorManager(robot, simEngine);

    // 6. Instantiate Safety Engine
    const hazardEngine = new HazardEngine(sensorManager, physicsEngine, simEngine);

    // 7. Instantiate AI Diagnostics
    const aiEngine = new AIEngine();

    // 8. Instantiate Comms Abstraction Layer
    const commLayer = new CommunicationLayer('comm-console-log');

    // 9. Instantiate Autonomous Missions
    const missionPlanner = new MissionPlanner(robot, physicsEngine, sensorManager, hazardEngine, commLayer, simEngine);

    // 10. Instantiate Dashboard Telemetry
    const dashboardUI = new DashboardUI(robot, physicsEngine, sensorManager, hazardEngine, aiEngine, commLayer, missionPlanner, simEngine);

    // Wire up inbound hardware socket commands to drive simulator
    commLayer.registerCommandHandler((cmd, data) => {
        switch (cmd) {
            case 'MODE_ROVER':
                if (robot.mode === ROBOT_MODES.DRONE) robot.transformTo(ROBOT_MODES.ROVER);
                break;
            case 'MODE_DRONE':
                if (robot.mode === ROBOT_MODES.ROVER) robot.transformTo(ROBOT_MODES.DRONE);
                break;
            case 'MOVE_FORWARD':
                physicsEngine.setInputs({ forward: true });
                setTimeout(() => physicsEngine.setInputs({ forward: false }), 800);
                break;
            case 'MOVE_BACKWARD':
                physicsEngine.setInputs({ backward: true });
                setTimeout(() => physicsEngine.setInputs({ backward: false }), 800);
                break;
            case 'TURN_LEFT':
                physicsEngine.setInputs({ left: true });
                setTimeout(() => physicsEngine.setInputs({ left: false }), 400);
                break;
            case 'TURN_RIGHT':
                physicsEngine.setInputs({ right: true });
                setTimeout(() => physicsEngine.setInputs({ right: false }), 400);
                break;
            case 'STOP':
                physicsEngine.stopAllMovement();
                missionPlanner.stop();
                break;
            case 'TRANSFORM_ROVER':
                robot.transformTo(ROBOT_MODES.ROVER);
                break;
            case 'TRANSFORM_DRONE':
                robot.transformTo(ROBOT_MODES.DRONE);
                break;
            case 'TAKEOFF':
                if (robot.mode === ROBOT_MODES.DRONE) {
                    physicsEngine.setInputs({ up: true });
                    setTimeout(() => physicsEngine.setInputs({ up: false }), 1000);
                }
                break;
            case 'LAND':
                if (robot.mode === ROBOT_MODES.DRONE) {
                    physicsEngine.setInputs({ down: true });
                    setTimeout(() => physicsEngine.setInputs({ down: false }), 1200);
                }
                break;
            case 'EMERGENCY_STOP':
                physicsEngine.stopAllMovement();
                missionPlanner.stop();
                physicsEngine.autoStopTriggered = true;
                break;
        }
    });

    // 11. Wire Frame-by-Frame Update Callback
    simEngine.registerUpdateCallback(async (delta) => {
        // Run Kinematics and speed integrations
        physicsEngine.update(delta);

        // Run rangefinders & calculate gas proximities
        sensorManager.update(delta);

        // Run thresholds alarms Checks
        hazardEngine.update();

        // Run AI telemetry diagnostics
        const aiResult = await aiEngine.analyzeTelemetry(sensorManager.data, simEngine.config);

        // Send telemetry payload to outgoing socket streams
        commLayer.sendTelemetry(sensorManager.data);

        // Run automation mission steps
        missionPlanner.update(delta);

        // Update DOM dashboard values, minimap canvas and AI panel
        dashboardUI.updateTelemetryPanels();
        dashboardUI.updateAIEngineDisplay(aiResult);
        dashboardUI.drawMinimap();
    });

    // 12. Run the simulation
    simEngine.start();
});
