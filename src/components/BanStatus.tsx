"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BAN_MASCOT } from "./ban-mascot";

type Ban = { reason: string; avatar: string | null };
type Ctx = CanvasRenderingContext2D;

const W = 120;
const H = 134;
const LOOP = 7200;
const BG = "#18142C";
const INK = "#141024";
const SLIME = "#4CE04A";
const DARK_SLIME = "#1FA83B";
const BRIGHT_SLIME = "#B6FF72";

const FONT: Record<string, string[]> = {
  B: ["11110", "11011", "11011", "11110", "11011", "11011", "11110"],
  A: ["01110", "11011", "11011", "11111", "11011", "11011", "11011"],
  N: ["11001", "11001", "11101", "11111", "11011", "11011", "11011"],
  E: ["11111", "11000", "11000", "11110", "11000", "11000", "11111"],
  D: ["11110", "11011", "11011", "11011", "11011", "11011", "11110"],
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

function defaultAvatar(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const c = canvas.getContext("2d")!;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const sum = x + y;
      rect(c, x, y, 1, 1, sum < 20 ? "#FF4FA3" : sum < 43 ? "#7B3FD1" : "#2EC7FF");
    }
  }
  const pixels = [[5,3,6,2],[4,5,8,4],[5,9,6,1],[5,11,6,1],[3,12,10,4]];
  for (const [x,y,w,h] of pixels) rect(c, x * 2, y * 2, w * 2, h * 2, "#FFF8EC");
  return canvas;
}

function mascot(c: Ctx, x: number, y: number) {
  c.fillStyle = INK;
  for (const [px, py, w, h, color] of BAN_MASCOT) {
    c.fillStyle = color;
    c.fillRect(Math.round(x) + px, Math.round(y) + py, w, h);
  }
}

/** Draw a big cartoon mallet. Angle 0 points up; positive angles turn clockwise. */
function hammer(c: Ctx, x: number, y: number, angle: number) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.rotate(angle);
  rect(c, -3, -27, 6, 32, INK);
  rect(c, -2, -27, 4, 30, "#E8AA52");
  rect(c, -2, -27, 1, 30, "#FFE19A");
  rect(c, -2, -3, 4, 6, "#7B61D9");
  rect(c, -15, -36, 30, 16, INK);
  rect(c, -13, -38, 26, 20, INK);
  rect(c, -13, -35, 26, 14, "#4CC9F0");
  rect(c, -11, -36, 22, 16, "#4CC9F0");
  rect(c, -13, -35, 5, 14, "#FFD23F");
  rect(c, 8, -35, 5, 14, "#FFD23F");
  rect(c, -7, -34, 14, 2, "#B8F0FF");
  rect(c, -11, -23, 22, 2, "#288BC4");
  c.restore();
}

const AV_X = 67;
const AV_Y = 34;
const AV = 32;

function drawAvatar(c: Ctx, avatar: HTMLCanvasElement, squish: number) {
  const height = Math.max(6, Math.round(lerp(AV, 6, squish)));
  const width = Math.round(lerp(AV, 44, squish));
  const x = Math.round(AV_X + AV / 2 - width / 2);
  const y = AV_Y + AV - height;
  rect(c, x - 1, y - 1, width + 2, height + 2, "#FFF8EC");
  c.drawImage(avatar, 0, 0, AV, AV, x, y, width, height);
}

function star(c: Ctx, x: number, y: number, color: string, scale = 1) {
  const rows = ["..#..", "..#..", "#####", ".###.", ".#.#."];
  rows.forEach((line, yy) => line.split("").forEach((bit, xx) => {
    if (bit === "#") rect(c, x + (xx - 2) * scale, y + (yy - 2) * scale, scale, scale, color);
  }));
}

const BONK: Record<string, string[]> = {
  B: ["110", "101", "110", "101", "110"],
  O: ["010", "101", "101", "101", "010"],
  N: ["101", "111", "111", "111", "101"],
  K: ["101", "101", "110", "101", "101"],
};

