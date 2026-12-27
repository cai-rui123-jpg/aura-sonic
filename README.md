# AURA // SONIC V2 · 曜声（3D 环绕声景版）

> 面向浏览器与美术馆投影体验的 **真 3D 环绕实时音频可视化引擎** · 8 路乐器/音效独立驱动 · **576 种真实组合视界** · **<30s 极速前端解析** · **零构建、零 `node_modules`、100% 离线与 GitHub Pages 就绪**。

---

## V2 核心亮点

- **真 3D 环绕声景舞台**：6 套独立 WebGL2 / 3D 投影空间架构，支持鼠标 **拖拽 360° 环绕**、**滚轮推拉缩放**、双击复位，提供 4 种镜头模式（`自动环绕` / `自由拖拽` / `鼓点震镜` / `穿梭飞跃`），并内置可选 Web Audio **3D 环绕声场**增强开关。
- **8 路乐器与音效实时拆解**：独立追踪 `kick`（底鼓）、`subBass`（贝斯）、`snare`（军鼓）、`hihat`（踩镲）、`vocal`（人声）、`guitarKeys`（吉他/键盘/和弦）、`synthPad`（氛围 Pad）、`fxRiser`（Riser/Impact 音效），每一路驱动不同的 3D 空间元素与光效脉冲。支持点击单路乐器高亮/增强。
- **576 种真实组合视界**：**6 大 3D 架构 × 8 种 3D 几何形态 × 12 套大师色盘 = 576** 种实时渲染组合，另精选 **24 套大师预设**，支持关键词检索、多维筛选、本地收藏（`localStorage`）、一键随机灵感（`R`）及 **随歌曲段落/Drop 自动演进（Auto-Evolve）**。
- **<30s 极速前端音频解析**：独立 ES Module Web Worker（`js/audio/scan-worker.js`）运行纯 JS Radix-2 Cooley-Tukey FFT 与零 GC 类型化数组，并内置自动步长预算护栏，任意时长音频均可控制在 **30 秒以内**（常规 3–5 分钟歌曲约 **0.5–3 秒**），实时推送解析进度且不阻塞界面；同时兼容 `file://` 回退与可选 Python FastAPI 高精度后端（端口 `8799`）。
- **创作与留档**：一键导出高分辨率 **PNG 快照**，一键录制合成音画的 **WebM 视频**。
- **零构建纯 ES Modules**：针对 Intel HD 620 核显与 12GB 内存深度优化（动态 DPR 缩放，自动跳过后台标签页节流帧）。

---

## 576 种视界矩阵（6 × 8 × 12）

### 6 大真 3D 环绕架构（`1` – `6`）

| # | 架构 ID | 名称 | 核心视觉特征 |
| :-: | :--- | :--- | :--- |
| `1` | `cathedral3d` | **圣殿声穹** | 宏大 3D 环绕穹顶、低音地面冲击波、声柱阵列与人声圣光 |
| `2` | `nebulaSphere` | **星云天球** | 3D 体积感星云球幕、立体星轨环、氛围辉光与高频星尘 |
| `3` | `cyberTunnel` | **赛博虫洞** | 高速透视几何隧道、军鼓电弧、SFX 跃迁拉伸与速度线 |
| `4` | `prismLotus` | **棱镜莲华** | 晶体色散莲台、折射光环、和弦花瓣与对称谐波丝线 |
| `5` | `inkPavilion` | **墨韵水阁** | 东方湿拓墨山与流动金箔空间，支持融合 Flow 美术底图 |
| `6` | `particleGalaxy` | **星系流光** | 3D 旋臂星系粒子场、鼓点星爆、人声星核与丝滑轨迹 |

*(另保留 `luminous-bloom.js` 作为无 WebGL2 环境下的超安全 Canvas2D 回退渲染器。)*

### 8 种 3D 几何形态（`Q` / `E` 循环切换）

- `sphere` 天球 · `torus` 环面 · `helix` 双螺旋 · `spiral` 旋臂 · `columns` 圣柱 · `matrix` 晶阵 · `lotus` 莲瓣 · `waves` 声浪

### 12 套精选大师色盘

`aurora` 极光青紫 · `inkgold` 鎏金墨玉 · `sakura` 绯樱暮霭 · `glacier` 冰川钴蓝 · `ember` 熔岩琥珀 · `cyber` 赛博霓虹 · `emerald` 翡翠秘境 · `pearl` 珍珠月白 · `cosmos` 深空星渊 · `sunset` 暮色霞光 · `roseice` 玫瑰冰晶 · `obsidian` 黑曜金辉

### 3 首内置程序化示范曲（即点即播）

- **《星穹回响》** (`nebula`) — Ambient Cosmic · 86 BPM
- **《脉冲纪元》** (`pulse`) — Melodic Synthwave · 124 BPM
- **《松风墨雨》** (`ink`) — Oriental Pentatonic · 98 BPM

