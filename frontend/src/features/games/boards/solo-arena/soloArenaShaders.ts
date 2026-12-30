import * as THREE from 'three';

/**
 * Custom GLSL ShaderMaterials designed to work cleanly with Selective HDR UnrealBloomPass.
 * Bright emissive values (> 1.0) bloom softly while darker scene surfaces stay crisp.
 */

export function createEnergySlashShader(colorHex: string, secondaryHex = '#ffffff'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.95 },
      uIntensity: { value: 1.85 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFade;
      attribute float aFade;
      void main() {
        vUv = uv;
        vFade = aFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uOpacity;
      uniform float uIntensity;
      varying vec2 vUv;
      varying float vFade;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        float edge = 1.0 - abs(vUv.y * 2.0 - 1.0);
        edge = pow(max(edge, 0.0), 1.45);
        float streak = 0.72 + 0.28 * sin(vUv.x * 26.0 - uTime * 28.0);
        float noise = 0.8 + 0.2 * hash(floor(vUv * vec2(18.0, 6.0) - vec2(uTime * 12.0, 0.0)));
        float core = pow(max(vFade, 0.0), 2.4) * pow(edge, 0.85);
        vec3 col = mix(uColor, uColor2, clamp(core * 1.2, 0.0, 1.0)) * uIntensity * streak * noise;
        float alpha = vFade * vFade * edge * uOpacity;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createFresnelShieldShader(colorHex = '#38bdf8'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.85 },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFlash;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.3);
        float scan = 0.85 + 0.15 * sin(vUv.y * 42.0 - uTime * 8.0);
        float grid = smoothstep(0.92, 1.0, abs(sin(vUv.x * 24.0))) * 0.25;
        vec3 col = mix(uColor, vec3(1.0), uFlash * 0.72 + fresnel * 0.4) * (1.25 + uFlash * 1.4) * scan;
        float alpha = clamp((fresnel * 0.9 + grid + 0.08 + uFlash * 0.45) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createEnergyCoreShader(colorHex: string, secondaryHex = '#ffffff'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.92 },
      uIntensity: { value: 1.65 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uOpacity;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.6);
        float bands = 0.65 + 0.35 * sin(vUv.y * 18.0 - uTime * 22.0 + sin(vUv.x * 12.0 + uTime * 9.0));
        vec3 col = mix(uColor2, uColor, rim) * bands * uIntensity;
        float alpha = clamp((0.55 + rim * 0.45) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createGroundRuneShader(
  colorHex: string,
  secondaryHex = '#ffffff',
  patternMode = 0, // 0: arcane geometric, 1: psychic concentric, 2: frost star, 3: sonic wave
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.9 },
      uPattern: { value: patternMode },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uOpacity;
      uniform float uPattern;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        if (r > 1.0) discard;

        float mask = 0.0;
        if (uPattern < 0.5) {
          // Arcane magic circle
          float outer = smoothstep(0.035, 0.0, abs(r - 0.88));
          float inner = smoothstep(0.03, 0.0, abs(r - 0.62));
          float spokes = smoothstep(0.06, 0.0, abs(sin(ang * 3.0 + uTime * 2.2))) * step(0.18, r) * step(r, 0.88);
          float runes = smoothstep(0.25, 0.75, sin(ang * 12.0 - uTime * 4.0)) * smoothstep(0.07, 0.0, abs(r - 0.75));
          mask = max(max(outer, inner), max(spokes * 0.75, runes));
        } else if (uPattern < 1.5) {
          // Psychic concentric ripples
          mask = smoothstep(0.35, 0.92, sin(r * 24.0 - uTime * 10.0)) * (1.0 - r);
        } else if (uPattern < 2.5) {
          // Frost star crystal
          float star = 0.55 + 0.3 * abs(cos(ang * 3.0 + uTime * 1.4));
          mask = smoothstep(0.05, 0.0, abs(r - star)) + smoothstep(0.04, 0.0, abs(sin(ang * 3.0 + uTime * 1.4))) * step(r, star) * 0.65;
        } else {
          // Sonic expanding ring
          float wave = smoothstep(0.05, 0.0, abs(r - fract(uTime * 1.8))) * (1.0 - r * 0.6);
          float ring = smoothstep(0.03, 0.0, abs(r - 0.78));
          mask = max(wave, ring * 0.7);
        }

        float alpha = clamp(mask * (1.0 - r * 0.35) * uOpacity, 0.0, 1.0);
        if (alpha < 0.03) discard;
        vec3 col = mix(uColor, uColor2, smoothstep(0.65, 1.0, mask)) * 1.55;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export type StylizedFighterUniforms = {
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uOutlineStrength: { value: number };
};

/**
 * Safely enhances fighter MeshStandardMaterial with subtle stylized midtone lift,
 * colored Fresnel rim-lighting, and a grazing dark ink silhouette edge so all 5
 * GLB art families read cohesively and pop off photographic stage backdrops.
 */
export function enhanceFighterMaterial(
  mat: THREE.MeshStandardMaterial,
  accentHex: string,
): StylizedFighterUniforms {
  // Defensive guard: strip redundant full-albedo self-emissive (e.g. chiikawa_usagi.glb)
  if (mat.emissiveMap && mat.map && mat.emissiveMap === mat.map) {
    mat.emissiveMap = null;
    mat.emissive.setHex(0x000000);
    mat.emissiveIntensity = 0;
    mat.roughness = Math.max(mat.roughness, 0.78);
  }
  mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, 0.42);
  if (mat.metalness < 0.4) {
    mat.roughness = Math.max(mat.roughness, 0.62);
  }
  const existing = mat.userData?.stylizedUniforms as StylizedFighterUniforms | undefined;
  if (existing) {
    existing.uRimColor.value.set(accentHex);
    return existing;
  }

  const uniforms: StylizedFighterUniforms = {
    uRimColor: { value: new THREE.Color(accentHex) },
    uRimStrength: { value: 0.16 },
    uOutlineStrength: { value: 0.32 },
  };
  mat.userData = { ...(mat.userData || {}), stylizedUniforms: uniforms };

  // Safe in Node.js headless tests and real WebGL browsers alike.
  mat.customProgramCacheKey = () => 'focoya-cel-rim-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;
    shader.uniforms.uOutlineStrength = uniforms.uOutlineStrength;

    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uOutlineStrength;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      {
        vec3 nView = normalize(normal);
        vec3 vDir = normalize(vViewPosition);
        float ndv = clamp(abs(dot(nView, vDir)), 0.0, 1.0);
        // Tight silhouette-only colored Fresnel rim, attenuated on bright albedos so white/pastel never blow out
        float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        float rimMask = 1.0 - clamp(luma * 0.72, 0.0, 0.72);
        float rim = pow(1.0 - ndv, 3.8);
        gl_FragColor.rgb += uRimColor * rim * uRimStrength * rimMask;
        // Grazing dark ink contour on outer edge
        float edgeMask = 1.0 - smoothstep(0.05, 0.28, ndv);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.34, edgeMask * uOutlineStrength);
      }
      #include <dithering_fragment>
      `,
    );
  };
  mat.needsUpdate = true;
  return uniforms;
}

/**
 * Sweeping 3D crescent blade/fist smear shader driven by uProgress in [0..1].
 * Carves a white-hot leading tip with streaky fading energy tail.
 */
export function createCrescentSlashShader(
  colorHex: string,
  secondaryHex = '#ffffff',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uIntensity: { value: 1.9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        // Compute polar angle & normalized radius inside RingGeometry UVs
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float radialBand = smoothstep(0.32, 0.72, r) * (1.0 - smoothstep(0.84, 1.0, r));
        // Sweep across arc [0..1] along atan angle mapped from UV
        float ang = (atan(p.y, p.x) + 3.14159265) / 6.2831853;
        float head = uProgress * 1.15;
        float tailLen = 0.42;
        float d = fract(head - ang);
        float trail = (1.0 - smoothstep(0.0, tailLen, d)) * step(d, tailLen);
        float streak = 0.74 + 0.26 * sin(r * 36.0 - uProgress * 22.0);
        float fadeOut = 1.0 - smoothstep(0.62, 1.0, uProgress);
        float core = pow(max(trail, 0.0), 2.8) * smoothstep(0.55, 0.9, r);
        vec3 col = mix(uColor, uColor2, clamp(core * 1.45, 0.0, 1.0)) * uIntensity * streak;
        float alpha = radialBand * trail * fadeOut;
        if (alpha < 0.025) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Rising procedural anime ki / chakra flame shell for charging & high energy stocks.
 */
export function createKiAuraShader(
  colorHex: string,
  secondaryHex = '#ffffff',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.72 },
      uIntensity: { value: 1.55 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uOpacity;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.75);
        float vertical = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float tongue1 = sin(vUv.x * 37.699 + sin(vUv.y * 8.0 - uTime * 9.0) * 1.4);
        float tongue2 = sin(vUv.x * 18.85 - uTime * 2.5 + vUv.y * 12.0 - uTime * 13.0);
        float flame = smoothstep(-0.2, 0.85, tongue1 * 0.55 + tongue2 * 0.45 + (1.0 - vUv.y) * 0.5);
        float alpha = clamp((fresnel * 0.75 + 0.25) * vertical * flame * uOpacity, 0.0, 1.0);
        if (alpha < 0.03) discard;
        vec3 col = mix(uColor, uColor2, fresnel * 0.65) * uIntensity;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Radial shattered-ground / scorch / frost fissure decal shader for heavy slams & meteors.
 */
export function createGroundCrackShader(
  colorHex: string,
  secondaryHex = '#fef08a',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0.95 },
      uGlow: { value: 1.0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uGlow;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float jitter = sin(r * 19.0 + sin(ang * 7.0) * 1.5) * 0.14;
        float spokes = abs(sin((ang + jitter) * 5.0));
        float crack = smoothstep(0.085, 0.015, spokes) * (1.0 - smoothstep(0.65, 1.0, r));
        float subCracks = smoothstep(0.055, 0.01, abs(sin((ang - jitter * 1.2) * 8.0 + 0.5))) * step(0.18, r) * (1.0 - smoothstep(0.45, 0.92, r));
        float crater = smoothstep(0.28, 0.0, r) * 0.72;
        float scorch = smoothstep(0.75, 0.12, r) * 0.32;
        float fissures = max(crack, subCracks * 0.8);
        vec3 baseCol = vec3(0.05, 0.04, 0.06);
        vec3 glowCol = mix(uColor, uColor2, crack) * (1.25 * uGlow);
        vec3 col = mix(baseCol, glowCol, clamp(fissures * 1.3 + crater * 0.35, 0.0, 1.0));
        float alpha = clamp((fissures * 0.95 + crater + scorch) * uOpacity, 0.0, 1.0);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * High-velocity helical energy beam sheath shader replacing flat solid beam cylinders.
 */
export function createSwirlBeamShader(
  colorHex: string,
  secondaryHex = '#ffffff',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.92 },
      uIntensity: { value: 1.9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uColor2;
      uniform float uOpacity;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.6);
        float helix1 = 0.5 + 0.5 * sin(vUv.x * 18.85 + vUv.y * 22.0 - uTime * 34.0);
        float helix2 = 0.5 + 0.5 * sin(vUv.x * 12.56 - vUv.y * 16.0 - uTime * 24.0);
        float wave = smoothstep(0.18, 0.92, helix1 * 0.65 + helix2 * 0.35);
        vec3 col = mix(uColor, uColor2, clamp(edge * 0.55 + wave * 0.45, 0.0, 1.0)) * uIntensity;
        float alpha = clamp((0.36 + wave * 0.64) * (0.45 + edge * 0.55) * uOpacity, 0.0, 1.0);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Final display-space cinematic post-processing shader for Three.js ShaderPass.
 * Adds subtle arcade edge vignette, transient radial chromatic aberration on
 * Crit/Ult/KO impacts, and a crisp 2-frame contrast flash.
 */
export function createArenaPostShader() {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uVignette: { value: 0.24 },
      uChromatic: { value: 0.0 },
      uFlash: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uVignette;
      uniform float uChromatic;
      uniform float uFlash;
      varying vec2 vUv;

      void main() {
        vec2 center = vUv - 0.5;
        float dist = length(center);
        vec2 dir = dist > 0.0001 ? center / dist : vec2(0.0);

        vec3 col;
        if (uChromatic > 0.0004) {
          float offset = uChromatic * (0.4 + dist * 1.4);
          float r = texture2D(tDiffuse, clamp(vUv + dir * offset, 0.0, 1.0)).r;
          float g = texture2D(tDiffuse, vUv).g;
          float b = texture2D(tDiffuse, clamp(vUv - dir * offset, 0.0, 1.0)).b;
          col = vec3(r, g, b);
        } else {
          col = texture2D(tDiffuse, vUv).rgb;
        }

        float vig = smoothstep(0.36, 0.92, dist);
        col *= 1.0 - vig * uVignette;

        if (uFlash > 0.001) {
          col = mix(col, vec3(1.0, 0.98, 0.92), uFlash * 0.28);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}
