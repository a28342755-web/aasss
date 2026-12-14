import * as THREE from 'three/webgpu';
import { uniform, positionWorld, vec3, Fn } from 'three/tsl';
import { createShotTarget } from './core/capture.js';
import { loadTerrainData } from './world/TerrainData.js';
import { Terrain } from './world/Terrain.js';
import { loadTextureArray, makeNoiseTexture, TERRAIN_LAYERS } from './world/textures.js';
import { Sky } from './sky/Sky.js';
import { Environment } from './sky/Environment.js';
import { Rain } from './sky/Rain.js';
import { Post } from './core/post.js';
import { Water } from './water/Water.js';
import { SunShadow } from './world/SunShadow.js';
import { Boat } from './boat/Boat.js';
import { Wake } from './boat/Wake.js';
import { Spray } from './boat/Spray.js';
import { Input } from './core/input.js';
import { CameraRig } from './core/cameras.js';
import { Forest, buildCanopy, canopyShadeNode } from './vegetation/Forest.js';
import { createRocks, createReeds } from './vegetation/shoreProps.js';
import { loadBark } from './vegetation/treeShading.js';
import { SoundScape } from './audio/SoundScape.js';
import { Hud } from './ui/Hud.js';
import { QUALITY } from './world/config.js';

const fill = document.getElementById('load-fill');
const text = document.getElementById('load-text');
const progress = (t, msg) => { fill.style.width = `${Math.round(t * 100)}%`; if (msg) text.textContent = msg; };