每首示范曲均预置完整 V2 分析报告（含 8 路乐器曲线、事件标记与情绪标签），点击即可点亮全部仪表盘。

---

## 8 路乐器 / 音效驱动映射

| 通道 | 标签 | 声学特征 |
| :--- | :--- | :--- |
| `kick` | 底鼓 KICK | 35–105 Hz 低频瞬态冲击（驱动地面冲击波与镜头震动） |
| `subBass` | 贝斯 SUB | 20–90 Hz 持续超低频能量（驱动核心呼吸与空间扩张） |
| `snare` | 军鼓 SNARE | 180–400 Hz + 1.5–5 kHz 脆响瞬态（驱动电弧与瞬时闪光） |
| `hihat` | 踩镲 HAT | 6.5–16 kHz 高频闪烁瞬态（驱动星火花雨与细腻粒子） |
| `vocal` | 人声 VOCAL | 300–3400 Hz 谐波突出度（驱动主光体与中景流动） |
| `guitarKeys` | 和弦 KEYS | 220–2400 Hz 持续和声层（驱动几何脉络与花瓣起伏） |
| `synthPad` | 氛围 PAD | 宽立体声平滑中低频铺底（驱动空间雾气与天球柔光） |
| `fxRiser` | 音效 FX | 频谱爬升与爆发能量（驱动跃迁拉伸与过渡冲击） |

---

## Flow UI 美术资产融合

项目内置可选的高定美术纹理位点（缺失时自动回退至纯 CSS 渐变与程序化渲染，**绝不出现破图**）：

| 文件路径 | 用途 |
| :--- | :--- |
| `assets/ui-hero-backdrop.png` | 欢迎页大气背景层 |
| `assets/ui-ink-texture.png` | 「墨韵水阁」等场景融合纹理（可在检查器中通过 **Flow 纹理融合** 滑块实时调节 `0..1`） |
| `assets/ui-prism-cover.png` | 曲目封面默认棱镜光球图 |

---

## 交互与键盘快捷键

| 操作 / 按键 | 功能 |
| :---: | :--- |
| `拖拽画布` | 360° 自由环绕观察 3D 声景 |
| `滚轮` | 推拉缩放 3D 镜头 |
| `双击画布` | 复位 3D 视角 |
| `Space` | 播放 / 暂停 |
| `1` – `6` | 切换 6 大 3D 空间架构 |
| `Q` / `E` | 上一个 / 下一个 3D 几何形态 |
| `R` | 随机切换 576 种视界灵感 |
| `G` | 打开 / 关闭 **百变视界 576** 预设浏览器 |
| `H` | 隐藏 / 显示界面（禅意沉浸模式） |
| `F` | 切换全屏 |
| `S` | 保存当前帧 PNG 高清快照 |
| `M` | 静音 / 取消静音 |
| `←` / `→` | 快退 / 快进 5 秒 |

---

## 快速启动

### 方式一：浏览器直接体验（推荐）

由于浏览器安全策略限制 `file://` 协议加载 ES Modules 与 Module Web Worker，请通过任意本地静态服务器打开仓库根目录：

```bash
# 使用 Python 内置静态服务器（端口 8799）
python -m http.server 8799
```

Windows 用户也可直接双击根目录下的 [`start_aura.bat`](./start_aura.bat)（优先启动高精度分析服务，未安装依赖时自动回退到静态服务器并打开浏览器）。

访问：`http://127.0.0.1:8799`

### 方式二：启用可选 Python 高精度分析服务

> **端口说明**：为避免与本机 FlowAutoStudio（`127.0.0.1:8765`）冲突，本服务固定绑定 **`127.0.0.1:8799`**。

```bash
pip install -r server/requirements.txt
python server/analyze_server.py
```

服务提供：
- `GET /` — 托管前端静态页面
- `GET /api/health` — 健康检查
- `POST /api/analyze` — 上传音频文件，使用向量化 `numpy` FFT 返回兼容 V2 `songReport` 协议的高精度分析 JSON（含 8 路乐器曲线、事件标记与 `scanTimeMs`）

---

## GitHub Pages 自动部署

仓库已内置 [`.github/workflows/pages.yml`](./.github/workflows/pages.yml)（官方 `actions/deploy-pages@v4` 工作流）。

1. 将代码推送到 `main` 分支。
2. 在 GitHub 仓库 `Settings -> Pages -> Build and deployment -> Source` 中选择 **GitHub Actions**。
3. 每次推送 `main` 将自动发布纯静态站点（自动排除 `server/`、`tests/` 等开发目录）。

---

## 自动化验证

运行内置校验脚本（检查 V2 全量文件、ES 模块导入/导出、`6 × 8 × 12 = 576` 预设矩阵、零外部 CDN、Python 语法、端口策略、`pages.yml` 规则，以及 `30s` 立体声合成音频的 `POST /api/analyze` V2 字段与 `<30s` 耗时基准）：

```bash
python tests/verify_app.py
```

