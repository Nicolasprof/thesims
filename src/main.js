const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const notifyEl = document.getElementById('notifications');
const pdfInput = document.getElementById('pdfInput');
const jsonInput = document.getElementById('jsonInput');
const statsEl = document.getElementById('stats-bar');

// Elementos do novo painel
const crowdCountEl = document.getElementById('crowd-count');
const crowdVisualEl = document.getElementById('crowd-visual');

let width = window.innerWidth;
let height = window.innerHeight;
const GROUND_HEIGHT = 220; 
const SIDEWALK_RATIO = 0.5;
let worldWidth = width;
let camera = { x: 0, y: 0, isDragging: false, lastMouseX: 0 };

let entities = [];
let particles = [];
let scenery = [];
let traffic = [];
let explosionEffects = [];
let shakeIntensity = 0;

function showNotification(text) {
    notifyEl.innerText = text;
    setTimeout(() => notifyEl.innerText = '', 3000);
}

function saveGame() {
    const data = {
        entities: entities.map(e => e.serialize()),
        worldWidth: worldWidth
    };
    localStorage.setItem('ruaPdfState_v21', JSON.stringify(data));
}

window.downloadJSON = function() {
    const data = { 
        entities: entities.map(e => e.serialize()), 
        worldWidth: worldWidth
    };
    const blob = new Blob([JSON.stringify(data)], {type : 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); 
    a.href = url; 
    a.download = 'rua_final_save.json'; 
    a.click();
};

// Atualiza painel visual de multidão
function updateCrowdUI(popCount) {
    crowdCountEl.innerText = `POP: ${popCount}`;

    const maxVisual = 400;
    const displayCount = Math.min(popCount, maxVisual);
    let visualString = "♟".repeat(displayCount);
    if (popCount > maxVisual) visualString += "...";

    if (crowdVisualEl.innerText !== visualString) {
        crowdVisualEl.innerText = visualString;
    }
}

class ExplosionText {
    constructor(x, y) {
        this.x = x; 
        this.y = y; 
        this.scale = 0.5; 
        this.life = 1.0;
        this.rotation = (Math.random() - 0.5) * 0.5;
        this.text = ["BOOM!", "POW!", "KABOOM!", "BAM!"][Math.floor(Math.random()*4)];
        this.color = ["#FF4500", "#FFD700", "#FF0000"][Math.floor(Math.random()*3)];
    }
    update() { 
        this.scale += 0.1; 
        this.life -= 0.02; 
        this.y -= 1; 
    }
    draw(ctx) {
        ctx.save(); 
        ctx.translate(this.x, this.y); 
        ctx.rotate(this.rotation); 
        ctx.scale(this.scale, this.scale); 
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color; 
        ctx.strokeStyle = "black"; 
        ctx.lineWidth = 3;
        ctx.font = "bold 60px 'Bangers', sans-serif"; 
        ctx.textAlign = "center";
        ctx.strokeText(this.text, 0, 0); 
        ctx.fillText(this.text, 0, 0);
        ctx.restore();
    }
}

class SceneryObject {
    constructor(x) {
        this.x = x;
        this.w = 160 + Math.random() * 140;
        this.h = 1000;
        this.mainColor = ['#2c3e50', '#34495e', '#7f8c8d', '#95a5a6'][Math.floor(Math.random()*4)];
        this.hasBillboard = this.w > 160; 
        this.ledTime = Math.random() * 100;
    }

    draw(ctx) {
        const groundY = height - GROUND_HEIGHT;
        ctx.fillStyle = this.mainColor;
        ctx.fillRect(this.x, groundY - this.h, this.w, this.h);

        ctx.fillStyle = Math.random() > 0.5 ? '#f1c40f' : '#ecf0f1';
        const panelY = groundY - 220; 
        const panelH = 100; 

        for(let wy = groundY - 100; wy > groundY - 800; wy -= 60) {
            for(let wx = this.x + 20; wx < this.x + this.w - 20; wx += 40) {
                if (this.hasBillboard && wy < panelY + panelH + 20 && wy > panelY - 20) continue;
                if (wy > 0) ctx.fillRect(wx, wy, 20, 35);
            }
        }

        ctx.fillStyle = '#1a252f';
        ctx.fillRect(this.x + this.w/2 - 25, groundY - 50, 50, 50);

        if (this.hasBillboard) {
            this.drawBillboard(ctx, panelY, this.x + 10, this.w - 20, panelH);
        }
    }

    drawBillboard(ctx, y, x, w, h) {
        this.ledTime += 0.05;
        ctx.fillStyle = '#111'; 
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#000'; 
        ctx.fillRect(x + 5, y + 5, w - 10, h - 10);

        const pop = entities.filter(e => e instanceof Walker).length;
        const cand = entities.filter(e => e instanceof Chandelier).length;

        ctx.save();
        ctx.textAlign = "center";

        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00ff00';
        ctx.fillStyle = '#00ff00'; 
        ctx.font = "10px 'Press Start 2P', monospace";
        ctx.fillText("POPULAÇÃO", x + w/2, y + 25);
        ctx.font = "16px 'Press Start 2P', monospace";
        ctx.fillText(pop, x + w/2, y + 45);

        ctx.shadowColor = '#FFD700';
        ctx.fillStyle = '#FFD700';
        ctx.font = "10px 'Press Start 2P', monospace";
        ctx.fillText("ELIMINADOS", x + w/2, y + 70);
        ctx.font = "16px 'Press Start 2P', monospace";
        ctx.fillText(cand, x + w/2, y + 90);

        ctx.restore();
    }
}

class Car {
    constructor() {
        this.width = 140; 
        this.height = 60;
        this.dir = Math.random() < 0.5 ? 1 : -1;
        this.x = this.dir === 1 ? camera.x - 300 : camera.x + width + 300;
        this.zDepth = Math.random(); 
        this.y = 0;
        this.speed = (3 + Math.random() * 3) * this.dir;
        this.color = `hsl(${Math.random()*360}, 70%, 50%)`;
        const rand = Math.random();
        if (rand < 0.33) this.type = 'fusca'; 
        else if (rand < 0.66) this.type = 'sport'; 
        else this.type = 'truck';
    }
    update() { 
        this.x += this.speed; 
        const groundY = height - GROUND_HEIGHT;
        const roadTop = groundY + (GROUND_HEIGHT * SIDEWALK_RATIO) + 20;
        const roadBottom = height - 20;
        this.y = roadTop + this.zDepth * (roadBottom - roadTop);
    }
    isOffScreen() {
        if (this.dir === 1 && this.x > worldWidth + 500) return true;
        if (this.dir === -1 && this.x < -500) return true;
        return false;
    }
    draw(ctx) {
        ctx.save(); 
        ctx.translate(this.x, this.y);
        if (this.dir < 0) ctx.scale(-1, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; 
        ctx.fillRect(-70, 15, 140, 10);
        ctx.fillStyle = this.color;
        if (this.type === 'fusca') {
            ctx.beginPath(); 
            ctx.arc(-20, -10, 50, Math.PI, 0); 
            ctx.lineTo(60, -10);
            ctx.quadraticCurveTo(80, -5, 80, 10); 
            ctx.lineTo(-80, 10); 
            ctx.quadraticCurveTo(-80, -5, -70, -10); 
            ctx.fill();
            ctx.fillStyle = '#ccf'; 
            ctx.beginPath(); 
            ctx.arc(-20, -8, 35, Math.PI, 0); 
            ctx.fill();
        } else if (this.type === 'sport') {
            ctx.beginPath(); 
            ctx.moveTo(-70, 0); 
            ctx.lineTo(80, 5); 
            ctx.lineTo(80, -15);
            ctx.lineTo(30, -15); 
            ctx.lineTo(10, -40); 
            ctx.lineTo(-30, -40); 
            ctx.lineTo(-50, -15); 
            ctx.lineTo(-70, -15); 
            ctx.fill();
            ctx.fillStyle = '#222'; 
            ctx.fillRect(-75, -25, 10, 5); 
            ctx.fillRect(-72, -20, 4, 10);
        } else {
            ctx.fillRect(-70, -40, 90, 40); 
            ctx.fillStyle = '#ddd'; 
            ctx.fillRect(20, -45, 50, 45); 
            ctx.fillStyle = this.color; 
            ctx.fillRect(20, -20, 50, 20); 
        }
        ctx.fillStyle = '#222'; 
        ctx.beginPath(); 
        ctx.arc(-40, 10, 14, 0, Math.PI*2); 
        ctx.fill(); 
        ctx.beginPath(); 
        ctx.arc(45, 10, 14, 0, Math.PI*2); 
        ctx.fill();
        ctx.strokeStyle = '#eee'; 
        ctx.lineWidth = 3; 
        ctx.beginPath(); 
        ctx.arc(-40, 10, 6, 0, Math.PI*2); 
        ctx.stroke(); 
        ctx.beginPath(); 
        ctx.arc(45, 10, 6, 0, Math.PI*2); 
        ctx.stroke();
        ctx.restore();
    }
}

class Walker {
    constructor(x, name, gender, savedColors, zDepth = null) {
        this.x = x; 
        this.name = name; 
        this.gender = gender || 'male';
        this.isFemale = this.gender === 'female';
        this.zDepth = zDepth !== null ? zDepth : Math.random(); 
        this.y = 0;
        this.speed = (Math.random() * 1.0 + 0.5); 
        this.dir = Math.random() < 0.5 ? 1 : -1;
        this.walkCycle = 0; 
        this.dead = false; 
        this.scale = 0.9;
        this.crossing = false; 
        this.targetZ = this.zDepth; 
        this.waitTimer = Math.random() * 200;

        // Tipo de roupa estilo "The Sims"
        this.outfit = this.isFemale
            ? (Math.random() < 0.5 ? 'dress' : 'pants')
            : (Math.random() < 0.3 ? 'formal' : 'casual');

        // Tipo de cabelo
        this.hairStyle = this.isFemale
            ? (Math.random() < 0.5 ? 'long' : 'bob')
            : (Math.random() < 0.5 ? 'short' : 'spiky');

        if (savedColors) {
            this.colors = savedColors;
        } else {
            this.colors = {
                skin: ['#ffe0bd', '#eac086', '#d1a36b', '#a67c52'][Math.floor(Math.random()*4)],
                hair: ['#2c3e50', '#3b170b', '#c0392b', '#f1c40f', '#2980b9'][Math.floor(Math.random()*5)],
                shirt: `hsl(${Math.random()*360}, 65%, 55%)`,
                pants: `hsl(${Math.random()*360}, 40%, 35%)`,
                dressTop: `hsl(${Math.random()*360}, 70%, 55%)`,
                dressBottom: `hsl(${Math.random()*360}, 70%, 45%)`,
                shoes: ['#2c3e50', '#ecf0f1', '#34495e'][Math.floor(Math.random()*3)],
            };
        }
    }

    serialize() { 
        return { 
            type: 'Walker', 
            x: this.x, 
            name: this.name, 
            gender: this.gender, 
            colors: this.colors, 
            zDepth: this.zDepth 
        }; 
    }

    update() {
        this.x += this.speed * this.dir; 
        this.walkCycle += 0.15;

        if (this.x < 50) { 
            this.x = 50; 
            this.dir = 1; 
        }
        if (this.x > worldWidth - 50) { 
            this.x = worldWidth - 50; 
            this.dir = -1; 
        }

        const groundTop = height - GROUND_HEIGHT; 
        const sidewalkBottom = groundTop + (GROUND_HEIGHT * SIDEWALK_RATIO); 
        const streetBottom = height - 20;

        if (this.crossing) {
            let dz = this.targetZ - this.zDepth; 
            if (Math.abs(dz) > 0.01) {
                this.zDepth += Math.sign(dz) * 0.005;
            } else { 
                this.crossing = false; 
                this.waitTimer = 300 + Math.random() * 300; 
            }
        } else {
            this.waitTimer--;
            if (this.waitTimer <= 0) {
                this.crossing = true;
                if (this.zDepth < 0.4) this.targetZ = 0.5 + Math.random() * 0.5; 
                else this.targetZ = Math.random() * 0.4;
            }
        }

        if (this.zDepth <= 0.4) { 
            let normZ = this.zDepth / 0.4; 
            this.y = groundTop + normZ * (GROUND_HEIGHT * SIDEWALK_RATIO - 10); 
        } else { 
            let normZ = (this.zDepth - 0.4) / 0.6; 
            this.y = sidewalkBottom + 10 + normZ * (streetBottom - sidewalkBottom - 10); 
        }
    }

    draw(ctx) {
        ctx.save(); 
        ctx.translate(this.x, this.y); 
        ctx.scale(this.scale, this.scale);
        if (this.dir < 0) ctx.scale(-1, 1);

        const rightHipAngle = Math.sin(this.walkCycle) * 0.5; 
        const rightKneeAngle = rightHipAngle > 0 ? rightHipAngle * 0.8 : 0;
        const leftHipAngle = Math.sin(this.walkCycle + Math.PI) * 0.5; 
        const leftKneeAngle = leftHipAngle > 0 ? leftHipAngle * 0.8 : 0;
        const bodyBob = Math.abs(Math.sin(this.walkCycle)) * 3;

        ctx.translate(0, -bodyBob);

        // Pernas (estilo Sims, um pouco mais longas)
        this.drawLeg(ctx, rightHipAngle, rightKneeAngle, -7);
        this.drawLeg(ctx, leftHipAngle, leftKneeAngle, 7);

        // Corpo + cabeça
        this.drawBodyAndHead(ctx);

        // Braços
        this.drawArm(ctx, leftHipAngle * 0.6, -10);
        this.drawArm(ctx, rightHipAngle * 0.6, 10);

        ctx.restore();

        // Nome acima do personagem
        ctx.save(); 
        ctx.translate(this.x, this.y - 130 * this.scale);
        ctx.font = "bold 14px Arial";
        const w = ctx.measureText(this.name).width + 12;
        ctx.fillStyle = "rgba(0,0,0,0.7)"; 
        ctx.fillRect(-w/2, -18, w, 24); 
        ctx.fillStyle = "#FFD700"; 
        ctx.textAlign = "center";
        ctx.fillText(this.name, 0, 0); 
        ctx.restore();
    }

    drawLeg(ctx, hipAngle, kneeAngle, offsetX) { 
        ctx.save(); 
        ctx.translate(offsetX, -38); 
        ctx.rotate(hipAngle);

        // Coxa
        ctx.fillStyle = this.outfit === 'dress' ? this.colors.skin : this.colors.pants;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.lineTo(4, 26);
        ctx.lineTo(-4, 26);
        ctx.fill();

        // Canela
        ctx.translate(0, 26); 
        ctx.rotate(kneeAngle);
        ctx.fillStyle = this.colors.skin; 
        ctx.beginPath();
        ctx.moveTo(-3, 0);
        ctx.lineTo(3, 0);
        ctx.lineTo(3, 20);
        ctx.lineTo(-3, 20);
        ctx.fill();

        // Sapato
        ctx.translate(0, 20); 
        ctx.fillStyle = this.colors.shoes;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(7, 0);
        ctx.lineTo(9, 5);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();

        ctx.restore(); 
    }

    drawArm(ctx, swingAngle, offsetX) { 
        ctx.save(); 
        ctx.translate(offsetX, -82); 
        ctx.rotate(swingAngle);

        // Braço
        ctx.fillStyle = this.colors.skin; 
        ctx.beginPath();
        ctx.moveTo(-3, 0);
        ctx.lineTo(3, 0);
        ctx.lineTo(3, 26);
        ctx.lineTo(-3, 26);
        ctx.fill();

        // Mão
        ctx.beginPath();
        ctx.arc(0, 28, 4, 0, Math.PI*2);
        ctx.fill();

        // Manga da camisa / casaco
        ctx.fillStyle = this.colors.shirt;
        ctx.fillRect(-4, -2, 8, 10);

        ctx.restore(); 
    }

    drawBodyAndHead(ctx) {
        // Tronco (diferencia forma feminina / masculina)
        if (this.outfit === 'dress') {
            // Parte de cima do vestido
            ctx.fillStyle = this.colors.dressTop;
            ctx.beginPath();
            ctx.moveTo(-11, -90);
            ctx.lineTo(11, -90);
            ctx.lineTo(9, -60);
            ctx.lineTo(-9, -60);
            ctx.closePath();
            ctx.fill();

            // Saia em formato de trapézio
            ctx.fillStyle = this.colors.dressBottom;
            ctx.beginPath();
            ctx.moveTo(-12, -60);
            ctx.lineTo(12, -60);
            ctx.lineTo(18, -35);
            ctx.lineTo(-18, -35);
            ctx.closePath();
            ctx.fill();
        } else {
            // Camisa / blusa
            ctx.fillStyle = this.colors.shirt;
            ctx.beginPath();
            ctx.moveTo(-12, -90);
            ctx.lineTo(12, -90);
            ctx.lineTo(11, -55);
            ctx.lineTo(-11, -55);
            ctx.closePath();
            ctx.fill();

            // Calça
            ctx.fillStyle = this.colors.pants;
            ctx.beginPath();
            ctx.moveTo(-11, -55);
            ctx.lineTo(11, -55);
            ctx.lineTo(9, -38);
            ctx.lineTo(-9, -38);
            ctx.closePath();
            ctx.fill();
        }

        // Pescoço
        ctx.fillStyle = this.colors.skin;
        ctx.fillRect(-4, -100, 8, 10);

        // Cabeça (mais redonda, estilo Sims)
        ctx.fillStyle = this.colors.skin;
        ctx.beginPath();
        ctx.ellipse(0, -115, 12, 15, 0, 0, Math.PI*2);
        ctx.fill();

        // Rosto - olhos, sobrancelha e boca suaves
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.ellipse(-4, -117, 3.5, 4, 0, 0, Math.PI*2);
        ctx.ellipse(4, -117, 3.5, 4, 0, 0, Math.PI*2);
        ctx.fill();

        ctx.fillStyle = '#2c3e50';
        ctx.beginPath();
        ctx.ellipse(-4, -117, 1.5, 2.2, 0, 0, Math.PI*2);
        ctx.ellipse(4, -117, 1.5, 2.2, 0, 0, Math.PI*2);
        ctx.fill();

        // Boca
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -110, 4, 0, Math.PI);
        ctx.stroke();

        // Sobrancelha
        ctx.strokeStyle = '#2c3e50';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-7, -122);
        ctx.lineTo(-1, -124);
        ctx.moveTo(1, -124);
        ctx.lineTo(7, -122);
        ctx.stroke();

        // Cabelo estilizado conforme gênero
        ctx.fillStyle = this.colors.hair;
        ctx.beginPath();
        if (this.isFemale) {
            if (this.hairStyle === 'long') {
                // Cabelo longo
                ctx.moveTo(-13, -123);
                ctx.quadraticCurveTo(0, -132, 13, -123);
                ctx.quadraticCurveTo(15, -110, 10, -100);
                ctx.quadraticCurveTo(0, -95, -10, -100);
                ctx.quadraticCurveTo(-15, -110, -13, -123);
            } else {
                // Cabelo em "bob"
                ctx.moveTo(-13, -123);
                ctx.quadraticCurveTo(0, -130, 13, -123);
                ctx.quadraticCurveTo(13, -110, 8, -105);
                ctx.quadraticCurveTo(0, -100, -8, -105);
                ctx.quadraticCurveTo(-13, -110, -13, -123);
            }
        } else {
            if (this.hairStyle === 'short') {
                // Cabelo curto, levemente espetado
                ctx.moveTo(-11, -123);
                ctx.lineTo(-6, -130);
                ctx.lineTo(-2, -128);
                ctx.lineTo(2, -131);
                ctx.lineTo(6, -129);
                ctx.lineTo(11, -123);
                ctx.quadraticCurveTo(0, -120, -11, -123);
            } else {
                // Cabelo em topete
                ctx.moveTo(-10, -123);
                ctx.quadraticCurveTo(-2, -135, 0, -132);
                ctx.quadraticCurveTo(5, -137, 10, -123);
                ctx.quadraticCurveTo(0, -118, -10, -123);
            }
        }
        ctx.closePath();
        ctx.fill();
    }

    isClicked(mx, my) { 
        const wx = mx + camera.x; 
        return wx > this.x - 30 && wx < this.x + 30 && my > this.y - 110 && my < this.y; 
    }

    die() {
        this.dead = true;
        shakeIntensity = 20; 
        explosionEffects.push(new ExplosionText(this.x, this.y - 80)); 
        for(let i=0; i<80; i++) { 
            particles.push(new Particle(this.x, this.y-40, 'blood')); 
            if(i%4===0) particles.push(new Particle(this.x, this.y-40, 'bone')); 
        }
        entities.push(new Chandelier(this.x, this.y, this.name));
    }
}

