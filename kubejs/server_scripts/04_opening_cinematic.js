/**
 * Silent Horizon (horizon) - 开场 3 阶段电影感演出与苏醒系统
 * -----------------------------------------------------------------------------
 * 测试与切换方式（改完本文件后在游戏内执行 /reload 即可生效）：
 *   1. INTRO_ENABLED = true / false       ：是否启用新人进服自动传入黑色集结小屋
 *   2. INTRO_MODE = 'live_studio'         ：默认将飞船置于 Ad Astra 近地轨道 (ad_astra:earth_orbit) 真实演播区，
 *                                            配合自定义深空星云贴图、18,000 颗彩色恒星、地球弧线及飞船实时粒子喷焰/爆炸，
 *                                            以及 Ad Astra + Mekanism + CreateAddition 混音音效。
 *      INTRO_MODE = 'watermedia_video'    ：改为此项后，将自动全屏播放队友用光影+Replay Mod录制的外部 MP4：
 *                                            <游戏目录>/config/vitralcutscenes/videos/opening_crash.mp4
 *
 * 管理员 / 测试常用指令（OP 权限 2）：
 *   /horizon_intro status   —— 查看当前配置模式、建造进度、演播状态与坠毁坐标
 *   /horizon_intro build    —— 立即构建黑色集结小屋 + 地面着陆舱(t0_escape_pod_crash) + 方尖黑碑(sh_monolith_48) + 轨道飞船(feichuan)
 *   /horizon_intro lobby    —— 把自己传送进黑色集结小屋测试按钮触发
 *   /horizon_intro play     —— 立即为你自己触发完整开场播片（轨道实机粒子+音效）并自动衔接第3阶段坠毁苏醒
 *   /horizon_intro wakeup   —— 跳过播片，直接测试地面着陆舱废墟 + 火烟粒子 + 2.8秒缓慢睁眼苏醒
 *   /horizon_intro reset    —— 重置全服已演完标记，方便重复从头联机试跑
 *
 * 安全限制：
 *   - 联机防掉队：未开演前新进玩家统一进入黑色集结小屋（冒险模式+抗性/饱和保护）；开演完成后晚进队友自动直达着陆舱并切换生存模式，不会被锁在小黑屋。
 *   - 轨道防护：live_studio 在 ad_astra:earth_orbit (10000, 200, 10000) 演播期间，玩家处于隐身+创造无敌+屏障托台，彻底免疫真空缺氧与虚空坠落，且远离开拓轨道空间站原点 (0, y, 0)。
 */

const INTRO_ENABLED = true;
const INTRO_MODE = 'live_studio'; // 可选: 'live_studio' | 'watermedia_video'

const SCENE_LIVE_ID = 'horizon:opening_crash_live';
const SCENE_VIDEO_ID = 'horizon:opening_crash_video';
const CUTSCENE_TICKS = 278; // ~13.9s：卡在 14.0s 黑屏结尾瞬间完成传送与睁眼衔接
const PREP_TICKS = 16; // 跨维度传到 ad_astra:earth_orbit 后等客户端加载区块再开播
const GROUND_BUILD_DELAY_TICKS = 40; // 登录事件完成后再等地形区块生成，避免探测到空气把着陆场切进深坑

// 黑色集结小屋（主世界高空 y=290 避开一切地形）
const LOBBY_X = 0;
const LOBBY_Y = 290;
const LOBBY_Z = 0;
const BUTTON_X = 0;
const BUTTON_Y = 291;
const BUTTON_Z = -2;

// 地面着陆舱废墟与 1:4:9 黑碑回退基准坐标（优先从世界出生点向外自动搜索干燥平坦陆地）
const DEFAULT_CRASH_X = 16;
const DEFAULT_CRASH_Z = 16;
const POD_EMBED_DEPTH = 1; // 着陆舱底边相对地表最高实体方块下压的格数（坑壁约 2 层）

const SKIP_SURFACE_IDS = {
  'minecraft:air': true,
  'minecraft:cave_air': true,
  'minecraft:void_air': true,
  'minecraft:snow': true,
  'minecraft:grass': true,
  'minecraft:tall_grass': true,
  'minecraft:fern': true,
  'minecraft:large_fern': true,
  'minecraft:vine': true,
  'minecraft:bamboo': true,
  'minecraft:dead_bush': true,
  'minecraft:sugar_cane': true
};

const LIQUID_OR_MARINE_IDS = {
  'minecraft:water': true,
  'minecraft:lava': true,
  'minecraft:ice': true,
  'minecraft:packed_ice': true,
  'minecraft:blue_ice': true,
  'minecraft:kelp': true,
  'minecraft:kelp_plant': true,
  'minecraft:seagrass': true,
  'minecraft:tall_seagrass': true
};

// Ad Astra 近地轨道演播室（将 25x27x48 飞船 horizon:feichuan 居中锚定在 SHIP_CENTER，远离地球轨道原点 0,0）
const ORBIT_DIM = 'ad_astra:earth_orbit';
const SHIP_X = 10000;
const SHIP_Y = 200;
const SHIP_Z = 10000;
const SHIP_CENTER_X = SHIP_X + 24;
const SHIP_CENTER_Y = SHIP_Y + 13;
const SHIP_CENTER_Z = SHIP_Z + 24;
const SHIP_PLACE_X = SHIP_CENTER_X - 12; // 10012：让 25x27x48 舰体水平居中对齐既有运镜锚点
const SHIP_PLACE_Y = SHIP_CENTER_Y - 12; // 201
const SHIP_PLACE_Z = SHIP_CENTER_Z - 23; // 10001

// 推进喷焰偏移（相对 SHIP_X/Y/Z，贴合居中放置后的 feichuan 25x27x48 舰体 x=10012..10035）
const ENGINE_PORTS = [
  [16.0, 10.5, 45.5],
  [20.5, 11.5, 46.0],
  [24.0, 12.0, 46.5],
  [27.5, 11.5, 46.0],
  [32.0, 10.5, 45.5],
];

