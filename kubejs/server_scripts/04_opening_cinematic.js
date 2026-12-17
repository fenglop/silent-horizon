/**
 * Silent Horizon (horizon) - 开场 3 阶段电影感演出与苏醒系统
 * -----------------------------------------------------------------------------
 * 测试与切换方式（改完本文件后在游戏内执行 /reload 即可生效）：
 *   1. INTRO_ENABLED = true / false       ：是否启用新人进服自动传入黑色集结小屋
 *   2. INTRO_MODE = 'live_studio'         ：默认使用 Story Cutscenes 星空演播室实机运镜（100% 游戏真实材质与光影）
 *      INTRO_MODE = 'watermedia_video'    ：改为此项后，将自动全屏播放队友用光影+Replay Mod录制的外部 MP4：
 *                                            <游戏目录>/config/vitralcutscenes/videos/opening_crash.mp4
 *
 * 管理员 / 测试常用指令（OP 权限 2）：
 *   /horizon_intro status   —— 查看当前配置模式、建造进度、演播状态与坠毁坐标
 *   /horizon_intro build    —— 立即构建黑色集结小屋 + 地面着陆舱废墟(t0_escape_pod_crash) + 1:4:9黑碑(t0_monolith_149)
 *   /horizon_intro lobby    —— 把自己传送进黑色集结小屋测试按钮触发
 *   /horizon_intro play     —— 立即为你自己触发完整开场播片并自动衔接第3阶段坠毁苏醒
 *   /horizon_intro wakeup   —— 跳过播片，直接测试地面着陆舱废墟 + 火烟粒子 + 2.8秒缓慢睁眼苏醒
 *   /horizon_intro reset    —— 重置全服已演完标记，方便重复从头联机试跑
 *
 * 安全限制：
 *   - 联机防掉队：未开演前新进玩家统一进入黑色集结小屋（冒险模式+抗性/饱和保护）；开演完成后晚进队友自动直达着陆舱并切换生存模式，不会被锁在小黑屋。
 *   - 防连点/防破坏：按钮触发带播放锁保护；集结小屋与地面着陆舱仅在初次触发时放置一次。
 */

const INTRO_ENABLED = true;
const INTRO_MODE = 'live_studio'; // 可选: 'live_studio' | 'watermedia_video'

const SCENE_LIVE_ID = 'horizon:opening_crash_live';
const SCENE_VIDEO_ID = 'horizon:opening_crash_video';
const CUTSCENE_TICKS = 278; // ~13.9s：卡在 14.0s 黑屏结尾瞬间完成传送与睁眼衔接

// 黑色集结小屋（高空 y=290 避开一切地形）
const LOBBY_X = 0;
const LOBBY_Y = 290;
const LOBBY_Z = 0;
const BUTTON_X = 0;
const BUTTON_Y = 291;
const BUTTON_Z = -2;

// 地面着陆舱废墟与 1:4:9 黑碑基准平面坐标（自动探测安全地表高度）
const CRASH_X = 16;
const CRASH_Z = 16;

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

function findSurfaceY(level, x, z) {
  for (let y = 200; y >= 56; y--) {
    const b = level.getBlock(x, y, z);
    const id = b.id;
    if (
      id !== 'minecraft:air' &&
      id !== 'minecraft:cave_air' &&
      id !== 'minecraft:void_air' &&
      id !== 'minecraft:water' &&
      !b.hasTag('minecraft:leaves') &&
      !b.hasTag('minecraft:logs')
    ) {
      return y + 1;
    }
  }
  return 65;
}

