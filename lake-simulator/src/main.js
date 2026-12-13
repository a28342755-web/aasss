import * as THREE from 'three/webgpu';
import { pass, uniform, positionWorld, vec3, Fn } from 'three/tsl';
import { createShotTarget } from './core/capture.js';
import { loadTerrainData } from './world/TerrainData.js';
import { Terrain } from './world/Terrain.js';
import { loadTextureArray, makeNoiseTexture, TERRAIN_LAYERS } from './world/textures.js';
import { Sky } from './sky/Sky.js';
import { Environment } from './sky/Environment.js';
import { Water } from './water/Water.js';
import { SunShadow } from './world/SunShadow.js';
import { Boat } from './boat/Boat.js';
import { Wake } from './boat/Wake.js';
import { Input } from './core/input.js';
import { CameraRig } from './core/cameras.js';

const fill = document.getElementById('load-fill');
const text = document.getElementById('load-text');
const progress = (t, msg) => { fill.style.width = `${Math.round(t * 100)}%`; if (msg) text.textContent = msg; };

async function init() {
  const params = new URLSearchParams(location.search);
  const adapter = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
  const webgpu = !!adapter && !params.has('webgl');
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: !webgpu, reversedDepthBuffer: webgpu, logarithmicDepthBuffer: !webgpu, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping }[params.get('tm')] ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  document.getElementById('app').appendChild(renderer.domElement);
  await renderer.init();
  window.__backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 40000);

  const noiseTex = makeNoiseTexture(512);
  const sky = new Sky(noiseTex);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sun, sun.target);
  const cloudShadow = sky.cloudShadowNode();
  const sunColor = uniform(new THREE.Color(1, 1, 1));
  sun.colorNode = Fn(() => vec3(sunColor).mul(cloudShadow(positionWorld)))();
  scene.backgroundNode = sky.backgroundNode();
  scene.fogNode = sky.fogNode();
  const env = new Environment({ sky, sun, renderer, scene });
  env.hours = +(params.get('t') || 17.2);
  env.setWeather(params.get('w') || 'clear', true);

  const t0 = performance.now();
  progress(0.02, 'Generating terrain');
  const [data, albedo, normal, arm] = await Promise.all([
    loadTerrainData(1, progress),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_diff.jpg`), { srgb: true }),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_nor.jpg`)),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_arm.jpg`)),
  ]);
  const terrain = new Terrain(data, { layers: { albedo, normal, arm }, noiseTex, sun: { direction: sky.u.sunDir } });
  scene.add(terrain.mesh);
  console.log('terrain ready', ((performance.now() - t0) / 1000).toFixed(1));
  terrain.uniforms.debug.value = params.has('dbg') ? 1 : 0;
  const sunShadow = new SunShadow(data, sky.u.lightDir);
  const shadowAt = sunShadow.node();
  sun.colorNode = Fn(() => vec3(sunColor).mul(cloudShadow(positionWorld)).mul(shadowAt(positionWorld)))();
  const wake = new Wake();
  const water = new Water({ sky, sunColor, cloudShadow, sunShadow: shadowAt, sdfTex: terrain.sdfTex, noiseTex, data, windDir: env.windDir, wake });
  scene.add(water.mesh);
  if (params.has('nowater')) water.mesh.visible = false;
  if (params.has('wakedbg')) water.u.debug.value = 1;
  // the water draws its own sun glint, so the mirrored sky must not contain the sun disk
  scene.onBeforeRender = (r, s, cam) => {
    sky.u.sunDisk.value = cam === camera ? 1 : 0;
    if (renderer.reversedDepthBuffer && water.isReflectionCamera(cam, camera)) water.fixReflectionProjection(cam, camera);
  };

  const input = new Input(renderer.domElement);
  const boat = new Boat({ scene, water, data });
  const rig = new CameraRig(camera, { boat, water, data, input });
  if (params.get('cam')) {
    const c = params.get('cam').split(',').map(Number);
    camera.position.set(c[0], c[1], c[2]);
    camera.rotation.set(c[4] || 0, c[3] || 0, 0, 'YXZ');
    rig.setMode('free');
  }
  if (params.get('view')) rig.setMode(params.get('view'));
  if (params.get('chase')) { const c = params.get('chase').split(',').map(Number); rig.dist = c[0]; rig.orbitYaw = c[1] || 0; rig.orbitPitch = c[2] ?? rig.orbitPitch; rig.lastInput = 1e9; }

  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
  document.getElementById('loading').classList.add('done');
  if (params.has('shot')) document.getElementById('loading').style.display = 'none';

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = pass(scene, camera);
  const shotRT = params.has('shot') ? createShotTarget(renderer) : null;
  const clock = new THREE.Timer();
  const shotFrames = shotRT ? +(params.get('shot') || 8) : Infinity;
  // scripted throttle/steer for captures: ?thr=1&steer=0.3&sim=12 (seconds simulated before the shot)
  if (params.has('thr')) boat.script = { throttle: +params.get('thr'), steer: +(params.get('steer') || 0) };
  let now = 0;
  const step = (dt, render) => {
    now += dt;
    if (input.hit('KeyC')) rig.cycle();
    boat.update(dt, input, rig.mode !== 'free');
    rig.update(dt, now);
    input.endFrame();
    env.update(dt, camera.position);
    sunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    env.refresh(camera.position);
    terrain.update(camera);
    terrain.uniforms.time.value += dt;
    terrain.uniforms.wetness.value = env.wetness;
    water.setWind(env.windSpeed);
    water.u.rain.value = env.rain;
    wake.update(renderer, dt, boat.model.group, boat.phys, now);
    water.update(dt, camera, render ? renderer : null);
    sunShadow.update(renderer);
    if (!render) return;
    if (shotRT) renderer.setRenderTarget(shotRT);
    pipeline.render();
    if (shotRT) renderer.setRenderTarget(null);
  };
  if (shotRT) for (let i = 0, n = +(params.get('sim') || 0) * 30; i < n; i++) step(1 / 30, false);
  const frame = () => {
    clock.update();
    step(shotRT ? 1 / 30 : Math.min(clock.getDelta(), 0.1), true);
  };
  window.__frames = 0;
  let firstFrame = true;
  renderer.setAnimationLoop(() => {
    if (window.__frames >= shotFrames) { renderer.setAnimationLoop(null); window.__shotDone = true; return; }
    frame(); window.__frames++; if (firstFrame) { firstFrame = false; console.log('first frame', ((performance.now() - t0) / 1000).toFixed(1)); } window.__stats = { ...renderer.info.render, nodes: terrain.selected }; });
  Object.assign(window, { renderer, scene, camera, terrain, env, sky, water, boat, rig });
}

init().catch((e) => { console.error(e); text.textContent = `Error: ${e.message}`; });