function getPlayerName(player) {
  if (!player) return '';
  if (player.profile && player.profile.name) return String(player.profile.name);
  if (player.username) return String(player.username);
  return String(player.name.string);
}

function resolveCallerPlayer(ctx) {
  try {
    return ctx.source.player;
  } catch (e) {
    return null;
  }
}

function formatError(err) {
  if (!err) return 'Unknown error';
  let msg = String(err);
  try {
    if (err.javaException) {
      msg += ' | Java: ' + String(err.javaException);
    }
  } catch (ignored) {}
  return msg;
}

function safeCommand(ctx, label, fn) {
  try {
    return fn();
  } catch (err) {
    console.error('[Silent Horizon Intro] Command error in ' + label + ': ' + formatError(err));
    if (err && err.stack) {
      console.error(String(err.stack));
    }
    ctx.source.sendFailure(Text.of('§c[Horizon Intro 异常][' + label + '] ' + String(err)));
    return 0;
  }
}

function getIntroData(server) {
  const root = server.persistentData;
  if (!root.contains('horizon_intro')) {
    root.put('horizon_intro', {});
  }
  return root.getCompound('horizon_intro');
}

function getActiveSceneId(modeOverride) {
  const m = modeOverride || INTRO_MODE;
  return m === 'watermedia_video' ? SCENE_VIDEO_ID : SCENE_LIVE_ID;
}

let chunkLoadErrorLogged = false;

function ensureChunkLoaded(level, x, z) {
  // 玩家刚登录时区块可能尚未完成生成；先显式触发一次区块加载，再由延迟构建等待区块就绪。
  try {
    level.getChunk(x >> 4, z >> 4);
  } catch (err) {
    if (!chunkLoadErrorLogged) {
      chunkLoadErrorLogged = true;
      console.error('[Silent Horizon Intro] Failed to load chunk for terrain probe: ' + formatError(err));
    }
  }
}

function probeDrySurface(level, x, z) {
  ensureChunkLoaded(level, x, z);
  for (let y = 200; y >= 62; y--) {
    const b = level.getBlock(x, y, z);
    const id = b.id;
    if (
      SKIP_SURFACE_IDS[id] ||
      b.hasTag('minecraft:leaves') ||
      b.hasTag('minecraft:logs') ||
      b.hasTag('minecraft:flowers') ||
      b.hasTag('minecraft:saplings')
    ) {
      continue;
    }
    if (LIQUID_OR_MARINE_IDS[id]) {
      return { ok: false, water: true, y: y + 1 };
    }
    return { ok: true, water: false, y: y + 1 };
  }
  return { ok: false, water: true, y: 64 };
}

function summarizeSamplePoints(level, points) {
  let minY = 999;
  let maxY = -999;
  let waterCount = 0;
  for (let i = 0; i < points.length; i++) {
    const res = probeDrySurface(level, points[i][0], points[i][1]);
    if (!res.ok || res.water) {
      waterCount++;
    }
    if (res.y < minY) minY = res.y;
    if (res.y > maxY) maxY = res.y;
  }
  return { minY: minY, maxY: maxY, waterCount: waterCount };
}

// 扫描整块施工平台（含边角）的地表高度，返回 probeDrySurface 语义的 maxY（地表最高实体方块上方一层的 y）。
function scanPadSurface(level, minX, minZ, maxX, maxZ) {
  let minY = 999;
  let maxY = -999;
  let waterCount = 0;
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const res = probeDrySurface(level, x, z);
      if (!res.ok || res.water) {
        waterCount++;
      }
      if (res.y < minY) minY = res.y;
      if (res.y > maxY) maxY = res.y;
    }
  }
  return { minY: minY, maxY: maxY, waterCount: waterCount };
}

function evaluateCandidateSite(level, cx, cz) {
  const mx = cx + 28;
  const mz = cz - 10;
  const crashStats = summarizeSamplePoints(level, [
    [cx - 2, cz + 7],
    [cx + 2, cz + 2],
    [cx + 15, cz + 2],
    [cx + 2, cz + 12],
    [cx + 15, cz + 12],
    [cx + 8, cz + 7]
  ]);
  const monoStats = summarizeSamplePoints(level, [
    [mx + 10, mz + 10],
    [mx + 17, mz + 17],
    [mx + 25, mz + 24]
  ]);

  const crashSpan = crashStats.maxY - crashStats.minY;
  const monoSpan = monoStats.maxY - monoStats.minY;
  const heightDiff = Math.abs(monoStats.maxY - crashStats.maxY);
  const ideal =
    crashStats.waterCount === 0 &&
    monoStats.waterCount === 0 &&
    crashSpan <= 6 &&
    monoSpan <= 8 &&
    heightDiff <= 10;
  const score =
    (crashStats.waterCount + monoStats.waterCount) * 1000 +
    crashSpan * 10 +
    monoSpan * 10 +
    heightDiff * 5;

  return {
    crashX: cx,
    crashZ: cz,
    baseY: Math.max(64, crashStats.maxY),
    monoX: mx,
    monoZ: mz,
    monoY: Math.max(64, monoStats.maxY),
    dry: ideal,
    score: score
  };
}

function findDryFlatCrashSite(overworld) {
  const sp = overworld.getSharedSpawnPos();
  const originX = sp ? sp.getX() : DEFAULT_CRASH_X;
  const originZ = sp ? sp.getZ() : DEFAULT_CRASH_Z;
  const radii = [0, 16, 32, 48, 64, 80, 96, 128];
  let best = null;

  for (let ri = 0; ri < radii.length; ri++) {
    const r = radii[ri];
    for (let dx = -r; dx <= r; dx += 16) {
      for (let dz = -r; dz <= r; dz += 16) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) {
          continue;
        }
        const cand = evaluateCandidateSite(overworld, originX + dx, originZ + dz);
        if (cand.dry) {
          return cand;
        }
        if (!best || cand.score < best.score) {
          best = cand;
        }
      }
    }
  }

  return best || evaluateCandidateSite(overworld, DEFAULT_CRASH_X, DEFAULT_CRASH_Z);
}