async function init() {
  const params = new URLSearchParams(location.search);
  const qName = QUALITY[params.get('q')] ? params.get('q') : 'high', Q = QUALITY[qName];
  const adapter = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
  const webgpu = !!adapter && !params.has('webgl');
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: !webgpu, reversedDepthBuffer: webgpu, logarithmicDepthBuffer: !webgpu, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping }[params.get('tm')] ?? THREE.ACESFilmicToneMapping;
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
  const rain = new Rain(sky);
  scene.add(rain.mesh);
  env.hours = +(params.get('t') || 17.2);
  env.setWeather(params.get('w') || 'clear', true);

  const t0 = performance.now();
  progress(0.02, 'Generating terrain');
  const [data, albedo, normal, arm, bark] = await Promise.all([
    loadTerrainData(Q.treeDensity, progress),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_diff.jpg`), { srgb: true }),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_nor.jpg`)),
    loadTextureArray(TERRAIN_LAYERS.map((n) => `assets/tex/${n}_arm.jpg`)),
    loadBark(),
  ]);
  const canopy = buildCanopy(data.trees);
  const terrain = new Terrain(data, { layers: { albedo, normal, arm }, noiseTex, sun: { direction: sky.u.sunDir }, canopy });
  terrain.uniforms.canopyStart.value = 200;
  scene.add(terrain.mesh);
  console.log('terrain ready', ((performance.now() - t0) / 1000).toFixed(1), 'trees', data.trees.length / 8, 'rocks', data.rocks.length / 8, 'reeds', data.reeds.length / 8);
  terrain.uniforms.debug.value = params.has('dbg') ? 1 : 0;
  const sunShadow = new SunShadow(data, sky.u.lightDir);
  const shadowAt = sunShadow.node();
  const camPos = uniform(new THREE.Vector3());
  const canopyShade = canopyShadeNode(canopy, sky.u.lightDir, camPos);
  const sunAt = (p) => vec3(sunColor).mul(cloudShadow(p)).mul(shadowAt(p)).mul(canopyShade(p));
  sun.colorNode = Fn(() => sunAt(positionWorld))();
  // shadow map for trees and the boat only; terrain self-shadowing comes from the heightfield march
  terrain.mesh.castShadow = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  // depth range +-1500 m around the target covers receivers down to ~10 deg sun; bias is in that normalised depth (3e-5 ~ 9 cm)
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 3000 });
  sun.shadow.bias = -0.00003; sun.shadow.normalBias = 0.04;
  sun.shadow.camera.updateProjectionMatrix();
  const wake = new Wake();
  const spray = new Spray(sky, sunAt);
  scene.add(spray.mesh);
  const water = new Water({ sky, sunColor, cloudShadow, sunShadow: shadowAt, sdfTex: terrain.sdfTex, noiseTex, data, windDir: env.windDir, wake, reflectionScale: Q.reflection });
  scene.add(water.mesh);
  if (params.has('nowater')) water.mesh.visible = false;
  progress(0.9, 'Growing the forest');
  const forest = new Forest({ data, noiseTex });
  if (!params.has('notrees')) { forest.build(renderer, bark); scene.add(forest.group); }
  const props = params.has('noprops') ? [] : [await createRocks(data.rocks, forest.u), createReeds(data.reeds, forest.u)];
  for (const p of props) scene.add(p.group);
  if (params.has('wakedbg')) water.u.debug.value = 1;
  // the water draws its own sun glint, so the mirrored sky must not contain the sun disk
  scene.onBeforeRender = (r, s, cam) => {
    sky.u.sunDisk.value = cam === camera ? 1 : 0;
    if (renderer.reversedDepthBuffer && water.isReflectionCamera(cam, camera)) water.fixReflectionProjection(cam, camera);
  };

  const input = new Input(renderer.domElement);
  const boat = new Boat({ scene, water, data });
  boat.model.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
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

  // ?exp=<n> fixes the exposure (metering off), ?ev=<stops> compensates the metered one
  const post = new Post(renderer, scene, camera, { quality: Q.post, fixedExposure: params.has('exp') ? +params.get('exp') : null, ev: +(params.get('ev') || 0) });
  const shotRT = params.has('shot') ? createShotTarget(renderer) : null;
  const audio = new SoundScape();
  env.onThunder = (delay) => audio.thunder(delay);
  const hud = shotRT ? null : new Hud({ env, rig, post, renderer, audio, quality: qName });
  const enginePos = new THREE.Vector3();
  const clock = new THREE.Timer();
  const shotFrames = shotRT ? +(params.get('shot') || 8) : Infinity;
  // scripted throttle/steer for captures: ?thr=1&steer=0.3&sim=12 (seconds simulated before the shot)
  if (params.has('thr')) boat.script = { throttle: +params.get('thr'), steer: +(params.get('steer') || 0) };
  // shadow map centred ahead of the camera, snapped to whole texels so shadows don't crawl
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), lz = new THREE.Vector3(), fwd = new THREE.Vector3();
  const placeShadowCamera = () => {
    const sc = sun.shadow.camera, texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
    lz.subVectors(sun.position, sun.target.position).normalize();
    lx.crossVectors(THREE.Object3D.DEFAULT_UP, lz).normalize(); ly.crossVectors(lz, lx);
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const c = fwd.multiplyScalar(60).add(camera.position);
    const a = Math.round(c.dot(lx) / texel) * texel, b = Math.round(c.dot(ly) / texel) * texel, d = c.dot(lz);
    sun.target.position.copy(lx).multiplyScalar(a).addScaledVector(ly, b).addScaledVector(lz, d);
    sun.position.copy(sun.target.position).addScaledVector(lz, 1500);
  };
  let now = 0;
  const step = (dt, render) => {
    now += dt;
    if (input.hit('KeyC')) rig.cycle();
    boat.update(dt, input, rig.mode !== 'free');
    spray.update(dt, boat.phys, (x, z) => water.heightAt(x, z), env.windDir, env.windSpeed);
    rig.update(dt, now);
    camera.updateMatrixWorld();
    camPos.value.copy(camera.position);
    hud?.update(input, boat);
    input.endFrame();
    env.update(dt, camera.position);
    const p = boat.phys;
    audio.update(dt, { camera, boatPos: p.pos, boatVel: p.vel, enginePos: boat.model.outboard.getWorldPosition(enginePos), rpm: p.rpm, throttle: p.throttle, propDepth: p.propDepth, speed: boat.speed, wind: env.windSpeed, windDir: env.windDir, rain: env.rain, sunY: env.sunDir.y, shore: data.shoreDistance(camera.position.x, camera.position.z) });
    placeShadowCamera();
    sunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    env.refresh(camera.position);
    terrain.update(camera);
    terrain.uniforms.time.value += dt;
    terrain.uniforms.wetness.value = env.wetness;
    water.setWind(env.windSpeed);
    water.u.rain.value = env.rain;
    rain.update(dt, env.rain, env.windDir, env.windSpeed, camera.position);
    wake.update(renderer, dt, boat.model.group, boat.phys, now);
    water.update(dt, camera, render ? renderer : null);
    sunShadow.update(renderer);
    forest.update(camera, dt, env.windSpeed, env.windDir, sky.u.lightDir.value);
    for (const p of props) p.update(camera);
    if (!render) return;
    if (shotRT) renderer.setRenderTarget(shotRT);
    const focus = rig.mode === 'chase' ? camera.position.distanceTo(boat.model.group.position) : rig.mode === 'helm' ? 30 : 80;
    post.update(shotRT ? 0 : dt, focus, camera);
    post.render();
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
    if (window.__frames >= shotFrames) {
      // still captures end on a frame rendered with the metered exposure; while a reading is in flight, idle
      // (software adapters only resolve the readback once the GPU queue drains)
      if (post.fixed !== null || post.applied > 0) { renderer.setAnimationLoop(null); window.__shotDone = true; return; }
      if (post.pending) return;
    }
    frame(); window.__frames++; if (firstFrame) { firstFrame = false; console.log('first frame', ((performance.now() - t0) / 1000).toFixed(1)); } window.__stats = { ...renderer.info.render, nodes: terrain.selected, trees: forest.stats, props: props.map((p) => p.stats) }; });
  Object.assign(window, { renderer, scene, camera, terrain, env, sky, water, boat, rig, forest, audio, spray, post });
}

init().catch((e) => { console.error(e); text.textContent = `Error: ${e.message}`; });
