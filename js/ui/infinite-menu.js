/**
 * InfiniteMenu 3D Fibonacci spherical menu (Vanilla JS + WebGL2 + Canvas 2D fallback)
 * Matches React Bits InfiniteMenu props, arcball physics, snap, intro, and info HUD.
 */

function normalizeVec3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function crossVec3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function quatIdentity() {
  return [0, 0, 0, 1];
}

function quatNormalize(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function quatMultiply(a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ];
}

function quatFromAxisAngle(axis, angle) {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)];
}

function quatSlerp(a, b, t) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let cosom = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cosom < 0) {
    cosom = -cosom;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  let scale0;
  let scale1;
  if (1 - cosom > 0.0001) {
    const omega = Math.acos(Math.min(1, cosom));
    const sinom = Math.sin(omega);
    scale0 = Math.sin((1 - t) * omega) / sinom;
    scale1 = Math.sin(t * omega) / sinom;
  } else {
    scale0 = 1 - t;
    scale1 = t;
  }
  return quatNormalize([
    scale0 * a[0] + scale1 * bx,
    scale0 * a[1] + scale1 * by,
    scale0 * a[2] + scale1 * bz,
    scale0 * a[3] + scale1 * bw
  ]);
}

function quatToMat3RowMajor(q) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const xw = x * w, yw = y * w, zw = z * w;
  return [
    1 - 2 * (yy + zz), 2 * (xy - zw), 2 * (xz + yw),
    2 * (xy + zw), 1 - 2 * (xx + zz), 2 * (yz - xw),
    2 * (xz - yw), 2 * (yz + xw), 1 - 2 * (xx + yy)
  ];
}

