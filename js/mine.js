// MineRescue Sim - 3D Mine Tunnel Environment & 2D Grid Editor

import { GRID_COLS, GRID_ROWS, TILE_SIZE, DEFAULT_MINE_GRID } from './config.js';

export class MineManager {
    constructor(simEngine) {
        this.sim = simEngine;
        this.grid = JSON.parse(JSON.stringify(DEFAULT_MINE_GRID)); // Deep copy grid
        this.mineGroup = new THREE.Group();
        this.sim.scene.add(this.mineGroup);

        // Selection state for grid editor
        this.selectedPaletteTile = 'straight'; // default to place straight tunnels
        
        // Materials cache
        this.materials = {
            floor: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.1 }),
            coalWall: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.95, metalness: 0.05 }),
            entranceFloor: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
            water: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, transparent: true, opacity: 0.6, roughness: 0.1 }),
            gasCloud: new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.12, wireframe: false }),
            rock: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }),
            workerJumpsuit: new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.8, emissive: 0x431407 }), // thermal signature mesh
            workerSkin: new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.6 })
        };
        
        // Generate initial mine environment
        this.rebuild3DMine();
        this.initEditorUI();
    }

    // Rebuild the entire 3D representation from current grid data
    rebuild3DMine() {
        // Clear previous meshes
        while (this.mineGroup.children.length > 0) {
            const obj = this.mineGroup.children[0];
            this.mineGroup.remove(obj);
        }
        this.sim.clearCollidables();
        
        // Create simple floor
        const floorGeo = new THREE.PlaneGeometry(GRID_COLS * TILE_SIZE, GRID_ROWS * TILE_SIZE);
        const floor = new THREE.Mesh(floorGeo, this.materials.floor);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(0, 0, 0);
        floor.receiveShadow = true;
        this.mineGroup.add(floor);

        // Generate tiles
        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                const cell = this.grid[r][c];
                if (cell.type === 'empty') continue;

                // Center coordinates of this tile
                const x = (c - (GRID_COLS - 1) / 2) * TILE_SIZE;
                const z = (r - (GRID_ROWS - 1) / 2) * TILE_SIZE;

                this.createTile3D(cell, x, z, r, c);
            }
        }
    }

    createTile3D(cell, x, z, r, c) {
        const height = 3.5;
        const rad = cell.rot * (Math.PI / 180);
        
        // Local tile group
        const tileGroup = new THREE.Group();
        tileGroup.position.set(x, 0, z);
        tileGroup.rotation.y = rad;
        this.mineGroup.add(tileGroup);

        // Entrance platform aesthetics
        if (cell.type === 'entrance') {
            const baseGeo = new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.05, TILE_SIZE - 0.1);
            const base = new THREE.Mesh(baseGeo, this.materials.entranceFloor);
            base.position.y = 0.025;
            base.receiveShadow = true;
            tileGroup.add(base);

            // Add caution stripes on entrance
            const stripeGeo = new THREE.BoxGeometry(0.1, 0.06, TILE_SIZE - 0.2);
            const stripeMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
            for (let i = -4; i <= 4; i++) {
                const stripe = new THREE.Mesh(stripeGeo, stripeMat);
                stripe.position.set(i * 0.4, 0.026, 0);
                stripe.rotation.y = Math.PI / 4;
                base.add(stripe);
            }
        }

        // Walls Generation based on neighboring cell types
        // Check surrounding tiles (North, South, East, West) relative to global grid
        const hasWall = (dr, dc) => {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) return true; // border is wall
            return this.grid[nr][nc].type === 'empty';
        };

        const addWall = (posX, posZ, rotY) => {
            const wallGeo = new THREE.BoxGeometry(TILE_SIZE, height, 0.3);
            const wall = new THREE.Mesh(wallGeo, this.materials.coalWall);
            wall.position.set(posX, height / 2, posZ);
            wall.rotation.y = rotY;
            wall.castShadow = true;
            wall.receiveShadow = true;
            
            // Add wall to collidables
            this.sim.addCollidable(wall);
            tileGroup.add(wall);

            // Add wall support beam (structural columns)
            const columnGeo = new THREE.CylinderGeometry(0.08, 0.08, height, 8);
            const column = new THREE.Mesh(columnGeo, this.materials.rock);
            column.position.set(posX + (posX === 0 ? 1.8 * Math.sign(posZ) : 0), height / 2, posZ + (posZ === 0 ? 1.8 * Math.sign(posX) : 0));
            tileGroup.add(column);
        };

        // Add walls on empty boundaries (expressed in local rot coordinates)
        // We evaluate neighbor queries in global coordinate offsets, then place locally.
        // For simplicity, let's place walls on all 4 sides if they face empty cells:
        if (hasWall(-1, 0)) addWall(0, -TILE_SIZE / 2, 0);          // North Wall
        if (hasWall(1, 0))  addWall(0, TILE_SIZE / 2, 0);           // South Wall
        if (hasWall(0, 1))  addWall(TILE_SIZE / 2, 0, Math.PI / 2);  // East Wall
        if (hasWall(0, -1)) addWall(-TILE_SIZE / 2, 0, Math.PI / 2); // West Wall

        // Generate Hazard specifics
        if (cell.type === 'obstacle') {
            // Fallen boulders stack
            const boulderCount = 4;
            for (let i = 0; i < boulderCount; i++) {
                const size = 0.5 + Math.random() * 0.4;
                const rockGeo = new THREE.DodecahedronGeometry(size, 1);
                const rock = new THREE.Mesh(rockGeo, this.materials.rock);
                
                // Displace randomly on floor
                rock.position.set(
                    (Math.random() - 0.5) * 1.5,
                    size / 2,
                    (Math.random() - 0.5) * 1.5
                );
                rock.rotation.set(Math.random() * 5, Math.random() * 5, 0);
                rock.castShadow = true;
                rock.receiveShadow = true;
                
                tileGroup.add(rock);
                this.sim.addCollidable(rock); // Block path
            }
        } 
        else if (cell.type === 'gas') {
            // Floating gas cloud representation
            const sphereGeo = new THREE.SphereGeometry(1.6, 16, 16);
            const cloud = new THREE.Mesh(sphereGeo, this.materials.gasCloud);
            cloud.position.set(0, 1.2, 0);
            tileGroup.add(cloud);
            
            // Register gas source coordinates in global space
            this.sim.gasZones.push({
                x: x,
                z: z,
                radius: 3.5,
                methaneMax: 2.1,  // peak % vol
                coMax: 65         // peak ppm
            });
        } 
        else if (cell.type === 'water') {
            // Flooded plane on floor
            const waterGeo = new THREE.PlaneGeometry(TILE_SIZE - 0.1, TILE_SIZE - 0.1);
            const water = new THREE.Mesh(waterGeo, this.materials.water);
            water.rotation.x = -Math.PI / 2;
            water.position.set(0, 0.1, 0); // elevated slightly above floor
            tileGroup.add(water);
            
            this.sim.waterObjects.push({
                x: x,
                z: z,
                radius: 2.0,
                depth: 0.35 // 35 cm water
            });
        } 
        else if (cell.type === 'worker') {
            // Dead end wall at back
            const wallGeo = new THREE.BoxGeometry(TILE_SIZE, height, 0.3);
            const backWall = new THREE.Mesh(wallGeo, this.materials.coalWall);
            backWall.position.set(0, height / 2, -TILE_SIZE / 2);
            backWall.castShadow = true;
            this.sim.addCollidable(backWall);
            tileGroup.add(backWall);

            // Generate trapped worker human model
            this.workerMesh = this.buildWorkerModel();
            this.workerMesh.position.set(0, 0.1, -1.2);
            this.workerMesh.rotation.y = Math.PI; // Face outwards
            tileGroup.add(this.workerMesh);
            this.sim.workerObject = this.workerMesh;
        }
    }

    // Build visual low-poly mannequin representing the victim
    buildWorkerModel() {
        const group = new THREE.Group();
        group.name = 'trapped_worker';

        // Torso (Jumpsuit)
        const torsoGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.45, 8);
        const torso = new THREE.Mesh(torsoGeo, this.materials.workerJumpsuit);
        torso.position.y = 0.225;
        torso.rotation.x = -Math.PI / 6; // sitting tilted back
        torso.castShadow = true;
        group.add(torso);

        // Head
        const headGeo = new THREE.SphereGeometry(0.09, 8, 8);
        const head = new THREE.Mesh(headGeo, this.materials.workerSkin);
        head.position.set(0, 0.48, -0.05);
        head.castShadow = true;
        group.add(head);

        // Helmet (yellow safety helmet)
        const helmetGeo = new THREE.SphereGeometry(0.1, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
        const helmet = new THREE.Mesh(helmetGeo, helmetMat);
        helmet.position.set(0, 0.51, -0.05);
        helmet.rotation.x = -Math.PI / 8;
        group.add(helmet);

        // Helmet peak
        const peakGeo = new THREE.BoxGeometry(0.15, 0.015, 0.05);
        const peak = new THREE.Mesh(peakGeo, helmetMat);
        peak.position.set(0, 0.5, -0.15);
        group.add(peak);

        // Arms (folded)
        const armGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8);
        
        const leftArm = new THREE.Mesh(armGeo, this.materials.workerJumpsuit);
        leftArm.position.set(-0.16, 0.3, -0.05);
        leftArm.rotation.set(Math.PI / 4, 0, -Math.PI / 6);
        group.add(leftArm);

        const rightArm = new THREE.Mesh(armGeo, this.materials.workerJumpsuit);
        rightArm.position.set(0.16, 0.3, -0.05);
        rightArm.rotation.set(Math.PI / 4, 0, Math.PI / 6);
        group.add(rightArm);

        // Legs (seated layout)
        const legGeo = new THREE.CylinderGeometry(0.05, 0.045, 0.4, 8);

        const leftLeg = new THREE.Mesh(legGeo, this.materials.workerJumpsuit);
        leftLeg.position.set(-0.1, 0.15, -0.2);
        leftLeg.rotation.set(Math.PI / 3, 0, 0);
        group.add(leftLeg);

        const rightLeg = new THREE.Mesh(legGeo, this.materials.workerJumpsuit);
        rightLeg.position.set(0.1, 0.15, -0.2);
        rightLeg.rotation.set(Math.PI / 3, 0, 0);
        group.add(rightLeg);

        return group;
    }

    // 2D Mine Editor UI Binding
    initEditorUI() {
        const gridContainer = document.getElementById('editor-grid-container');
        const tileSelectors = document.getElementById('editor-tile-selectors');
        
        // 1. Build Grid Cells in HTML Modal
        this.renderEditorGrid();

        // 2. Tile Palette click handlers
        tileSelectors.addEventListener('click', (e) => {
            const btn = e.target.closest('.editor-select-btn');
            if (!btn) return;
            
            // Remove active style from all palette buttons
            document.querySelectorAll('.editor-select-btn').forEach(b => b.classList.remove('active'));
            // Add active style to selected button
            btn.classList.add('active');
            
            this.selectedPaletteTile = btn.dataset.tile;
        });

        // 3. Grid Modal Action Buttons
        document.getElementById('clear-editor-grid-btn').addEventListener('click', () => {
            // Fill entire layout with empty blocks, keeping entrance in row 5 col 0
            for (let r = 0; r < GRID_ROWS; r++) {
                for (let c = 0; c < GRID_COLS; c++) {
                    if (r === 5 && c === 0) {
                        this.grid[r][c] = { type: 'entrance', rot: 90 };
                    } else {
                        this.grid[r][c] = { type: 'empty', rot: 0 };
                    }
                }
            }
            this.renderEditorGrid();
        });

        document.getElementById('apply-editor-grid-btn').addEventListener('click', () => {
            // Rebuild 3D scene and hide modal
            this.rebuild3DMine();
            document.getElementById('editor-modal').classList.add('hidden');
        });
    }

    renderEditorGrid() {
        const gridContainer = document.getElementById('editor-grid-container');
        gridContainer.innerHTML = '';
        gridContainer.style.gridTemplateColumns = `repeat(${GRID_COLS}, minmax(0, 1fr))`;

        // Icons mapping for visual representation in editor grid
        const icons = {
            empty: '<i class="fa-solid fa-square-full text-gray-800"></i>',
            straight: '<i class="fa-solid fa-arrows-up-down text-gray-500"></i>',
            turn: '<i class="fa-solid fa-arrow-turn-up text-gray-500"></i>',
            junction: '<i class="fa-solid fa-route text-gray-500"></i>',
            entrance: '<i class="fa-solid fa-door-open text-emerald-500"></i>',
            obstacle: '<i class="fa-solid fa-mountain text-amber-500"></i>',
            gas: '<i class="fa-solid fa-cloud text-green-500"></i>',
            water: '<i class="fa-solid fa-droplet text-blue-500"></i>',
            worker: '<i class="fa-solid fa-person-falling-burst text-red-500"></i>'
        };

        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                const cell = this.grid[r][c];
                
                const cellEl = document.createElement('div');
                cellEl.className = 'editor-grid-cell bg-gray-900 border border-gray-850 hover:bg-cyan-950/20';
                cellEl.dataset.row = r;
                cellEl.dataset.col = c;
                cellEl.innerHTML = icons[cell.type] || '';
                
                // Rotate cell icon to match angle
                const angle = cell.rot || 0;
                cellEl.style.transform = `rotate(${angle}deg)`;
                
                // Add click listener to modify tile
                cellEl.addEventListener('click', () => {
                    const row = parseInt(cellEl.dataset.row);
                    const col = parseInt(cellEl.dataset.col);
                    
                    // Don't modify base station entrance position
                    if (row === 5 && col === 0) return;

                    const currentTile = this.grid[row][col];
                    
                    if (currentTile.type === this.selectedPaletteTile) {
                        // Cycle rotation on click if tile type is already matching
                        currentTile.rot = (currentTile.rot + 90) % 360;
                    } else {
                        // Place selected tile type
                        this.grid[row][col] = {
                            type: this.selectedPaletteTile,
                            rot: this.selectedPaletteTile === 'turn' ? 90 : 0
                        };
                    }
                    
                    // Re-render editor UI cell
                    const newCell = this.grid[row][col];
                    cellEl.innerHTML = icons[newCell.type];
                    cellEl.style.transform = `rotate(${newCell.rot}deg)`;
                });

                gridContainer.appendChild(cellEl);
            }
        }
    }
}