function drawBonk(c: Ctx, age: number) {
  const puff = [[-10,0,7],[-5,-5,8],[3,-6,8],[10,-1,7],[5,4,7],[-4,4,7]] as const;
  for (const [x,y,r] of puff) {
    c.fillStyle = INK;
    c.beginPath(); c.arc(65 + x, 14 + y, r + 1, 0, Math.PI * 2); c.fill();
  }
  for (const [x,y,r] of puff) {
    c.fillStyle = "#FFF8EC";
    c.beginPath(); c.arc(65 + x, 14 + y, r, 0, Math.PI * 2); c.fill();
  }
  "BONK".split("").forEach((letter, i) => {
    BONK[letter].forEach((line, y) => line.split("").forEach((bit, x) => {
      if (bit === "1") rect(c, 50 + i * 8 + x * 2, 10 + y * 2, 2, 2, "#6B35B5");
    }));
  });
  const p = Math.min(1, age / 500);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i / 5) * Math.PI;
    star(c, 83 + Math.cos(a) * (13 + p * 17), 57 + Math.sin(a) * (9 + p * 15), i % 2 ? "#FFD23F" : "#FFF8EC");
  }
}

const LETTERS: { x: number; y: number; col: number; row: number }[] = [];
"BANNED".split("").forEach((letter, index) => {
  FONT[letter].forEach((line, row) => {
    line.split("").forEach((bit, col) => {
      if (bit === "1") {
        for (let yy = 0; yy < 3; yy++) {
          for (let xx = 0; xx < 3; xx++) {
            const x = 7 + (index * 18) + col * 3 + xx;
            const y = 98 + row * 3 + yy;
            LETTERS.push({ x, y, col: x, row: row * 3 + yy });
          }
        }
      }
    });
  });
});

function drawSlime(c: Ctx, since: number) {
  // Green slime drops form the letters.
  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      rect(c, p.x, p.y + 1, 1, 1, INK);
      rect(c, p.x + 1, p.y, 1, 1, INK);
    } else if (since > arrival - 550 && p.x % 3 === 1 && p.row % 3 === 0) {
      const progress = clamp((since - (arrival - 550)) / 550);
      const x = lerp(85 + ((p.x % 7) - 3), p.x, progress);
      const y = lerp(70, p.y, progress * progress);
      rect(c, x, y, 2, 3, SLIME);
    }
  }

  [7,10,31,43,58,73,76,88,103].forEach((x, i) => {
    const p = clamp((since - 1900 - i * 60) / 1200);
    const length = Math.round(p * (3 + ((i * 5) % 7)));
    if (length > 0) {
      rect(c, x, 119, 2, length, DARK_SLIME);
      rect(c, x, 119, 1, Math.max(1, length - 1), SLIME);
      rect(c, x, 119 + length, 2, 1, SLIME);
    }
    if (since > 2000) {
      const fall = ((since - 2000 + i * 230) % 1600) / 1600;
      if (fall > .55) {
        rect(c, x, 124 + (fall - .55) * 19, 1, 2, SLIME);
      }
    }
  });

  for (const p of LETTERS) {
    const arrival = 750 + (p.x / W) * 650 + p.row * 42;
    if (since >= arrival) {
      rect(c, p.x, p.y, 1, 1, p.row === 0 ? BRIGHT_SLIME : p.row >= 19 ? DARK_SLIME : SLIME);
    }
  }
}

function circle(c: Ctx, x: number, y: number, radius: number, color: string) {
  c.fillStyle=color;
  c.beginPath();
  c.arc(Math.round(x),Math.round(y),Math.max(.1,radius),0,Math.PI*2);
  c.fill();
}

function pixelLabel(c: Ctx, text: string, x: number, y: number, color="#FFF8EC", size=10) {
  c.save();
  c.font="bold "+size+"px monospace";
  c.textAlign="center";
  c.lineJoin="round";
  c.lineWidth=3;
  c.strokeStyle=INK;
  c.strokeText(text,Math.round(x),Math.round(y));
  c.fillStyle=color;
  c.fillText(text,Math.round(x),Math.round(y));
  c.restore();
}

