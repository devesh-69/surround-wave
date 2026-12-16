import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { computeTrajectoryAngles, sphericalToCartesian } from "../audio/SpatialEngine";
import type { BrandKit } from "../themes/brandKits";
import { STEM_META, type StemName, type StemsMap } from "../types";

interface Stage3DProps {
  stems: StemsMap;
  selectedStem: StemName;
  currentTime: number;
  isPlaying: boolean;
  bypass: boolean;
  kit: BrandKit;
  onSelectStem: (stem: StemName) => void;
  onMoveStem: (stem: StemName, azimuth: number, distance: number) => void;
}

const STEM_ORDER: StemName[] = ["vocals", "drums", "bass", "other"];

export const Stage3D: React.FC<Stage3DProps> = ({
  stems,
  selectedStem,
  currentTime,
  bypass,
  kit,
  onSelectStem,
  onMoveStem,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stemsRef = useRef(stems);
  const selectedRef = useRef(selectedStem);
  const timeRef = useRef(currentTime);
  const bypassRef = useRef(bypass);
  const onSelectRef = useRef(onSelectStem);
  const onMoveRef = useRef(onMoveStem);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const innerRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  stemsRef.current = stems;
  selectedRef.current = selectedStem;
  timeRef.current = currentTime;
  bypassRef.current = bypass;
  onSelectRef.current = onSelectStem;
  onMoveRef.current = onMoveStem;

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.fog = new THREE.FogExp2(kit.threeFog, 0.045);
    }
    if (innerRingMatRef.current) {
      innerRingMatRef.current.color.setHex(kit.threeRing);
    }
  }, [kit]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(kit.threeFog, 0.045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 3.6, 4.6);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 1.3);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(2, 5, 3);
    scene.add(keyLight);

    // Light studio floor grid & distance rings
    const grid = new THREE.GridHelper(8, 16, kit.threeGridMajor, kit.threeGridMinor);
    grid.position.y = -0.02;
    scene.add(grid);

    [1.25, 2.2, 3.2].forEach((radius, idx) => {
      const ringGeo = new THREE.RingGeometry(radius - 0.015, radius + 0.015, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? kit.threeRing : kit.threeGridMajor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.65 : 0.55,
      });
      if (idx === 0) innerRingMatRef.current = ringMat;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      scene.add(ring);
    });

    // Listener Head at Origin (facing -Z)
    const listenerGroup = new THREE.Group();
    const headGeo = new THREE.SphereGeometry(0.24, 32, 32);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.3,
      metalness: 0.25,
    });
    listenerGroup.add(new THREE.Mesh(headGeo, headMat));

    const noseGeo = new THREE.ConeGeometry(0.07, 0.16, 16);
    const noseMat = new THREE.MeshStandardMaterial({ color: kit.threeRing });
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -0.26);
    listenerGroup.add(nose);

    const arcGeo = new THREE.TorusGeometry(0.27, 0.025, 12, 32, Math.PI);
    const arcMat = new THREE.MeshStandardMaterial({ color: kit.threeRing, metalness: 0.4, roughness: 0.25 });
    listenerGroup.add(new THREE.Mesh(arcGeo, arcMat));
    scene.add(listenerGroup);

    // Stem Orbs
    const orbs: Record<
      StemName,
      { mesh: THREE.Mesh; ring: THREE.Mesh; line: THREE.Line }
    > = {} as never;

    STEM_ORDER.forEach((name) => {
      const meta = STEM_META[name];
      const geo = new THREE.SphereGeometry(0.18, 28, 28);
      const mat = new THREE.MeshStandardMaterial({
        color: meta.hex,
        emissive: meta.hex,
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.15,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.stemName = name;
      scene.add(mesh);

      const selGeo = new THREE.RingGeometry(0.23, 0.27, 32);
      const selMat = new THREE.MeshBasicMaterial({
        color: 0x18181b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const ring = new THREE.Mesh(selGeo, selMat);
      ring.rotation.x = -Math.PI / 2;
      scene.add(ring);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 0),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: meta.hex,
        transparent: true,
        opacity: 0.55,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      scene.add(line);

      orbs[name] = { mesh, ring, line };
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersectPt = new THREE.Vector3();
    let draggingStem: StemName | null = null;

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        STEM_ORDER.map((s) => orbs[s].mesh),
        false
      );
      if (hits.length > 0) {
        const name = hits[0].object.userData.stemName as StemName;
        draggingStem = name;
        onSelectRef.current(name);
        renderer.domElement.style.cursor = "grabbing";
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      if (!draggingStem) {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(
          STEM_ORDER.map((s) => orbs[s].mesh),
          false
        );
        renderer.domElement.style.cursor = hits.length > 0 ? "grab" : "default";
        return;
      }
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
        const dist = Math.max(0.6, Math.min(3.5, Math.hypot(intersectPt.x, intersectPt.z)));
        const azRad = Math.atan2(-intersectPt.x, -intersectPt.z);
        const azDeg = Math.round((azRad * 180) / Math.PI);
        onMoveRef.current(draggingStem, azDeg, Number(dist.toFixed(2)));
      }
    };

    const onPointerUp = () => {
      draggingStem = null;
      renderer.domElement.style.cursor = "default";
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const animate = () => {
      const curStems = stemsRef.current;
      const t = timeRef.current;
      const sel = selectedRef.current;
      const isBypass = bypassRef.current;

      STEM_ORDER.forEach((name, idx) => {
        const cfg = curStems[name];
        const orb = orbs[name];
        if (!cfg || !orb) return;

        let targetX: number;
        let targetY: number;
        let targetZ: number;

        if (isBypass) {
          // Flat Stereo (A) mode: align orbs on a flat front stereo line
          const stereoOffsets = [-0.6, 0.6, 0.0, 1.1];
          targetX = stereoOffsets[idx] ?? 0;
          targetY = 0;
          targetZ = -1.25;
        } else {
          const { azimuth, elevation } = computeTrajectoryAngles(cfg, t);
          const pos = sphericalToCartesian(azimuth, elevation, cfg.distance);
          targetX = pos.x;
          targetY = pos.y;
          targetZ = pos.z;
        }

        // Smoothly interpolate orb position so A <-> B transitions glide cleanly
        orb.mesh.position.x += (targetX - orb.mesh.position.x) * 0.18;
        orb.mesh.position.y += (targetY - orb.mesh.position.y) * 0.18;
        orb.mesh.position.z += (targetZ - orb.mesh.position.z) * 0.18;

        const mat = orb.mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = cfg.muted ? 0.3 : isBypass ? 0.55 : 1.0;
        mat.transparent = cfg.muted || isBypass;
        mat.emissiveIntensity = isBypass ? 0.05 : name === sel ? 0.38 : 0.15;
        orb.mesh.scale.setScalar(name === sel && !isBypass ? 1.2 : 1.0);

        orb.ring.visible = name === sel && !isBypass;
        orb.ring.position.set(orb.mesh.position.x, 0.01, orb.mesh.position.z);

        const posAttr = orb.line.geometry.getAttribute("position") as THREE.BufferAttribute;
        posAttr.setXYZ(0, orb.mesh.position.x, 0, orb.mesh.position.z);
        posAttr.setXYZ(1, orb.mesh.position.x, orb.mesh.position.y, orb.mesh.position.z);
        posAttr.needsUpdate = true;
      });

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-2xl border shadow-sm"
      style={{
        borderColor: "var(--sw-border)",
        background: `linear-gradient(to bottom, ${kit.stageBgTop}, ${kit.stageBgBottom})`,
      }}
    >
      <div ref={containerRef} className="h-full w-full" />
      <div
        className="pointer-events-none absolute top-3 left-4 flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium shadow-sm backdrop-blur"
        style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)", color: "var(--sw-text)" }}
      >
        <span
          className="h-2 w-2 rounded-full animate-pulse"
          style={{ backgroundColor: bypass ? "#71717a" : kit.accent }}
        />
        <span>
          {bypass
            ? "Original Stereo (A) • Flat 2D Bypass"
            : "3D Spatial Active (B) • Drag any orb around your head"}
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-3 left-4 flex flex-wrap gap-2 text-xs">
        {STEM_ORDER.map((s) => (
          <div
            key={s}
            className="flex items-center gap-1.5 rounded-md border px-2 py-1 shadow-sm"
            style={{ borderColor: "var(--sw-border)", backgroundColor: "var(--sw-surface)", color: "var(--sw-text)" }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STEM_META[s].color }} />
            <span className="font-medium">{STEM_META[s].label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