class Chandelier {
    constructor(x, y, name) {
        this.x = x; 
        this.y = y; 
        this.name = name; 
        this.dead = false; 
        this.vx = 0; 
        this.vy = -5; 
        this.offsetY = 0;
    }
    serialize() { 
        return { 
            type: 'Chandelier', 
            x: this.x, 
            y: this.y, 
            name: this.name 
        }; 
    }
    update() { 
        this.offsetY += this.vy; 
        this.vy += 0.5; 
        if(this.offsetY > 0) { 
            this.offsetY = 0; 
            this.vy = 0; 
        } 
    }
    draw(ctx) {
        ctx.save(); 
        ctx.translate(this.x, this.y + this.offsetY);
        ctx.fillStyle = "#FFD700"; 
        ctx.strokeStyle = "#DAA520"; 
        ctx.lineWidth = 2;
        ctx.beginPath(); 
        ctx.moveTo(-10, 0); 
        ctx.lineTo(10, 0); 
        ctx.lineTo(2, -5); 
        ctx.lineTo(-2, -5); 
        ctx.fill(); 
        ctx.stroke();
        ctx.beginPath(); 
        ctx.moveTo(0, -5); 
        ctx.lineTo(0, -25); 
        ctx.stroke();
        ctx.beginPath(); 
        ctx.moveTo(-15, -15); 
        ctx.quadraticCurveTo(0, -10, 15, -15); 
        ctx.stroke();
        ctx.fillStyle = "#FFF"; 
        ctx.fillRect(-16, -20, 2, 5); 
        ctx.fillRect(14, -20, 2, 5); 
        ctx.fillRect(-1, -30, 2, 5);
        ctx.fillStyle = "orange"; 
        ctx.beginPath(); 
        ctx.arc(-15, -22, 2, 0, Math.PI*2); 
        ctx.fill(); 
        ctx.beginPath(); 
        ctx.arc(15, -22, 2, 0, Math.PI*2); 
        ctx.fill(); 
        ctx.beginPath(); 
        ctx.arc(0, -32, 2, 0, Math.PI*2); 
        ctx.fill();
        ctx.restore();

        // Nome no candelabro
        ctx.save(); 
        ctx.translate(this.x, this.y + this.offsetY - 40); 
        ctx.fillStyle = "#FFD700"; 
        ctx.font = "10px Arial"; 
        ctx.textAlign="center"; 
        ctx.fillText(this.name, 0, 0); 
        ctx.restore();
    }
    isClicked(mx, my) { 
        const wx = mx + camera.x; 
        const py = this.y + this.offsetY; 
        return Math.abs(wx - this.x) < 25 && Math.abs(my - py) < 40; 
    }
    die() { 
        this.dead = true; 
        shakeIntensity = 15;
        explosionEffects.push(new ExplosionText(this.x, this.y + this.offsetY - 40));
        for(let i=0; i<60; i++) particles.push(new Particle(this.x, this.y + this.offsetY, 'fire')); 
    }
}

