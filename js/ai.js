// MineRescue Sim - AI Analysis Layer (Modular telemetry assessor)

export class AIEngine {
    constructor() {
        this.assessmentHistory = [];
        this.lastAnalysisTime = 0;
    }

    /**
     * Core modular analysis function. 
     * Designed so it can later make an async API call to a deep learning model (e.g. Gemini) 
     * or load a local TensorFlow.js model.
     * For now, it runs a rule-based expert system that simulates structured logical analysis.
     */
    async analyzeTelemetry(data, config) {
        let status = 'SAFE';
        let reason = 'All telemetry assessments within normal range. Ambient atmosphere is stable. Batteries charged.';
        let recommendation = 'Proceed with autonomous search corridor layout.';
        
        const alerts = [];

        // Check variables
        if (data.methane > config.methaneThreshold) {
            status = 'CRITICAL';
            alerts.push(`Critical methane leak (${data.methane}% vol) exceeds safety threshold of ${config.methaneThreshold}%. High risk of coal dust/gas ignition.`);
        }
        
        if (data.co > config.coThreshold) {
            status = 'CRITICAL';
            alerts.push(`Toxic Carbon Monoxide concentration (${data.co} ppm) exceeds human safety threshold of ${config.coThreshold} ppm.`);
        }

        if (data.waterLevel > config.waterThreshold) {
            if (status !== 'CRITICAL') status = 'WARNING';
            alerts.push(`Water level (${data.waterLevel}m) exceeds flooding alert limit. Rover chassis immersion risk.`);
        }

        // Distance check
        const minLidar = Math.min(...data.lidarDistances);
        if (minLidar < config.obstacleThreshold) {
            if (status !== 'CRITICAL') status = 'WARNING';
            alerts.push(`Path blocked: LiDAR scan detects obstacle at ${minLidar}m (safety threshold: ${config.obstacleThreshold}m).`);
        }

        // Worker checks
        if (data.workerDetected) {
            alerts.push(`Survivor identified: Thermal visual confirmation at ${data.workerDistance}m (Direction: ${data.workerDirection}, Confidence: ${data.workerConfidence}%).`);
        }

        // Temp checks
        if (data.temp > config.tempThreshold) {
            if (status !== 'CRITICAL') status = 'WARNING';
            alerts.push(`High ambient temperature (${data.temp}°C) exceeds thermal safety boundary.`);
        }

        // Battery check
        if (data.battery === 0) {
            status = 'CRITICAL';
            alerts.push('Battery completely drained. Systems offline.');
        } else if (data.battery < 20.0) {
            if (status !== 'CRITICAL') status = 'WARNING';
            alerts.push(`Battery low (${Math.round(data.battery)}%). Exploration capability compromised.`);
        }

        // Generate reason and recommendation text
        if (alerts.length > 0) {
            reason = alerts.join('\n• ');
            reason = '• ' + reason;
            
            // Map recommendations
            if (status === 'CRITICAL') {
                if (data.battery === 0) {
                    recommendation = 'ROBOT OFFLINE: Deploy secondary manual rescue crew with containment suits.';
                } else if (data.methane > config.methaneThreshold) {
                    recommendation = 'EXPLOSION HAZARD: Engage Auto-Stop immediately. Power down non-essential electronics. Initiate reverse escape route to entrance.';
                } else if (data.co > config.coThreshold) {
                    recommendation = 'TOXIC ATMOSPHERE: Hold robot positions. Alert surface station. Search victim location coordinates.';
                } else {
                    recommendation = 'CRITICAL STOP: Engage manual camera control to assess obstacle path.';
                }
            } else if (status === 'WARNING') {
                if (data.workerDetected) {
                    recommendation = 'SURVIVOR FOUND: Position robot in line-of-sight. Turn on secondary communication link. Send coordinates to base station.';
                } else if (data.battery < 20.0) {
                    recommendation = 'LOW POWER: Stop exploration. Re-route navigation coordinates to return to entrance.';
                } else if (data.waterLevel > config.waterThreshold) {
                    recommendation = 'FLOODING: Proceed with caution. Elevate chassis if in drone mode, or detour to dry ground.';
                } else {
                    recommendation = 'WARNING DETECTED: Monitor sensor panels. Adjust velocity speeds.';
                }
            }
        }

        const result = { status, reason, recommendation };
        this.assessmentHistory.push({ time: Date.now(), ...result });
        
        // Keep history size small
        if (this.assessmentHistory.length > 50) this.assessmentHistory.shift();

        return result;
    }

    getHistory() {
        return this.assessmentHistory;
    }
}