如需仅执行静态检查：

```bash
python tests/verify_app.py --skip-server
```

---

## 界面预览（Screenshots）

> 占位区域：后续可将实机截图放入 `assets/` 或 `docs/` 并替换下方链接。

| 欢迎页 & 零滚动条首屏 | 圣殿声穹 / 棱镜莲华 3D 视界 | 百变视界 576 & 8 路乐器雷达 |
| :---: | :---: | :---: |
| _待补充截图_ | _待补充截图_ | _待补充截图_ |

---

## 目录结构

```text
aura-sonic/
├── index.html                  # 主入口页面（纯相对路径、零外部 CDN）
├── css/styles.css              # 黑曜石空间玻璃质感主题样式
├── assets/                     # Flow 生成的可选美术纹理（保留 *.png）
├── js/
│   ├── app.js                  # 应用主控制器（含 3D 镜头交互、Auto-Evolve）
│   ├── audio/
│   │   ├── analyzer.js         # 实时 8 路乐器分解 + 可选 3D 环绕声场
│   │   ├── offline-scanner.js  # 非阻塞扫描入口（Worker + 主线程回退）
│   │   ├── scan-worker.js      # <30s Radix-2 FFT 极速分析 Web Worker
│   │   └── demo-synth.js       # 3 首程序化示范曲（含完整 V2 报告）
│   ├── visuals/
│   │   ├── palettes.js         # 12 色盘 + 6 架构 + 8 形态注册表
│   │   ├── preset-matrix.js    # 576 真实组合 + 24 精选大师场景
│   │   ├── engine.js           # 统一 3D 渲染引擎与动态 DPR 调度
│   │   ├── cathedral-3d.js     # 架构 1：圣殿声穹
│   │   ├── nebula-sphere-3d.js # 架构 2：星云天球
│   │   ├── cyber-tunnel-3d.js  # 架构 3：赛博虫洞
│   │   ├── prism-lotus-3d.js   # 架构 4：棱镜莲华
│   │   ├── ink-pavilion-3d.js  # 架构 5：墨韵水阁
│   │   ├── particle-galaxy-3d.js # 架构 6：星系流光
│   │   └── luminous-bloom.js   # 无 WebGL2 安全 Canvas2D 回退
│   └── ui/
│       ├── hud.js              # 顶部栏、欢迎层与悬浮控制坞
│       ├── waveform.js         # 交互式全曲波形与多事件标记
│       ├── inspector.js        # 右侧工作室参数检查器
│       ├── analysis-card.js    # 左侧全曲分析卡
│       ├── preset-browser.js   # 百变视界 576 预设矩阵浏览器
│       └── instrument-radar.js # 8 路乐器实时反应雷达
├── server/                     # 可选 FastAPI 高精度分析后端（端口 8799）
├── tests/verify_app.py         # V2 静态、矩阵与 30s 性能基准验证脚本
├── .github/workflows/pages.yml # GitHub Pages 自动部署工作流
└── start_aura.bat              # Windows 一键启动脚本
```

---

## English Summary

**AURA // SONIC V2 (曜声)** is a zero-build, zero-dependency, offline-safe **3D surround real-time audio visualizer** powered by pure ES Modules, Web Audio API, WebGL2 shaders, and a Radix-2 FFT Web Worker—tuned for smooth performance on integrated graphics (Intel HD 620) and instant GitHub Pages deployment.

- **True 3D Surround Stage**: 6 distinct 3D architectures (*cathedral3d*, *nebulaSphere*, *cyberTunnel*, *prismLotus*, *inkPavilion*, *particleGalaxy*) with interactive 360° orbit drag, wheel zoom, camera modes, and an optional Web Audio 3D spatial soundfield bus.
- **8-Channel Instrument & SFX Decomposition**: Live and offline reactors for `kick`, `subBass`, `snare`, `hihat`, `vocal`, `guitarKeys`, `synthPad`, and `fxRiser` with click-to-boost soloing.
- **576 Real Visual Combinations**: `6 architectures × 8 formations × 12 studio palettes = 576` deterministic effects, plus 24 curated master scenes, searchable preset browser (`G`), favorites (`localStorage`), randomizer (`R`), and section/Drop Auto-Evolve.
- **<30s Client-Side Fast Scan**: Dedicated `js/audio/scan-worker.js` running zero-GC Radix-2 FFT with stride budgeting (typical 3–5 min songs in 0.5–3s), live progress telemetry, main-thread fallback, and optional FastAPI `numpy` server on `http://127.0.0.1:8799` (intentionally avoiding reserved port `8765`).
- **Verify & Deploy**: Run `python tests/verify_app.py` to validate all V2 modules, the 576 preset matrix, offline safety, Pages workflow staging, and a 30s synthetic stereo `/api/analyze` benchmark. Push to `main` to auto-deploy via GitHub Actions.

---

## License

[MIT](./LICENSE) © 2026 AURA // SONIC Contributors
