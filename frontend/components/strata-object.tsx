"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Layer = {
  id: string;
  caption: string;
  fill: string;
  edge: string;
  depth: number;
};

/**
 * A stratigraphic excavation model rendered with real CSS 3D transforms.
 * Five stacked planes on a rotating stage, each one a pipeline tier, plus a
 * counter-rotating core so the object never reads as a flat spinning disc.
 * Pointer position tilts the whole stage; hover explodes the stack apart.
 * Only transform + opacity animate, so it stays on the compositor.
 */
const LAYERS: Layer[] = [
  { id: "L1", caption: "Surface survey", fill: "oklch(96% 0.02 78 / 0.92)", edge: "oklch(70% 0.012 60)", depth: 0 },
  { id: "L2", caption: "Structure", fill: "oklch(90% 0.05 68 / 0.9)", edge: "oklch(62% 0.07 55)", depth: -34 },
  { id: "L3", caption: "Intent", fill: "oklch(78% 0.11 52 / 0.9)", edge: "oklch(55% 0.155 42)", depth: -68 },
  { id: "L4", caption: "Evidence", fill: "oklch(72% 0.075 178 / 0.9)", edge: "oklch(42% 0.075 180)", depth: -102 },
  { id: "L5", caption: "Root cause", fill: "oklch(38% 0.03 58 / 0.95)", edge: "oklch(21% 0.014 58)", depth: -136 },
];

export default function StrataObject({
  activeLayers = 5,
  className,
}: {
  activeLayers?: number;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      setTilt({ x: ny * -12, y: nx * 16 });
    };
    const onLeave = () => setTilt({ x: 0, y: 0 });
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      className={cn("scene-3d relative select-none", className)}
      style={{ height: 340 }}
      aria-hidden
    >
      {/* ground shadow anchors the object to the page */}
      <div
        className="absolute left-1/2 top-[62%] h-24 w-[300px] -translate-x-1/2 rounded-[50%] blur-2xl"
        style={{ background: "oklch(20% 0.018 50 / 0.14)" }}
      />

      <div
        className="stage-3d absolute inset-0"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: "transform 0.5s cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <div className="stage-3d absolute inset-0 animate-strata" style={{ transformOrigin: "50% 50%" }}>
          {LAYERS.map((l, i) => {
            const on = i < activeLayers;
            const spread = open ? 1.75 : 1;
            const scale = 1 - i * 0.085;
            return (
              <div
                key={l.id}
                className="plane absolute left-1/2 top-1/2"
                style={{
                  width: 268,
                  height: 268,
                  marginLeft: -134,
                  marginTop: -134,
                  transform: `translateZ(${l.depth * spread}px) scale(${scale})`,
                  transition: "transform 0.75s cubic-bezier(0.16,1,0.3,1), opacity 0.4s linear",
                  opacity: on ? 1 : 0.22,
                }}
              >
                <div
                  className="h-full w-full"
                  style={{
                    background: l.fill,
                    border: `1.5px solid ${l.edge}`,
                    borderRadius: 18,
                    boxShadow: `0 18px 34px -22px oklch(20% 0.018 50 / 0.5)`,
                  }}
                />
              </div>
            );
          })}

          {/* counter-rotating core: the artefact being recovered */}
          <div
            className="stage-3d absolute left-1/2 top-1/2 animate-core"
            style={{ width: 0, height: 0, transform: "translateZ(-170px)" }}
          >
            {[0, 60, 120].map((deg) => (
              <div
                key={deg}
                className="plane absolute"
                style={{
                  width: 74,
                  height: 74,
                  marginLeft: -37,
                  marginTop: -37,
                  transform: `rotateY(${deg}deg)`,
                  border: "1.5px solid oklch(55% 0.155 42)",
                  background: "oklch(55% 0.155 42 / 0.07)",
                  borderRadius: 6,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* captions live in 2D so they stay legible at every rotation */}
      <ul className="absolute right-0 top-1/2 -translate-y-1/2 space-y-2 text-right">
        {LAYERS.map((l, i) => (
          <li key={l.id} className="flex items-center justify-end gap-2">
            <span
              className={cn(
                "font-mono text-2xs uppercase transition-colors duration-300",
                i < activeLayers ? "text-ink-soft" : "text-ink-faint",
              )}
              style={{ letterSpacing: "0.1em" }}
            >
              {l.caption}
            </span>
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: i < activeLayers ? l.edge : "oklch(88% 0.010 65)" }}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
