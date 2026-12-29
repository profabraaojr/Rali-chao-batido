import * as THREE from 'three';

/** Above this pixel ratio the cost grows much faster than the visible gain. */
const MAX_PIXEL_RATIO = 1.5;

export interface View {
  render(): void;
}

/** Creates the renderer and the empty foundation scene: sky colour, light and flat ground. */
export function createView(canvas: HTMLCanvasElement, groundHalfSize: number): View {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.AgXToneMapping;

  const skyColor = new THREE.Color(0xa9c4d6);
  const scene = new THREE.Scene();
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, 60, groundHalfSize);

  scene.add(new THREE.HemisphereLight(0xcfe3f2, 0x7a3b20, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0d8, 3);
  sun.position.set(40, 60, 20);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(groundHalfSize * 2, groundHalfSize * 2),
    new THREE.MeshStandardMaterial({ color: 0x9a4a26, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, groundHalfSize * 2);
  camera.position.set(0, 2.2, 8);
  camera.lookAt(0, 1.2, 0);

  function resize(): void {
    const { innerWidth: width, innerHeight: height } = window;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return { render: () => renderer.render(scene, camera) };
}