function buildBlackLobby(server) {
  server.runCommandSilent(
    `execute in minecraft:overworld run forceload add ${LOBBY_X - 8} ${LOBBY_Z - 8} ${LOBBY_X + 8} ${LOBBY_Z + 8}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${LOBBY_X - 6} ${LOBBY_Y - 1} ${LOBBY_Z - 6} ${LOBBY_X + 6} ${LOBBY_Y + 6} ${LOBBY_Z + 6} minecraft:black_concrete`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${LOBBY_X - 5} ${LOBBY_Y} ${LOBBY_Z - 5} ${LOBBY_X + 5} ${LOBBY_Y + 5} ${LOBBY_Z + 5} minecraft:air`
  );
  server.runCommandSilent(`execute in minecraft:overworld run setblock ${BUTTON_X} ${LOBBY_Y} ${BUTTON_Z - 1} minecraft:polished_blackstone`);
  server.runCommandSilent(`execute in minecraft:overworld run setblock ${BUTTON_X} ${LOBBY_Y + 1} ${BUTTON_Z - 1} minecraft:polished_blackstone`);
  server.runCommandSilent(`execute in minecraft:overworld run setblock ${BUTTON_X} ${LOBBY_Y + 2} ${BUTTON_Z - 1} minecraft:soul_lantern`);
  server.runCommandSilent(
    `execute in minecraft:overworld run setblock ${BUTTON_X} ${BUTTON_Y} ${BUTTON_Z} minecraft:polished_blackstone_button[face=wall,facing=south]`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run setblock ${BUTTON_X} ${LOBBY_Y + 2} ${BUTTON_Z} minecraft:oak_wall_sign[facing=south]{front_text:{messages:['{"text":"[ 先驱者号简报 ]","color":"aqua"}','{"text":"全员到齐后","color":"white"}','{"text":"请按下方黑石按钮"}','{"text":"启动降落程序","color":"gold"}']}}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run forceload remove ${LOBBY_X - 8} ${LOBBY_Z - 8} ${LOBBY_X + 8} ${LOBBY_Z + 8}`
  );
}

