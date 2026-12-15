# Silent Horizon（寂静视界）

- **游戏版本**：Minecraft `1.20.1` + `Forge 47.4.29`
- **定位**：五时代硬科幻科技巨构整合包（《群星》式进度与巨构奇观 + 高维终局概念）
- **KubeJS / 资源命名空间**：`horizon`

## 团队目录归属（防冲突分工）

| 角色 | 核心职责 | 专属目录 |
| :--- | :--- | :--- |
| **成员 1（架构与工程主程）** | Packwiz 模组清单与版本锁、双端打包、性能优化、配置与 MBD2 巨构接入 | `mods/*.pw.toml`、`config/`、`defaultconfigs/`、`ldlib/assets/mbd2/` |
| **成员 2（策划与脚本文案）** | 五时代合成链、KubeJS 配方与事件脚本、FTB Quests 任务树、本地化文本 | `kubejs/startup_scripts/`、`kubejs/server_scripts/`、`kubejs/assets/horizon/lang/`、`config/ftbquests/` |
| **成员 3（美术）** | 物品/方块贴图、Blockbench 3D 模型、FancyMenu UI 视觉 | `kubejs/assets/horizon/textures/`、`kubejs/assets/horizon/models/`、`config/fancymenu/` |
| **成员 4（建筑）** | 巨构实景结构、遗迹与空间站蓝图（`.nbt` 导出） | `structures/` |

## Packwiz 常用命令

```powershell
# 添加 Modrinth / CurseForge 模组
packwiz modrinth add <slug>
packwiz curseforge add <slug>

# 手动增改 kubejs/config/资源文件后刷新索引
packwiz refresh

# 导出发布包（Modrinth / CurseForge）
packwiz mr export
packwiz cf export
```

## 团队开发铁律

1. **绝不提交 `.jar`、存档 `saves/`、日志 `logs/`**；所有模组统一通过 `packwiz` 登记为 `.pw.toml`。
2. **开发期模组发版前移除**：`probejs` 与 `worldedit` 仅用于开发阶段，正式发布前需从清单中剔除。
3. **命名全小写下划线（`snake_case`）**：所有物品 ID、方块 ID、贴图与模型文件名严禁出现中文、空格或大写字母。
4. **文件编码统一 UTF-8（无 BOM）+ LF 换行**，避免中文乱码或 JSON/TOML 解析失败。