class Particle {
    constructor(x, y, type) { 
        this.x = x; 
        this.y = y; 
        this.type = type; 
        this.vx = (Math.random()-0.5)*20; 
        this.vy = (Math.random()-0.5)*20; 
        this.life = 1.0; 
    }
    update() { 
        this.x += this.vx; 
        this.y += this.vy; 
        this.vx *= 0.95; 
        this.vy *= 0.95; 
        if (this.type === 'fire') { 
            this.vy -= 0.1; 
            this.life -= 0.02; 
        } else { 
            this.vy += 0.5; 
            this.life -= 0.03; 
        } 
    }
    draw(ctx) {
        ctx.save(); 
        ctx.globalAlpha = this.life; 
        ctx.translate(this.x, this.y);
        if(this.type === 'blood') { 
            ctx.fillStyle = "#32CD32"; 
            ctx.beginPath(); 
            ctx.arc(0,0,5,0,Math.PI*2); 
            ctx.fill(); 
        }
        else if (this.type === 'bone') { 
            ctx.fillStyle = "white"; 
            ctx.fillRect(-4,-2,8,4); 
        }
        else if (this.type === 'fire') { 
            ctx.fillStyle = Math.random() > 0.5 ? "#FF4500" : "#FFD700"; 
            ctx.beginPath(); 
            ctx.arc(0,0, 6+Math.random()*4, 0, Math.PI*2); 
            ctx.fill(); 
        }
        ctx.restore();
    }
}