function buildGroundCrashSite(server, data) {
  const overworld = server.overworld();
  const site = findDryFlatCrashSite(overworld);
  const crashX = site.crashX;
  const crashZ = site.crashZ;
  const monoX = site.monoX;
  const monoY = site.monoY;
  const monoZ = site.monoZ;

  // 强制加载施工与结构放置区域，避免区块未加载导致 place template 静默失败
  const flMinZ = Math.min(crashZ - 8, monoZ - 4);
  const flMaxZ = Math.max(crashZ + 20, monoZ + 38);
  server.runCommandSilent(
    `execute in minecraft:overworld run forceload add ${crashX - 8} ${flMinZ} ${monoX + 38} ${flMaxZ}`
  );

  // 以整个着陆台 24x19 区域（再向外扩 2 格坑沿）的实际最高地表为锚点，而不是只信 6 点采样：
  // probeDrySurface 返回最高实体方块上方一层，因此底边再下压 POD_EMBED_DEPTH 格；
  // 既避免在坡地/凹地边缘切出深坑，也保证着陆舱只比地表低约 1-2 层。
  const PAD_MARGIN = 2;
  // 先用无副作用的 fill（空气→空气，保留非空气方块）强制服务端加载并生成施工区块，
  // 避免登录阶段地形探测在区块尚未就绪时读到空气而把 baseY 锁死在 64。
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${crashX - 4 - PAD_MARGIN} 300 ${crashZ - 2 - PAD_MARGIN} ${crashX + 19 + PAD_MARGIN} 300 ${crashZ + 16 + PAD_MARGIN} minecraft:air keep`
  );
  const padStats = scanPadSurface(
    overworld,
    crashX - 4 - PAD_MARGIN,
    crashZ - 2 - PAD_MARGIN,
    crashX + 19 + PAD_MARGIN,
    crashZ + 16 + PAD_MARGIN
  );
  const baseY = Math.max(64, padStats.maxY - 1 - POD_EMBED_DEPTH);

  // 垫实 6 格深着陆台地基（范围 24x19，含前方安全落脚点），避免坡地边缘悬空
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${crashX - 4} ${baseY - 6} ${crashZ - 2} ${crashX + 19} ${baseY - 1} ${crashZ + 16} minecraft:coarse_dirt`
  );
  // 分两层清理上方 37 格天空空间（每层 8664 格 <= 32768 上限），防止山坡/树冠掩埋结构
  const crashTop1 = Math.min(319, baseY + 18);
  const crashTop2 = Math.min(319, baseY + 36);
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${crashX - 4} ${baseY} ${crashZ - 2} ${crashX + 19} ${crashTop1} ${crashZ + 16} minecraft:air`
  );
  if (crashTop2 > crashTop1) {
    server.runCommandSilent(
      `execute in minecraft:overworld run fill ${crashX - 4} ${crashTop1 + 1} ${crashZ - 2} ${crashX + 19} ${crashTop2} ${crashZ + 16} minecraft:air`
    );
  }

  // 放置地面着陆舱废墟 (18x9x15) 并给舱内箱子与木桶挂载原生战利品表（主世界绝不生成轨道主船 feichuan）
  server.runCommandSilent(
    `execute in minecraft:overworld run place template horizon:t0_escape_pod_crash ${crashX} ${baseY} ${crashZ}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run data merge block ${crashX + 11} ${baseY + 3} ${crashZ + 5} {LootTable:"horizon:chests/escape_pod"}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run data merge block ${crashX + 11} ${baseY + 3} ${crashZ + 9} {LootTable:"horizon:chests/escape_pod"}`
  );

  // 清理舱外苏醒点 (crashX - 2, baseY, crashZ + 7) 并垫稳深板岩落脚点
  const safeX = crashX - 2;
  const safeY = baseY;
  const safeZ = crashZ + 7;
  server.runCommandSilent(
    `execute in minecraft:overworld run setblock ${safeX} ${safeY - 1} ${safeZ} minecraft:cobbled_deepslate`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${safeX - 1} ${safeY} ${safeZ - 1} ${safeX + 1} ${safeY + 2} ${safeZ + 1} minecraft:air`
  );

  // 在着陆舱正东地平线方向放置粗野主义方尖黑碑 (sh_monolith_48: 35x48x35，入口已朝西面向玩家) 并在入口前放置勘测样本木桶
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${monoX} ${monoY - 6} ${monoZ} ${monoX + 34} ${monoY - 1} ${monoZ + 34} minecraft:deepslate`
  );
  // 分两层清理 48 格净空（每层 35x35x24 = 29400 <= 32768 上限）
  const monoTop1 = Math.min(319, monoY + 23);
  const monoTop2 = Math.min(319, monoY + 47);
  server.runCommandSilent(
    `execute in minecraft:overworld run fill ${monoX} ${monoY} ${monoZ} ${monoX + 34} ${monoTop1} ${monoZ + 34} minecraft:air`
  );
  if (monoTop2 > monoTop1) {
    server.runCommandSilent(
      `execute in minecraft:overworld run fill ${monoX} ${monoTop1 + 1} ${monoZ} ${monoX + 34} ${monoTop2} ${monoZ + 34} minecraft:air`
    );
  }
  server.runCommandSilent(
    `execute in minecraft:overworld run place template horizon:sh_monolith_48 ${monoX} ${monoY} ${monoZ}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run setblock ${monoX + 8} ${monoY} ${monoZ + 16} minecraft:barrel[facing=west]{LootTable:"horizon:chests/monolith_cache",CustomName:'{"text":"1:4:9 勘测样本箱","color":"aqua"}'}`
  );

  // 放置结果实机校验
  const podOk = overworld.getBlock(crashX + 11, baseY + 3, crashZ + 5).id === 'minecraft:chest';
  const monoOk = overworld.getBlock(monoX + 18, monoY + 2, monoZ + 17).id === 'minecraft:black_concrete';
  console.info(
    `[Silent Horizon Intro] Crash site built at (${crashX},${baseY},${crashZ}) podOk=${podOk} | Monolith at (${monoX},${monoY},${monoZ}) monoOk=${monoOk} | dry=${site.dry} | padMinY=${padStats.minY} | padMaxY=${padStats.maxY} | padWater=${padStats.waterCount}`
  );
  if (!podOk || !monoOk) {
    console.error(
      `[Silent Horizon Intro] Structure verification failed (podOk=${podOk}, monoOk=${monoOk}). Check whether kubejs/data/horizon/structures/t0_escape_pod_crash.nbt and sh_monolith_48.nbt exist in the modpack.`
    );
  }

  data.putInt('crash_x', crashX);
  data.putInt('crash_y', baseY);
  data.putInt('crash_z', crashZ);
  data.putInt('safe_x', safeX);
  data.putInt('safe_y', safeY);
  data.putInt('safe_z', safeZ);
  data.putInt('mono_x', monoX);
  data.putInt('mono_y', monoY);
  data.putInt('mono_z', monoZ);
  data.putBoolean('pod_ok', podOk);
  data.putBoolean('mono_ok', monoOk);

  server.runCommandSilent(
    `execute in minecraft:overworld run forceload remove ${crashX - 8} ${flMinZ} ${monoX + 38} ${flMaxZ}`
  );
}

function buildOrbitStudio(server, data) {
  // 清空轨道演播区、铺隐藏屏障观演托台，并居中放置轨道飞船 horizon:feichuan (25x27x48)
  server.runCommandSilent(`execute in ${ORBIT_DIM} run forceload add ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`);
  server.runCommandSilent(`execute in ${ORBIT_DIM} run fill ${SHIP_CENTER_X - 2} 155 ${SHIP_CENTER_Z - 2} ${SHIP_CENTER_X + 2} 155 ${SHIP_CENTER_Z + 2} minecraft:barrier`);
  server.runCommandSilent(`execute in ${ORBIT_DIM} run fill ${SHIP_X - 1} ${SHIP_Y - 1} ${SHIP_Z - 1} ${SHIP_X + 48} ${SHIP_Y + 28} ${SHIP_Z + 48} minecraft:air`);
  server.runCommandSilent(`execute in ${ORBIT_DIM} run place template horizon:feichuan ${SHIP_PLACE_X} ${SHIP_PLACE_Y} ${SHIP_PLACE_Z}`);
  server.runCommandSilent(`execute in ${ORBIT_DIM} run forceload remove ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`);
  data.putBoolean('orbit_built', true);
}

function scheduleGroundCrashSiteBuild(server, attempt) {
  const data = getIntroData(server);
  data.putBoolean('ground_pending', true);
  server.scheduleInTicks(attempt === 0 ? GROUND_BUILD_DELAY_TICKS : 20, () => {
    const d = getIntroData(server);
    if (d.getBoolean('built')) {
      d.putBoolean('ground_pending', false);
      return;
    }
    try {
      buildGroundCrashSite(server, d);
      d.putBoolean('built', true);
      d.putBoolean('ground_pending', false);
      console.info('[Silent Horizon Intro] Black assembly lobby and ground crash site built.');
    } catch (err) {
      console.error('[Silent Horizon Intro] Deferred ground crash site build failed: ' + formatError(err));
      if (attempt < 4) {
        scheduleGroundCrashSiteBuild(server, attempt + 1);
      } else {
        d.putBoolean('ground_pending', false);
      }
    }
  });
}

function ensureIntroBuilt(server) {
  const data = getIntroData(server);
  if (!data.getBoolean('lobby_built')) {
    if (!data.getBoolean('built')) {
      buildBlackLobby(server);
    }
    data.putBoolean('lobby_built', true);
  }
  if (!data.getBoolean('built') && !data.getBoolean('ground_pending')) {
    scheduleGroundCrashSiteBuild(server, 0);
  }
  if (!data.getBoolean('orbit_built')) {
    buildOrbitStudio(server, data);
    console.info('[Silent Horizon Intro] Orbital starship studio built in ad_astra:earth_orbit.');
  }
  return data;
}

function sendPlayerToLobby(server, player) {
  const name = getPlayerName(player);
  server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${LOBBY_X + 0.5} ${LOBBY_Y} ${LOBBY_Z + 2.5} 180 0`);
  server.runCommandSilent(`gamemode adventure ${name}`);
  server.runCommandSilent(`effect give ${name} minecraft:resistance 300 4 true`);
  server.runCommandSilent(`effect give ${name} minecraft:saturation 300 4 true`);
  player.tell('§b[ 先驱者号 // 集结舱 ] §7等待全员就位，按下前方 §f黑石按钮 §7即可触发开场坠毁演出。');
}

