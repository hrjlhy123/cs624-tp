import { useIsFocused } from "@react-navigation/native";
import { useEffect, useRef } from "react";

const planes = [
  { count: 24, speed: 0.55, radius: 1.15, glow: 3, opacity: 0.27, parallax: 6, color: "75, 129, 190" },
  { count: 23, speed: 0.85, radius: 1.45, glow: 5, opacity: 0.53, parallax: 13, color: "77, 179, 221" },
  { count: 20, speed: 1.15, radius: 1.8, glow: 7, opacity: 0.76, parallax: 23, color: "129, 225, 236" },
];

type Point = {
  u: number;
  v: number;
  phase: number;
  drift: number;
  x: number;
  y: number;
  pull: number;
};

function makePoints(count: number, plane: number): Point[] {
  let seed = 1249 + plane * 499;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  return Array.from({ length: count }, (_, index) => {
    const side = index % 2;
    const spread = 0.08 + Math.pow(random(), 1.45) * 0.45;
    return {
      u: side ? 1 - spread : spread,
      v: (Math.floor(index / 2) + random()) / Math.ceil(count / 2),
      phase: random() * Math.PI * 2,
      drift: 9 + random() * 14,
      x: 0,
      y: 0,
      pull: 0,
    };
  });
}

function makeGlow(color: string) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const painter = sprite.getContext("2d");
  if (!painter) return null;
  const glow = painter.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, `rgba(${color}, 0.9)`);
  glow.addColorStop(0.28, `rgba(${color}, 0.34)`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  painter.fillStyle = glow;
  painter.fillRect(0, 0, 32, 32);
  return sprite;
}