function generateScenery() { 
    scenery = []; 
    for(let x = -500; x < worldWidth + 500; x += 200) scenery.push(new SceneryObject(x)); 
}

function updateWorldSize() { 
    const targetW = Math.max(width, entities.length * 100 + 1000); 
    if(targetW > worldWidth) { 
        worldWidth = targetW; 
        generateScenery(); 
    } 
}

function resize() { 
    width = window.innerWidth; 
    height = window.innerHeight; 
    canvas.width = width; 
    canvas.height = height; 
    if (worldWidth < width) worldWidth = width; 
    if (scenery.length === 0) generateScenery(); 
}

function restoreFromData(d) {
    if(d.entities) {
        entities = []; 
        d.entities.forEach(e => {
            if(e.type === 'Walker') entities.push(new Walker(e.x, e.name, e.gender, e.colors, e.zDepth));
            else if(e.type === 'Chandelier') entities.push(new Chandelier(e.x, e.y, e.name));
        });
        worldWidth = d.worldWidth || worldWidth;
    }
    generateScenery();
}

function restore() {
    if(!localStorage.getItem('ruaPdfState_v21')) { 
        localStorage.removeItem('ruaPdfState_v20'); 
        generateScenery(); 
    }
    else {
        try {
            const d = JSON.parse(localStorage.getItem('ruaPdfState_v21'));
            restoreFromData(d);
        } catch(e) { 
            console.error(e);
            generateScenery(); 
        }
    }
}