function spawnStarshipCutsceneParticles(server) {
  // 14 秒实时太空特效演出（每 3 tick 一帧，精准对齐 0-3.5s / 3.5-7.5s / 7.5-11.8s 三个镜头）
  for (let tick = 0; tick <= 236; tick += 3) {
    ((t) => {
      server.scheduleInTicks(t, () => {
        // 阶段 1 (0 - 3.5s, tick 0..69)：全引擎稳定青焰喷射 + 2.75s 1:4:9 异常高压电弧
        if (t < 70) {
          for (let i = 0; i < ENGINE_PORTS.length; i++) {
            const p = ENGINE_PORTS[i];
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run particle minecraft:soul_fire_flame ${SHIP_X + p[0]} ${SHIP_Y + p[1]} ${SHIP_Z + p[2] + 1.5} 0.35 0.35 1.8 0.04 6 force`
            );
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run particle minecraft:end_rod ${SHIP_X + p[0]} ${SHIP_Y + p[1]} ${SHIP_Z + p[2] + 2.2} 0.25 0.25 2.4 0.03 3 force`
            );
          }
          if (t >= 54) {
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run particle minecraft:electric_spark ${SHIP_X + 18} ${SHIP_Y + 12} ${SHIP_Z + 32} 5.0 3.0 6.0 0.25 24 force`
            );
            if (t === 57 || t === 63) {
              server.runCommandSilent(
                `execute in ${ORBIT_DIM} run particle minecraft:flash ${SHIP_X + 16} ${SHIP_Y + 11} ${SHIP_Z + 36} 0 0 0 0 1 force`
              );
            }
          }
          return;
        }

        // 阶段 2 (3.5 - 7.5s, tick 70..149)：左舷推进器爆裂起火、熔岩火星与滚滚浓烟拖尾
        if (t < 150) {
          if (t === 72) {
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run particle minecraft:explosion_emitter ${SHIP_X + 16} ${SHIP_Y + 11} ${SHIP_Z + 36} 2.0 1.5 2.0 0 4 force`
            );
          }
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:flame ${SHIP_X + 16} ${SHIP_Y + 11.5} ${SHIP_Z + 37} 1.8 1.5 3.8 0.08 26 force`
          );
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:lava ${SHIP_X + 16} ${SHIP_Y + 11} ${SHIP_Z + 36} 1.5 1.2 2.5 0.1 8 force`
          );
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:large_smoke ${SHIP_X + 16} ${SHIP_Y + 13} ${SHIP_Z + 40} 2.2 1.8 4.8 0.06 18 force`
          );
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:campfire_cosy_smoke ${SHIP_X + 16} ${SHIP_Y + 13.5} ${SHIP_Z + 42} 2.5 2.0 5.5 0.04 12 force`
          );
          // 其余未损坏引擎不稳定闪烁喷射
          for (let i = 1; i < ENGINE_PORTS.length; i++) {
            const p = ENGINE_PORTS[i];
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run particle minecraft:soul_fire_flame ${SHIP_X + p[0]} ${SHIP_Y + p[1]} ${SHIP_Z + p[2] + 1.5} 0.45 0.45 2.2 0.06 5 force`
            );
          }
          return;
        }

        // 阶段 3 (7.5 - 11.8s, tick 150..236)：卡门线再入大气，全舰艏与双翼裹挟烈焰等离子冲击
        server.runCommandSilent(
          `execute in ${ORBIT_DIM} run particle minecraft:flame ${SHIP_X + 24} ${SHIP_Y + 11} ${SHIP_Z + 3} 8.0 4.0 3.0 0.18 42 force`
        );
        server.runCommandSilent(
          `execute in ${ORBIT_DIM} run particle minecraft:soul_fire_flame ${SHIP_X + 24} ${SHIP_Y + 10} ${SHIP_Z + 1} 6.0 3.0 2.0 0.15 16 force`
        );
        server.runCommandSilent(
          `execute in ${ORBIT_DIM} run particle minecraft:flame ${SHIP_X + 16} ${SHIP_Y + 11.5} ${SHIP_Z + 30} 3.0 2.0 6.0 0.12 24 force`
        );
        server.runCommandSilent(
          `execute in ${ORBIT_DIM} run particle minecraft:large_smoke ${SHIP_X + 24} ${SHIP_Y + 14} ${SHIP_Z + 22} 9.0 4.5 14.0 0.12 26 force`
        );
        server.runCommandSilent(
          `execute in ${ORBIT_DIM} run particle minecraft:ash ${SHIP_X + 24} ${SHIP_Y + 12} ${SHIP_Z + 12} 14.0 8.0 18.0 0.25 40 force`
        );
        if (t >= 234) {
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:explosion_emitter ${SHIP_X + 24} ${SHIP_Y + 12} ${SHIP_Z + 8} 6.0 3.0 6.0 0 6 force`
          );
          server.runCommandSilent(
            `execute in ${ORBIT_DIM} run particle minecraft:flash ${SHIP_X + 24} ${SHIP_Y + 12} ${SHIP_Z + 5} 0 0 0 0 1 force`
          );
        }
      });
    })(tick);
  }
}

