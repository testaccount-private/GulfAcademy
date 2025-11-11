"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Renderer = void 0;
const THREE = __importStar(require("three"));
class Renderer {
    constructor(container) {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.playerModels = new Map();
        this.labels = new Map();
        this.setupRenderer(container);
        this.setupScene();
        this.setupLights();
        this.setupPitch();
        this.createBall();
        window.addEventListener('resize', () => this.handleResize());
    }
    setupRenderer(container) {
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);
    }
    setupScene() {
        this.scene.background = new THREE.Color(0x87ceeb);
        this.camera.position.set(0, 30, 40);
        this.camera.lookAt(0, 0, 0);
    }
    setupLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(ambientLight);
        const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
        sunLight.position.set(50, 100, 50);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        this.scene.add(sunLight);
    }
    setupPitch() {
        this.pitch = new THREE.Group();
        // Ground
        const groundGeometry = new THREE.PlaneGeometry(100, 65);
        const groundMaterial = new THREE.MeshLambertMaterial({ color: 0x2e8b57 });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.pitch.add(ground);
        // Field lines
        const linesMaterial = new THREE.LineBasicMaterial({ color: 0xffffff });
        const linesGeometry = new THREE.BufferGeometry();
        const points = this.createFieldLines();
        linesGeometry.setFromPoints(points);
        const lines = new THREE.Line(linesGeometry, linesMaterial);
        this.pitch.add(lines);
        // Goals
        this.addGoal(45, 0); // Home goal
        this.addGoal(-45, Math.PI); // Away goal
        this.scene.add(this.pitch);
    }
    createFieldLines() {
        const points = [];
        // Main rectangle
        points.push(new THREE.Vector3(-45, 0, -30));
        points.push(new THREE.Vector3(45, 0, -30));
        points.push(new THREE.Vector3(45, 0, 30));
        points.push(new THREE.Vector3(-45, 0, 30));
        points.push(new THREE.Vector3(-45, 0, -30));
        // Center line
        points.push(new THREE.Vector3(0, 0, -30));
        points.push(new THREE.Vector3(0, 0, 30));
        // Center circle
        const segments = 32;
        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            points.push(new THREE.Vector3(Math.cos(angle) * 9.15, 0, Math.sin(angle) * 9.15));
        }
        return points;
    }
    addGoal(x, rotation) {
        const goalGeometry = new THREE.BoxGeometry(0.1, 2.44, 7.32);
        const goalMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
        const goal = new THREE.Mesh(goalGeometry, goalMaterial);
        goal.position.set(x, 1.22, 0);
        goal.rotation.y = rotation;
        this.pitch.add(goal);
    }
    createBall() {
        const geometry = new THREE.SphereGeometry(0.22, 32, 32);
        const material = new THREE.MeshLambertMaterial({
            color: 0xffffff,
            map: this.loadTexture('assets/ball.png')
        });
        this.ballModel = new THREE.Mesh(geometry, material);
        this.ballModel.castShadow = true;
        this.scene.add(this.ballModel);
    }
    createPlayerModel(team) {
        const group = new THREE.Group();
        // Body
        const bodyGeometry = new THREE.CylinderGeometry(0.4, 0.4, 1.8, 8);
        const bodyMaterial = new THREE.MeshLambertMaterial({
            color: team === 'home' ? 0xff0000 : 0x0000ff
        });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.9;
        body.castShadow = true;
        group.add(body);
        return group;
    }
    loadTexture(path) {
        return new THREE.TextureLoader().load(path);
    }
    updateGameState(state) {
        this.updateBall(state.ball);
        this.updatePlayers(state.players);
    }
    updateBall(ball) {
        this.ballModel.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
        this.ballModel.rotation.x += ball.vel.z * 0.2;
        this.ballModel.rotation.z -= ball.vel.x * 0.2;
    }
    updatePlayers(players) {
        // Remove models of disconnected players
        const currentIds = new Set(players.map(p => p.id));
        for (const [id, model] of this.playerModels) {
            if (!currentIds.has(id)) {
                this.scene.remove(model);
                this.playerModels.delete(id);
                this.removeLabel(id);
            }
        }
        // Update or create models for current players
        for (const player of players) {
            let model = this.playerModels.get(player.id);
            if (!model) {
                model = this.createPlayerModel(player.team);
                this.playerModels.set(player.id, model);
                this.scene.add(model);
                this.createLabel(player);
            }
            model.position.set(player.pos.x, 0, player.pos.z);
            model.rotation.y = Math.atan2(player.vel.x, player.vel.z);
            this.updateLabel(player);
        }
    }
    createLabel(player) {
        const label = document.createElement('div');
        label.className = 'player-label';
        label.textContent = player.name;
        label.style.color = player.team === 'home' ? '#ff0000' : '#0000ff';
        document.body.appendChild(label);
        this.labels.set(player.id, label);
    }
    updateLabel(player) {
        const label = this.labels.get(player.id);
        if (label) {
            const screenPos = this.worldToScreen(player.pos);
            label.style.left = screenPos.x + 'px';
            label.style.top = (screenPos.y - 40) + 'px';
        }
    }
    removeLabel(playerId) {
        const label = this.labels.get(playerId);
        if (label) {
            document.body.removeChild(label);
            this.labels.delete(playerId);
        }
    }
    worldToScreen(position) {
        const vector = new THREE.Vector3(position.x, position.y + 2, position.z);
        vector.project(this.camera);
        return {
            x: (vector.x * 0.5 + 0.5) * window.innerWidth,
            y: (-vector.y * 0.5 + 0.5) * window.innerHeight
        };
    }
    handleResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    render() {
        this.renderer.render(this.scene, this.camera);
    }
    setCamera(target) {
        const cameraHeight = 30;
        const distance = 40;
        this.camera.position.set(target.x, cameraHeight, target.z + distance);
        this.camera.lookAt(target.x, 0, target.z);
    }
}
exports.Renderer = Renderer;
//# sourceMappingURL=renderer.js.map