function loop() {
    if(shakeIntensity > 15) { 
        ctx.fillStyle = "white"; 
        ctx.fillRect(0,0,width,height); 
    } else { 
        ctx.fillStyle = "#87CEEB"; 
        ctx.fillRect(0,0,width,height); 
    }

    ctx.save(); 

    if (shakeIntensity > 0) {
        const dx = (Math.random() - 0.5) * shakeIntensity;
        const dy = (Math.random() - 0.5) * shakeIntensity;
        ctx.translate(dx, dy);
        shakeIntensity *= 0.9; 
    }

    ctx.translate(-camera.x, 0);

    scenery.forEach(s => s.draw(ctx));
    const groundY = height - GROUND_HEIGHT; 
    const sidewalkH = GROUND_HEIGHT * SIDEWALK_RATIO;
    ctx.fillStyle = "#bdc3c7"; 
    ctx.fillRect(0, groundY, worldWidth, sidewalkH);
    ctx.fillStyle = "#95a5a6"; 
    ctx.fillRect(0, groundY + sidewalkH, worldWidth, 10);
    ctx.fillStyle = "#555"; 
    ctx.fillRect(0, groundY + sidewalkH, worldWidth, GROUND_HEIGHT - sidewalkH);
    ctx.fillStyle = "#fff"; 
    for(let x=0; x<worldWidth; x+=120) ctx.fillRect(x, groundY + sidewalkH + 60, 60, 10);

    if (Math.random() < 0.008 && traffic.length < 8) traffic.push(new Car());
    for (let i = traffic.length - 1; i >= 0; i--) { 
        traffic[i].update(); 
        if (traffic[i].isOffScreen()) traffic.splice(i, 1); 
    }

    const all = [...entities, ...traffic, ...particles]; 
    all.sort((a,b) => (a.y || 0) - (b.y || 0));
    all.forEach(obj => { 
        if(obj.update) obj.update(); 
        if(obj.draw) obj.draw(ctx); 
    });

    for(let i = explosionEffects.length - 1; i >= 0; i--) {
        const ex = explosionEffects[i];
        ex.update();
        ex.draw(ctx);
        if(ex.life <= 0) explosionEffects.splice(i, 1);
    }

    entities = entities.filter(e => !e.dead); 
    particles = particles.filter(p => p.life > 0);
    ctx.restore();

    const pop = entities.filter(e => e instanceof Walker).length;
    updateCrowdUI(pop);

    statsEl.innerText = `Rodinha para scroll | Clique para explodir`;

    requestAnimationFrame(loop);
}

