"use client";

import { useEffect, useRef } from "react";

export function BackgroundScene({ scene, fixed = false }: { scene: string; fixed?: boolean }) {
  const ref=useRef<HTMLCanvasElement|null>(null);
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas||scene==="none")return;
    const ctx=canvas.getContext("2d");
    if(!ctx)return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seed=42;
    const rand=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
    const particles=Array.from({length:90},()=>({x:rand(),y:rand(),z:.3+rand()*.7,p:rand()*6.28}));
    const buildings=Array.from({length:24},(_,i)=>({x:i/24,h:.18+rand()*.32,c:i%2}));
    let w=1,h=1,frame=0,last=0;
    const resize=()=>{
      const rect=canvas.getBoundingClientRect();
      w=Math.max(1,Math.round(rect.width/2));h=Math.max(1,Math.round(rect.height/2));
      canvas.width=w;canvas.height=h;
    };
    resize();
    const draw=(time:number)=>{
      const t=reduced?0:time/1000;
      ctx.clearRect(0,0,w,h);
      if(scene==="starfield"){
        ctx.fillStyle="#090c25";ctx.fillRect(0,0,w,h);
        for(const p of particles){
          ctx.globalAlpha=.35+.65*Math.abs(Math.sin(t*p.z+p.p));
          ctx.fillStyle=p.z>.8?"#b8d8ff":"#ffffff";
          const x=((p.x+t*.008*p.z)%1)*w;
          ctx.fillRect(Math.round(x),Math.round(p.y*h),p.z>.8?2:1,p.z>.8?2:1);
        }
      }else if(scene==="rain"){
        ctx.fillStyle="#142333";ctx.fillRect(0,0,w,h);
        ctx.strokeStyle="#9ec9e8";ctx.lineWidth=1;
        for(const p of particles){
          const y=((p.y+t*.55*p.z)%1)*h,x=((p.x-t*.04*p.z+1)%1)*w;
          ctx.globalAlpha=.25+.5*p.z;
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-2,y+6+8*p.z);ctx.stroke();
        }
      }else if(scene==="snow"){
        ctx.fillStyle="#203b59";ctx.fillRect(0,0,w,h);
        ctx.fillStyle="#f4f8ff";
        for(const p of particles){
          const y=((p.y+t*.06*p.z)%1)*h;
          const x=(p.x+Math.sin(t*.7+p.p)*.018)*w;
          ctx.globalAlpha=.4+.6*p.z;
          const s=p.z>.75?3:p.z>.5?2:1;
          ctx.fillRect(Math.round(x),Math.round(y),s,s);
        }
      }else if(scene==="aurora"){
        ctx.fillStyle="#08192b";ctx.fillRect(0,0,w,h);
        const colors=["#31e6a1","#39b8e8","#a76cf5"];
        colors.forEach((c,k)=>{
          for(let x=0;x<w;x+=3){
            const y=h*(.2+k*.13)+Math.sin(x/w*5+t*.45+k*1.8)*h*.07+Math.sin(x/w*11-t*.3)*h*.025;
            const g=ctx.createLinearGradient(0,y-h*.1,0,y+h*.2);
            g.addColorStop(0,"transparent");g.addColorStop(.5,c);g.addColorStop(1,"transparent");
            ctx.globalAlpha=.32;ctx.fillStyle=g;ctx.fillRect(x,y-h*.1,3,h*.3);
          }
        });
      }else if(scene==="city"){
        const g=ctx.createLinearGradient(0,0,0,h);
        g.addColorStop(0,"#19113f");g.addColorStop(.65,"#65366f");g.addColorStop(1,"#cf6488");
        ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
        ctx.fillStyle="#ffd58a";ctx.beginPath();ctx.arc(w*.78,h*.2,Math.max(8,w*.06),0,Math.PI*2);ctx.fill();
        for(const p of particles.slice(0,30)){ctx.globalAlpha=.5+.4*Math.sin(t+p.p)**2;ctx.fillStyle="#fff";ctx.fillRect(Math.floor(p.x*w),Math.floor(p.y*h*.5),1,1);}
        ctx.globalAlpha=1;
        buildings.forEach((b,i)=>{
          const x=Math.floor(b.x*w),bw=Math.ceil(w/24)+1,bh=Math.floor(b.h*h),y=h-bh;
          ctx.fillStyle=b.c?"#17132f":"#221a40";ctx.fillRect(x,y,bw,bh);
          for(let yy=y+5;yy<h-3;yy+=7)for(let xx=x+3;xx<x+bw-3;xx+=5){
            const n=(i*17+Math.floor(yy)*3+Math.floor(xx)+Math.floor(t*.4+i)%3)%5;
            if(n===0||n===2){ctx.fillStyle=i%3===0?"#ff6fcf":"#5ce1e6";ctx.fillRect(xx,yy,2,3);}
          }
        });
      }
      ctx.globalAlpha=1;
    };
    const loop=(time:number)=>{
      if(time-last>40){draw(time);last=time;}
      frame=requestAnimationFrame(loop);
    };
    draw(0);
    const observer=new ResizeObserver(()=>{resize();draw(last);});
    observer.observe(canvas);
    if(!reduced)frame=requestAnimationFrame(loop);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();};
  },[scene]);
  if(scene==="none")return null;
  return <canvas ref={ref} className={"personal-scene"+(fixed?" fixed":"")} data-scene={scene} aria-hidden="true"/>;
}

export function useCursorTrail(trail:string){
  useEffect(()=>{
    if(!trail||trail==="none"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    let last=0,index=0;
    const elements=new Set<HTMLElement>();
    const onMove=(e:PointerEvent)=>{
      const now=performance.now();
      if(now-last<35)return;
      last=now;index++;
      const el=document.createElement("span");
      el.className="personal-trail trail-"+trail;
      el.setAttribute("aria-hidden","true");
      el.style.left=e.clientX+"px";el.style.top=e.clientY+"px";
      if(trail==="rainbow")el.style.background="hsl("+(index*18%360)+" 95% 60%)";
      if(trail==="petals")el.textContent=index%2?"✿":"❀";
      if(trail==="lightning")el.textContent="ϟ";
      document.body.appendChild(el);elements.add(el);
      setTimeout(()=>{el.remove();elements.delete(el);},700);
    };
    window.addEventListener("pointermove",onMove,{passive:true});
    window.addEventListener("pointerdown",onMove,{passive:true});
    return()=>{
      window.removeEventListener("pointermove",onMove);
      window.removeEventListener("pointerdown",onMove);
      elements.forEach(el=>el.remove());
    };
  },[trail]);
}
