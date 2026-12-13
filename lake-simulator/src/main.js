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
  renderer.toneMapping = { aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping }[params.get('tm')] ?? THREE.AgXToneMapping;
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
  const water = new Water({ sky, sunColor, cloudShadow, sunShadow: shadowAt, sdfTex: terrain.sdfTex, noiseTex, data, windDir: env.windDir });
  scene.add(water.mesh);
  // the water draws its own sun glint, so the mirrored sky must not contain the sun disk
  scene.onBeforeRender = (r, s, cam) => {
    sky.u.sunDisk.value = cam === camera ? 1 : 0;
    if (renderer.reversedDepthBuffer && water.isReflectionCamera(cam, camera)) water.fixReflectionProjection(cam, camera);
  };

  const c = (params.get('cam') || '-400,12,600,-0.6,0.05').split(',').map(Number);
  camera.position.set(c[0], c[1], c[2]);
  camera.rotation.set(c[4] || 0, c[3] || 0, 0, 'YXZ');

  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
  document.getElementById('loading').classList.add('done');
  if (params.has('shot')) document.getElementById('loading').style.display = 'none';

  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = pass(scene, camera);
  const shotRT = params.has('shot') ? createShotTarget(renderer) : null;
  const clock = new THREE.Timer();
  const frame = () => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.1);
    camera.updateMatrixWorld();
    env.update(dt, camera.position);
    sunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    env.refresh(camera.position);
    terrain.update(camera);
    terrain.uniforms.time.value += dt;
    terrain.uniforms.wetness.value = env.wetness;
    water.setWind(env.windSpeed);
    water.u.rain.value = env.rain;
    water.update(dt, camera, renderer);
    sunShadow.update(renderer);
    if (shotRT) renderer.setRenderTarget(shotRT);
    pipeline.render();
    if (shotRT) renderer.setRenderTarget(null);
  };
  window.__frames = 0;
  let firstFrame = true;
  renderer.setAnimationLoop(() => { frame(); window.__frames++; if (firstFrame) { firstFrame = false; console.log('first frame', ((performance.now() - t0) / 1000).toFixed(1)); } window.__stats = { ...renderer.info.render, nodes: terrain.selected }; });
  Object.assign(window, { renderer, scene, camera, terrain, env, sky, water });
}

init().catch((e) => { console.error(e); text.textContent = `Error: ${e.message}`; });