pdfInput.addEventListener('change', (e) => {
    const files = e.target.files; 
    if(!files) return;
    for(let i=0; i<files.length; i++) {
        const name = files[i].name.replace(/\.[^/.]+$/, "");
        // Aqui dá pra plugar gênero que vem do PDF se você tiver em outro lugar.
        // Por enquanto segue aleatório, mas a classe já respeita 'male' / 'female'.
        const gender = Math.random() > 0.5 ? 'female' : 'male';
        const sx = camera.x + 100 + Math.random()*(width-200); 
        entities.push(new Walker(sx, name, gender));
    }
    updateWorldSize(); 
    saveGame(); 
    pdfInput.value = '';
});

canvas.addEventListener('wheel', (e) => { 
    camera.x += e.deltaY * 0.2; 
    camera.x = Math.max(0, Math.min(camera.x, worldWidth - width)); 
});

canvas.addEventListener('mousedown', (e) => {
    camera.isDragging = true; 
    camera.lastMouseX = e.clientX; 
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left; 
    const my = e.clientY - rect.top;
    for(let i=entities.length-1; i>=0; i--) { 
        if(entities[i].isClicked(mx, my)) { 
            entities[i].die(); 
            saveGame(); 
            break; 
        } 
    }
});

window.addEventListener('mouseup', () => camera.isDragging = false);

window.addEventListener('mousemove', (e) => { 
    if(camera.isDragging) { 
        camera.x -= (e.clientX - camera.lastMouseX); 
        camera.lastMouseX = e.clientX; 
        camera.x = Math.max(0, Math.min(camera.x, worldWidth - width)); 
    } 
});

jsonInput.addEventListener('change', (e) => {
    const file = e.target.files[0]; 
    if (!file) return; 
    const reader = new FileReader();
    reader.onload = (event) => { 
        try { 
            restoreFromData(JSON.parse(event.target.result)); 
            showNotification("Carregado!"); 
        } catch (err) { 
            alert("Erro no JSON"); 
        } 
    };
    reader.readAsText(file); 
    jsonInput.value = '';
});

window.resetGame = function() { 
    localStorage.removeItem('ruaPdfState_v21'); 
    location.reload(); 
};

window.addEventListener('resize', resize);
resize(); 
restore(); 
loop();
