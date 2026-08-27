// MineRescue Sim - ESP32 Communication & Hardware Abstraction Layer

export class CommunicationLayer {
    constructor(uiConsoleLogId) {
        this.consoleEl = document.getElementById(uiConsoleLogId);
        
        // Mode state
        this.isHardwareMode = false; // true = WebSocket active, false = internal sim loopback
        this.socket = null;
        this.wsUrl = "ws://127.0.0.1:8080";
        
        // Callbacks for incoming hardware commands
        this.commandHandlers = [];
        
        this.log("[SYSTEM] Communication abstraction layer initialized.");
    }

    // Register handlers to receive commands from hardware
    registerCommandHandler(cb) {
        this.commandHandlers.push(cb);
    }

    setHardwareMode(enabled) {
        this.isHardwareMode = enabled;
        if (enabled) {
            this.log("[HARDWARE] Hardware abstraction active. Awaiting WebSocket connect...");
            this.updateBadge(false, "DISCONNECTED");
        } else {
            this.disconnect();
            this.log("[SYSTEM] Reverted to LOCAL SIMULATION mode.");
            this.updateBadge(false, "SIMULATION ONLY");
        }
    }

    connect(url) {
        if (!this.isHardwareMode) {
            this.log("[SYSTEM] Cannot connect in simulation mode. Enable Hardware Mode first.");
            return;
        }

        this.disconnect();
        this.wsUrl = url;
        this.log(`[SOCKET] Connecting to ${url}...`);

        try {
            this.socket = new WebSocket(url);

            this.socket.onopen = () => {
                this.log(`[SOCKET] Connected to ESP32 at ${url}`);
                this.updateBadge(true, "ESP32 CONNECTED");
            };

            this.socket.onclose = (event) => {
                this.log(`[SOCKET] Connection closed. Code: ${event.code}`);
                this.updateBadge(false, "DISCONNECTED");
                this.socket = null;
            };

            this.socket.onerror = (err) => {
                this.log("[SOCKET] Connection error occurred.");
                this.updateBadge(false, "CONN ERROR");
            };

            this.socket.onmessage = (event) => {
                this.handleIncomingMessage(event.data);
            };

        } catch (e) {
            this.log(`[SOCKET] Error: ${e.message}`);
            this.updateBadge(false, "CONN FAILED");
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.close();
            this.socket = null;
        }
    }

    // Outbound Telemetry: Send robot metrics to ESP32 (or dashboard server)
    sendTelemetry(telemetryData) {
        const payload = {
            timestamp: Date.now(),
            type: 'TELEMETRY',
            data: telemetryData
        };

        const serialized = JSON.stringify(payload);

        if (this.isHardwareMode && this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(serialized);
            // Log truncated version in console to prevent spam
            if (Math.floor(Date.now() / 1000) % 3 === 0) { // Log every 3 seconds
                this.log(`-> TX: {BATT: ${Math.round(telemetryData.battery)}%, CH4: ${telemetryData.methane}%, CO: ${telemetryData.co}ppm}`);
            }
        } else {
            // Simulated telemetry transmission
            if (Math.floor(Date.now() / 1500) % 4 === 0) {
                this.log(`-> TX (SIM): {BATT: ${Math.round(telemetryData.battery)}%, POS: [${telemetryData.gpsX}, ${telemetryData.gpsZ}]}`);
            }
        }
    }

    // Outbound Command: Send actuation signals to ESP32 (simulates commanding the physical robot)
    sendCommand(cmdString, data = {}) {
        const payload = {
            command: cmdString,
            data: data,
            timestamp: Date.now()
        };

        const serialized = JSON.stringify(payload);
        
        if (this.isHardwareMode && this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(serialized);
            this.log(`-> TX COMMAND: ${cmdString}`);
        } else {
            this.log(`-> TX COMMAND (SIM): ${cmdString}`);
        }
    }

    // Inbound: Process commands received from ESP32 to drive simulation robot
    handleIncomingMessage(rawData) {
        this.log(`<- RX: ${rawData}`);
        
        try {
            // Can be raw text command or JSON
            let cmd = rawData.trim();
            let data = {};

            if (rawData.startsWith('{') && rawData.endsWith('}')) {
                const parsed = JSON.parse(rawData);
                cmd = parsed.command || parsed.cmd;
                data = parsed.data || {};
            }

            // Trigger handler callbacks
            for (const handler of this.commandHandlers) {
                handler(cmd, data);
            }
        } catch (e) {
            this.log(`[ERROR] Failed to parse RX packet: ${e.message}`);
        }
    }

    // Console logging utility
    log(msg) {
        if (!this.consoleEl) return;
        
        const line = document.createElement('div');
        line.textContent = msg;
        
        // Add style classes based on content
        if (msg.includes('TX COMMAND') || msg.includes('TX (SIM)')) {
            line.className = 'text-cyan-500';
        } else if (msg.includes('RX:')) {
            line.className = 'text-yellow-400';
        } else if (msg.includes('[SOCKET]') || msg.includes('[HARDWARE]')) {
            line.className = 'text-orange-400';
        } else if (msg.includes('[ERROR]')) {
            line.className = 'text-red-500 font-bold';
        } else {
            line.className = 'text-gray-500';
        }

        this.consoleEl.appendChild(line);
        
        // Autoscroll
        this.consoleEl.scrollTop = this.consoleEl.scrollHeight;
        
        // Cap logs length
        while (this.consoleEl.children.length > 50) {
            this.consoleEl.removeChild(this.consoleEl.firstChild);
        }
    }

    updateBadge(isConnected, text) {
        const badge = document.getElementById('esp32-status-badge');
        const badgeText = document.getElementById('esp32-status-text');
        if (!badge || !badgeText) return;

        badgeText.textContent = text;
        badge.className = "flex items-center space-x-2 px-3 py-1 rounded text-xs transition duration-350";

        if (!this.isHardwareMode) {
            // Simulation mode
            badge.classList.add('bg-yellow-950/40', 'border', 'border-yellow-700/50', 'text-yellow-400');
        } else {
            if (isConnected) {
                // Connected
                badge.classList.add('bg-emerald-950/60', 'border', 'border-emerald-700/60', 'text-emerald-400');
                // Glow
                badge.style.boxShadow = "0 0 8px rgba(16, 185, 129, 0.4)";
            } else {
                // Disconnected
                badge.classList.add('bg-red-950/60', 'border', 'border-red-700/60', 'text-red-400');
                badge.style.boxShadow = "none";
            }
        }
    }
}
