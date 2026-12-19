# 《寂静视界》开场三阶段演出接入与录制指南（`Story Cutscenes + WATERMeDIA + KubeJS`）

> **当前状态**：服务端/双端 `Story Cutscenes`（`vitralcutscenes-forge-mc1.20.1-1.0.2.jar`）与客户端 `WATERMeDIA 3.0.4`（含 `Binaries 3.0.4`）已通过 Packwiz 接入；KubeJS 控制器 `04_opening_cinematic.js` 与两套过场 JSON 均已就位。

---

## 一、三阶段真实游戏运行流程

1. **黑色集结小屋（Stage 1）**：
   - 新玩家进入后自动传入高空纯黑密闭集结室（`(0, 290, 0)`，冒险模式防摔防饿），直到按下正前方 **黑石按钮** 才触发全员开演，防止联机队友尚未加载完就错过演出。
   - 若整队已经演完开场，晚进服的新队友会自动跳过小黑屋并直达地面着陆舱营地。
2. **星空坠毁演出（Stage 2 —— 支持两种无缝模式）**：
   - **`live_studio`（默认立即可用）**：调用 [opening_crash_live.json](file:///D:/MC-Modpack/silent-horizon/kubejs/data/horizon/cutscenes/opening_crash_live.json)，在真实 **`ad_astra:earth_orbit` 近地轨道**（`(10000, 200, 10000)`，远离 `0,0` 空间站原点）加载团队真实飞船 [sh_starship_48.nbt](file:///D:/MC-Modpack/silent-horizon/structures/sh_starship_48.nbt)，背景叠加自定义星云贴图 [deep_space_nebula.png](file:///D:/MC-Modpack/silent-horizon/kubejs/assets/horizon/textures/environment/deep_space_nebula.png)、`18,000` 颗恒星与下方发光地球，KubeJS 按分镜实时发射 6 引擎青焰尾流、`1:4:9` 电弧、左舷爆裂火球浓烟与再入烈焰粒子，并混音调用 `Ad Astra` / `Mekanism` / `CreateAddition` 科幻音效。
   - **`watermedia_video`（最终 Replay Mod + 光影电影短片位）**：调用 [opening_crash_video.json](file:///D:/MC-Modpack/silent-horizon/kubejs/data/horizon/cutscenes/opening_crash_video.json)，由 `WATERMeDIA 3.0.4` 全屏播放 **`config/vitralcutscenes/videos/opening_crash.mp4`**。
3. **爆炸黑屏 → 地面着陆舱第一人称苏醒（Stage 3）**：
   - 过场末尾切黑瞬间（`278 tick / ~13.9s`），服务端将全员传送至已预生成的 [t0_escape_pod_crash.nbt](file:///D:/MC-Modpack/silent-horizon/structures/t0_escape_pod_crash.nbt) 安全落点（远处地平线同步立有粗野主义方尖黑碑 [sh_monolith_48.nbt](file:///D:/MC-Modpack/silent-horizon/structures/sh_monolith_48.nbt)），触发火烟粒子与 `2.8~3.1` 秒「失明渐退 + 视线由地面缓慢抬起」的第一人称苏醒。

---

## 二、游戏内实机自测指令（PCL2 单人或 `dev-server` 均可）

按 `/reload` 加载脚本与过场数据包后，直接在聊天框执行：
- `/horizon_intro build` —— 立即生成黑色集结小屋、地面着陆舱废墟与 `1:4:9` 黑碑
- `/horizon_intro lobby` —— 传送进黑色集结小屋，亲自走过去点按钮触发全流程
- `/horizon_intro play` —— 立即试跑默认的 `live_studio` 星空实机运镜 + 坠毁苏醒
- `/horizon_intro play video` —— 测试 `WATERMeDIA` 外部 MP4 播放槽位（需先放入下方视频）
- `/horizon_intro wakeup` —— 单独调试地面火烟与 3 秒缓慢睁眼运镜
- `/horizon_intro reset` —— 重置全局开演标记，可反复进退测试
- **精调运镜**：持创意模式工具 **`Director's Clapperboard`（导演场记板）** 或输入 `/cutscene director`，即可在游戏内可视化拖动飞船演播室的关键帧时间轴。

---

## 三、建筑队友「纯净光影 + Replay Mod」录片流程（产出最终 `opening_crash.mp4`）

1. **搭建纯净录片端**：另开一个纯净 `1.20.1 Forge` 测试实例（只装 `Oculus` + 光影包 + `ReforgedPlay Mod` 即可，不背大包省帧率）。
2. **加载先驱者号与布景**：建超平坦夜空或末地虚空存档，导入 `structures/sh_starship_48.nbt`；在左舷引擎点缀营火/岩浆/火花粒子供拍摄用。
3. **Replay Mod 录制 12–15 秒片段**：
   - `0–3.5s`：低空轨道平缓环绕全景
   - `3.5–7.5s`：左舷引擎起火特写、加速俯仰倾斜
   - `7.5–12.0s`：高速俯冲逼近地面视角 + 爆发强闪后转黑（建议剪辑时直接压出带 `2.35:1` 上下黑边的 `1920×1080` `H.264 + AAC` `.mp4`）。
4. **一键挂入整合包**：
   - 将最终成片命名为 **`opening_crash.mp4`**，放入：
     `D:\MC-Modpack\silent-horizon\config\vitralcutscenes\videos\opening_crash.mp4`
   - 打开 [04_opening_cinematic.js](file:///D:/MC-Modpack/silent-horizon/kubejs/server_scripts/04_opening_cinematic.js)，把第 `24` 行改为：
     `const INTRO_MODE = 'watermedia_video';`
   - 游戏内 `/reload` 后执行 `/horizon_intro play video` 即可全屏实机验收。
