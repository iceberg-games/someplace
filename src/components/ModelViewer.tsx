"use client";

import { useEffect, useRef } from "react";

export function ModelViewer({ src, filename }: { src: string; filename: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let disposed = false;
    let renderer: import("three").WebGLRenderer | undefined;
    let frame = 0;

    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
      const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
      if (disposed || !ref.current) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#0b0a12");
      const camera = new THREE.PerspectiveCamera(45, host.clientWidth / Math.max(host.clientHeight, 1), 0.1, 100);
      camera.position.set(2.4, 1.6, 2.8);
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(host.clientWidth, host.clientHeight);
      host.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xf4efe6, 0x1c1830, 1.1));
      const key = new THREE.DirectionalLight(0xe0b15a, 1.2);
      key.position.set(3, 4, 2);
      scene.add(key);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.enablePan = false;

      const ext = filename.split(".").pop()?.toLowerCase();
      const onLoad = (object: import("three").Object3D) => {
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        object.position.sub(box.getCenter(new THREE.Vector3()));
        object.scale.setScalar(2.2 / size);
        scene.add(object);
      };
      if (ext === "obj") new OBJLoader().load(src, onLoad);
      else if (ext === "fbx") new FBXLoader().load(src, onLoad);
      else new GLTFLoader().load(src, (gltf) => onLoad(gltf.scene));

      const tick = () => {
        frame = requestAnimationFrame(tick);
        controls.update();
        renderer?.render(scene, camera);
      };
      tick();
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      renderer?.dispose();
      host.replaceChildren();
    };
  }, [src, filename]);

  return <div className="viewer" ref={ref} aria-label="3D model viewer" />;
}