function flyingAvatar(c: Ctx, avatar: HTMLCanvasElement, x: number, y: number, size: number, angle: number) {
  c.save();
  c.translate(Math.round(x),Math.round(y));
  c.rotate(angle);
  c.fillStyle=INK;
  c.fillRect(-size/2-2,-size/2-2,size+4,size+4);
  c.fillStyle="#FFF8EC";
  c.fillRect(-size/2-1,-size/2-1,size+2,size+2);
  c.drawImage(avatar,-size/2,-size/2,size,size);
  c.restore();
}

function confetti(c: Ctx, x: number, y: number, age: number, count=16) {
  if(age<0||age>1400)return;
  const p=age/1000;
  const colors=["#FF4FA3","#FFD23F","#2EC7FF","#4CE07A","#B65CFF","#FFF8EC"];
  for(let i=0;i<count;i++){
    const a=(i*2.399)%(Math.PI*2);
    const speed=18+(i%5)*9;
    const xx=x+Math.cos(a)*speed*p;
    const yy=y+Math.sin(a)*speed*p+18*p*p;
    rect(c,xx,yy,i%3===0?3:2,i%3===0?2:3,colors[i%colors.length]);
  }
}

type BanVariant="hammer"|"cannon"|"castle";
const BAN_VARIANTS: readonly BanVariant[]=["hammer","cannon","castle"];

