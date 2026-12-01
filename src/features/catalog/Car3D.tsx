import { useEffect, useRef } from "react";
import type * as THREE from "three";

/**
 * Carro 3D do hero (three.js). Este módulo é carregado sob demanda, depois que a
 * página já apareceu, para não pesar no primeiro carregamento do celular.
 *
 * - Modelo: /models/carro.glb (~1,2 MB, malha simplificada + compressão meshopt).
 * - Materiais definidos aqui pelo nome do modelo original (pintura preta com verniz, vidros, luzes).
 * - Gira devagar; arrastar na horizontal gira o carro (rolagem vertical continua livre).
 * - Só renderiza quando está visível; respeita "reduzir movimento".
 */
export default function Car3D({ onReady, onError, reduceMotion }: { onReady: () => void; onError: () => void; reduceMotion: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onReady, onError });
  useEffect(() => {
    callbacks.current = { onReady, onError };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      const { mergeVertices } = await import("three/examples/jsm/utils/BufferGeometryUtils.js");
      if (disposed) return;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      const isSmall = window.innerWidth < 768;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.style.touchAction = "pan-y";
      // O canvas ocupa exatamente a caixa (sem isso, em telas de alta densidade ele vaza para a direita).
      Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" });
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      // Reflexos de estúdio (sem arquivos extras).
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(isSmall ? 30 : 26, 1, 0.1, 100);

      // Luzes que lembram os tubos de LED da garagem.
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(-3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xffffff, 1.6);
      rim.position.set(4, 3, -5);
      scene.add(rim);
      scene.add(new THREE.AmbientLight(0xffffff, 0.15));

      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      let gltf: Awaited<ReturnType<typeof loader.loadAsync>>;
      try {
        gltf = await loader.loadAsync("/models/carro.glb");
      } catch {
        callbacks.current.onError();
        renderer.dispose();
        renderer.domElement.remove();
        return;
      }
      if (disposed) return;

      const car = gltf.scene;
      applyMaterials(THREE, car);
      // A pintura do modelo original tem normais quebradas (reflexos ondulados):
      // recalcula normais suaves só nas peças pintadas.
      car.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || (mesh.material as THREE.Material).name !== "Car_Paint") return;
        const geo = mesh.geometry.clone();
        geo.deleteAttribute("normal");
        const merged = mergeVertices(geo, 1e-4);
        merged.computeVertexNormals();
        mesh.geometry.dispose();
        geo.dispose();
        mesh.geometry = merged;
      });

      // Centraliza no chão e enquadra.
      const box = new THREE.Box3().setFromObject(car);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      car.position.set(-center.x, -box.min.y, -center.z);
      const pivot = new THREE.Group();
      pivot.add(car);
      scene.add(pivot);

      // Sombra de contato suave (gradiente radial, sem calcular sombras em tempo real).
      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = shadowCanvas.height = 128;
      const g = shadowCanvas.getContext("2d");
      if (g) {
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, "rgba(0,0,0,0.85)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
      }
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 1.9, size.z * 1.3),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.002;
      scene.add(shadow);

      // Esfera que envolve o carro em qualquer ângulo de rotação.
      const sphere = 0.5 * Math.hypot(size.x, size.y, size.z);
      const target = new THREE.Vector3(0, size.y * 0.45, 0);
      const fit = () => {
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Distância para a esfera caber na menor dimensão (o carro nunca é cortado ao girar).
        const fovV = (camera.fov * Math.PI) / 180;
        const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
        const dist = (sphere * (camera.aspect < 1.6 ? 0.66 : 0.52)) / Math.sin(Math.min(fovV, fovH) / 2);
        const dir = new THREE.Vector3(0.62, 0.22, 0.78).normalize();
        camera.position.copy(target).addScaledVector(dir, dist);
        camera.lookAt(target);
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(host);

      // Interação: arrastar na horizontal gira; rolagem vertical segue normal.
      const base = -0.55;
      let drag = 0;
      let dragging = false;
      let lastX = 0;
      const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; };
      const onMove = (e: PointerEvent) => { if (!dragging) return; drag += (e.clientX - lastX) * 0.008; lastX = e.clientX; };
      const onUp = () => { dragging = false; };
      renderer.domElement.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);

      let visible = true;
      const io = new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; }, { threshold: 0.01 });
      io.observe(host);

      const start = performance.now();
      let raf = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        if (!visible || document.hidden) return;
        const t = (now - start) / 1000;
        const intro = reduceMotion ? 1 : Math.min(1, t / 1.6);
        const ease = 1 - Math.pow(1 - intro, 3);
        const sway = reduceMotion ? 0 : Math.sin(t * 0.35) * 0.35;
        if (!dragging) drag *= 0.985; // volta suave para a pose
        pivot.rotation.y = base + sway + drag + (1 - ease) * 0.9;
        pivot.position.y = (1 - ease) * 0.15;
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(loop);
      callbacks.current.onReady();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
          (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((m) => m.dispose());
        });
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => callbacks.current.onError());

    return () => {
      disposed = true;
      cleanup();
    };
  }, [reduceMotion]);

  return <div ref={hostRef} className="absolute inset-0" aria-hidden />;
}

/** Materiais por nome (do arquivo .mtl original), ajustados para PBR e para a identidade da marca. */
function applyMaterials(T: typeof THREE, root: THREE.Object3D) {
  const make = (name: string): THREE.Material => {
    const n = name.toLowerCase();
    if (n === "car_paint")
      return new T.MeshPhysicalMaterial({ name, color: 0x0c0c0e, metalness: 0.5, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.15 });
    if (n.includes("tail_lights_emission_1") || n.includes("tail_lights_emission_2") || n === "red_metal")
      return new T.MeshStandardMaterial({ color: 0xe10600, emissive: n === "red_metal" ? 0x000000 : 0xff1a0a, emissiveIntensity: n === "red_metal" ? 0 : 2.2, metalness: 0.6, roughness: 0.3 });
    if (n.includes("headlights_emission") || n === "tail_lights_emission")
      return new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3e6, emissiveIntensity: 2.5 });
    if (n.startsWith("glass") || n === "black_glass" || n === "lights")
      return new T.MeshPhysicalMaterial({ color: n === "glass_tail" ? 0x3a0000 : 0x050608, metalness: 0.1, roughness: 0.05, transparent: n !== "black_glass", opacity: n === "black_glass" ? 1 : 0.82, envMapIntensity: 1.6 });
    if (n.includes("rims"))
      return new T.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.9, roughness: 0.28 });
    if (n.includes("mirror") || n.includes("glossy_headlights") || n.includes("headlights_grey"))
      return new T.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.12 });
    if (n === "tire") return new T.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
    if (n === "brake_disk") return new T.MeshStandardMaterial({ color: 0x4a4a4a, metalness: 0.8, roughness: 0.45 });
    if (n === "carbon_fibre") return new T.MeshStandardMaterial({ color: 0x141416, metalness: 0.4, roughness: 0.35 });
    if (n === "black_metal") return new T.MeshStandardMaterial({ color: 0x111113, metalness: 0.7, roughness: 0.35 });
    return new T.MeshStandardMaterial({ color: 0x0f0f10, metalness: 0.2, roughness: 0.7 });
  };
  const cache = new Map<string, THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as THREE.Material).name ?? "";
    if (!cache.has(name)) cache.set(name, make(name));
    (mesh.material as THREE.Material).dispose();
    mesh.material = cache.get(name) as THREE.Material;
  });
}
