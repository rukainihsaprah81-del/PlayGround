const circuits=[
 {name:'MONACO',loc:'Monte Carlo · Monaco',seed:1},{name:'SILVERSTONE',loc:'Silverstone · Great Britain',seed:3},
 {name:'SPA',loc:'Stavelot · Belgium',seed:5},{name:'SUZUKA',loc:'Suzuka · Japan',seed:7},
 {name:'MONZA',loc:'Monza · Italy',seed:11},{name:'BAHRAIN',loc:'Sakhir · Bahrain',seed:13},
 {name:'INTERLAGOS',loc:'São Paulo · Brazil',seed:17},{name:'CATALUNYA',loc:'Montmeló · Spain',seed:19}
];
let chosen=0,racing=false,counting=false,paused=false;
const $=s=>document.querySelector(s), world=$('#world'), gl=world.getContext('webgl',{antialias:true});
if(!gl) document.body.insertAdjacentHTML('afterbegin','<div style="position:absolute;z-index:99">WebGL unavailable</div>');
const vs=`attribute vec3 p;attribute vec3 c;uniform mat4 uM;varying vec3 vC;void main(){gl_Position=uM*vec4(p,1.);vC=c;}`;
const fs=`precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1);}`;
function shader(t,s){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);return x}
const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);gl.useProgram(prog);
const loc={p:gl.getAttribLocation(prog,'p'),c:gl.getAttribLocation(prog,'c'),m:gl.getUniformLocation(prog,'uM')};
function mat(){let a=new Float32Array(16),fov=70*Math.PI/180,asp=world.width/world.height,n=.1,f=500,t=1/Math.tan(fov/2),rd=(f+n)/(n-f),rf=2*f*n/(n-f);a[0]=t/asp;a[5]=t;a[10]=rd;a[11]=-1;a[14]=rf;return a}
const verts=[],cols=[];
function tri(a,b,c,color){for(const v of [a,b,c]){verts.push(...v);cols.push(...color)}}
function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color)}
function ground(){for(let z=-10;z<260;z+=10){for(let x=-140;x<=140;x+=10){const r=((Math.floor(x/10)+Math.floor(z/10))&1)?[.12,.27,.16]:[.10,.23,.13];quad([x,z,-.02],[x+10,z,-.02],[x+10,z+10,-.02],[x,z+10,-.02],r)}}}
function track(){verts.length=cols.length=0;ground();
 for(let z=-5;z<270;z+=5){
  const w=9+Math.sin(z*.035+chosen)*2+Math.sin(z*.012)*3;
  quad([-w,z,-.01],[-w,z+5,-.01],[w,z+5,-.01],[w,z,-.01],[.22,.22,.21]);
  quad([-w,z,.02],[-w-1,z,.02],[-w-1,z+5,.02],[-w,z+5,.02],[.82,.82,.79]);quad([w,z,.02],[w+1,z,.02],[w+1,z+5,.02],[w,z+5,.02],[.82,.82,.79]);
  quad([-w-1,z,.03],[w+1,z,.03],[w+1,z+5,.03],[-w-1,z+5,.03],[.05,.12,.09]);
  if(z%20<5){for(let x=-w;x<w;x+=3){tri([x,z,.04],[x+1,z,.04],[x,z+5,.04],[.9,.9,.9]);tri([x+1,z,.04],[x+2,z,.04],[x+1,z+5,.04],[.8,.1,.1])}}
 }
 // grandstands
 for(let z=20;z<240;z+=30){quad([-23,z,0],[-23,z+16,0],[-23,z+16,6],[-23,z,6],[.45,.48,.46]);quad([23,z,0],[23,z+16,0],[23,z+16,6],[23,z,6],[.45,.48,.46]);}
 // trees, distant pylons
 for(let i=0;i<35;i++){let x=((i*37)%230)-115,z=(i*71)%250;tri([x,z,0],[x+1,z,0],[x+.5,z+4,0],[.05,.12,.05]);tri([x-.8,z+4,0],[x+.8,z+4,0],[x,z+8,0],[.07,.30,.12])}
 return new Float32Array([...verts.flat?[]:[]])
}
function makeBuffer(){track();const pv=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pv);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.p);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(loc.c);gl.vertexAttribPointer(loc.c,3,gl.FLOAT,false,24,12);}
makeBuffer();
// simple custom data packing fix: rebuild upload separately
function rebuild(){track();const p=new Float32Array(verts),c=new Float32Array(cols);const data=new Float32Array(verts.length/3*6);for(let i=0;i<verts.length/3;i++){data.set(p.slice(i*3,i*3+3),i*6);data.set(c.slice(i*3,i*3+3),i*6+3)}gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.p);gl.vertexAttribPointer(loc.p,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(loc.c);gl.vertexAttribPointer(loc.c,3,gl.FLOAT,false,24,12);}
rebuild();
const keys={};let steer=0,speed=0,progress=0,lap=1,startTime=0;const input={gas:false,brake:false,left:false,right:false};
function resize(){const d=Math.min(devicePixelRatio||1,2);world.width=world.clientWidth*d;world.height=world.clientHeight*d;gl.viewport(0,0,world.width,world.height)}addEventListener('resize',resize);resize();
function viewMat(){const a=new Float32Array(mat()),x=steer*-1.4,y=1.8+speed*.001,z=-7-progress*.01; // camera translation with track progress
 a[12]=x;a[13]=y;a[14]=z;return a}
