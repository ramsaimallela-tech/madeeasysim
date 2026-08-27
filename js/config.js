// MineRescue Sim - Config & Settings Parameters

export const DEFAULT_CONFIG = {
    // Robot Physical Specs
    mass: 4.5,                   // kg
    wingspan: 0.6,               // meters (overall robot size)
    maxFlightSpeed: 8.0,         // m/s
    maxRoverSpeed: 2.5,          // m/s
    batteryCapacity: 5200,       // mAh
    batteryBurnRateDrone: 0.12,   // % drop per second during flight
    batteryBurnRateRover: 0.04,   // % drop per second during rolling
    batteryBurnRateIdle: 0.01,    // % drop per second idle
    transformationTime: 3.0,     // seconds

    // Safety Thresholds
    methaneThreshold: 1.25,      // % vol (critical above 1.25%, explosive at 5-15%)
    coThreshold: 35.0,           // ppm (carbon monoxide toxicity limit)
    waterThreshold: 0.15,        // meters (flooding depth hazard)
    obstacleThreshold: 0.80,     // meters (laser distance range limit)
    tempThreshold: 35.0,         // °C (overheat / hazard ambient level)

    // Sensors & Comms
    sensorRange: 6.0,            // meters (LIDAR scan radius)
    commRange: 45.0,             // meters (signal dropoff distance from entrance)
};

// Robot State Constants
export const ROBOT_MODES = {
    DRONE: 'DRONE',
    ROVER: 'ROVER',
    TRANSFORMING_TO_ROVER: 'TRANSFORMING_TO_ROVER',
    TRANSFORMING_TO_DRONE: 'TRANSFORMING_TO_DRONE',
    LANDED: 'LANDED' // Sub-state in drone mode when grounded before transform
};

// Default Grid Dimensions
export const GRID_COLS = 12;
export const GRID_ROWS = 12;
export const TILE_SIZE = 4.0; // 4x4 meters in 3D world space

// Default Mine Layout Grid
// Format: 12x12 matrix.
// Tiles:
//   'empty' : solid rock / wall block
//   'entrance': base station / takeoff platform
//   'straight': straight tunnel (direction inferred by connections or rot)
//   'turn': corner turn (L-shape)
//   'junction': intersection (T or cross)
//   'obstacle': straight tunnel with rocks
//   'gas': straight tunnel with methane leak
//   'water': straight tunnel flooded
//   'worker': dead-end tunnel containing worker
// Rot = rotation angle in degrees (0, 90, 180, 270)
export const DEFAULT_MINE_GRID = [
    // Row 0
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 1
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 2
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'turn', rot:90}, {type:'straight', rot:90}, {type:'obstacle', rot:90}, {type:'gas', rot:90}, {type:'turn', rot:180}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 3
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'straight', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'water', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 4
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'straight', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'straight', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 5
    [ {type:'entrance', rot:90}, {type:'straight', rot:90}, {type:'straight', rot:90}, {type:'junction', rot:270}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'junction', rot:90}, {type:'straight', rot:90}, {type:'straight', rot:90}, {type:'straight', rot:90}, {type:'empty', rot:0} ],
    // Row 6
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'straight', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 7
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'turn', rot:0}, {type:'straight', rot:90}, {type:'straight', rot:90}, {type:'straight', rot:90}, {type:'turn', rot:270}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 8
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'worker', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 9
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 10
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
    // Row 11
    [ {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0}, {type:'empty', rot:0} ],
];