function drawCannon(c: Ctx, avatar: HTMLCanvasElement, elapsed: number) {
  const t=Math.floor(elapsed/60)*60%LOOP;
  c.imageSmoothingEnabled=false;
  rect(c,0,0,W,H,"#100D29");
  for(let i=0;i<25;i++){
    const x=(i*47+9)%116+2,y=(i*29+5)%73+2;
    rect(c,x,y,1,1,(i+Math.floor(t/350))%5===0?"#FFF8EC":"#8275B8");
  }
  // A friendly ringed planet and crescent moon.
  circle(c,98,66,10,"#B65CFF");
  rect(c,90,61,8,2,"#D6A0FF");
  rect(c,91,70,13,2,"#8D45D1");
  c.save();c.strokeStyle="#FFD23F";c.lineWidth=2;
  c.beginPath();c.ellipse(98,66,18,4,-.25,0,Math.PI*2);c.stroke();c.restore();
  circle(c,21,18,8,"#FFF0B5");
  circle(c,25,15,7,"#100D29");
  circle(c,62,12,3,"#2EC7FF");

  rect(c,0,87,W,7,"#393052");
  rect(c,0,87,W,1,"#75649C");
  for(let i=0;i<8;i++)rect(c,5+i*16,90,7,1,"#52456F");

  const launch=1650;
  const x=34,y=69;
  const recoil=t>=launch&&t<launch+450?Math.round(5*(1-(t-launch)/450)):0;
  let lift=0;
  if(t>=700&&t<launch)lift=(Math.floor(t/90)%2)?1:0;

  if(t<1000){
    const p=clamp((t-450)/550);
    flyingAvatar(c,avatar,lerp(73,48,p),lerp(64,47,p)-Math.sin(p*Math.PI)*14,22,p*1.5);
  }

  c.save();
  c.translate(x-recoil+lift,y);
  c.rotate(-.58);
  rect(c,-18,-11,38,22,INK);
  rect(c,-17,-9,35,18,"#5B7CFF");
  rect(c,-15,-8,32,4,"#8DA6FF");
  rect(c,-6,-10,5,20,"#FF4FA3");
  rect(c,15,-13,9,26,INK);
  rect(c,16,-11,5,22,"#FFD23F");
  rect(c,21,-10,3,20,"#141024");
  c.restore();

  circle(c,x-recoil-2,82,11,INK);
  circle(c,x-recoil-2,82,9,"#FF8A2B");
  circle(c,x-recoil-2,82,6,"#E8AA52");
  rect(c,x-recoil-8,81,13,2,"#754627");
  rect(c,x-recoil-3,76,2,13,"#754627");
  circle(c,x-recoil-2,82,2,INK);

  // The mascot lights a little cartoon fuse.
  mascot(c,3,59+(t>=launch&&t<2100?-4:0));
  const fuseX=x-recoil-13,fuseY=y+8;
  rect(c,fuseX-5,fuseY,6,2,"#FFF8EC");
  if(t>=250&&t<launch){
    const p=clamp((t-250)/1400);
    const fx=lerp(fuseX-7,fuseX+8,p),fy=lerp(fuseY,fuseY-3,p);
    star(c,fx,fy,Math.floor(t/120)%2?"#FFD23F":"#FFF8EC",.7);
  }

  if(t>=launch){
    const age=t-launch;
    const p=clamp(age/1500);
    const sx=53,sy=56;
    const ax=lerp(sx,91,p);
    const ay=lerp(sy,37,p)-Math.sin(p*Math.PI)*25;
    if(p<1){
      for(let i=1;i<=7;i++){
        const q=clamp(p-i*.045);
        const tx=lerp(sx,91,q),ty=lerp(sy,37,q)-Math.sin(q*Math.PI)*25;
        circle(c,tx,ty,Math.max(1,4-i*.4),["#FF4FA3","#FF8A2B","#FFD23F","#4CE07A","#2EC7FF","#5B7CFF","#B65CFF"][i-1]);
      }
      flyingAvatar(c,avatar,ax,ay,Math.round(lerp(22,18,p)),p*Math.PI*4);
    }else{
      const orbit=(age-1500)/900;
      flyingAvatar(c,avatar,91+Math.cos(orbit)*5,37+Math.sin(orbit)*4,18,Math.sin(orbit)*.3);
    }
    confetti(c,sx,sy,age);
    if(age<1100){
      const puff=Math.min(1,age/150);
      for(let i=0;i<4;i++)circle(c,sx-7+i*5,sy+2+(i%2)*4,(6+(i%2)*2)*puff*(age>800?1-(age-800)/300:1),"#FFF8EC");
      pixelLabel(c,"ZOOM!",47,35,"#FFD23F",13);
    }else if(age>1500){
      if(age<2600)pixelLabel(c,"WHEEE!",54,25,"#2EC7FF",11);
    }
  }
  if(t>=launch)drawSlime(c,t-launch);
}

function lava(c: Ctx,t:number) {
  rect(c,39,73,81,22,"#FF8A2B");
  for(let x=39;x<W;x++){
    const y=Math.round(72+Math.sin(x*.18+t/300)*1.5);
    rect(c,x,y,1,4,"#FFD23F");
  }
  for(let i=0;i<6;i++){
    const x=44+((i*17+Math.floor(t/150))%72);
    const y=79+(i%3)*5;
    rect(c,x,y,9,2,i%2?"#FFB13B":"#FF6F61");
  }
  for(let i=0;i<3;i++){
    const p=((t/1100)+i/3)%1;
    circle(c,49+i*27,83-p*7,1+p*2,"#FFE28A");
  }
  rect(c,39,92,81,3,"#75466F");
}