function draw(){gl.clearColor(.42,.70,.88,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEP_DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.uniformMatrix4fv(loc.m,false,viewMat());gl.drawArrays(gl.TRIANGLES,0,verts.length/3)}
// draw had depth bug guard
const originalClear=gl.clear.bind(gl);gl.clear=function(a){originalClear(a)};
function frame(t){resize();if(racing&&!paused&&!counting){if(input.gas||keys.ArrowUp||keys.w||keys.W)speed+=0.16*(1-speed/300);if(input.brake||keys.ArrowDown||keys[' ']||keys.s)speed-=0.42;else if(!input.gas&&!keys.ArrowUp&&!keys.w)speed-=.035;const target=(input.left||keys.ArrowLeft||keys.a?-1:0)+(input.right||keys.ArrowRight||keys.d?1:0);steer+=(target-steer)*.08;if(keys.r){}speed=Math.max(0,Math.min(320,speed));progress+=speed*.018;if(progress>265){progress=0;lap++;if(lap>3){lap=3;racing=false}}$('#speed').textContent=Math.round(speed);$('#rpmfill').style.width=Math.min(100,(speed%45)/45*100)+'%';$('#laptext').textContent=lap+'/3';if(startTime){const d=(performance.now()-startTime)/1000,m=Math.floor(d/60),s=(d-m*60).toFixed(3).padStart(6,'0');$('#time').textContent=String(m).padStart(2,'0')+':'+s}}draw();requestAnimationFrame(frame)}requestAnimationFrame(frame);
circuits.forEach((c,i)=>{const b=document.createElement('button');b.className='circuitbtn'+(i===0?' active':'');b.innerHTML=`<strong>${c.name}</strong><small>${c.loc}</small>`;b.onclick=()=>{chosen=i;document.querySelectorAll('.circuitbtn').forEach(x=>x.classList.remove('active'));b.classList.add('active');};$('#circuits').append(b)});
$('#random').onclick=()=>{chosen=Math.floor(Math.random()*circuits.length);document.querySelectorAll('.circuitbtn').forEach((b,i)=>b.classList.toggle('active',i===chosen));};
function setCircuit(){const c=circuits[chosen];$('#trackname').textContent=c.name;$('#location').textContent=c.loc;rebuild();}
$('#start').onclick=()=>{setCircuit();$('#menu').style.opacity='0';setTimeout(()=>{$('#menu').classList.add('hidden');$('#hud').classList.remove('hidden')},400);counting=true;let n=3;$('#countdown').textContent=n;const iv=setInterval(()=>{n--;if(n>0)$('#countdown').textContent=n;else if(n===0)$('#countdown').textContent='GO';else{clearInterval(iv);$('#countdown').textContent='';counting=false;racing=true;startTime=performance.now()}},700)};
addEventListener('keydown',e=>{keys[e.key]=true;if(e.key==='Escape')paused=!paused;$('#pause').style.display=paused?'flex':'none'});addEventListener('keyup',e=>keys[e.key]=false);
function hold(el,key){const on=e=>{e.preventDefault();input[key]=true;el.classList.add('active')},off=e=>{e.prevent;input[key]=false;el.classList.remove('active')};el.addEventListener('pointerdown',on);el.addEventListener('pointerup',off);el.addEventListener('pointercancel',off);el.addEventListener('pointerleave',off)}hold($('#gas'),'gas');hold($('#brake'),'brake');hold($('#left'),'left');hold($('#right'),'right');
const wheel=$('#wheel');let wx=null;wheel.addEventListener('pointerdown',e=>{wx=e.clientX;wheel.setPointerCapture(e.pointerId)});wheel.addEventListener('pointermove',e=>{if(wx!==null){const dx=(e.clientX-wx)/70;steer=Math.max(-1,Math.min(1,dx));wheel.style.transform=`rotate(${steer*115}deg)`}});wheel.addEventListener('pointerup',()=>{wx=null;steer=0;wheel.style.transform='rotate(0)'});
document.querySelectorAll('.modebtn').forEach(b=>b.onclick=()=>{document.querySelectorAll('.modebtn').forEach(x=>x.classList.remove('active'));b.classList.add('active');if(b.dataset.mode==='wheel'){wheel.style.display='flex';$('#arrows').style.display='none'}else{wheel.style.display='none';$('#arrows').style.display='flex'}});