function buildBlackLobby(server) {
  // 外壳 13x8x13 纯黑混凝土（x:-6..6, y:289..296, z:-6..6）
  server.runCommandSilent(
    `fill ${LOBBY_X - 6} ${LOBBY_Y - 1} ${LOBBY_Z - 6} ${LOBBY_X + 6} ${LOBBY_Y + 6} ${LOBBY_Z + 6} minecraft:black_concrete`
  );
  // 掏空内部 11x6x11
  server.runCommandSilent(
    `fill ${LOBBY_X - 5} ${LOBBY_Y} ${LOBBY_Z - 5} ${LOBBY_X + 5} ${LOBBY_Y + 5} ${LOBBY_Z + 5} minecraft:air`
  );
  // 控制台底座与微弱警戒光源（保持整体极暗压抑氛围同时看得清按钮）
  server.runCommandSilent(`setblock ${BUTTON_X} ${LOBBY_Y} ${BUTTON_Z - 1} minecraft:polished_blackstone`);
  server.runCommandSilent(`setblock ${BUTTON_X} ${LOBBY_Y + 1} ${BUTTON_Z - 1} minecraft:polished_blackstone`);
  server.runCommandSilent(`setblock ${BUTTON_X} ${LOBBY_Y + 2} ${BUTTON_Z - 1} minecraft:soul_lantern`);
  server.runCommandSilent(
    `setblock ${BUTTON_X} ${BUTTON_Y} ${BUTTON_Z} minecraft:polished_blackstone_button[face=wall,facing=south]`
  );
  server.runCommandSilent(
    `setblock ${BUTTON_X} ${LOBBY_Y + 2} ${BUTTON_Z} minecraft:oak_wall_sign[facing=south]{front_text:{messages:['{"text":"[ 先驱者号简报 ]","color":"aqua"}','{"text":"全员到齐后","color":"white"}','{"text":"请按下方黑石按钮"}','{"text":"启动降落程序","color":"gold"}']}}`
  );
}

function buildGroundCrashSite(server, data) {
  const overworld = server.overworld();
  const baseY = findSurfaceY(overworld, CRASH_X + 8, CRASH_Z + 7);

  // 清理坠毁区上方障碍并垫实着陆台地基（范围 18x15，含前方安全落脚点）
  server.runCommandSilent(
    `fill ${CRASH_X - 4} ${baseY - 4} ${CRASH_Z - 2} ${CRASH_X + 19} ${baseY - 1} ${CRASH_Z + 16} minecraft:coarse_dirt`
  );
  server.runCommandSilent(
    `fill ${CRASH_X - 4} ${baseY} ${CRASH_Z - 2} ${CRASH_X + 19} ${baseY + 12} ${CRASH_Z + 16} minecraft:air`
  );

  // 放置地面着陆舱废墟 (18x9x15) 并给舱内箱子与木桶挂载原生战利品表
  server.runCommandSilent(`place template horizon:t0_escape_pod_crash ${CRASH_X} ${baseY} ${CRASH_Z}`);
  server.runCommandSilent(
    `execute in minecraft:overworld run data merge block ${CRASH_X + 11} ${baseY + 3} ${CRASH_Z + 5} {LootTable:"horizon:chests/escape_pod"}`
  );
  server.runCommandSilent(
    `execute in minecraft:overworld run data merge block ${CRASH_X + 11} ${baseY + 3} ${CRASH_Z + 9} {LootTable:"horizon:chests/escape_pod"}`
  );

  // 清理舱外苏醒点 (CRASH_X - 2, baseY, CRASH_Z + 7) 并垫稳泥土底座
  const safeX = CRASH_X - 2;
  const safeY = baseY;
  const safeZ = CRASH_Z + 7;
  server.runCommandSilent(`setblock ${safeX} ${safeY - 1} ${safeZ} minecraft:cobbled_deepslate`);
  server.runCommandSilent(`fill ${safeX - 1} ${safeY} ${safeZ - 1} ${safeX + 1} ${safeY + 2} ${safeZ + 1} minecraft:air`);

  // 在着陆舱东偏北约 28 格地平线方向放置 1:4:9 黑碑遗迹 (14x20x12) 并在西侧基座放置勘测样本木桶
  const monoX = CRASH_X + 28;
  const monoZ = CRASH_Z - 2;
  const monoY = findSurfaceY(overworld, monoX + 6, monoZ + 5);
  server.runCommandSilent(
    `fill ${monoX} ${monoY - 4} ${monoZ} ${monoX + 13} ${monoY - 1} ${monoZ + 11} minecraft:deepslate`
  );
  server.runCommandSilent(
    `fill ${monoX} ${monoY} ${monoZ} ${monoX + 13} ${monoY + 22} ${monoZ + 11} minecraft:air`
  );
  server.runCommandSilent(`place template horizon:t0_monolith_149 ${monoX} ${monoY} ${monoZ}`);
  server.runCommandSilent(
    `execute in minecraft:overworld run setblock ${monoX + 2} ${monoY + 1} ${monoZ + 4} minecraft:barrel[facing=west]{LootTable:"horizon:chests/monolith_cache",CustomName:'{"text":"1:4:9 勘测样本箱","color":"aqua"}'}`
  );

  data.putInt('crash_x', CRASH_X);
  data.putInt('crash_y', baseY);
  data.putInt('crash_z', CRASH_Z);
  data.putInt('safe_x', safeX);
  data.putInt('safe_y', safeY);
  data.putInt('safe_z', safeZ);
  data.putInt('mono_x', monoX);
  data.putInt('mono_y', monoY);
  data.putInt('mono_z', monoZ);
}