function drawCastle(c: Ctx, avatar: HTMLCanvasElement, elapsed: number) {
  const t=Math.floor(elapsed/60)*60%LOOP;
  c.imageSmoothingEnabled=false;
  rect(c,0,0,W,H,"#29204C");
  circle(c,101,17,9,"#FFE9A8");
  for(let i=0;i<2;i++){
    const x=62+i*32+Math.sin(t/1200+i)*3,y=30+i*15;
    rect(c,x,y,20,4,"#514178");rect(c,x+4,y-3,11,4,"#514178");
  }

  // Castle tower with a small ledge over the lava pit.
  rect(c,3,22,36,73,INK);
  rect(c,5,23,32,70,"#9B8BC4");
  rect(c,5,23,6,70,"#B7A9DC");
  for(let row=0;row<9;row++){
    const y=27+row*8;
    rect(c,5,y,32,1,"#70629C");
    for(let col=0;col<3;col++)rect(c,9+col*12+(row%2)*5,y-7,1,7,"#70629C");
  }
  rect(c,1,18,44,7,INK);
  rect(c,2,19,42,4,"#B7A9DC");
  for(const x of [1,15,29,37]){rect(c,x,13,8,8,INK);rect(c,x+1,14,6,7,"#B7A9DC");}
  rect(c,17,36,10,15,INK);rect(c,19,38,6,11,"#FFD23F");rect(c,21,38,2,11,INK);
  rect(c,14,73,14,22,INK);rect(c,16,75,10,20,"#45335F");
  rect(c,10,3,2,12,"#FFF8EC");
  rect(c,12,3,12,6,"#FF4FA3");rect(c,23,4+Math.floor(t/250)%2,3,4,"#FF4FA3");
  rect(c,37,27,28,5,INK);
  rect(c,37,27,27,3,"#E8AA52");
  rect(c,39,32,4,6,"#754627");
  rect(c,55,76,0,0,INK);

  rect(c,36,70,5,25,INK);
  rect(c,117,65,3,30,"#75466F");
  lava(c,t);

  const jump=1050,impact=2250;
  if(t<jump){
    const p=clamp(t/850);
    const x=lerp(43,57,p);
    const wobble=t>750?Math.sin(t/65)*.22:0;
    flyingAvatar(c,avatar,x,18,16,wobble);
    if(t>550)pixelLabel(c,"!",78,22,"#FFD23F",13);
  }else if(t<impact){
    const p=clamp((t-jump)/(impact-jump));
    const x=lerp(57,81,p);
    const y=lerp(18,69,p*p)-Math.sin(p*Math.PI)*9;
    flyingAvatar(c,avatar,x,y-5,18,p*Math.PI*2);
    pixelLabel(c,"WHOOPS!",83,25,"#FFF8EC",11);
  }else{
    const age=t-impact;
    const bob=Math.sin(age/240)*2;
    // The avatar safely floats in a colorful inflatable swim ring.
    c.save();
    c.beginPath();c.rect(39,0,81,76);c.clip();
    flyingAvatar(c,avatar,81,65+bob-(age<450?Math.sin(age/450*Math.PI)*12:0),18,Math.sin(age/400)*.12);
    c.restore();

    c.fillStyle=INK;c.beginPath();c.ellipse(81,75+bob/2,16,6,0,0,Math.PI*2);c.fill();
    c.fillStyle="#2EC7FF";c.beginPath();c.ellipse(81,74+bob/2,14,4,0,0,Math.PI*2);c.fill();
    for(const dx of [-9,8])rect(c,81+dx-2,71+bob/2,4,6,"#FFF8EC");
    rect(c,76,73+bob/2,10,2,"#FF4FA3");

    if(age<1200){
      const p=age/1200;
      for(let i=0;i<12;i++){
        const vx=(i-5.5)*5.3;
        const vy=65+(i%4)*13;
        const sec=age/1000;
        const xx=81+vx*sec;
        const yy=72-vy*sec+75*sec*sec;
        if(yy<=74&&xx>41)circle(c,xx,yy,2+(i%2),i%2?"#FFD23F":"#FFB13B");
      }
      if(p<.85)pixelLabel(c,"SPLOOSH!",79,35,"#FFE28A",12);
    }else{
      pixelLabel(c,"Nice and bouncy!",78,39,"#FFF8EC",9);
    }
    drawSlime(c,age);
  }

  // Cheerful mascot watching from the castle doorway.
  mascot(c,7,65);
}

