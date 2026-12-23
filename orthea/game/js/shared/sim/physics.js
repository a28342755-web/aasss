// 2D platformer physics on the tile grid (v2.64 frame spec: jump 2.4 m, move 5.5 m/s, gravity 24 m/s², fall > 6 m damage).
var O = globalThis.O || (globalThis.O = {});

O.physics = (function () {
  var F = O.DATA.T.frames, MG = O.mapgen;
  var JUMP_V = Math.sqrt(2 * F.gravity * F.jumpHeight);
  var EPS = 0.001;

  function solidAt(map, x, y) { return map.get(Math.floor(x), Math.floor(y)) === MG.SOLID; }
  function tileAt(map, x, y) { return map.get(Math.floor(x), Math.floor(y)); }

  // the plank a rope hangs from is the rope's top rung, so a climber reaches the plank instead of letting go a tile under it
  function ladderAt(map, x, y) { var t = map.get(x, y); return t === MG.LADDER || (t === MG.PLAT && map.get(x, y + 1) === MG.LADDER); }
  function overlapLadder(map, b) {
    var x = Math.floor(b.x), y0 = Math.floor(b.y - b.h * 0.9), y1 = Math.floor(b.y - 0.05);
    for (var y = y0; y <= y1; y++) if (ladderAt(map, x, y)) return true;
    return false;
  }

  // body: {x,y(feet),w,h (pw,ph: what the terrain feels, where that is less than the body to hit),vx,vy,onGround,onLadder,inWater,facing,fallStartY,dropUntil}
  // input: {left,right,up,down,jump,jumpHeld,move (multiplier),jumpMul,lock}
  function step(b, map, dt, input, now) {
    input = input || {};
    var ev = {};
    var water = map.water;
    b.inWater = water;
    var moveMul = input.move == null ? 1 : input.move;
    var speed = F.moveSpeed * moveMul * (water ? 0.75 : 1);
    // horizontal intent (knockback overrides)
    if (b.kbTime > 0) {
      b.kbTime -= dt;
      b.vx = b.kbVx;
      if (b.kbTime <= 0) { b.vx = 0; b.stunUntil = Math.max(b.stunUntil || 0, now + F.kbExtra); }
    } else if (!input.lock) {
      var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir) b.facing = dir;
      var target = dir * speed;
      var acc = b.onGround || water ? 60 : 30;
      b.vx += U(target - b.vx, acc * dt);
      if (b.dashTime > 0) { b.dashTime -= dt; b.vx = b.dashVx; }
    } else if (b.dashTime > 0) { b.dashTime -= dt; b.vx = b.dashVx; }
    else b.vx *= 0.8;
    // ladder grab
    var downTop = input.down && b.onGround && !input.jump && ladderAt(map, Math.floor(b.x), Math.floor(b.y + 0.05)); // down on a rope's plank climbs down it
    if (!b.onLadder && !input.lock && (downTop || (input.up || (input.down && !b.onGround)) && overlapLadder(map, b))) { b.onLadder = true; b.x = Math.floor(b.x) + 0.5; if (downTop) { b.y += 0.1; b.onGround = false; } }
    if (b.onLadder) {
      if (!overlapLadder(map, b) || input.jump) {
        b.onLadder = false;
        if (input.jump) b.vy = -JUMP_V * 0.7;
        else if (tileAt(map, b.x, b.y + 0.2) === MG.PLAT) { b.y = Math.floor(b.y + 0.2); b.vy = 0; } // off the top rung: stand on the plank, not a hair under its top
      }
      else {
        b.vy = (input.up ? -3.5 : input.down ? 3.5 : 0);
        b.vx = (input.left || input.right) ? b.vx * 0.3 : 0;
        if ((input.left || input.right) && input.jump) b.onLadder = false;
      }
    }
    if (!b.onLadder) {
      if (water) {
        b.vy += F.gravity * 0.25 * dt;
        if (input.jump || input.jumpHeld && input.up) b.vy = Math.min(b.vy, -4.2 * (input.jumpMul || 1));
        if (input.down) b.vy = Math.max(b.vy, 3);
        b.vy = Math.max(-6, Math.min(2.8, b.vy)); b.vx *= 0.98;
      } else {
        if (input.jump && (b.onGround || b.coyote > 0) && !input.lock) {
          if (input.down && b.onPlatform) { b.dropUntil = now + 0.25; b.onGround = false; b.coyote = 0; } // no coyote time, or the still-buffered jump fires next frame and the drop turns into a jump
          else if (!b.jumpAt) { b.jumpAt = now + F.jumpStart; b.jumpMul = input.jumpMul || 1; } // v2.64: a 30 ms crouch before take-off
        }
        if (b.jumpAt && now >= b.jumpAt) { b.vy = -JUMP_V * b.jumpMul; b.onGround = false; b.coyote = 0; b.fallStartY = b.y; b.jumpAt = 0; }
        if (input.fly) { b.vy = input.up ? -6 : input.down ? 6 : 0; }
        else { b.vy += F.gravity * dt * (input.gravMul || 1); if (b.vy > 22) b.vy = 22; }
      }
    }
    // integrate X
    var nx = b.x + b.vx * dt, hw = (b.pw || b.w) / 2, bh = b.ph || b.h;
    var y0 = b.y - bh + 0.05, y1 = b.y - 0.05;
    if (b.vx > 0) {
      var ex = nx + hw;
      if (solidAt(map, ex, y0) || solidAt(map, ex, y1) || solidAt(map, ex, (y0 + y1) / 2)) { nx = Math.floor(ex) - hw - EPS; ev.wall = 1; if (b.kbTime > 0) ev.splat = 1; b.vx = 0; }
    } else if (b.vx < 0) {
      var ex2 = nx - hw;
      if (solidAt(map, ex2, y0) || solidAt(map, ex2, y1) || solidAt(map, ex2, (y0 + y1) / 2)) { nx = Math.floor(ex2) + 1 + hw + EPS; ev.wall = -1; if (b.kbTime > 0) ev.splat = 1; b.vx = 0; }
    }
    b.x = nx;
    // integrate Y
    var ny = b.y + b.vy * dt;
    var wasGround = b.onGround;
    b.onGround = false; b.onPlatform = false;
    if (b.vy >= 0) {
      var footL = b.x - hw + 0.05, footR = b.x + hw - 0.05;
      var tyStart = Math.floor(b.y - EPS), tyEnd = Math.floor(ny);
      for (var ty = Math.max(0, tyStart); ty <= tyEnd; ty++) {
        var tl = map.get(Math.floor(footL), ty), tr = map.get(Math.floor(footR), ty), tc = map.get(Math.floor(b.x), ty);
        var solid = tl === MG.SOLID || tr === MG.SOLID || tc === MG.SOLID || tl === MG.HAZARD || tr === MG.HAZARD || tc === MG.HAZARD;
        var plat = (tl === MG.PLAT || tr === MG.PLAT || tc === MG.PLAT) && b.y <= ty + EPS && !(b.dropUntil > now) && !(b.onLadder && ladderAt(map, Math.floor(b.x), ty)); // a climber passes only the plank its rope runs through, and stops on one the rope ends at
        if (solid || plat) {
          ny = ty; b.vy = 0; b.onGround = true; b.onPlatform = !solid && plat;
          if (tl === MG.HAZARD || tr === MG.HAZARD || tc === MG.HAZARD) ev.hazard = 1;
          break;
        }
      }
    } else {
      var head = ny - bh;
      if (solidAt(map, b.x - hw + 0.05, head) || solidAt(map, b.x + hw - 0.05, head)) { ny = Math.floor(head) + 1 + bh; b.vy = 0; }
    }
    b.y = ny;
    if (b.onGround) {
      if (!wasGround && b.fallStartY != null) { var fd = b.y - b.fallStartY; if (fd > 0.2) ev.landed = fd; }
      b.fallStartY = null; b.coyote = 0.08;
    } else {
      if (wasGround && b.vy >= 0) b.fallStartY = b.y;
      if (b.fallStartY == null || b.vy < 0 || b.onLadder || water) b.fallStartY = (b.vy < 0 || b.onLadder || water) ? null : (b.fallStartY == null ? b.y : b.fallStartY);
      if (b.coyote > 0) b.coyote -= dt;
    }
    if (b.onLadder || water) b.fallStartY = null;
    if (b.y > map.h + 4) ev.fellOut = 1;
    return ev;
  }
  function U(d, max) { return d > max ? max : d < -max ? -max : d; }

  function knock(b, dirX, dist, up) {
    b.kbTime = Math.max(0.05, dist / F.kbSpeed);
    b.kbVx = dirX * F.kbSpeed;
    if (up) { b.vy = -Math.sqrt(2 * F.gravity * up); b.onGround = false; }
  }
  // fall damage: > 6 m, 5% max HP per extra metre
  function fallDamage(dist, maxHP, mult) {
    if (dist <= F.fallSafe) return 0;
    return Math.round((dist - F.fallSafe) * F.fallPerM * maxHP * (mult == null ? 1 : mult));
  }
  function aabb(a, b) {
    return Math.abs(a.x - b.x) * 2 < (a.w + b.w) && a.y > b.y - b.h && b.y > a.y - a.h;
  }
  return { step: step, knock: knock, fallDamage: fallDamage, aabb: aabb, JUMP_V: JUMP_V, overlapLadder: overlapLadder, tileAt: tileAt };
})();