function mat3RowMajorToQuat(m) {
  const m00 = m[0], m01 = m[1], m02 = m[2];
  const m10 = m[3], m11 = m[4], m12 = m[5];
  const m20 = m[6], m21 = m[7], m22 = m[8];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    return quatNormalize([(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s]);
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return quatNormalize([0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]);
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return quatNormalize([(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]);
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return quatNormalize([(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]);
}

function perspectiveMat4ColMajor(fovYRad, aspect, near, far) {
  const f = 1 / Math.tan(fovYRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / Math.max(0.01, aspect), 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0
  ]);
}

export function createInfiniteMenu(container, options = {}) {
  if (!container) return { next() {}, prev() {}, goToItem() {}, destroy() {} };

  const {
    items = [],
    count = 160,
    avoidDuplicatesOnScreen = true,
    tileSize = 0.63,
    roundness = 0.2,
    zoom = 1.65,
    pullBack = 1,
    stretch = 0.6,
    inertia = 0.6,
    autoplay = 3,
    grayscale = true,
    dim = 0.5,
    intro = true,
    showInfo = true,
    theme = 'dark',
    accentColor = '#ffffff'
  } = options;

  if (!Array.isArray(items) || items.length === 0) {
    return { next() {}, prev() {}, goToItem() {}, destroy() {} };
  }

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('div');
  root.className = `infinite-menu${theme === 'light' ? ' infinite-menu--light' : ''}`;
  root.style.setProperty('--im-accent', accentColor);

  const canvas = document.createElement('canvas');
  canvas.className = 'infinite-menu__canvas';
  canvas.setAttribute('aria-label', 'Esfera interactiva 3D de relatos');

  const scrim = document.createElement('div');
  scrim.className = 'infinite-menu__scrim';

  root.appendChild(canvas);
  root.appendChild(scrim);

  let overlay = null;
  let titleEl = null;
  let descEl = null;
  let counterEl = null;
  let actionEl = null;
  let prevBtn = null;
  let nextBtn = null;

  if (showInfo) {
    overlay = document.createElement('div');
    overlay.className = 'infinite-menu__overlay';

    const topBar = document.createElement('div');
    topBar.className = 'infinite-menu__top';

    const hintEl = document.createElement('span');
    hintEl.className = 'infinite-menu__hint';
    hintEl.textContent = 'Arrastra para girar';

    counterEl = document.createElement('span');
    counterEl.className = 'infinite-menu__counter';
    counterEl.textContent = `01 / ${String(items.length).padStart(2, '0')}`;

    topBar.appendChild(hintEl);
    topBar.appendChild(counterEl);

    const infoBar = document.createElement('div');
    infoBar.className = 'infinite-menu__info';

    titleEl = document.createElement('h3');
    titleEl.className = 'infinite-menu__title';

    const controls = document.createElement('div');
    controls.className = 'infinite-menu__controls';

    prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'infinite-menu__nav infinite-menu__nav--prev';
    prevBtn.setAttribute('aria-label', 'Anterior');
    prevBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';

    actionEl = document.createElement('a');
    actionEl.className = 'infinite-menu__action';
    actionEl.setAttribute('aria-label', 'Explorar');
    actionEl.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>';

    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'infinite-menu__nav infinite-menu__nav--next';
    nextBtn.setAttribute('aria-label', 'Siguiente');
    nextBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>';

    controls.appendChild(prevBtn);
    controls.appendChild(actionEl);
    controls.appendChild(nextBtn);

    descEl = document.createElement('p');
    descEl.className = 'infinite-menu__desc';

    infoBar.appendChild(titleEl);
    infoBar.appendChild(controls);
    infoBar.appendChild(descEl);

    overlay.appendChild(topBar);
    overlay.appendChild(infoBar);
    root.appendChild(overlay);
  }

  container.innerHTML = '';
  container.appendChild(root);

  // Build spherical tiles (antipodal pair relaxation eliminates on-screen duplicates)
  const sphereRadius = 2.0;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const useAntipodal = Boolean(avoidDuplicatesOnScreen && items.length >= 6);
  const tiles = [];

  function pushTile(normal, itemIndex) {
    const refUp = Math.abs(normal[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
    const right = normalizeVec3(crossVec3(refUp, normal));
    const up = normalizeVec3(crossVec3(normal, right));
    const qTarget = mat3RowMajorToQuat([
      right[0], right[1], right[2],
      up[0], up[1], up[2],
      normal[0], normal[1], normal[2]
    ]);
    tiles.push({ normal, right, up, qTarget, itemIndex });
  }

  if (useAntipodal) {
    const pairCount = items.length;
    const basePts = [];
    for (let k = 0; k < pairCount; k += 1) {
      const y = 0.06 + (0.88 * (k + 0.5)) / pairCount;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * k;
      basePts.push(normalizeVec3([Math.cos(theta) * r, y, Math.sin(theta) * r]));
    }

    for (let iter = 0; iter < 25; iter += 1) {
      const forces = basePts.map(() => [0, 0, 0]);
      for (let i = 0; i < pairCount; i += 1) {
        const pi = basePts[i];
        let fx = 0, fy = 0, fz = 0;
        for (let j = 0; j < pairCount; j += 1) {
          if (i === j) continue;
          const pj = basePts[j];
          // Force from pj and its antipode -pj
          for (let sign = 1; sign >= -1; sign -= 2) {
            const dx = pi[0] - sign * pj[0];
            const dy = pi[1] - sign * pj[1];
            const dz = pi[2] - sign * pj[2];
            const d2 = dx * dx + dy * dy + dz * dz + 0.0004;
            const w = 1 / (d2 * Math.sqrt(d2));
            fx += dx * w;
            fy += dy * w;
            fz += dz * w;
          }
        }
        forces[i] = [fx, fy, fz];
      }
      const step = 0.018 / Math.sqrt(pairCount);
      for (let i = 0; i < pairCount; i += 1) {
        const pi = basePts[i];
        const fi = forces[i];
        basePts[i] = normalizeVec3([
          pi[0] + fi[0] * step,
          pi[1] + fi[1] * step,
          pi[2] + fi[2] * step
        ]);
      }
    }

    for (let k = 0; k < pairCount; k += 1) {
      const p = basePts[k];
      pushTile(p, k);
      pushTile([-p[0], -p[1], -p[2]], k);
    }
  } else {
    const fibCount = Math.max(12, count);
    const fibPts = [];
    for (let i = 0; i < fibCount; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / fibCount;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      fibPts.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
    }

    // Anti-neighbor spatial assignment so identical images spread out cleanly
    const assigned = new Array(fibCount).fill(-1);
    for (let i = 0; i < fibCount; i += 1) {
      const p = fibPts[i];
      let bestItem = i % items.length;
      let bestMinDot = -2;
      for (let cand = 0; cand < items.length; cand += 1) {
        let maxDotSame = -2;
        for (let j = 0; j < i; j += 1) {
          if (assigned[j] !== cand) continue;
          const q = fibPts[j];
          const dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
          if (dot > maxDotSame) maxDotSame = dot;
        }
        if (maxDotSame < bestMinDot || bestMinDot === -2) {
          bestMinDot = maxDotSame;
          bestItem = cand;
        }
      }
      assigned[i] = bestItem;
      pushTile(p, bestItem);
    }
  }

  const tileCount = tiles.length;
  const baseTileDiam = Math.sqrt((4 * Math.PI * sphereRadius * sphereRadius) / tileCount);
  const quadSize = baseTileDiam * 0.72 * (tileSize / 0.63);
  const baseCameraZ = sphereRadius + 2.18 / Math.max(0.5, zoom);

  // Build texture atlas for items
  const cols = Math.ceil(Math.sqrt(items.length));
  const rows = Math.ceil(items.length / cols);
  const maxDim = 2048;
  const cellSize = Math.min(512, Math.floor(maxDim / Math.max(cols, rows)));
  const atlasWidth = cols * cellSize;
  const atlasHeight = rows * cellSize;

  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = atlasWidth;
  atlasCanvas.height = atlasHeight;
  const atlasCtx = atlasCanvas.getContext('2d');
  const loadedImages = new Array(items.length).fill(null);
  let atlasDirty = true;

  if (atlasCtx) {
    atlasCtx.fillStyle = theme === 'light' ? '#dfe5e1' : '#1d2d23';
    atlasCtx.fillRect(0, 0, atlasWidth, atlasHeight);
  }

  const tileUVRects = new Float32Array(tileCount * 4);
  for (let i = 0; i < tileCount; i += 1) {
    const idx = tiles[i].itemIndex;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const pad = 0.004;
    const u0 = col / cols + pad / cols;
    const v0 = row / rows + pad / rows;
    const uScale = (1 - pad * 2) / cols;
    const vScale = (1 - pad * 2) / rows;
    tileUVRects[i * 4 + 0] = u0;
    tileUVRects[i * 4 + 1] = v0;
    tileUVRects[i * 4 + 2] = uScale;
    tileUVRects[i * 4 + 3] = vScale;
  }

  const imageRefs = [];
  items.forEach((item, idx) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let retriedNoCors = false;
    img.onload = () => {
      loadedImages[idx] = img;
      if (atlasCtx) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const dx = col * cellSize;
        const dy = row * cellSize;
        const sw = img.naturalWidth || img.width || 1;
        const sh = img.naturalHeight || img.height || 1;
        const srcRatio = sw / sh;
        let sx = 0, sy = 0, sWidth = sw, sHeight = sh;
        if (srcRatio > 1) {
          sWidth = sh;
          sx = (sw - sWidth) * 0.5;
        } else if (srcRatio < 1) {
          sHeight = sw;
          sy = (sh - sHeight) * 0.5;
        }
        atlasCtx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, cellSize, cellSize);
        atlasDirty = true;
        needsRender = true;
        if (isVisible) startLoop();
      }
    };
    img.onerror = () => {
      if (!retriedNoCors && /^https?:/i.test(item.image || '')) {
        retriedNoCors = true;
        const retryImg = new Image();
        retryImg.decoding = 'async';
        retryImg.onload = () => {
          loadedImages[idx] = retryImg;
          if (gl) {
            gl = null;
            fallbackCtx = canvas.getContext('2d');
          }
          needsRender = true;
          if (isVisible) startLoop();
        };
        retryImg.src = item.image;
      }
    };
    img.src = item.image;
    imageRefs.push(img);
  });

  // WebGL2 Renderer initialization
  let gl = null;
  let glState = null;
  let fallbackCtx = null;

  function initWebGL2() {
    try {
      const ctx = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      if (!ctx) return false;

      const vsSource = `#version 300 es
        precision highp float;
        layout(location = 0) in vec2 aPos;
        layout(location = 1) in vec2 aUV;
        layout(location = 2) in vec3 aNormal;
        layout(location = 3) in vec3 aRight;
        layout(location = 4) in vec3 aUp;
        layout(location = 5) in vec4 aTileUVRect;

        uniform mat3 uRotMat;
        uniform mat4 uProjMat;
        uniform float uCameraZ;
        uniform float uRadius;
        uniform float uQuadSize;
        uniform vec2 uStretchVec;

        out vec2 vLocalUV;
        out vec2 vTexUV;
        out float vFocus;
        out float vDepth;

        void main() {
          vec3 wn = uRotMat * aNormal;
          if (wn.z < -0.18) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vLocalUV = vec2(0.0);
            vTexUV = vec2(0.0);
            vFocus = 0.0;
            vDepth = 0.0;
            return;
          }

          vec3 wr = uRotMat * aRight;
          vec3 wu = uRotMat * aUp;

          vec2 stretchedPos = aPos;
          stretchedPos.x *= (1.0 + abs(uStretchVec.x) * 0.25);
          stretchedPos.y *= (1.0 + abs(uStretchVec.y) * 0.25);

          vec3 worldCenter = wn * uRadius;
          vec3 worldPos = worldCenter + (wr * stretchedPos.x + wu * stretchedPos.y) * uQuadSize;
          worldPos.x += uStretchVec.x * (1.0 - max(0.0, wn.z)) * 0.14;
          worldPos.y += uStretchVec.y * (1.0 - max(0.0, wn.z)) * 0.14;

          vec4 viewPos = vec4(worldPos.x, worldPos.y, worldPos.z - uCameraZ, 1.0);
          gl_Position = uProjMat * viewPos;

          vLocalUV = aPos;
          vTexUV = aTileUVRect.xy + aUV * aTileUVRect.zw;
          vFocus = smoothstep(0.935, 0.996, wn.z);
          vDepth = clamp((worldPos.z + uRadius) / (2.0 * uRadius), 0.0, 1.0);
        }
      `;

      const fsSource = `#version 300 es
        precision highp float;
        in vec2 vLocalUV;
        in vec2 vTexUV;
        in float vFocus;
        in float vDepth;

        uniform float uRoundness;
        uniform float uGrayscale;
        uniform float uDim;
        uniform sampler2D uAtlas;

        out vec4 outColor;

        void main() {
          float rad = clamp(uRoundness, 0.0, 0.5) * 0.5;
          vec2 p = abs(vLocalUV) - (vec2(0.5) - vec2(rad));
          float d = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - rad;
          if (d > 0.004) discard;
          float alpha = 1.0 - smoothstep(-0.008, 0.004, d);

          vec4 tex = texture(uAtlas, vTexUV);
          float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 grayCol = vec3(luma);
          vec3 color = mix(tex.rgb, grayCol, uGrayscale * (1.0 - vFocus));

          float baseBright = mix(1.0 - clamp(uDim, 0.0, 0.88), 1.0, vFocus);
          float edgeFade = smoothstep(0.12, 0.85, vDepth);
          color *= baseBright * mix(0.45, 1.0, edgeFade);

          outColor = vec4(color, alpha * edgeFade);
        }
      `;

      function compile(type, src) {
        const shader = ctx.createShader(type);
        ctx.shaderSource(shader, src);
        ctx.compileShader(shader);
        if (!ctx.getShaderParameter(shader, ctx.COMPILE_STATUS)) {
          ctx.deleteShader(shader);
          return null;
        }
        return shader;
      }

      const vs = compile(ctx.VERTEX_SHADER, vsSource);
      const fs = compile(ctx.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) return false;

      const program = ctx.createProgram();
      ctx.attachShader(program, vs);
      ctx.attachShader(program, fs);
      ctx.linkProgram(program);
      if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
        return false;
      }

      const vao = ctx.createVertexArray();
      ctx.bindVertexArray(vao);

      // Base unit quad: (x, y, u, v)
      const quadVerts = new Float32Array([
        -0.5,  0.5, 0, 0,
        -0.5, -0.5, 0, 1,
         0.5, -0.5, 1, 1,
        -0.5,  0.5, 0, 0,
         0.5, -0.5, 1, 1,
         0.5,  0.5, 1, 0
      ]);
      const quadBuf = ctx.createBuffer();
      ctx.bindBuffer(ctx.ARRAY_BUFFER, quadBuf);
      ctx.bufferData(ctx.ARRAY_BUFFER, quadVerts, ctx.STATIC_DRAW);
      ctx.enableVertexAttribArray(0);
      ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 16, 0);
      ctx.enableVertexAttribArray(1);
      ctx.vertexAttribPointer(1, 2, ctx.FLOAT, false, 16, 8);

      const normalsArr = new Float32Array(tileCount * 3);
      const rightsArr = new Float32Array(tileCount * 3);
      const upsArr = new Float32Array(tileCount * 3);
      for (let i = 0; i < tileCount; i += 1) {
        normalsArr.set(tiles[i].normal, i * 3);
        rightsArr.set(tiles[i].right, i * 3);
        upsArr.set(tiles[i].up, i * 3);
      }

      function bindInstancedAttr(loc, data, size) {
        const buf = ctx.createBuffer();
        ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
        ctx.bufferData(ctx.ARRAY_BUFFER, data, ctx.STATIC_DRAW);
        ctx.enableVertexAttribArray(loc);
        ctx.vertexAttribPointer(loc, size, ctx.FLOAT, false, 0, 0);
        ctx.vertexAttribDivisor(loc, 1);
      }

      bindInstancedAttr(2, normalsArr, 3);
      bindInstancedAttr(3, rightsArr, 3);
      bindInstancedAttr(4, upsArr, 3);
      bindInstancedAttr(5, tileUVRects, 4);
      ctx.bindVertexArray(null);

      const texture = ctx.createTexture();
      ctx.bindTexture(ctx.TEXTURE_2D, texture);
      ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, false);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);

      ctx.enable(ctx.DEPTH_TEST);
      ctx.enable(ctx.BLEND);
      ctx.blendFunc(ctx.SRC_ALPHA, ctx.ONE_MINUS_SRC_ALPHA);

      gl = ctx;
      glState = {
        program,
        vao,
        texture,
        uRotMat: ctx.getUniformLocation(program, 'uRotMat'),
        uProjMat: ctx.getUniformLocation(program, 'uProjMat'),
        uCameraZ: ctx.getUniformLocation(program, 'uCameraZ'),
        uRadius: ctx.getUniformLocation(program, 'uRadius'),
        uQuadSize: ctx.getUniformLocation(program, 'uQuadSize'),
        uStretchVec: ctx.getUniformLocation(program, 'uStretchVec'),
        uRoundness: ctx.getUniformLocation(program, 'uRoundness'),
        uGrayscale: ctx.getUniformLocation(program, 'uGrayscale'),
        uDim: ctx.getUniformLocation(program, 'uDim'),
        uAtlas: ctx.getUniformLocation(program, 'uAtlas')
      };
      return true;
    } catch (_) {
      return false;
    }
  }

  if (!initWebGL2()) {
    fallbackCtx = canvas.getContext('2d');
  }

  // Rotation, physics & snap state
  let currentQuat = tiles[0].qTarget.slice();
  let introProgress = intro && !prefersReducedMotion ? 0 : 1;
  const introStartQuat = quatMultiply(
    quatFromAxisAngle(normalizeVec3([0.35, 1, 0.15]), -1.1),
    tiles[0].qTarget
  );

  let isDragging = false;
  let isHovered = false;
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;
  let velX = 0;
  let velY = 0;
  let moveBlend = intro && !prefersReducedMotion ? 0.9 : 0;
  let snapActive = false;
  let snapFromQuat = quatIdentity();
  let snapToQuat = tiles[0].qTarget.slice();
  let snapProgress = 1;
  let snapDuration = 0.72;
  let activeTileIdx = 0;
  let activeItemIdx = -1;
  let canvasWidth = 600;
  let canvasHeight = 600;
  let dpr = 1;
  let isVisible = true;
  let needsRender = true;
  let rafId = 0;
  let lastTime = 0;
  let lastInteractionTime = performance.now();

  function updateOverlayInfo(itemIdx) {
    if (itemIdx === activeItemIdx) return;
    activeItemIdx = itemIdx;
    const item = items[itemIdx] || items[0];
    if (!showInfo) return;
    if (titleEl) titleEl.textContent = item.title || '';
    if (descEl) descEl.textContent = item.description || '';
    if (counterEl) {
      counterEl.textContent = `${String(itemIdx + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
    }
    if (actionEl) {
      actionEl.href = item.link || '#';
      actionEl.setAttribute('aria-label', `Explorar ${item.title || 'elemento'}`);
    }
  }

  function findFrontTileIndex(rotMat) {
    const r20 = rotMat[6], r21 = rotMat[7], r22 = rotMat[8];
    let bestIdx = 0;
    let bestDot = -2;
    for (let i = 0; i < tiles.length; i += 1) {
      const n = tiles[i].normal;
      const dot = r20 * n[0] + r21 * n[1] + r22 * n[2];
      if (dot > bestDot) {
        bestDot = dot;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function startSnapToTile(targetIdx, duration = 0.72) {
    snapActive = true;
    snapFromQuat = currentQuat.slice();
    snapToQuat = tiles[targetIdx].qTarget.slice();
    snapProgress = 0;
    snapDuration = prefersReducedMotion ? 0.05 : duration;
    needsRender = true;
    if (isVisible) startLoop();
  }

  function stepTo(delta) {
    const baseItem = activeItemIdx >= 0 ? activeItemIdx : tiles[activeTileIdx].itemIndex;
    const targetItem = (baseItem + delta + items.length) % items.length;
    const rotMat = quatToMat3RowMajor(currentQuat);
    const r20 = rotMat[6], r21 = rotMat[7], r22 = rotMat[8];

    let bestTile = -1;
    let bestScore = -2;
    for (let i = 0; i < tiles.length; i += 1) {
      if (tiles[i].itemIndex !== targetItem || i === activeTileIdx) continue;
      const n = tiles[i].normal;
      const dot = r20 * n[0] + r21 * n[1] + r22 * n[2];
      if (dot > bestScore) {
        bestScore = dot;
        bestTile = i;
      }
    }
    if (bestTile < 0) {
      bestTile = tiles.findIndex((t) => t.itemIndex === targetItem);
    }
    if (bestTile >= 0) {
      velX = 0;
      velY = 0;
      startSnapToTile(bestTile, 0.85);
    }
  }

  function resizeCanvas() {
    const rect = root.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || container.clientWidth || 600));
    const h = Math.max(1, Math.round(rect.height || container.clientHeight || 600));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasWidth = w;
    canvasHeight = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (gl) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    needsRender = true;
    renderFrame();
  }

  function renderWebGL2(rotMat, camZ, stretchVec) {
    if (atlasDirty) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, glState.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
        atlasDirty = false;
      } catch (_) {
        gl = null;
        fallbackCtx = canvas.getContext('2d');
        renderCanvas2D(rotMat, camZ);
        return;
      }
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(glState.program);
    gl.bindVertexArray(glState.vao);

    // WebGL mat3 expects column-major float array
    const colMajorRot = new Float32Array([
      rotMat[0], rotMat[3], rotMat[6],
      rotMat[1], rotMat[4], rotMat[7],
      rotMat[2], rotMat[5], rotMat[8]
    ]);
    const projMat = perspectiveMat4ColMajor((52 * Math.PI) / 180, canvasWidth / canvasHeight, 0.1, 30);

    gl.uniformMatrix3fv(glState.uRotMat, false, colMajorRot);
    gl.uniformMatrix4fv(glState.uProjMat, false, projMat);
    gl.uniform1f(glState.uCameraZ, camZ);
    gl.uniform1f(glState.uRadius, sphereRadius);
    gl.uniform1f(glState.uQuadSize, quadSize);
    gl.uniform2f(glState.uStretchVec, stretchVec[0], stretchVec[1]);
    gl.uniform1f(glState.uRoundness, roundness);
    gl.uniform1f(glState.uGrayscale, grayscale ? 1.0 : 0.0);
    gl.uniform1f(glState.uDim, dim);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glState.texture);
    gl.uniform1i(glState.uAtlas, 0);

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, tileCount);
  }

  function renderCanvas2D(rotMat, camZ) {
    if (!fallbackCtx) return;
    const ctx = fallbackCtx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const fovFactor = (canvasHeight * 0.5) / Math.tan((52 * Math.PI) / 360);
    const projected = [];

    for (let i = 0; i < tileCount; i += 1) {
      const n = tiles[i].normal;
      const wz = rotMat[6] * n[0] + rotMat[7] * n[1] + rotMat[8] * n[2];
      if (wz < -0.1) continue;
      const wx = rotMat[0] * n[0] + rotMat[1] * n[1] + rotMat[2] * n[2];
      const wy = rotMat[3] * n[0] + rotMat[4] * n[1] + rotMat[5] * n[2];

      const viewZ = camZ - wz * sphereRadius;
      if (viewZ <= 0.2) continue;
      const scale = fovFactor / viewZ;
      const sx = canvasWidth * 0.5 + wx * sphereRadius * scale;
      const sy = canvasHeight * 0.5 - wy * sphereRadius * scale;
      const sizePx = quadSize * scale * Math.max(0.25, wz);
      projected.push({
        i,
        itemIndex: tiles[i].itemIndex,
        sx,
        sy,
        sizePx,
        wz
      });
    }

    projected.sort((a, b) => a.wz - b.wz);

    for (let k = 0; k < projected.length; k += 1) {
      const p = projected[k];
      const half = p.sizePx * 0.5;
      const rad = half * Math.min(0.48, Math.max(0, roundness));
      const focus = Math.max(0, Math.min(1, (p.wz - 0.935) / 0.061));
      const bright = 1 - dim * (1 - focus);
      ctx.save();
      ctx.globalAlpha = Math.max(0.22, Math.min(1, (p.wz + 0.15) * bright));
      if (grayscale && focus < 0.85) {
        ctx.filter = `grayscale(${((1 - focus) * 100).toFixed(0)}%) brightness(${(bright * 100).toFixed(0)}%)`;
      }
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(p.sx - half, p.sy - half, p.sizePx, p.sizePx, rad);
      } else {
        ctx.rect(p.sx - half, p.sy - half, p.sizePx, p.sizePx);
      }
      ctx.clip();

      const img = loadedImages[p.itemIndex];
      if (img) {
        ctx.drawImage(img, p.sx - half, p.sy - half, p.sizePx, p.sizePx);
      } else {
        ctx.fillStyle = '#253d2e';
        ctx.fillRect(p.sx - half, p.sy - half, p.sizePx, p.sizePx);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function renderFrame() {
    const rotMat = quatToMat3RowMajor(currentQuat);
    const camZ = baseCameraZ + pullBack * 0.65 * moveBlend;
    const stretchVec = [
      Math.max(-1, Math.min(1, velX * 0.18 * stretch)),
      Math.max(-1, Math.min(1, velY * 0.18 * stretch))
    ];

    activeTileIdx = findFrontTileIndex(rotMat);
    updateOverlayInfo(tiles[activeTileIdx].itemIndex);

    if (gl) {
      renderWebGL2(rotMat, camZ, stretchVec);
    } else if (fallbackCtx) {
      renderCanvas2D(rotMat, camZ);
    }
    needsRender = false;
  }

  function handlePointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
    activePointerId = e.pointerId;
    isDragging = true;
    snapActive = false;
    introProgress = 1;
    lastX = e.clientX;
    lastY = e.clientY;
    velX = 0;
    velY = 0;
    lastInteractionTime = performance.now();

    root.classList.add('is-dragging');
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore synthetic capture failures
    }
    if (isVisible) startLoop();
  }

  function handlePointerMove(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    const scale = 3.2 / Math.max(240, Math.min(canvasWidth, canvasHeight));
    const ax = dy * scale;
    const ay = dx * scale;
    const mag = Math.hypot(ax, ay);

    if (mag > 0.0001) {
      const axis = [ax / mag, ay / mag, 0];
      currentQuat = quatNormalize(quatMultiply(quatFromAxisAngle(axis, mag), currentQuat));
      velX = ay * 16;
      velY = -ax * 16;
      moveBlend = Math.min(1, moveBlend + 0.16);
      lastInteractionTime = performance.now();
      needsRender = true;
      if (isVisible) startLoop();
    }
  }

  function handlePointerEnd(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    root.classList.remove('is-dragging');
    lastInteractionTime = performance.now();
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (_) {
      // Ignore release errors
    }
    if (isVisible) startLoop();
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  root.addEventListener('mouseenter', () => {
    isHovered = true;
  });
  root.addEventListener('mouseleave', () => {
    isHovered = false;
    lastInteractionTime = performance.now();
  });

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      lastInteractionTime = performance.now();
      stepTo(-1);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      lastInteractionTime = performance.now();
      stepTo(1);
    });
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(container);
  }
  window.addEventListener('resize', resizeCanvas);

  let autoplayTimer = null;
  if (autoplay && Number(autoplay) > 0) {
    autoplayTimer = window.setInterval(() => {
      if (!isVisible || isDragging || isHovered || snapActive) return;
      if (performance.now() - lastInteractionTime < Number(autoplay) * 850) return;
      stepTo(1);
    }, Number(autoplay) * 1000);
  }

  function tick(now) {
    if (!isVisible) {
      rafId = 0;
      return;
    }
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;
    let keepGoing = false;

    if (introProgress < 1) {
      introProgress = Math.min(1, introProgress + dt / 1.15);
      const ease = 1 - Math.pow(1 - introProgress, 3);
      currentQuat = quatSlerp(introStartQuat, tiles[0].qTarget, ease);
      moveBlend = Math.max(0, 1 - ease);
      needsRender = true;
      keepGoing = true;
    } else if (snapActive) {
      snapProgress = Math.min(1, snapProgress + dt / snapDuration);
      const ease = 1 - Math.pow(1 - snapProgress, 3);
      currentQuat = quatSlerp(snapFromQuat, snapToQuat, ease);
      moveBlend = Math.sin(snapProgress * Math.PI) * 0.45;
      needsRender = true;
      if (snapProgress >= 1) {
        snapActive = false;
        moveBlend = 0;
      } else {
        keepGoing = true;
      }
    } else if (isDragging) {
      keepGoing = true;
    } else {
      const speed = Math.hypot(velX, velY);
      if (speed > 0.04) {
        const ax = -velY * dt;
        const ay = velX * dt;
        const mag = Math.hypot(ax, ay);
        if (mag > 0.00001) {
          currentQuat = quatNormalize(
            quatMultiply(quatFromAxisAngle([ax / mag, ay / mag, 0], mag), currentQuat)
          );
        }
        const friction = Math.pow(0.06 + (1 - Math.max(0, Math.min(0.95, inertia))) * 0.25, dt * 60);
        velX *= friction;
        velY *= friction;
        moveBlend = Math.min(1, speed * 0.16);
        needsRender = true;
        keepGoing = true;
      } else if (Math.abs(velX) > 0 || Math.abs(velY) > 0) {
        velX = 0;
        velY = 0;
        const front = findFrontTileIndex(quatToMat3RowMajor(currentQuat));
        startSnapToTile(front, 0.55);
        keepGoing = true;
      } else if (moveBlend > 0.01) {
        moveBlend = Math.max(0, moveBlend - dt * 3.5);
        needsRender = true;
        keepGoing = true;
      }
    }

    const isMovingNow = isDragging || snapActive || Math.hypot(velX, velY) > 0.45 || introProgress < 0.92;
    root.classList.toggle('is-moving', isMovingNow);

    if (needsRender) {
      renderFrame();
    }

    if (keepGoing) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
    }
  }

  function startLoop() {
    if (rafId || !isVisible) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  let intersectionObserver = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isVisible = entry.isIntersecting;
          if (isVisible) startLoop();
          else stopLoop();
        });
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);
  }

  resizeCanvas();
  renderFrame();
  if (intro && !prefersReducedMotion) startLoop();

  return {
    next() {
      stepTo(1);
    },
    prev() {
      stepTo(-1);
    },
    goToItem(idx) {
      const targetIdx = tiles.findIndex((t) => t.itemIndex === idx);
      if (targetIdx >= 0) startSnapToTile(targetIdx, 0.75);
    },
    destroy() {
      stopLoop();
      if (autoplayTimer) clearInterval(autoplayTimer);
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      window.removeEventListener('resize', resizeCanvas);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerEnd);
      canvas.removeEventListener('pointercancel', handlePointerEnd);
      container.innerHTML = '';
    }
  };
}
