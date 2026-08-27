// MineRescue Sim - Hazard Assessment & Safety Engine

export class HazardEngine {
    constructor(sensorManager, physicsEngine, simEngine) {
        this.sensors = sensorManager;
        this.physics = physicsEngine;
        this.sim = simEngine;
        
        // Active alerts state
        this.activeAlerts = [];
        this.autoStopActive = false;
    }

    update() {
        const config = this.sim.config;
        const data = this.sensors.data;
        
        // Reset states
        this.activeAlerts = [];
        let shouldAutoStop = false;

        // 1. Methane Check
        if (data.methane > config.methaneThreshold) {
            this.activeAlerts.push({
                id: 'methane_alert',
                type: 'GAS_METHANE',
                message: 'CRITICAL GAS HAZARD: CH4 EXPLOSIVE ATMOSPHERE',
                severity: 'CRITICAL',
                val: `${data.methane}%`
            });
            shouldAutoStop = true; // explosive hazard
        }

        // 2. Carbon Monoxide Check
        if (data.co > config.coThreshold) {
            this.activeAlerts.push({
                id: 'co_alert',
                type: 'GAS_CO',
                message: 'TOXIC GAS HAZARD: HIGH CARBON MONOXIDE',
                severity: 'CRITICAL',
                val: `${data.co} ppm`
            });
            shouldAutoStop = true;
        }

        // 3. Flooding Check
        if (data.waterLevel > config.waterThreshold) {
            this.activeAlerts.push({
                id: 'water_alert',
                type: 'WATER',
                message: 'FLOODING HAZARD: GROUND WATER EXCEEDS DEPTH RATINGS',
                severity: 'WARNING',
                val: `${data.waterLevel}m`
            });
        }

        // 4. Obstacle Proximity Check
        // Index 0 in LiDAR is directly forward. We check if front distance is too small.
        // Let's also check index 7 (Left Front) and index 1 (Right Front) for steering safety.
        const frontDist = data.lidarDistances[0]; // Front ray
        const leftFrontDist = data.lidarDistances[7];
        const rightFrontDist = data.lidarDistances[1];
        
        const minLidarDist = Math.min(frontDist, leftFrontDist, rightFrontDist);

        if (minLidarDist < config.obstacleThreshold) {
            this.activeAlerts.push({
                id: 'proximity_alert',
                type: 'COLLISION',
                message: 'OBSTACLE DETECTED: COLLISION PATH BLOCK',
                severity: 'CRITICAL',
                val: `${minLidarDist}m`
            });
            shouldAutoStop = true; // obstacle collision risk
        }

        // 5. Worker Survivor Detection
        if (data.workerDetected) {
            this.activeAlerts.push({
                id: 'survivor_alert',
                type: 'SURVIVOR',
                message: `SURVIVOR DETECTED: DISTANCE ${data.workerDistance}m`,
                severity: 'SUCCESS',
                val: `${data.workerConfidence}%`
            });
        }

        // 6. High Temperature
        if (data.temp > config.tempThreshold) {
            this.activeAlerts.push({
                id: 'temp_alert',
                type: 'THERMAL_OVERHEAT',
                message: 'WARNING: AMBIENT TEMP EXCEEDS SAFE OPERATIONAL ENVELOPE',
                severity: 'WARNING',
                val: `${data.temp}°C`
            });
        }

        // 7. Battery Warnings
        if (this.physics.battery <= 0.0) {
            this.activeAlerts.push({
                id: 'battery_dead',
                type: 'POWER',
                message: 'CRITICAL: ROBOT POWER DEPLEATED. POWER OFFLINE',
                severity: 'CRITICAL',
                val: '0%'
            });
            shouldAutoStop = true;
        } else if (this.physics.battery < 20.0) {
            this.activeAlerts.push({
                id: 'battery_low',
                type: 'POWER',
                message: 'BATTERY LEVEL LOW: RETRIEVE SYSTEM IMMEDIATELY',
                severity: 'WARNING',
                val: `${Math.round(this.physics.battery)}%`
            });
        }

        // Apply Auto-Stop safety lock to physical motions
        if (shouldAutoStop && !this.physics.autoStopTriggered) {
            this.physics.autoStopTriggered = true;
            this.physics.stopAllMovement();
            this.autoStopActive = true;
        } else if (!shouldAutoStop && this.physics.autoStopTriggered) {
            // Self-resetting when hazard clears (e.g. user manually backs up away from wall)
            this.physics.autoStopTriggered = false;
            this.autoStopActive = false;
        }
    }

    // Manual hazard override for pilots
    overrideAutoStop() {
        this.physics.autoStopTriggered = false;
        this.autoStopActive = false;
    }
}
