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
    vec2 p = (vUv - 0.5) * vec2(sqrt(aspect), inversesqrt(aspect));
    float t = time;
    vec2 drift = vec2(sin(t), cos(t * 0.71)) * (0.055 + 0.035 * thinking);
    p += 0.032 * sin(p.yx * 5.0 + vec2(t * 0.63, -t * 0.84));

    vec3 sky = mix(vec3(0.69, 0.83, 0.92), vec3(0.87, 0.92, 0.95), 1.0 - vUv.y);
    sky = mix(sky, vec3(0.76, 0.77, 0.97), thinking * 0.6);
    sky = mix(sky, vec3(0.85, 0.94, 0.92), ready * 0.75);

    vec2 center = drift + vec2(0.0, -0.10 - 0.26 * ready + 0.08 * thinking);
    float pulse = 1.0 + thinking * 0.09 * sin(t * 3.0);
    float rose = bloom(p, center + vec2(0.14, 0.09) - drift.yx, 0.39 * pulse);
    float sun = bloom(p, center + vec2(-0.15, 0.04 * sin(t * 1.3)), 0.31 * pulse);
    float coral = bloom(p, center + vec2(0.09, -0.03) + drift.yx, 0.26 * pulse);

    vec3 color = mix(sky, vec3(0.98, 0.66, 0.79), rose * 0.85);
    color = mix(color, vec3(1.0, 0.78, 0.31), sun * 0.95);
    color = mix(color, vec3(1.0, 0.46, 0.24), coral * 0.86);
    color = mix(color, vec3(0.99, 0.98, 0.96), 0.23 + 0.22 * thinking + 0.52 * ready);

    // Fixed grain breaks up banding without shimmering as the colors move.
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
    gl_FragColor = vec4(color + (grain - 0.5) * 0.018, 1.0);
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
      const blend = immediate ? 1 : 1 - Math.exp(-dt * 2.4);
      const { thinking, ready, time } = uniforms;
      thinking.value +=
        (Number(target.current === "thinking") - thinking.value) * blend;
      ready.value +=
        (Number(target.current === "results-ready") - ready.value) * blend;
      if (!reduced.matches) time.value += dt * (0.11 + 0.26 * thinking.value);
      renderer.render(scene, camera);
    }

    function animate(now: number) {
      if (now - last >= 1000 / 24) draw(now);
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
          "radial-gradient(ellipse at 50% 60%, #ffcfac, #e6dbe2 35%, #cce3f2 75%)",
      }}
    />
  );
}
