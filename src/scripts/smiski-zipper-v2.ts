export function mountSmiski() {
  const element = document.querySelector<HTMLElement>('#smiski-charm');
  if (!element) return;
  const host: HTMLElement = element;
  const get = <T extends Element>(selector: string) => host.querySelector<T>(selector)!;
  const position = get<SVGGElement>('.figure-position');
  const swing = get<SVGGElement>('.figure-swing');
  const slider = get<SVGGElement>('.slider-body');
  const teeth = get<SVGGElement>('.teeth');
  const rail = get<SVGGElement>('.rail');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  let width = 95, height = 210, x = 0, scale = 105 / 270, fraction = .16;
  // Angles are measured from vertical, positive toward the right of the tape.
  const gravityRatio = 40, damping = .25, quadraticDamping = .04;
  const pendulumLength = () => 150 * scale;
  let theta = 0, omega = 0, rest = 0, restTarget = 0, gravityScale = 1, gravityTarget = 1;
  let horizontalAccel = 0, sliderVelocity = 0, sliderAccel = 0;
  let dragging: 'figure' | 'slider' | null = null, pointer = -1, lastY = 0, lastAngle = 0, lastTime = 0, grabOffset = 0;
  let mouseX = 0, mouseTime = 0, lastHoverFlick = -Infinity;
  let previousScroll = scrollY, previousScrollTime = performance.now(), motionRequested = false;
  const pivotY = () => height * fraction + 6 * scale;
  const local = (e: PointerEvent) => { const rect = host.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; };
  const visible = () => { const r = host.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  function resize() {
    const rect = host.getBoundingClientRect(); width = rect.width; height = rect.height;
    x = width / 2;
    scale = innerWidth < 1024 ? 90 / 270 : 105 / 270;
    drawRail();
  }
  function drawRail() {
    const y = height * fraction, railScale = scale, top = 20, bottom = height / railScale - 10;
    rail.setAttribute('transform', `translate(${x} 0) scale(${railScale})`);
    const sliderRailY = y / railScale;
    const open = clamp((fraction - .14) / .60, 0, 1);
    const bulge = open * 68;
    const controlY = top + (sliderRailY - top) * .4;
    get<SVGPathElement>('.darkness').setAttribute('d', `M 0 ${top} Q ${-bulge} ${controlY} -1 ${sliderRailY} H 1 Q ${bulge} ${controlY} 0 ${top} Z`);
    for (const [side, sign] of [['left', -1], ['right', 1]] as const) {
      get<SVGPathElement>(`.tape.${side}`).setAttribute('d',
        `M ${sign} ${bottom} V ${sliderRailY} Q ${sign * bulge} ${controlY} 0 ${top} H ${sign * 18} Q ${sign * (bulge + 18)} ${controlY} ${sign * 19} ${sliderRailY} V ${bottom - 4} Q ${sign * 19} ${bottom} ${sign * 15} ${bottom} H ${sign * 5} Q ${sign} ${bottom} ${sign} ${bottom - 4} Z`);
    }
    teeth.replaceChildren();
    for (let ty = Math.max(top + 4, sliderRailY + 8); ty < bottom - 3; ty += 7) for (const sign of [-1, 1]) {
      const tooth = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      tooth.setAttribute('x', String(sign * 2.5 - 2.5));
      tooth.setAttribute('y', String(ty + (sign > 0 ? 3.5 : 0)));
      tooth.setAttribute('width', '5'); tooth.setAttribute('height', '3'); tooth.setAttribute('rx', '1.5'); tooth.setAttribute('fill', '#C9CDD2');
      teeth.append(tooth);
    }
    const stops = get<SVGGElement>('.stops');
    stops.innerHTML = `<rect x="-18" y="${top - 3}" width="36" height="6" rx="3" fill="#26292E" stroke="#3E5648" stroke-width="2"/><rect x="-18" y="${bottom - 3}" width="36" height="6" rx="3" fill="#26292E" stroke="#3E5648" stroke-width="2"/>`;
    slider.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
    position.setAttribute('transform', `translate(${x} ${pivotY()}) scale(${scale})`);
  }
  function hit(px: number, py: number) {
    const sy = height * fraction;
    if (Math.abs(px - x) < 30 * scale && py >= sy - 36 * scale && py <= sy + 12 * scale) return 'slider';
    const dx = (px - x) / scale, dy = (py - pivotY()) / scale;
    const lx = dx * Math.cos(theta) - dy * Math.sin(theta);
    const ly = dx * Math.sin(theta) + dy * Math.cos(theta);
    // Ellipses follow the artwork in figure-local coordinates, including the raised arm.
    const body: [number, number, number, number][] = [
      [71, 116, 61, 61], // head
      [4, 84, 21, 25], [8, 112, 18, 29], [17, 139, 17, 25], // arm
      [54, 202, 47, 53], [65, 229, 44, 34], // torso
      [31, 272, 20, 39], [67, 275, 24, 45], // legs
    ];
    return body.some(([cx, cy, rx, ry]) => ((lx - cx) / rx) ** 2 + ((ly - cy) / ry) ** 2 <= 1) ? 'figure' : null;
  }
  const angleAt = (px: number, py: number) => clamp(Math.atan2(px - x, py - pivotY()), -1.22, 1.22);
  function requestMotion() {
    if (motionRequested) return; motionRequested = true;
    const orientation = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    const motion = window.DeviceMotionEvent as typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> };
    for (const event of [orientation, motion]) if (event?.requestPermission) event.requestPermission().then(r => { if (r !== 'granted') motionRequested = false; }).catch(() => { motionRequested = false; });
  }
  window.addEventListener('click', () => requestMotion());
  window.addEventListener('pointerdown', e => {
    const point = local(e); const target = hit(point.x, point.y); if (!target) return;
    dragging = target; pointer = e.pointerId; lastY = point.y; lastAngle = angleAt(point.x, point.y); grabOffset = theta - lastAngle; lastTime = performance.now(); sliderVelocity = 0; sliderAccel = 0;
    requestMotion(); document.documentElement.style.cursor = 'grabbing';
    if (e.cancelable) e.preventDefault();
  });
  window.addEventListener('pointermove', e => {
    const point = local(e);
    if (dragging && e.pointerId === pointer) {
      const now = performance.now(), dt = Math.max(.008, (now - lastTime) / 1000);
      const dy = point.y - lastY, previousFraction = fraction;
      fraction = clamp(fraction + dy / height, .14, .74);
      const nextVelocity = (fraction - previousFraction) * height / dt;
      const gravity = gravityRatio * pendulumLength();
      sliderAccel += (clamp((nextVelocity - sliderVelocity) / dt, -gravity * 2, gravity * 2) - sliderAccel) * .3;
      sliderVelocity = nextVelocity;
      drawRail();
      if (dragging === 'figure') lastAngle = angleAt(point.x, point.y);
      lastY = point.y; lastTime = now; if (e.cancelable) e.preventDefault();
    } else if (e.pointerType === 'mouse') {
      const now = performance.now(), target = hit(point.x, point.y);
      const elapsed = now - mouseTime;
      if (!reduced.matches && target === 'figure' && mouseTime && elapsed > 0 && elapsed < 100 && now - lastHoverFlick >= 250) {
        const vx = (e.clientX - mouseX) / elapsed;
        if (Math.abs(vx) > .9) { omega += clamp((vx - Math.sign(vx) * .9) * 1.2, -2.5, 2.5); lastHoverFlick = now; }
      }
      mouseX = e.clientX; mouseTime = now;
      document.documentElement.style.cursor = target ? 'grab' : '';
    }
  }, { passive: false });
  const release = (e: PointerEvent) => { if (e.pointerId !== pointer) return; dragging = null; sliderVelocity = 0; pointer = -1; document.documentElement.style.cursor = ''; };
  window.addEventListener('touchmove', e => { if (dragging && e.cancelable) e.preventDefault(); }, { passive: false });
  window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  window.addEventListener('scroll', () => { const now = performance.now(), dt = Math.max(16, now - previousScrollTime); if (!reduced.matches && !dragging && visible()) omega += clamp((scrollY - previousScroll) / dt * .07, -.25, .25); previousScroll = scrollY; previousScrollTime = now; }, { passive: true });
  let lastGravitySample = -Infinity;
  window.addEventListener('deviceorientation', e => {
    if (!reduced.matches && visible() && e.gamma !== null && performance.now() - lastGravitySample > 1000)
      restTarget = clamp(e.gamma * Math.PI / 180, -.6, .6);
  });
  window.addEventListener('devicemotion', e => {
    if (reduced.matches || !visible()) return;
    const g = e.accelerationIncludingGravity;
    if (g?.x != null && g.y != null && g.z != null) {
      const magnitude = Math.hypot(g.x, g.y, g.z);
      if (magnitude > 1) {
        // Screen-horizontal gravity gives the same sign convention as gamma.
        restTarget = clamp(Math.atan2(g.x, Math.hypot(g.y, g.z)), -.6, .6);
        gravityTarget = clamp(magnitude / 9.81, .5, 1.5);
        lastGravitySample = performance.now();
      }
    }
    if (e.acceleration?.x != null) horizontalAccel = clamp(e.acceleration.x, -15, 15);
  });
  window.addEventListener('resize', resize);
  resize();
  let last = performance.now();
  function frame(now: number) {
    requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (reduced.matches) { theta = 0; omega = 0; }
    else {
      const smoothing = 1 - Math.exp(-5 * dt);
      rest += (restTarget - rest) * smoothing;
      gravityScale += (gravityTarget - gravityScale) * smoothing;
      const length = pendulumLength(), gravity = gravityRatio * length;
      const effectiveGravity = clamp(gravity * gravityScale - sliderAccel, .2 * gravity, 2.2 * gravity);
      const step = dt / 4;
      for (let i = 0; i < 4; i++) {
        let torque = -effectiveGravity / length * Math.sin(theta - rest)
          - damping * omega - quadraticDamping * omega * Math.abs(omega)
          - (horizontalAccel / 9.81 * gravity / length) * Math.cos(theta);
        if (dragging === 'figure') torque += 90 * (clamp(lastAngle + grabOffset, -1.35, 1.35) - theta) - 10 * omega;
        // A soft limit prevents runaway rotation while preserving momentum.
        if (Math.abs(theta) > 1.25) torque -= 120 * (theta - Math.sign(theta) * 1.25);
        omega += torque * step;
        theta += omega * step;
        if (Math.abs(theta) > 1.35) { theta = Math.sign(theta) * 1.35; omega *= -.2; }
      }
      sliderAccel *= Math.exp(-8 * dt);
      // If pointer events pause, treat the slider as stationary on the next move.
      if (now - lastTime > 100) sliderVelocity = 0;
      horizontalAccel *= Math.exp(-5 * dt);
    }
    swing.setAttribute('transform', `rotate(${-theta * 180 / Math.PI})`);
  }
  requestAnimationFrame(frame);
}
