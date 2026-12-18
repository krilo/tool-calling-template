"use client";

import { useEffect, useRef } from "react";
import {
  Camera,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";

type Phase = "landing" | "thinking" | "results-ready";

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  uniform float time;
  uniform float thinking;
  uniform float ready;
  uniform float aspect;

  // Gaussian falloff keeps the overlapping colors free of visible edges.
  float bloom(vec2 p, vec2 center, float radius) {
    vec2 d = (p - center) / radius;
    return exp(-dot(d, d));
  }

  void main() {
    vec2 span = vec2(sqrt(aspect), inversesqrt(aspect));
    vec2 p = (vUv - 0.5) * span;
    float t = time;
    float landing = 1.0 - thinking - ready;
    float driftRadius = 0.055 + 0.035 * landing + 0.075 * thinking;
    vec2 drift = vec2(sin(t), cos(t * 0.71)) * driftRadius;
    p += 0.032 * sin(p.yx * 5.0 + vec2(t * 0.63, -t * 0.84));

    float base = mix(0.97, 0.89, vUv.y);
    base = mix(base, 0.80, thinking * 0.6);
    base = mix(base, 0.95, ready * 0.75);

    vec2 center = drift + vec2(0.0, -0.10 - 0.26 * ready + 0.08 * thinking);
    float pulse = 1.0 + thinking * 0.14 * sin(t * 2.6);
    vec2 orbit = thinking * vec2(0.14 * cos(t * 1.6), 0.12 * sin(t * 1.9));
    float slate = bloom(p, center + vec2(0.14, 0.09) - drift.yx - orbit, 0.39 * pulse);
    vec2 light = vec2(-0.15, 0.04 * sin(t * 1.3)) + orbit.yx;
    float mist = bloom(p, center + light, 0.31 * pulse);
    float shadowBloom = bloom(p, center + vec2(0.09, -0.03) + drift.yx + orbit, 0.26 * pulse);

    // Anchor the outer blooms to the viewport so they stay visible on narrow screens.
    float travel = 0.045 + 0.05 * landing + 0.075 * thinking;
    vec2 northwest = span * vec2(-0.29, 0.24) + travel * vec2(cos(t), sin(1.3 * t));
    vec2 southwest = span * vec2(-0.22, -0.27) + travel * vec2(sin(1.4 * t), cos(t));
    vec2 southeast = span * vec2(0.31, -0.22) + travel * vec2(cos(1.2 * t), -sin(t));
    float strength = 0.54 + 0.36 * thinking;

    vec3 shade = mix(vec3(base), vec3(0.81 - 0.10 * thinking), slate * 0.85);
    shade = mix(shade, vec3(0.995), mist * 0.95);
    shade = mix(shade, vec3(0.82 - 0.08 * thinking), shadowBloom * 0.86);
    shade = mix(shade, vec3(0.67, 0.77, 0.85), strength * bloom(p, northwest, 0.33));
    shade = mix(shade, vec3(0.76, 0.68, 0.89), strength * bloom(p, southwest, 0.29));
    shade = mix(shade, vec3(0.65, 0.73, 0.79), strength * bloom(p, southeast, 0.25));
    shade = mix(shade, vec3(0.98), 0.23 + 0.66 * ready);

    // Fixed grain breaks up banding without shimmering as the colors move.
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
    gl_FragColor = vec4(shade + (grain - 0.5) * 0.018, 1.0);
  }
`;

export function BackgroundShader({ phase }: { phase: Phase }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(phase);
  const redraw = useRef<() => void>(undefined);

  useEffect(() => {
    target.current = phase;
    redraw.current?.();
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext("webgl2", { depth: false, alpha: true });
    if (!context) return;

    const renderer = new WebGLRenderer({ canvas, context });
    const scene = new Scene();
    const camera = new Camera();
    const uniforms = {
      time: { value: 0 },
      aspect: { value: 1 },
      thinking: { value: 0 },
      ready: { value: 0 },
    };
    const geometry = new PlaneGeometry(2, 2);
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    scene.add(new Mesh(geometry, material));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = performance.now();

    function draw(now: number, immediate = false) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const rate = target.current === "thinking" ? 5 : 2.4;
      const blend = immediate ? 1 : 1 - Math.exp(-dt * rate);
      const { thinking, ready, time } = uniforms;
      thinking.value +=
        (Number(target.current === "thinking") - thinking.value) * blend;
      ready.value +=
        (Number(target.current === "results-ready") - ready.value) * blend;
      if (!reduced.matches) {
        const landing = 1 - thinking.value - ready.value;
        time.value += dt * (0.11 + 0.22 * landing + 0.72 * thinking.value);
      }
      renderer.render(scene, camera);
    }

    function animate(now: number) {
      if (uniforms.thinking.value > 0.1 || now - last >= 1000 / 24) draw(now);
      frame = requestAnimationFrame(animate);
    }

    function restart() {
      cancelAnimationFrame(frame);
      draw(performance.now(), true);
      if (!reduced.matches) frame = requestAnimationFrame(animate);
    }

    function resize() {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const scale = Math.min(1, 1440 / Math.max(width, height));
      renderer.setSize(width * scale, height * scale, false);
      uniforms.aspect.value = width / height;
      renderer.render(scene, camera);
    }

    redraw.current = () => {
      if (reduced.matches) draw(performance.now(), true);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    reduced.addEventListener("change", restart);
    resize();
    restart();

    return () => {
      redraw.current = undefined;
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", restart);
      observer.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-phase={phase}
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
      style={{
        background:
          "radial-gradient(ellipse at 50% 60%, #d2d2d2, #e6e6e6 35%, #f5f5f5 75%)",
      }}
    />
  );
}