export function NetworkCanvas() {
  const focused = useIsFocused();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !focused) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const layers = planes.map((plane, index) => ({
      ...plane,
      points: makePoints(plane.count, index),
      sprite: makeGlow(plane.color),
    }));
    const pointer = { x: 0, y: 0, active: false, touch: false };
    let width = 0;
    let height = 0;
    let bounds = element.getBoundingClientRect();
    let frame = 0;
    let last = 0;
    let time = 0;
    let focus = 0;
    let parallaxX = 0;
    let parallaxY = 0;

    function draw() {
      if (!context || width === 0 || height === 0) return;
      context.clearRect(0, 0, width, height);
      context.fillStyle = "rgba(5, 13, 25, 0.70)";
      context.fillRect(0, 0, width, height);

      const reach = Math.min(200, Math.max(104, width * 0.16));
      const compact = width < 600;
      const linkRange = Math.max(110, Math.min(235, Math.hypot(width, height) * (compact ? 0.2 : 0.145)));
      const linkRangeSquared = linkRange * linkRange;

      for (const layer of layers) {
        const count = compact ? Math.ceil(layer.points.length * 0.7) : layer.points.length;
        for (let index = 0; index < count; index += 1) {
          const point = layer.points[index];
          const drift = time * layer.speed + point.phase;
          const x = point.u * width + Math.sin(drift * 0.7 + point.phase) * point.drift + parallaxX * layer.parallax;
          const y = point.v * height + Math.cos(drift * 0.55) * point.drift + parallaxY * layer.parallax;
          const dx = pointer.x - x;
          const dy = pointer.y - y;
          const nearness = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
          point.pull = nearness * nearness * focus;
          point.x = x + dx * point.pull * 0.72;
          point.y = y + dy * point.pull * 0.72;
        }

        context.lineWidth = layer.radius < 1.3 ? 0.85 : 1.2;
        context.strokeStyle = `rgb(${layer.color})`;
        for (let a = 0; a < count; a += 1) {
          const first = layer.points[a];
          for (let b = a + 1; b < count; b += 1) {
            const second = layer.points[b];
            const dx = first.x - second.x;
            const dy = first.y - second.y;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared > linkRangeSquared) continue;
            const weight = 1 - Math.sqrt(distanceSquared) / linkRange;
            const pull = Math.max(first.pull, second.pull);
            context.globalAlpha = layer.opacity * (0.65 * weight + 0.5 * pull);
            context.beginPath();
            context.moveTo(first.x, first.y);
            context.lineTo(second.x, second.y);
            context.stroke();
          }
        }

        if (focus > 0.02 && layer.radius > 1.5) {
          const nearest = layer.points.slice(0, count)
            .filter((point) => point.pull > 0.09)
            .sort((a, b) => b.pull - a.pull)
            .slice(0, 3);
          for (const point of nearest) {
            context.globalAlpha = (point.pull - 0.09) * 0.68;
            context.beginPath();
            context.moveTo(point.x, point.y);
            context.lineTo(pointer.x, pointer.y);
            context.stroke();
          }
        }

        context.fillStyle = `rgb(${layer.color})`;
        for (let index = 0; index < count; index += 1) {
          const { x, y, pull, phase } = layer.points[index];
          const glow = layer.glow * (1 + pull * 1.6);
          context.globalAlpha = layer.opacity * (0.73 + Math.sin(time + phase) * 0.12) + pull * 0.28;
          if (layer.sprite) context.drawImage(layer.sprite, x - glow, y - glow, glow * 2, glow * 2);
          context.beginPath();
          context.arc(x, y, layer.radius + pull * 0.6, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.globalAlpha = 1;
    }

    function resize() {
      if (!element || !context) return;
      bounds = element.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.45, 1900 / Math.max(width, height, 1));
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }

    function tick(now: number) {
      frame = window.requestAnimationFrame(tick);
      const elapsed = now - last;
      if (elapsed < 24) return;
      last = now;
      const step = Math.min(elapsed, 48);
      time += step * 0.00038;
      const ease = 1 - Math.exp(-step / 115);
      focus += ((pointer.active ? 1 : 0) - focus) * ease;
      const tx = pointer.active ? pointer.x / Math.max(1, width) * 2 - 1 : 0;
      const ty = pointer.active ? pointer.y / Math.max(1, height) * 2 - 1 : 0;
      parallaxX += (tx - parallaxX) * ease;
      parallaxY += (ty - parallaxY) * ease;
      draw();
    }

    function syncMotion() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      if (document.hidden || reduced.matches) {
        focus = parallaxX = parallaxY = 0;
        pointer.active = false;
        draw();
      } else {
        last = performance.now();
        frame = window.requestAnimationFrame(tick);
      }
    }

    function updatePointer(event: PointerEvent) {
      if (reduced.matches || (event.pointerType === "touch" && event.type !== "pointerdown" && !pointer.touch)) return;
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      pointer.x = x;
      pointer.y = y;
      pointer.touch = event.pointerType === "touch";
      pointer.active = x >= 0 && x <= width && y >= 0 && y <= height;
      if (pointer.active && event.type === "pointerdown") focus = Math.max(focus, 0.5);
    }

    function releasePointer() {
      pointer.active = pointer.touch = false;
    }

    function releaseTouch(event: PointerEvent) {
      if (event.pointerType === "touch") releasePointer();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    syncMotion();
    window.addEventListener("pointermove", updatePointer, { passive: true });
    window.addEventListener("pointerdown", updatePointer, { passive: true });
    window.addEventListener("pointerup", releaseTouch, { passive: true });
    window.addEventListener("pointercancel", releasePointer, { passive: true });
    window.addEventListener("blur", releasePointer);
    document.documentElement.addEventListener("pointerleave", releasePointer);
    document.addEventListener("visibilitychange", syncMotion);
    reduced.addEventListener("change", syncMotion);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", updatePointer);
      window.removeEventListener("pointerdown", updatePointer);
      window.removeEventListener("pointerup", releaseTouch);
      window.removeEventListener("pointercancel", releasePointer);
      window.removeEventListener("blur", releasePointer);
      document.documentElement.removeEventListener("pointerleave", releasePointer);
      document.removeEventListener("visibilitychange", syncMotion);
      reduced.removeEventListener("change", syncMotion);
    };
  }, [focused]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
    />
  );
}
