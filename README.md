# MineRescue Sim - 3D Hybrid Robotics Simulation Platform

MineRescue Sim is a web-based, browser-compatible 3D robotics simulation platform specifically designed for modeling, testing, and demonstrating a hybrid aerial-ground mine rescue robot. The simulation represents a critical rescue scenario in an underground coal mine, such as the Jharkhand mining environment, characterized by narrow corridors, fallen debris, toxic gas deposits, flooding, and trapped personnel.

---

## Key Features

1. **Bidirectional Transformation**: Articulated 3D rendering of arms, wheels, and hinges mapping the mechanical transition between **Drone Mode** (4 propellers active, flying in 3D) and **Rover Mode** (wheels deployed downward and active, propellers off).
2. **Procedural 3D Environment**: Grid-based mine corridors rendered with walls, lighting, and specialized zones (water pools, methane gas clouds, rockfalls, and a thermal-emitting victim).
3. **Dual Video Feed**: Integrated standard color (RGB) camera feed and simulated **Thermal Infrared camera** (using live material swapping to render hot human bodies as bright orange-red signatures and cold slate rock in deep blue).
4. **Safety Hazard Engine & AI Layer**: Rule-based assessment of telemetry feeds (methane concentration, CO levels, flooding depth, and LiDAR ranges) that triggers dashboard alarms, activates **Auto-Stop** safety overrides, and provides AI action recommendations.
5. **Predefined Missions**: Autonomous script controls orchestrating the entire lifecycle: Drone launch, fly to entrance, land, transform, rover exploration, gas/debris identification, survivor detection, return to base, and recharging.
6. **ESP32 Telemetry & Communication Protocol**: Bidirectional abstraction layer supporting simulated console loopback and real WebSockets to easily drive a physical hardware prototype or receive its sensors.

---

## Directory Structure & Architecture

```
/Simulation tool
│   index.html                 # Main dashboard layout, editor modal & scripts
│   README.md                  # Detailed platform documentation (this file)
├───css
│       style.css              # CRT/Scanlines overlay, dark-grid styling & UI styles
└───js
        main.js                # App entry point; connects update hooks & systems
        config.js              # Physics configs, hazard thresholds & default grid layout
        simulation.js          # Three.js viewport manager, lights, cameras & loops
        robot.js               # Procedural 3D robot assembly & arm-hinge interpolators
        physics.js             # Kinematic translation, inertial slide & raycast collisions
        mine.js                # Wall maze compiler, water planes, rocks & human victim model
        sensors.js             # LiDAR array raycasting, gas calculations & thermal camera
        hazards.js             # Checks levels against sliders & locks forward speed
        ai.js                  # Modular telemetry diagnostic evaluator
        comm.js                # WebSocket/MQTT loopback & ESP32 serialization layer
        missions.js            # Waypoint tracker & autonomous mission sequencer
        ui.js                  # DOM update bindings, slider inputs & 2D canvas minimap
```

---

## How to Run the Simulation

Browser security policies (CORS) block loading local JavaScript modules (`import`/`export`) directly from files (`file:///...`) in some browsers. To bypass this, simply serve the directory using any local webserver:

### Option A: Using Python (Recommended)
1. Open PowerShell or terminal in the project directory.
2. Run the command:
   ```bash
   python -m http.server 8000
   ```
3. Open your browser and navigate to `http://localhost:8000`.

### Option B: Using Node.js
1. Install `http-server` globally:
   ```bash
   npm install -g http-server
   ```
2. Run `http-server` in the directory.
3. Open the provided address (e.g. `http://localhost:8080`).

---

## Subsystem Details

### 1. Robot Model & Joint Transformation
- The robot consists of a central electronics deck, four structural radial arms, four propeller blades, and four wheel arms attached to pivots.
- The transformation interpolates the joint pivot group's local rotation around the X-axis over `config.transformationTime` (default 3.0 seconds):
  - **Drone state**: Wheel arms are rotated upward and locked (`rotation.x = -1.25 rad`). Propellers spin.
  - **Rover state**: Wheel arms swing downward (`rotation.x = 0.5 rad`), pushing the wheels below the chassis bottom plane. Propellers stop.
