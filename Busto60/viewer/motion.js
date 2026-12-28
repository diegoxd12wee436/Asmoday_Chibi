/* Standalone viewer. The native Pets atlas is never altered by this engine.
 * GPU interpolation from bidirectional estimated optical-flow fields and actual artwork.
 */
'use strict';
const cvs=document.getElementById('pet'), caption=document.getElementById('cap'), stat=document.getElementById('status');
const buttons=document.getElementById('controls'), m=window.ASMODAY_MANIFEST;
const LABELS={'idle':'Reposo','waving':'Saludar','jumping':'Alegría','failed':'Preocupada','waiting':'En espera','running':'Pensando','review':'Revisando','running-right':'Desplazar →','running-left':'← Desplazar','look':'Mirada','demo':'Demo'};
const order=['idle','waving','jumping','failed','waiting','running','review','running-right','running-left','look','demo'];
const times={'idle':3.6,'waving':1.65,'jumping':1.2,'failed':2.4,'waiting':2.8,'running':2.3,'review':2.2,'running-right':0.92,'running-left':0.92,'look':4.8};
const gl=cvs.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});
const vertex=`#version 300 es
in vec2 p; out vec2 uv;
void main(){ gl_Position=vec4(p,0.,1.); uv=vec2(p.x*.5+.5,.5-p.y*.5); }`;
const fragment=`#version 300 es
precision highp float; in vec2 uv; out vec4 outColor;
uniform sampler2D a; uniform sampler2D b; uniform sampler2D flow;
uniform float mixT; uniform float time; uniform float strength; uniform float bg;
uniform vec2 gaze; uniform vec2 flowScale;
vec2 fv(vec2 p,bool reverse){
  vec2 q=vec2(clamp(p.x,.002,.998),clamp(p.y,.004,.996)*.5+(reverse?.5:0.));
  vec2 v=(texture(flow,q).rg*255.-128.)*.25*flowScale;
  return v;
}
vec4 readArt(sampler2D tex,vec2 p){
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec4(0.);
  vec4 v=texture(tex,p);return vec4(v.rgb*v.a,v.a);
}
float bell(float x,float center,float width){return exp(-pow((x-center)/width,2.));}
vec2 breathing(vec2 p){
  // Root of neckline and hem are anchored. Upper head translates as one unit; no jaw scaling.
  float pulse=sin(time*1.72), slower=sin(time*1.72-.42);
  float torso=smoothstep(.59,.76,p.y)*(1.-smoothstep(.94,1.02,p.y));
  float upper=1.-smoothstep(.61,.76,p.y);
  p.y-=strength*(.0021*slower*upper+.0051*pulse*torso);
  p.x-=strength*(p.x-.56)*.016*pulse*torso;
  // Low-amplitude secondary bend in distal ponytail and swept fringe tips.
  float pony=(1.-smoothstep(.18,.43,p.x))*bell(p.y,.58,.37);
  float top=bell(p.y,.16,.12)*bell(p.x,.34,.19);
  float tip=bell(p.y,.45,.16)*smoothstep(.78,.95,p.x);
  p.x-=strength*(.0075*pony*sin(time*1.72-1.00)+.0026*top*sin(time*1.72-.75)+.0031*tip*sin(time*1.72-.89));
  p.y-=strength*(.0038*pony*sin(time*1.72-1.38)+.0020*tip*sin(time*1.72-.98));
  // Pointer response: subtle head lead; distal hair lags via its phase.
  p.x-=gaze.x*.004*upper; p.y-=gaze.y*.003*upper;
  return p;
}
void main(){
  vec2 p=breathing(uv);
  float t=mixT;
  // Estimate inverse trajectories in two passes. Endpoint source images are exact.
  vec2 pa=p, pb=p;
  for(int i=0;i<2;i++){pa=p-t*fv(pa,false);pb=p-(1.-t)*fv(pb,true);}
  vec4 ca=readArt(a,pa), cb=readArt(b,pb);
  // Near occlusion boundaries prioritize the time-nearest coherent contour
  // instead of showing two semi-transparent eyelids or a duplicate finger.
  float disagree=length(ca.rgb-cb.rgb)+abs(ca.a-cb.a);
  float choose=smoothstep(.10,.30,disagree);
  float colorT=mix(t,smoothstep(.43,.57,t),choose*.90);
  vec4 c=mix(ca,cb,colorT);
  // Premultiplied interpolation prevents dark seams/blending of hidden pixel RGB.
  if(c.a>0.0001)c.rgb/=c.a;
  if(bg>0.5){ vec3 base=mix(vec3(.10,.079,.12),vec3(.29,.205,.228),exp(-7.*dot(uv-vec2(.5,.48),uv-vec2(.5,.48))));c=vec4(mix(base,c.rgb,c.a),1.);}
  outColor=c;
}`;
let tex=new Map(),current='idle', start=performance.now()/1000, pointer=[0,0],pointerTarget=[0,0],ready=false,lastFps=performance.now(),countFps=0, raf=0;
let pointerActive=false, adaptive=true, lowWindows=0;
function compile(type,s){const o=gl.createShader(type);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;}
function program(){let p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));gl.useProgram(p);return p;}
let prog, u={};
function texture(name){return new Promise((resolve,reject)=>{
    const im=new Image();im.onload=()=>{try{const o=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,o);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);tex.set(name,o);resolve();}catch(err){reject(err);}};im.onerror=()=>reject(new Error('Missing artwork: '+name));im.src=(window.ASMODAY_IMAGE_DATA&&window.ASMODAY_IMAGE_DATA[name])||('assets/'+name);
});}
function bind(name,unit,uniform){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex.get(name));gl.uniform1i(u[uniform],unit);}
function sequence(state){if(state==='look')return [...m.rows['look-row-9'],...m.rows['look-row-10']];return m.rows[state];}
function pose(state,t){let list=sequence(state)||m.rows.idle,n=list.length;let duration=times[state]||3.6;
   let q=((t%duration)+duration)%duration/duration;
   let slot=q*n;
   if(state==='idle'){
      // Generated frames 0,1 open; 2 half shut; 3 closed; 4,5 open.
      // Blink itself is 0.24s; the independent 3.6s breathing loop is much slower.
      let sec=q*duration;
      const keys=[[0,0],[2.07,1],[2.13,2],[2.19,3],[2.23,3],[2.29,2],[2.36,4],[2.86,5],[3.60,0]];
      for(let k=0;k<keys.length-1;k++){let [t0,i]=keys[k],[t1,j]=keys[k+1];if(sec<t1){
        let f=(sec-t0)/(t1-t0);
        f=f*f*(3-2*f);return [list[i],list[j],i===j?0:f];
      }}
   }
   if(state==='jumping'){slot=Math.min(n-1,q*(n+.6));}
   let i=Math.floor(slot)%n, j=(i+1)%n;
   if(state==='jumping'&&i===n-1)j=i;
   let local=slot-Math.floor(slot);
   // Smooth Hermite easing specifically for idle and expressions; gait retains constant phase.
   let blend=state.startsWith('running-')||state==='look'?local:local*local*(3-2*local);
   return [list[i],list[j],blend];
}
function render(state,t,background=false,g=[0,0]){
   if(!ready)return;
   if(state==='demo'){let d=demoInfo(t);state=d.state;t=d.local;}
   if(!m.rows[state]&&state!=='look')state='idle';
   let [a,b,blend]=pose(state,t);
   if(state==='look'&&Math.hypot(g[0],g[1])>.15){
     let list=sequence('look'),q=(Math.atan2(g[0],-g[1])/(Math.PI*2)+1)%1*16;
     let i=Math.floor(q),j=(i+1)%16;a=list[i];b=list[j];blend=q-i;
   }
   let flow=a.replace('.png','')+'__'+b.replace('.png','')+'.png';
   if(!tex.has(flow)){flow=Object.keys(m.flow_report)[0];b=a;blend=0;}
   gl.viewport(0,0,cvs.width,cvs.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   bind(a,0,'a');bind(b,1,'b');bind(flow,2,'flow');gl.uniform1f(u.mixT,blend);gl.uniform1f(u.time,t);gl.uniform1f(u.strength,state==='jumping'?.55:1);gl.uniform1f(u.bg,background?1:0);gl.uniform2fv(u.gaze,g);gl.uniform2f(u.flowScale,1/m.flow_size[0],1/m.flow_size[1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
const demoSegments=[['idle',3.6],['waving',1.65],['waiting',2.8],['running',2.3],['review',2.2],['failed',2.4],['jumping',1.2],['running-right',.92],['running-left',.92],['look',4.8]];
function demoInfo(t){let total=demoSegments.reduce((s,x)=>s+x[1],0);let x=((t%total)+total)%total;for(let [state,d] of demoSegments){if(x<d)return {state,local:x,total};x-=d;}return {state:'idle',local:0,total};}
function setState(state){current=state;start=performance.now()/1000;caption.textContent=LABELS[state];for(let b of buttons.children)b.setAttribute('aria-pressed',b.dataset.state===state);}
function loop(ms){if(!ready)return;let t=ms/1000-start;pointer[0]+=(pointerTarget[0]-pointer[0])*.09;pointer[1]+=(pointerTarget[1]-pointer[1])*.09;
  render(current,t,false,pointer);if(current==='demo')caption.textContent=LABELS[demoInfo(t).state];countFps++;
  if(ms-lastFps>1000){
    const fps=countFps*1000/(ms-lastFps);
    stat.textContent=Math.round(fps)+' FPS';
    lowWindows=fps<53?lowWindows+1:0;
    if(adaptive&&lowWindows>=2&&cvs.width>288){cvs.width=288;cvs.height=312;lowWindows=0;}
    if(adaptive&&lowWindows>=3&&cvs.width>192){cvs.width=192;cvs.height=208;lowWindows=0;}
    countFps=0;lastFps=ms;
  }raf=requestAnimationFrame(loop);}
window.Asmoday={get ready(){return ready;},render,pose,demoInfo,setState,stop(){cancelAnimationFrame(raf);adaptive=false;},get demoDuration(){return demoSegments.reduce((s,x)=>s+x[1],0);}};
async function initialize(){
  if(!gl||!m)throw new Error('WebGL 2 o los recursos locales no están disponibles.');
  prog=program();let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);let location=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);
  for(let x of ['a','b','flow','mixT','time','strength','bg','gaze','flowScale'])u[x]=gl.getUniformLocation(prog,x);
  const names=[...new Set([...Object.values(m.rows).flat(),...Object.keys(m.flow_report)])];
  // Load in batches to avoid peak image allocation on mobile.
  for(let i=0;i<names.length;i+=12)await Promise.all(names.slice(i,i+12).map(texture));
  ready=true;lastFps=performance.now();countFps=0;
  for(let state of order){if(!m.rows[state]&&state!=='demo'&&state!=='look')continue;let b=document.createElement('button');b.textContent=LABELS[state];b.dataset.state=state;b.onclick=()=>setState(state);buttons.appendChild(b);}
  const stage=document.getElementById('stage');stage.addEventListener('pointermove',ev=>{let r=stage.getBoundingClientRect();pointerTarget=[Math.max(-1,Math.min(1,(ev.clientX-r.left)/r.width*2-1)),Math.max(-1,Math.min(1,(ev.clientY-r.top)/r.height*2-1))];});stage.addEventListener('pointerleave',()=>pointerTarget=[0,0]);
  setState('idle');raf=requestAnimationFrame(loop);
}
initialize().catch(err=>{console.error(err);caption.textContent='No se pudo iniciar el visor';document.getElementById('foot').classList.add('error');document.getElementById('foot').textContent=err.message;});
