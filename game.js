(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const $ = (id) => document.getElementById(id);
  const ui = {
    overlay: $('startOverlay'), start: $('startButton'), speed: $('speed'), speedBar: $('speedBar'),
    rpm: $('rpm'), rpmBar: $('rpmBar'), gear: $('gearReadout'), gearLabel: $('gearLabel'),
    engine: $('engineStatus'), distance: $('distanceLeft'), progress: $('progressFill'), fuel: $('fuelBar'),
    fuelText: $('fuelText'), wheel: $('wheel'), throttle: $('throttle'), brake: $('brake'),
    toast: $('toast'), dashMessage: $('dashMessage'), warning: $('warningLight'), lights: $('lightsState'),
    help: $('helpModal'), end: $('endScreen'),
  };
  const W = canvas.width, H = canvas.height;
  const state = {
    running: false, engine: false, speed: 0, rpm: .8, gear: 0, steer: 0, roadPos: 0,
    miles: 0, totalMiles: 12.4, fuel: 82, lights: false, throttle: false, brake: false,
    offroad: 0, delivered: false, time: 0, toastTimer: 0, horn: false, crashCooldown: 0,
  };
  const gearData = { '-1': { label: 'REVERSE', color: '#e8a45e' }, 0: { label: 'NEUTRAL', color: '#d8d9c5' }, 1: { label: '1ST GEAR', color: '#c0dc6b' }, 2: { label: '2ND GEAR', color: '#c0dc6b' }, 3: { label: '3RD GEAR', color: '#c0dc6b' }, 4: { label: '4TH GEAR', color: '#c0dc6b' }, 5: { label: '5TH GEAR', color: '#c0dc6b' }, 6: { label: '6TH GEAR', color: '#c0dc6b' } };
  let last = performance.now();
  let lastToast = '';

  function toast(message) {
    if (lastToast === message && state.toastTimer > 0) return;
    lastToast = message; state.toastTimer = 2.1;
    ui.toast.textContent = message; ui.toast.classList.add('show');
  }
  function setGear(value) {
    const next = value === 'R' ? -1 : value === 'N' ? 0 : Number(value);
    if (next === state.gear) return;
    if ((next === -1 || state.gear === -1) && state.speed > 4) {
      toast('COME TO A STOP BEFORE SELECTING REVERSE'); return;
    }
    if (Math.abs(state.speed) > 42 && next > 0 && next < 4) toast('EASY — THAT GEAR IS TOO LOW');
    state.gear = next;
    document.querySelectorAll('.shifter button').forEach(button => button.classList.toggle('selected', (button.dataset.gear === 'R' && next === -1) || (button.dataset.gear === 'N' && next === 0) || Number(button.dataset.gear) === next));
    ui.gear.textContent = next === -1 ? 'R' : next === 0 ? 'N' : String(next);
    ui.gear.style.color = gearData[next].color;
    ui.gearLabel.textContent = gearData[next].label;
    if (state.engine && next !== 0) toast(next === -1 ? 'REVERSE SELECTED — CHECK YOUR MIRRORS' : `${gearData[next].label} SELECTED`);
  }
  function startEngine() {
    if (state.engine) return;
    state.engine = true; state.running = true;
    ui.overlay.classList.add('hidden'); ui.engine.textContent = 'RUNNING';
    ui.dashMessage.textContent = 'CHECK YOUR MIRRORS';
    toast('ENGINE ON · SELECT 1ST GEAR TO MOVE');
  }
  function endGame(won) {
    state.running = false; state.delivered = won;
    $('endIcon').textContent = won ? '★' : '↻';
    $('endEyebrow').textContent = won ? 'DELIVERY COMPLETE' : 'LOAD NEEDS ATTENTION';
    $('endTitle').textContent = won ? 'A job well done.' : 'Easy does it.';
    $('endCopy').textContent = won ? 'The timber is safe at the depot. You brought her in like a pro.' : 'The shoulder got the better of the rig. Reset and take the pass slower.';
    ui.end.classList.add('open'); ui.end.setAttribute('aria-hidden', 'false');
  }
  function reset() {
    Object.assign(state, { running:false, engine:false, speed:0, rpm:.8, gear:0, steer:0, roadPos:0, miles:0, fuel:82, offroad:0, delivered:false, time:0, lights:false, throttle:false, brake:false });
    ui.end.classList.remove('open'); ui.end.setAttribute('aria-hidden', 'true'); ui.overlay.classList.remove('hidden'); ui.engine.textContent = 'OFF'; ui.lights.textContent = 'OFF';
    setGear('N'); updateUI();
  }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function curveAt(z) { return Math.sin((state.miles * 0.3 + z * 1.65) * 1.22) * 0.24 + Math.sin((state.miles * .11 + z * .61) * 1.8) * .18; }
  function update(dt) {
    state.time += dt;
    if (state.toastTimer > 0) { state.toastTimer -= dt; if (state.toastTimer <= 0) ui.toast.classList.remove('show'); }
    if (!state.running) { state.rpm = .8 + Math.sin(state.time * 2.5) * .025; updateUI(); return; }
    const gear = state.gear;
    const topSpeed = gear === -1 ? 12 : [0, 13, 23, 35, 48, 62, 78][gear];
    let targetRpm = .72 + (state.throttle && gear !== 0 ? .8 : 0) + Math.abs(state.speed) / Math.max(12, topSpeed) * (gear === 0 ? .3 : 2.95);
    if (gear === -1) targetRpm = .75 + Math.abs(state.speed) / 12 * 2.2 + (state.throttle ? .55 : 0);
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 3.2);
    const rpmPenalty = state.rpm > 4.5 ? .25 : 1;
    if (state.throttle && gear !== 0 && state.fuel > 0) {
      if (gear === -1) state.speed -= 12 * dt * rpmPenalty;
      else state.speed += Math.max(.9, 8.5 - gear * .65) * dt * rpmPenalty;
      state.fuel = Math.max(0, state.fuel - dt * (.005 + Math.abs(state.speed) * .00012));
    } else if (gear === 0 || !state.throttle) {
      state.speed *= Math.pow(.993, dt * 60);
    }
    if (state.brake) state.speed *= Math.pow(.965, dt * 60);
    state.speed = clamp(state.speed, -12, 78);
    if (state.fuel <= 0) { state.throttle = false; toast('OUT OF FUEL — COAST TO A STOP'); }
    const speedFactor = Math.max(.08, Math.abs(state.speed) / 35);
    const curve = curveAt(.4);
    state.roadPos += (state.steer * speedFactor * .65 - curve * speedFactor * .22) * dt;
    state.roadPos *= Math.pow(.997, dt * 60);
    state.roadPos = clamp(state.roadPos, -1.65, 1.65);
    const edgeDistance = Math.abs(state.roadPos + curve * .8);
    if (edgeDistance > .82 && Math.abs(state.speed) > 8) {
      state.offroad += dt;
      state.speed *= Math.pow(.986, dt * 60);
      if (state.offroad > 1.2) { ui.dashMessage.textContent = 'OFF ROAD — STEER BACK'; ui.warning.classList.add('alert'); }
      if (state.offroad > 5.2) { endGame(false); }
    } else {
      state.offroad = Math.max(0, state.offroad - dt * 1.5);
      if (state.offroad === 0) { ui.dashMessage.textContent = state.rpm > 4.6 ? 'SHIFT UP — HIGH RPM' : 'CHECK YOUR MIRRORS'; ui.warning.classList.toggle('alert', state.rpm > 4.6); }
    }
    if (state.rpm > 4.7 && state.time > state.crashCooldown) { state.crashCooldown = state.time + 5; toast('SHIFT UP — YOU’RE REDLINING'); }
    if (state.speed > 0 && gear > 0) state.miles += state.speed / 3600 * dt * 28;
    if (state.gear === -1 && state.speed < 0) state.miles = Math.max(0, state.miles + state.speed / 3600 * dt * 28);
    if (state.miles >= state.totalMiles) { state.miles = state.totalMiles; endGame(true); }
    updateUI();
  }
  function updateUI() {
    const absSpeed = Math.round(Math.abs(state.speed));
    ui.speed.textContent = String(absSpeed).padStart(2, '0');
    ui.speedBar.style.width = `${clamp(absSpeed / 80 * 100, 0, 100)}%`;
    ui.rpm.textContent = state.rpm.toFixed(1);
    ui.rpmBar.style.width = `${clamp(state.rpm / 5.3 * 100, 0, 100)}%`;
    ui.distance.textContent = Math.max(0, state.totalMiles - state.miles).toFixed(1);
    ui.progress.style.width = `${clamp(state.miles / state.totalMiles * 100, 0, 100)}%`;
    ui.fuel.style.width = `${state.fuel}%`; $('fuelText').textContent = `${Math.ceil(state.fuel)}%`;
    ui.wheel.style.transform = `rotate(${state.steer * 115}deg)`;
    ui.wheel.setAttribute('aria-valuenow', String(Math.round(state.steer * 100)));
    ui.throttle.classList.toggle('active', state.throttle); ui.brake.classList.toggle('active', state.brake);
    const mins = Math.floor((8 * 60 + 42 + state.time * .35) % (12 * 60));
    const hh = Math.floor(mins / 60) % 12 || 12; $('clock').textContent = `${String(hh).padStart(2,'0')}:${String(mins % 60).padStart(2,'0')} ${mins < 12*60 ? 'AM' : 'PM'}`;
  }

  function rect(x,y,w,h,color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h)); }
  function poly(points,color) { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0][0],points[0][1]); for(let i=1;i<points.length;i++) ctx.lineTo(points[i][0],points[i][1]); ctx.closePath(); ctx.fill(); }
  function drawTree(x,y,s,kind=0) {
    const trunk = Math.max(2, Math.round(s*.13));
    rect(x-trunk/2,y-s*.32,trunk,s*.34,'#705a43');
    if(kind===1){poly([[x,y-s],[x-s*.38,y-s*.42],[x-s*.2,y-s*.43],[x-s*.48,y-s*.08],[x+s*.48,y-s*.08],[x+s*.2,y-s*.43],[x+s*.38,y-s*.42]],'#46684b');rect(x-s*.12,y-s*.62,s*.16,s*.12,'#65845b');}
    else {rect(x-s*.4,y-s*.72,s*.8,s*.48,'#466647');rect(x-s*.28,y-s*.9,s*.56,s*.34,'#56784f');rect(x-s*.15,y-s,s*.3,s*.2,'#64845a');rect(x-s*.35,y-s*.65,s*.13,s*.14,'#738e5d');}
  }
  function drawMountain(baseX,baseY,size,color,shade) {
    poly([[baseX-size,baseY],[baseX-size*.46,baseY-size*.65],[baseX-size*.16,baseY-size*.38],[baseX+size*.1,baseY-size],[baseX+size*.38,baseY-size*.48],[baseX+size*.52,baseY-size*.63],[baseX+size,baseY]],color);
    poly([[baseX-size*.16,baseY-size*.38],[baseX+size*.1,baseY-size],[baseX+size*.38,baseY-size*.48],[baseX+size*.19,baseY-size*.58],[baseX+size*.1,baseY-size*.69],[baseX-size*.03,baseY-size*.56]],shade);
  }
  function drawRoad() {
    const horizon = 107;
    rect(0,0,W,horizon,'#8fb2ad');
    rect(0,horizon,W,44,'#a9b69e');
    // soft square clouds
    rect(79,35,57,7,'#c1d0bd');rect(92,29,30,7,'#c1d0bd');rect(485,48,69,6,'#bdd0bd');rect(503,41,31,7,'#bdd0bd');
    drawMountain(108,150,99,'#687f73','#82917a'); drawMountain(242,151,117,'#697c70','#87927a'); drawMountain(397,151,124,'#586e66','#788779');drawMountain(580,151,112,'#60766c','#82917d');
    // snow / sunlit ridge pixel flecks
    poly([[226,89],[242,56],[260,82],[250,76],[243,82],[236,77]],'#c5cabb');
    poly([[384,84],[397,54],[418,88],[406,78],[398,83],[391,77]],'#d0d0bd');
    rect(0,143,W,4,'#71876b'); rect(0,147,W,6,'#82916c');
    // valley hills
    poly([[0,161],[103,145],[187,160],[282,141],[391,161],[510,145],[640,159],[640,225],[0,225]],'#758c66');
    poly([[0,180],[116,163],[231,179],[369,158],[485,177],[640,164],[640,235],[0,235]],'#8a986c');
    // distant forest silhouette
    for(let i=0;i<38;i++){const x=i*18-4;const h=12+((i*37)%20);rect(x,194-h,5,h,'#526e55');rect(x-3,192-h,11,8,'#526e55');}
    const horizonY=151, bottom=282;
    // roadside ground bands
    rect(0,horizonY,W,bottom-horizonY,'#6d8057');
    // road shape from depth bands and changing curve
    for(let y=horizonY;y<bottom;y+=3){
      const p=(y-horizonY)/(bottom-horizonY); const z=1-p;
      const center=320 + curveAt(z)*265 - state.roadPos*p*160;
      const half=14 + p*240;
      const shoulder=half+5+p*17;
      rect(center-shoulder,y,shoulder*2,3,(Math.floor(y/6)%2===0?'#b9aa78':'#a89668'));
      rect(center-half,y,half*2,3,(Math.floor(y/6)%2===0?'#424b48':'#3e4744'));
      // shoulder edge stripe
      rect(center-half+1,y,2,2,'#e1d6ae');rect(center+half-3,y,2,2,'#e1d6ae');
      // dashed center markers, spacing grows down the screen
      const segment=Math.floor((y-horizonY+state.miles*7)/Math.max(7,p*25+8));
      if(segment%2===0 && p>.07){
        const lineW=Math.max(2,Math.round(p*5)), lineH=Math.max(2,Math.round(p*13));
        rect(center-lineW/2,y,lineW,Math.min(3,lineH), '#d2c68d');
      }
    }
    // trees, scale/perspective; parallax along the shoulder
    for(let i=0;i<18;i++){
      const z=((i/18 + state.miles*.09)%1);
      const y=horizonY+z*(bottom-horizonY);
      const size=7+z*38;
      const side=i%2===0?-1:1;
      const center=320+curveAt(1-z)*265-state.roadPos*z*150;
      const x=center+side*(42+z*280);
      if(x>-50&&x<W+50) drawTree(x,y,size,(i%3===0)?1:0);
    }
    // roadside reflector posts with alternating sides
    for(let i=0;i<8;i++){
      const z=((i/8+state.miles*.22)%1);if(z<.1)continue;
      const y=horizonY+z*(bottom-horizonY);const scale=.45+z*1.35;
      const side=i%2===0?-1:1;const center=320+curveAt(1-z)*265-state.roadPos*z*150;
      const x=center+side*(26+z*253);
      rect(x-1,y-11*scale,2*scale,11*scale,'#eee4c6');rect(x-2*scale,y-8*scale,4*scale,2*scale,'#df8053');
    }
    // occasional distant traffic, moving toward us as speed changes
    for(let i=0;i<3;i++){
      let z=(.18+i*.31-(state.miles*.17)%1); if(z<.05)z+=.92;
      if(z>.86)continue;
      const y=horizonY+z*119;const scale=.18+z*.77;
      const center=320+curveAt(1-z)*265-state.roadPos*z*150;
      const lane=(i%2===0?-1:1)*(.22+z*.17);
      const x=center+lane*(14+z*240);
      drawCar(x,y,scale,i===1?'#bf754d':'#586d69');
    }
    // road shadows + central hood at bottom
    const cx=320+curveAt(0)*265-state.roadPos*150;
    poly([[cx-52,282],[cx-37,257],[cx+34,257],[cx+59,282]],'#333c37');
    rect(cx-30,260,60,8,'#4c5850');rect(cx-11,257,22,4,'#68746a');
  }
  function drawCar(x,y,s,color) {
    const w=19*s,h=11*s;
    rect(x-w*.5,y-h,w,h,color);rect(x-w*.31,y-h-5*s,w*.62,5*s,'#3b4a47');
    rect(x-w*.22,y-h-4*s,w*.18,3*s,'#92aba1');rect(x+w*.04,y-h-4*s,w*.18,3*s,'#92aba1');
    rect(x-w*.43,y-2*s,4*s,3*s,'#d79658');rect(x+w*.25,y-2*s,4*s,3*s,'#d79658');
    rect(x-w*.37,y,4*s,2*s,'#242b28');rect(x+w*.18,y,4*s,2*s,'#242b28');
  }
  function drawCab() {
    // A-pillars and roof frame frame the outside view
    poly([[0,0],[53,0],[95,270],[0,295]],'#202824');poly([[0,0],[38,0],[76,252],[0,275]],'#333d35');
    poly([[640,0],[590,0],[548,270],[640,295]],'#202824');poly([[640,0],[608,0],[570,253],[640,275]],'#333d35');
    rect(35,0,571,10,'#202824');rect(42,10,557,3,'#4c584e');
    // windshield seams/reflections
    poly([[82,13],[89,13],[132,242],[126,242]],'#d5e0cb17');
    poly([[555,12],[560,12],[521,225],[517,225]],'#e5e9d51a');
    // rear view mirror and mount
    rect(282,18,76,5,'#292f2a');rect(312,22,15,12,'#343c35');rect(274,30,92,24,'#1a211e');rect(279,33,82,17,'#809a87');
    rect(285,42,19,3,'#647761');rect(326,39,22,5,'#687e68');rect(305,37,8,2,'#c7c7a6');
    // wiper blades
    ctx.strokeStyle='#313b35';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(196,244);ctx.lineTo(279,216);ctx.moveTo(439,244);ctx.lineTo(359,216);ctx.stroke();
    ctx.strokeStyle='#69756a';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(202,242);ctx.lineTo(280,216);ctx.moveTo(433,242);ctx.lineTo(358,216);ctx.stroke();
    // dashboard hood foreground
    poly([[0,270],[95,250],[219,255],[320,266],[427,254],[545,251],[640,270],[640,360],[0,360]],'#161c19');
    poly([[0,278],[108,258],[242,263],[320,273],[414,260],[539,258],[640,280],[640,300],[0,300]],'#252d28');
    rect(0,296,W,8,'#313b34');rect(0,304,W,3,'#101512');
    // dash seams, stitching and bolt accents
    ctx.strokeStyle='#667064';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,278);ctx.lineTo(110,262);ctx.lineTo(241,267);ctx.lineTo(320,278);ctx.lineTo(410,264);ctx.lineTo(538,262);ctx.lineTo(640,281);ctx.stroke();
    for(let x=14;x<636;x+=24){rect(x,289,2,2,'#59645a');}
    // vent slits and plate
    for(let i=0;i<9;i++) rect(278+i*10,285,6,2,'#111613');
    rect(301,312,38,12,'#1e2621');rect(304,314,32,1,'#667257');rect(315,317,5,4,'#c0d56a');
    rect(65,315,55,2,'#101512');rect(523,315,55,2,'#101512');
  }
  function draw() {
    ctx.clearRect(0,0,W,H);
    drawRoad();
    if(state.lights && Math.abs(state.speed)<15){ctx.fillStyle='#ffedb218';ctx.fillRect(0,0,W,270);}
    drawCab();
    // subtle rain/dust pixel grain, animated sparse motes
    for(let i=0;i<26;i++){const x=(i*97+Math.floor(state.time*9)*(i%3+1))%640;const y=(i*53+Math.floor(state.time*5)*(i%4+1))%252;rect(x,y,1,1,'#e7e5cd30');}
  }
  function frame(now) {
    const dt=Math.min(.05,(now-last)/1000);last=now;
    update(dt);draw();requestAnimationFrame(frame);
  }
  function holdButton(button, prop) {
    const down = e => { e.preventDefault(); if(!state.engine && prop === 'throttle') return; state[prop]=true; button.classList.add('active'); button.setPointerCapture?.(e.pointerId); };
    const up = e => { if(e) e.preventDefault(); state[prop]=false; button.classList.remove('active'); };
    button.addEventListener('pointerdown',down); ['pointerup','pointercancel','lostpointercapture'].forEach(type=>button.addEventListener(type,up));
    button.addEventListener('contextmenu',e=>e.preventDefault());
  }
  ui.start.addEventListener('click', startEngine);
  holdButton(ui.throttle,'throttle'); holdButton(ui.brake,'brake');
  document.querySelectorAll('.shifter button').forEach(button=>button.addEventListener('click',()=>setGear(button.dataset.gear)));
  $('lightsButton').addEventListener('click',()=>{state.lights=!state.lights;ui.lights.textContent=state.lights?'ON':'OFF';toast(state.lights?'HEADLIGHTS ON':'HEADLIGHTS OFF');});
  $('hornButton').addEventListener('pointerdown',()=>{state.horn=true;toast('HOOONK!');});
  ['pointerup','pointercancel','pointerleave'].forEach(type=>$('hornButton').addEventListener(type,()=>state.horn=false));
  $('helpToggle').addEventListener('click',()=>{ui.help.classList.add('open');ui.help.setAttribute('aria-hidden','false');});
  $('closeHelp').addEventListener('click',()=>{ui.help.classList.remove('open');ui.help.setAttribute('aria-hidden','true');});
  $('gotIt').addEventListener('click',()=>{ui.help.classList.remove('open');ui.help.setAttribute('aria-hidden','true');});
  $('restartButton').addEventListener('click',reset);
  $('soundToggle').addEventListener('click',e=>{e.currentTarget.classList.toggle('muted');toast('RADIO STATIC — NOTHING BUT ROAD');});
  // Drag the wheel like a real wheel. Keys also work for keyboard play.
  let wheelStart=0, steerStart=0;
  ui.wheel.addEventListener('pointerdown',e=>{e.preventDefault();wheelStart=e.clientX;steerStart=state.steer;ui.wheel.setPointerCapture(e.pointerId);});
  ui.wheel.addEventListener('pointermove',e=>{if(e.buttons){state.steer=clamp(steerStart+(e.clientX-wheelStart)/150,-1,1);}});
  ui.wheel.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')state.steer=clamp(state.steer-.15,-1,1);if(e.key==='ArrowRight')state.steer=clamp(state.steer+.15,-1,1);});
  ui.wheel.addEventListener('dblclick',()=>{state.steer=0;});
  const heldKeys=new Set();
  document.addEventListener('keydown',e=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
    if(heldKeys.has(e.key.toLowerCase()))return; heldKeys.add(e.key.toLowerCase());
    const key=e.key.toLowerCase();
    if(key==='w'||key==='arrowup'){if(state.engine)state.throttle=true;}
    if(key==='s'||key==='arrowdown')state.brake=true;
    if(key==='a'||key==='arrowleft')state.steer=clamp(state.steer-.22,-1,1);
    if(key==='d'||key==='arrowright')state.steer=clamp(state.steer+.22,-1,1);
    if(key==='r')setGear('R');if(key==='n')setGear('N');if('123456'.includes(key))setGear(key);
    if(key==='l'){state.lights=!state.lights;ui.lights.textContent=state.lights?'ON':'OFF';}
    if(key==='h')toast('HOOONK!');if(key==='enter'&&!state.engine)startEngine();if(key==='?')ui.help.classList.toggle('open');
  });
  document.addEventListener('keyup',e=>{
    const key=e.key.toLowerCase();heldKeys.delete(key);
    if(key==='w'||key==='arrowup')state.throttle=false;
    if(key==='s'||key==='arrowdown')state.brake=false;
  });
  window.addEventListener('blur',()=>{state.throttle=false;state.brake=false;heldKeys.clear();});
  setGear('N');updateUI();requestAnimationFrame(frame);
})();