function draw(c: Ctx, avatar: HTMLCanvasElement, elapsed: number, variant: BanVariant = "hammer") {
  if(variant==="cannon")return drawCannon(c,avatar,elapsed);
  if(variant==="castle")return drawCastle(c,avatar,elapsed);

  const t = Math.floor(elapsed / 60) * 60 % LOOP;
  c.imageSmoothingEnabled = false;
  rect(c, 0, 0, W, H, BG);

  const stars = [[7,8,"#B65CFF"],[111,9,"#2EC7FF"],[12,78,"#FFD23F"],[112,77,"#4CE07A"],[57,5,"#FF4FA3"],[3,42,"#2EC7FF"]] as const;
  for (const [x,y,color] of stars) {
    rect(c, x, y, 1, 3, color);
    rect(c, x - 1, y + 1, 3, 1, color);
  }
  rect(c, 3, 73, 114, 1, "#393052");
  rect(c, 8, 74, 102, 1, "#29213F");

  const hit = t >= 1850;
  const since = t - 1850;
  let squish = 0;
  if (hit) {
    if (since < 180) squish = clamp(since / 180);
    else if (since < 400) squish = 1 - .18 * ((since - 180) / 220);
    else squish = .82 + .18 * clamp((since - 400) / 200);
  }
  // Reset the hammer and avatar together at the start of each loop.
  drawAvatar(c, avatar, squish);

  let hx = 32, hy = 57, angle = -.25;
  let mx = 12, my = 43;
  if (t < 650) {
    my += Math.floor(t / 300) % 2;
  } else if (t < 1500) {
    const p = clamp((t - 650) / 850);
    hx = lerp(32, 40, p);
    hy = lerp(57, 65, p);
    angle = lerp(-.25, .65, p);
    mx = lerp(12, 24, p);
  } else if (t < 1850) {
    const p = clamp((t - 1500) / 350);
    hx = lerp(40, 55, p * p);
    hy = lerp(65, 68, p * p);
    angle = lerp(.65, 1.43, p * p);
    mx = lerp(24, 32, p);
  } else if (t < 2500) {
    mx = 32;
    hx = 55;
    hy = lerp(68, 71, squish);
    angle = lerp(1.43, 2.05, squish);
  } else if (t < 3200) {
    const p = clamp((t - 2500) / 700);
    mx = lerp(32, 12, p);
    hx = lerp(55, 32, p);
    hy = lerp(71, 57, p);
    angle = lerp(2.05, -.25, p);
  } else {
    my += Math.floor(t / 400) % 2;
  }

  mascot(c, mx, my);
  const shoulderX = mx + 21, shoulderY = my + 14;
  const steps = Math.max(Math.abs(hx - shoulderX), Math.abs(hy - shoulderY), 1);
  for (let i = 0; i <= steps; i++) rect(c, lerp(shoulderX, hx, i / steps) - 1, lerp(shoulderY, hy, i / steps) - 1, 3, 3, INK);
  for (let i = 0; i <= steps; i++) rect(c, lerp(shoulderX, hx, i / steps), lerp(shoulderY, hy, i / steps), 1, 1, "#FFD23F");
  hammer(c, hx, hy, angle);
  rect(c, hx - 1, hy - 1, 3, 3, "#FFD23F");

  if (!hit) return;
  if (since < 1500) {
    drawBonk(c, since);
  } else {
    for (let i = 0; i < 3; i++) {
      const a = since / 450 + i * Math.PI * 2 / 3;
      star(c, 83 + Math.cos(a) * 18, 51 + Math.sin(a) * 4, "#FFD23F");
    }
  }

  drawSlime(c, since);
}