- A status LED on the top of the chassis pulses amber during transformation, glowing cyan in drone flight and green in rover drive.

### 2. Sensor Simulations
- **LiDAR**: Casts 8 rays at $45^\circ$ increments around the robot's heading. It uses a `THREE.Raycaster` against collidable objects. Lasers turn red when an obstacle is within warning boundaries.
- **Gas (Methane/CO)**: Gas zones are stored with center coordinates and radii. The sensor computes the Euclidean distance ($d$) from the robot. Proximity scales gas concentrations:
  $$\text{Gas} = \text{Base} + (\text{ZoneMax} - \text{Base}) \times \left(1 - \frac{d}{\text{Radius}}\right)^2$$
- **Thermal Imaging**: Switches the scene's materials to basic colors just before rendering the front camera (mapping hot surfaces like human skin to red-yellow and cold walls to deep purple-blue), then instantly restores the original textured materials before the main OrbitControls camera renders.

### 3. AI Assessment Layer
The AI engine is a modular analyzer:
- Input: Telemetry object `{ battery, temp, methane, co, waterLevel, lidarDistances[], workerDetected... }`
- Output: `{ status: 'SAFE'|'WARNING'|'CRITICAL', reason: '...', recommendation: '...' }`
- Integration: The function `analyzeTelemetry` is asynchronous. In future releases, developers can swap out the local rules array for an `fetch()` request posting to a Gemini API or a local TensorFlow.js classifier (`tf.loadLayersModel`).

### 4. ESP32 Communication Protocol
When **Hardware Mode** is enabled, the platform opens a WebSocket connection to `ws://[ESP32_IP]:8080`.

#### Inbound Telemetry (Dashboard -> ESP32)
The dashboard continuously sends a JSON string of sensor readings at 1Hz:
```json
{
  "timestamp": 1724773820000,
  "type": "TELEMETRY",
  "data": {
    "methane": 0.04,
    "co": 1.5,
    "waterLevel": 0.0,
    "temp": 24.5,
    "humidity": 62,
    "gpsX": -22.0,
    "gpsZ": -2.0,
    "altimeter": 0.0,
    "battery": 100,
    "workerDetected": false
  }
}
```

#### Outbound Commands (ESP32 -> Dashboard)
The ESP32 can override and actuate the simulator by sending simple string payloads:
- `TAKEOFF` / `LAND`
- `MOVE_FORWARD` / `MOVE_BACKWARD`
- `TURN_LEFT` / `TURN_RIGHT`
- `STOP`
- `TRANSFORM_ROVER` / `TRANSFORM_DRONE`
- `EMERGENCY_STOP`

---

## Extending the Platform

### How to Add New Sensors
1. **Extend Config**: Open `js/config.js` and add defaults/thresholds (e.g. `radiationThreshold: 15.0`).
2. **Extend Simulation**: Open `js/sensors.js`. In `update()`, add logic to calculate values based on coordinates or random noise (e.g. `this.data.radiation = baseRadiation + noise`).
3. **Extend Dashboard UI**: Open `index.html`, add a grid panel card for radiation telemetry. Open `js/ui.js` and bind the DOM element (e.g. `document.getElementById('radiation-card').textContent = data.radiation`).

### How to Add New Mine Layouts
1. Open the dashboard in your web browser.
2. Click the **Mine Editor** button on the top navigation bar.
3. Click **Clear Layout** to wipe out the current corridor system.
4. Select a tunnel tile or obstacle hazard from the left palette menu.
5. Click on the 2D grid canvas to place the block (click repeatedly to rotate turns/corners).
6. Click **Rebuild 3D Mine**. The platform dynamically updates the Three.js mesh corridors and adjusts the physical collision nodes instantly.