function spawnCrashWreckageParticles(server, cx, cy, cz) {
  for (let rep = 0; rep < 16; rep++) {
    server.scheduleInTicks(rep * 20, () => {
      server.runCommandSilent(
        `execute in minecraft:overworld run particle minecraft:campfire_cosy_smoke ${cx + 8} ${cy + 4} ${cz + 7} 4.2 1.4 3.5 0.02 18 force`
      );
      server.runCommandSilent(
        `execute in minecraft:overworld run particle minecraft:flame ${cx + 8} ${cy + 2.2} ${cz + 7} 3.8 0.8 3.2 0.015 24 force`
      );
      server.runCommandSilent(
        `execute in minecraft:overworld run particle minecraft:large_smoke ${cx + 8} ${cy + 5} ${cz + 7} 3.2 1.8 2.8 0.03 10 force`
      );
    });
  }
}

function executeWakeupForTargets(server, targetNames) {
  const data = ensureIntroBuilt(server);
  if (!data.getBoolean('built')) {
    console.warn('[Silent Horizon Intro] Wakeup delayed: ground crash site is not built yet. Retrying in 20 ticks.');
    server.scheduleInTicks(20, () => executeWakeupForTargets(server, targetNames));
    return;
  }
  const safeX = data.getInt('safe_x') + 0.5;
  const safeY = data.getInt('safe_y');
  const safeZ = data.getInt('safe_z') + 0.5;
  const cx = data.getInt('crash_x');
  const cy = data.getInt('crash_y');
  const cz = data.getInt('crash_z');

  server.runCommandSilent(`execute in ${ORBIT_DIM} run forceload remove ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`);
  server.runCommandSilent(`setworldspawn ${Math.floor(safeX)} ${Math.floor(safeY)} ${Math.floor(safeZ)}`);

  spawnCrashWreckageParticles(server, cx, cy, cz);

  targetNames.forEach(name => {
    server.runCommandSilent(`effect clear ${name} minecraft:invisibility`);
    server.runCommandSilent(`effect clear ${name} minecraft:resistance`);
    server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -90 62`);
    server.runCommandSilent(`spawnpoint ${name} ${Math.floor(safeX)} ${Math.floor(safeY)} ${Math.floor(safeZ)}`);
    server.runCommandSilent(`gamemode survival ${name}`);
    server.runCommandSilent(`effect give ${name} minecraft:blindness 3 0 true`);
    server.runCommandSilent(`effect give ${name} minecraft:slowness 3 3 true`);
    server.runCommandSilent(`playsound minecraft:entity.player.hurt master ${name} ${safeX} ${safeY} ${safeZ} 0.45 0.7`);
    server.runCommandSilent(`title ${name} actionbar {"text":"[ 应急维生舱 // 冲击缓冲完成 · 生命体征恢复中... ]","color":"aqua"}`);
  });

  server.scheduleInTicks(22, () => {
    targetNames.forEach(name => {
      server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -88 32`);
      server.runCommandSilent(`playsound ad_astra:oxygen_intake master ${name} ${safeX} ${safeY} ${safeZ} 0.45 0.9`);
    });
  });

  server.scheduleInTicks(44, () => {
    targetNames.forEach(name => {
      server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -84 8`);
    });
  });

  server.scheduleInTicks(62, () => {
    targetNames.forEach(name => {
      const p = server.getPlayer(name);
      if (p) {
        p.persistentData.putBoolean('horizon_woken', true);
        p.tell('§b[ 先驱者号黑匣子 ] §f已脱离失控主船体并在地表坠毁。查看身旁着陆舱残骸与 §eT0 任务书 §f推进生存。');
      }
    });
  });

  data.putBoolean('intro_done', true);
  data.putBoolean('playing', false);
}

function triggerCutsceneSequence(server, targetNames, modeOverride) {
  const data = ensureIntroBuilt(server);
  if (targetNames.length === 0) return;

  const activeMode = modeOverride || INTRO_MODE;
  data.putBoolean('playing', true);
  console.info(`[Silent Horizon Intro] Triggering cutscene mode=${activeMode}, targets=${targetNames.join(',')}`);

  if (activeMode === 'watermedia_video') {
    targetNames.forEach(name => {
      const ok = server.runCommandSilent(`cutscene play ${name} ${SCENE_VIDEO_ID}`);
      console.info(`[Silent Horizon Intro] cutscene play ${SCENE_VIDEO_ID} for ${name} -> ${ok}`);
      if (ok === 0) {
        console.warn(`[Silent Horizon Intro] cutscene play ${SCENE_VIDEO_ID} failed for ${name}`);
      }
    });
    server.scheduleInTicks(CUTSCENE_TICKS, () => {
      try {
        executeWakeupForTargets(server, targetNames);
      } catch (err) {
        console.error('[Silent Horizon Intro] Scheduled wakeup error (video): ' + formatError(err));
      }
    });
  } else {
    // 实机轨道演播室模式：先短暂失明遮罩并加载区块 -> 传至地球轨道 -> 16 tick 等客户端加载维度后以飞船中心坐标锚定播片 + 粒子演出
    server.runCommandSilent(`execute in ${ORBIT_DIM} run forceload add ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`);
    targetNames.forEach(name => {
      server.runCommandSilent(`effect give ${name} minecraft:blindness 2 0 true`);
      server.runCommandSilent(`gamemode creative ${name}`);
      server.runCommandSilent(`effect give ${name} minecraft:invisibility 22 0 true`);
      server.runCommandSilent(`execute in ${ORBIT_DIM} run tp ${name} ${SHIP_CENTER_X + 0.5} 156 ${SHIP_CENTER_Z + 0.5} 0 0`);
    });
    server.scheduleInTicks(PREP_TICKS, () => {
      try {
        targetNames.forEach(name => {
          server.runCommandSilent(`effect clear ${name} minecraft:blindness`);
          const ok = server.runCommandSilent(
            `execute in ${ORBIT_DIM} run cutscene play ${name} ${SCENE_LIVE_ID} ${SHIP_CENTER_X} ${SHIP_CENTER_Y} ${SHIP_CENTER_Z}`
          );
          console.info(`[Silent Horizon Intro] cutscene play ${SCENE_LIVE_ID} for ${name} -> ${ok}`);
          if (ok === 0) {
            console.warn(`[Silent Horizon Intro] cutscene play ${SCENE_LIVE_ID} failed for ${name}`);
          }
        });
        spawnStarshipCutsceneParticles(server);
      } catch (err) {
        console.error('[Silent Horizon Intro] Scheduled orbit cutscene error: ' + formatError(err));
      }
    });
    server.scheduleInTicks(PREP_TICKS + CUTSCENE_TICKS, () => {
      try {
        executeWakeupForTargets(server, targetNames);
      } catch (err) {
        console.error('[Silent Horizon Intro] Scheduled wakeup error (live): ' + formatError(err));
      }
    });
  }
}

PlayerEvents.loggedIn(event => {
  if (!INTRO_ENABLED) return;
  const { player, server } = event;
  const pName = getPlayerName(player);
  const pData = player.persistentData;
  if (pData.getBoolean('horizon_woken')) return;

  const data = ensureIntroBuilt(server);
  server.scheduleInTicks(5, () => {
    if (!player.isAlive()) return;
    if (data.getBoolean('intro_done')) {
      pData.putBoolean('horizon_woken', true);
      const safeX = data.getInt('safe_x') + 0.5;
      const safeY = data.getInt('safe_y');
      const safeZ = data.getInt('safe_z') + 0.5;
      server.runCommandSilent(`execute in minecraft:overworld run tp ${pName} ${safeX} ${safeY} ${safeZ} -84 8`);
      server.runCommandSilent(`gamemode survival ${pName}`);
      player.tell('§b[ 应急维生舱 ] §7队伍已完成迫降，你已直接空降至着陆舱营地。');
    } else {
      sendPlayerToLobby(server, player);
    }
  });
});

BlockEvents.rightClicked('minecraft:polished_blackstone_button', event => {
  if (!INTRO_ENABLED) return;
  const { block, level, server, player } = event;
  if (level.dimension.toString() !== 'minecraft:overworld') return;
  if (block.x !== BUTTON_X || block.y !== BUTTON_Y || block.z !== BUTTON_Z) return;

  const data = getIntroData(server);
  if (data.getBoolean('playing')) {
    player.tell('§e[提示] §7开场演出正在播放中，请稍候...');
    return;
  }

  const targets = [];
  server.players.forEach(p => {
    if (p.level.dimension.toString() === 'minecraft:overworld') {
      const dx = p.x - LOBBY_X;
      const dy = p.y - LOBBY_Y;
      const dz = p.z - LOBBY_Z;
      if (dx * dx + dy * dy + dz * dz <= 20 * 20) {
        targets.push(getPlayerName(p));
      }
    }
  });
  if (targets.length === 0) {
    targets.push(getPlayerName(player));
  }

  triggerCutsceneSequence(server, targets);
});

ServerEvents.commandRegistry(event => {
  const { commands: Commands, arguments: Arguments } = event;

  event.register(
    Commands.literal('horizon_intro')
      .requires(src => src.hasPermission(2))
      .then(
        Commands.literal('status').executes(ctx =>
          safeCommand(ctx, 'status', () => {
            const data = getIntroData(ctx.source.server);
            ctx.source.sendSuccess(
              Text.of(
                `[Horizon Intro] enabled=${INTRO_ENABLED} | mode=${INTRO_MODE} (${getActiveSceneId()}) | built=${data.getBoolean('built')} | orbit=${data.getBoolean('orbit_built')} | playing=${data.getBoolean('playing')} | intro_done=${data.getBoolean('intro_done')} | crash=(${data.getInt('crash_x')},${data.getInt('crash_y')},${data.getInt('crash_z')}) | mono=(${data.getInt('mono_x')},${data.getInt('mono_y')},${data.getInt('mono_z')}) | safe=(${data.getInt('safe_x')},${data.getInt('safe_y')},${data.getInt('safe_z')}) | podOk=${data.getBoolean('pod_ok')} | monoOk=${data.getBoolean('mono_ok')}`
              ),
              false
            );
            return 1;
          })
        )
      )
      .then(
        Commands.literal('build').executes(ctx =>
          safeCommand(ctx, 'build', () => {
            const server = ctx.source.server;
            const data = getIntroData(server);
            buildBlackLobby(server);
            buildGroundCrashSite(server, data);
            buildOrbitStudio(server, data);
            data.putBoolean('built', true);
            ctx.source.sendSuccess(
              Text.of(
                `[Horizon Intro] 已建造黑色集结小屋(${LOBBY_X},${LOBBY_Y},${LOBBY_Z})、轨道演播飞船(${ORBIT_DIM} ${SHIP_X},${SHIP_Y},${SHIP_Z})、着陆舱(${data.getInt('crash_x')},${data.getInt('crash_y')},${data.getInt('crash_z')})与黑碑(${data.getInt('mono_x')},${data.getInt('mono_y')},${data.getInt('mono_z')})。`
              ),
              false
            );
            return 1;
          })
        )
      )
      .then(
        Commands.literal('lobby').executes(ctx =>
          safeCommand(ctx, 'lobby', () => {
            const p = resolveCallerPlayer(ctx);
            if (!p) {
              ctx.source.sendFailure(Text.of('[Horizon Intro] 该子命令需由游戏内玩家执行。'));
              return 0;
            }
            ensureIntroBuilt(ctx.source.server);
            sendPlayerToLobby(ctx.source.server, p);
            return 1;
          })
        )
      )
      .then(
        Commands.literal('play')
          .executes(ctx =>
            safeCommand(ctx, 'play', () => {
              const p = resolveCallerPlayer(ctx);
              if (!p) {
                ctx.source.sendFailure(Text.of('[Horizon Intro] 该子命令需由游戏内玩家执行。'));
                return 0;
              }
              triggerCutsceneSequence(ctx.source.server, [getPlayerName(p)]);
              return 1;
            })
          )
          .then(
            Commands.argument('mode', Arguments.WORD.create(event)).executes(ctx =>
              safeCommand(ctx, 'play <mode>', () => {
                const p = resolveCallerPlayer(ctx);
                if (!p) {
                  ctx.source.sendFailure(Text.of('[Horizon Intro] 该子命令需由游戏内玩家执行。'));
                  return 0;
                }
                const modeArg = Arguments.WORD.getResult(ctx, 'mode');
                const mapped = modeArg === 'video' ? 'watermedia_video' : 'live_studio';
                triggerCutsceneSequence(ctx.source.server, [getPlayerName(p)], mapped);
                return 1;
              })
            )
          )
      )
      .then(
        Commands.literal('wakeup').executes(ctx =>
          safeCommand(ctx, 'wakeup', () => {
            const p = resolveCallerPlayer(ctx);
            if (!p) {
              ctx.source.sendFailure(Text.of('[Horizon Intro] 该子命令需由游戏内玩家执行。'));
              return 0;
            }
            executeWakeupForTargets(ctx.source.server, [getPlayerName(p)]);
            return 1;
          })
        )
      )
      .then(
        Commands.literal('reset').executes(ctx =>
          safeCommand(ctx, 'reset', () => {
            const server = ctx.source.server;
            const data = getIntroData(server);
            data.putBoolean('intro_done', false);
            data.putBoolean('playing', false);
            server.players.forEach(p => p.persistentData.putBoolean('horizon_woken', false));
            ctx.source.sendSuccess(Text.of('[Horizon Intro] 已重置首开演播状态。'), false);
            return 1;
          })
        )
      )
      .then(
        Commands.literal('spawn_structure').then(
          Commands.argument('template', Arguments.WORD.create(event)).executes(ctx =>
            safeCommand(ctx, 'spawn_structure', () => {
              var p = resolveCallerPlayer(ctx);
              if (!p) {
                ctx.source.sendFailure(Text.of('[Horizon Intro] 该子命令需由游戏内玩家执行。'));
                return 0;
              }
              var ALLOWED = {
                feichuan: true,
                keyandasha_queneishi: true,
                crashed_lander: true,
                power_station: true,
                relay_spire: true,
                sky_ruin: true,
                sh_monolith_48: true,
                t0_escape_pod_crash: true
              };
              var tpl = String(Arguments.WORD.getResult(ctx, 'template'));
              if (!ALLOWED[tpl]) {
                ctx.source.sendFailure(Text.of('[Horizon Intro] 未知结构模板：' + tpl + '（支持: feichuan / keyandasha_queneishi / crashed_lander / power_station / relay_spire / sky_ruin）'));
                return 0;
              }
              var srv = ctx.source.server;
              var dimId = String(p.level.dimension);
              var px = Math.floor(p.x) + 4;
              var py = Math.floor(p.y);
              var pz = Math.floor(p.z) + 4;
              var ok = srv.runCommandSilent('execute in ' + dimId + ' run place template horizon:' + tpl + ' ' + px + ' ' + py + ' ' + pz);
              if (ok === 0) {
                ctx.source.sendFailure(Text.of('[Horizon Intro] 放置结构失败：horizon:' + tpl));
                return 0;
              }
              ctx.source.sendSuccess(Text.of('[Horizon Intro] 已在 (' + px + ', ' + py + ', ' + pz + ') 放置 horizon:' + tpl), false);
              return 1;
            })
          )
        )
      )
      .then(
        Commands.literal('selftest').executes(ctx =>
          safeCommand(ctx, 'selftest', () => {
            const server = ctx.source.server;
            const ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation');
            const sm = server.getStructureManager();
            const okFeichuan = sm.get(new ResourceLocation('horizon', 'feichuan')).isPresent();
            const okKeyan = sm.get(new ResourceLocation('horizon', 'keyandasha_queneishi')).isPresent();
            ensureIntroBuilt(server);
            server.runCommandSilent(
              `execute in ${ORBIT_DIM} run forceload add ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`
            );
            const ok = server.runCommandSilent(
              `execute in ${ORBIT_DIM} run cutscene play @a ${SCENE_LIVE_ID} ${SHIP_CENTER_X} ${SHIP_CENTER_Y} ${SHIP_CENTER_Z}`
            );
            let scheduledOk = false;
            server.scheduleInTicks(PREP_TICKS, () => {
              try {
                scheduledOk = true;
                server.runCommandSilent(
                  `execute in ${ORBIT_DIM} run forceload remove ${SHIP_X - 16} ${SHIP_Z - 16} ${SHIP_X + 64} ${SHIP_Z + 64}`
                );
                console.info(
                  `[Silent Horizon Intro] selftest scheduled callback passed (scheduledOk=${scheduledOk}, cutsceneCmdRet=${ok}, feichuan=${okFeichuan}, keyandasha_queneishi=${okKeyan}).`
                );
              } catch (err) {
                console.error('[Silent Horizon Intro] selftest scheduled callback error: ' + formatError(err));
              }
            });
            ctx.source.sendSuccess(
              Text.of(`[Horizon Intro] selftest executed cleanly (cutsceneCmdRet=${ok}, feichuan=${okFeichuan}, keyandasha_queneishi=${okKeyan}, scheduled PREP_TICKS=${PREP_TICKS}).`),
              false
            );
            return (okFeichuan && okKeyan) ? 1 : 0;
          })
        )
      )
  );
});