function BanDialog({ ban, onSignedOut }: { ban: Ban; onSignedOut: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [variant] = useState<BanVariant>(() => BAN_VARIANTS[Math.floor(Math.random() * BAN_VARIANTS.length)]);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = canvas.getContext("2d");
    if (!c) return;
    let avatar = defaultAvatar();
    let active = true;
    let frame = 0;
    const start = performance.now();
    if (ban.avatar) {
      const img = new Image();
      img.onload = () => {
        if (!active || !img.naturalWidth || !img.naturalHeight) return;
        const small = document.createElement("canvas");
        small.width = AV;
        small.height = AV;
        const sc = small.getContext("2d");
        if (!sc) return;
        sc.imageSmoothingEnabled = false;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        sc.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AV, AV);
        avatar = small;
      };
      img.src = ban.avatar;
    }
    let last = -1;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const step = Math.floor(elapsed / 60);
      if (step !== last) {
        draw(c, avatar, elapsed, variant);
        last = step;
      }
      frame = window.requestAnimationFrame(tick);
    };
    draw(c, avatar, 0, variant);
    frame = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, [ban.avatar]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const changed: { element: HTMLElement; inert: boolean }[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child instanceof HTMLElement && child !== dialog && child.tagName !== "SCRIPT") {
        changed.push({ element: child, inert: child.inert });
        child.inert = true;
      }
    }
    const pauseMedia = () => document.querySelectorAll<HTMLMediaElement>("video,audio").forEach((media) => media.pause());
    pauseMedia();
    document.addEventListener("play", pauseMedia, true);
    dialog.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      if (event.key === "Tab") {
        event.preventDefault();
        const button = dialog.querySelector<HTMLButtonElement>("button");
        (button ?? dialog).focus();
      }
    };
    document.addEventListener("keydown", trap, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      for (const { element, inert } of changed) element.inert = inert;
      document.removeEventListener("play", pauseMedia, true);
      document.removeEventListener("keydown", trap, true);
    };
  }, []);

  async function signOut() {
    setLeaving(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error();
      onSignedOut();
      window.location.assign("/");
    } catch {
      setError("Couldn't sign out. Please try again.");
      setLeaving(false);
    }
  }

  return createPortal(
    <div className="ban-overlay" ref={dialogRef} role="alertdialog" aria-modal="true" aria-label="BANNED" tabIndex={-1}>
      <div className="ban-panel">
        <div className="ban-brand" aria-hidden="true">
          {"someplace".split("").map((letter, i) => (
            <span key={i} style={{ color: ["#FF4FA3","#FF8A2B","#FFD23F","#4CE07A","#2EC7FF","#5B7CFF","#B65CFF","#FF4FA3","#2EC7FF"][i] }}>{letter}</span>
          ))}
        </div>
        <canvas ref={canvasRef} data-ban-variant={variant} className="ban-canvas" width={W} height={H} role="img" aria-label="BANNED" />
        {ban.reason.trim() ? <p className="ban-reason">{ban.reason}</p> : null}
        <button type="button" className="ban-signout" onClick={() => void signOut()} disabled={leaving}>Sign out</button>
        {error ? <p className="ban-reason" role="status">{error}</p> : null}
      </div>
    </div>,
    document.body,
  );
}

export function BanStatus() {
  const [ban, setBan] = useState<Ban | null>(null);

  useEffect(() => {
    let active = true;
    let running = false;
    let queued = false;

    async function check() {
      if (!active) return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        const response = await fetch("/api/ban-status", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { banned?: boolean; reason?: string; avatar?: string | null };
        if (!active) return;
        if (data.banned) {
          const next = { reason: data.reason ?? "", avatar: data.avatar ?? null };
          setBan((previous) => previous && previous.reason === next.reason && previous.avatar === next.avatar ? previous : next);
        } else {
          setBan((previous) => {
            if (previous) window.setTimeout(() => window.location.reload(), 0);
            return null;
          });
        }
      } catch {
        // Keep the current screen while offline.
      } finally {
        running = false;
        if (queued && active) {
          queued = false;
          void check();
        }
      }
    }

    const visible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const trigger = () => void check();
    void check();
    const interval = window.setInterval(visible, 4000);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    window.addEventListener("pageshow", trigger);
    window.addEventListener("someplace-check-ban", trigger);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
      window.removeEventListener("pageshow", trigger);
      window.removeEventListener("someplace-check-ban", trigger);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  return ban ? <BanDialog ban={ban} onSignedOut={() => setBan(null)} /> : null;
}