function ensureIntroBuilt(server) {
  const data = getIntroData(server);
  if (data.getBoolean('built')) return data;
  buildBlackLobby(server);
  buildGroundCrashSite(server, data);
  data.putBoolean('built', true);
  console.info('[Silent Horizon Intro] Black assembly lobby and ground crash site built.');
  return data;
}

function sendPlayerToLobby(server, player) {
  const name = player.username;
  server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${LOBBY_X + 0.5} ${LOBBY_Y} ${LOBBY_Z + 2.5} 180 0`);
  server.runCommandSilent(`gamemode adventure ${name}`);
  server.runCommandSilent(`effect give ${name} minecraft:resistance 300 4 true`);
  server.runCommandSilent(`effect give ${name} minecraft:saturation 300 4 true`);
  player.tell('§b[ 先驱者号 // 集结舱 ] §7等待全员就位，按下前方 §f黑石按钮 §7即可触发开场坠毁演出。');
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
  const safeX = data.getInt('safe_x') + 0.5;
  const safeY = data.getInt('safe_y');
  const safeZ = data.getInt('safe_z') + 0.5;
  const cx = data.getInt('crash_x');
  const cy = data.getInt('crash_y');
  const cz = data.getInt('crash_z');

  server.runCommandSilent(`setworldspawn ${Math.floor(safeX)} ${Math.floor(safeY)} ${Math.floor(safeZ)}`);

  // 先在地面铺好火焰与浓烟粒子
  spawnCrashWreckageParticles(server, cx, cy, cz);

  // 传送至着陆舱废墟外：初始低头 62° 面向冒烟着陆舱 (yaw=-90)，随后 2.5~3 秒缓慢睁眼仰起
  targetNames.forEach(name => {
    server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -90 62`);
    server.runCommandSilent(`spawnpoint ${name} ${Math.floor(safeX)} ${Math.floor(safeY)} ${Math.floor(safeZ)}`);
    server.runCommandSilent(`gamemode survival ${name}`);
    server.runCommandSilent(`effect clear ${name} minecraft:resistance`);
    server.runCommandSilent(`effect give ${name} minecraft:blindness 3 0 true`);
    server.runCommandSilent(`effect give ${name} minecraft:slowness 3 3 true`);
    server.runCommandSilent(`playsound minecraft:entity.player.hurt master ${name} ${safeX} ${safeY} ${safeZ} 0.45 0.7`);
    server.runCommandSilent(`title ${name} actionbar {"text":"[ 应急维生舱 // 冲击缓冲完成 · 生命体征恢复中... ]","color":"aqua"}`);
  });

  // 1.1s：微弱抬眼（俯角 62° -> 32°）
  server.scheduleInTicks(22, () => {
    targetNames.forEach(name => {
      server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -88 32`);
      server.runCommandSilent(`playsound minecraft:block.beacon.ambient master ${name} ${safeX} ${safeY} ${safeZ} 0.35 0.6`);
    });
  });

  // 2.2s：失明渐退，平视着陆舱废墟与远方黑碑方向（俯角 32° -> 8°）
  server.scheduleInTicks(44, () => {
    targetNames.forEach(name => {
      server.runCommandSilent(`execute in minecraft:overworld run tp ${name} ${safeX} ${safeY} ${safeZ} -84 8`);
    });
  });

  // 3.1s：完全恢复第一人称控制，标定玩家已苏醒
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

  data.putBoolean('playing', true);
  const sceneId = getActiveSceneId(modeOverride);

  targetNames.forEach(name => {
    server.runCommandSilent(`cutscene play ${name} ${sceneId}`);
  });

  // 播片结尾黑屏瞬间无缝切换至地面着陆舱第一人称苏醒
  server.scheduleInTicks(CUTSCENE_TICKS, () => {
    executeWakeupForTargets(server, targetNames);
  });
}

// 玩家首次进服分流：开演前入黑色集结小屋；开演完成后晚进队友直接安全唤醒在地面
PlayerEvents.loggedIn(event => {
  if (!INTRO_ENABLED) return;
  const { player, server } = event;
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
      server.runCommandSilent(`execute in minecraft:overworld run tp ${player.username} ${safeX} ${safeY} ${safeZ} -84 8`);
      server.runCommandSilent(`gamemode survival ${player.username}`);
      player.tell('§b[ 应急维生舱 ] §7队伍已完成迫降，你已直接空降至着陆舱营地。');
    } else {
      sendPlayerToLobby(server, player);
    }
  });
});

// 点击黑色集结小屋内的黑石按钮触发全员开场播片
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
        targets.push(p.username);
      }
    }
  });
  if (targets.length === 0) {
    targets.push(player.username);
  }

  triggerCutsceneSequence(server, targets);
});

// 注册 /horizon_intro 测试与运维指令
ServerEvents.commandRegistry(event => {
  const { commands: Commands, arguments: Arguments } = event;

  event.register(
    Commands.literal('horizon_intro')
      .requires(src => src.hasPermission(2))
      .then(
        Commands.literal('status').executes(ctx => {
          const data = getIntroData(ctx.source.server);
          ctx.source.sendSuccess(
            Text.of(
              `[Horizon Intro] enabled=${INTRO_ENABLED} | mode=${INTRO_MODE} (${getActiveSceneId()}) | built=${data.getBoolean('built')} | playing=${data.getBoolean('playing')} | intro_done=${data.getBoolean('intro_done')} | safe=(${data.getInt('safe_x')},${data.getInt('safe_y')},${data.getInt('safe_z')})`
            ),
            false
          );
          return 1;
        })
      )
      .then(
        Commands.literal('build').executes(ctx => {
          const server = ctx.source.server;
          const data = getIntroData(server);
          buildBlackLobby(server);
          buildGroundCrashSite(server, data);
          data.putBoolean('built', true);
          ctx.source.sendSuccess(
            Text.of(
              `[Horizon Intro] 已建造黑色集结小屋(${LOBBY_X},${LOBBY_Y},${LOBBY_Z})、着陆舱(${data.getInt('crash_x')},${data.getInt('crash_y')},${data.getInt('crash_z')})与1:4:9黑碑(${data.getInt('mono_x')},${data.getInt('mono_y')},${data.getInt('mono_z')})。`
            ),
            false
          );
          return 1;
        })
      )
      .then(
        Commands.literal('lobby').executes(ctx => {
          const p = ctx.source.playerOrException;
          ensureIntroBuilt(ctx.source.server);
          sendPlayerToLobby(ctx.source.server, p);
          return 1;
        })
      )
      .then(
        Commands.literal('play')
          .executes(ctx => {
            const p = ctx.source.playerOrException;
            triggerCutsceneSequence(ctx.source.server, [p.username]);
            return 1;
          })
          .then(
            Commands.argument('mode', Arguments.WORD.create(event)).executes(ctx => {
              const p = ctx.source.playerOrException;
              const modeArg = Arguments.WORD.getResult(ctx, 'mode');
              const mapped = modeArg === 'video' ? 'watermedia_video' : 'live_studio';
              triggerCutsceneSequence(ctx.source.server, [p.username], mapped);
              return 1;
            })
          )
      )
      .then(
        Commands.literal('wakeup').executes(ctx => {
          const p = ctx.source.playerOrException;
          executeWakeupForTargets(ctx.source.server, [p.username]);
          return 1;
        })
      )
      .then(
        Commands.literal('reset').executes(ctx => {
          const server = ctx.source.server;
          const data = getIntroData(server);
          data.putBoolean('intro_done', false);
          data.putBoolean('playing', false);
          server.players.forEach(p => p.persistentData.putBoolean('horizon_woken', false));
          ctx.source.sendSuccess(Text.of('[Horizon Intro] 已重置首开演播状态。'), false);
          return 1;
        })
      )
  );
});
