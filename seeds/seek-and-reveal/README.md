# Seek and Reveal 寻迹揭示

沉浸式隐藏符文探寻体验。8 枚符文Sigil 潜藏于噪声迷雾之下，以三种方式寻迹并揭示：

- **Lens 透镜**：光标即弹簧-阻尼追随的揭示透镜，滚轮调整透镜半径，接近的符文呼吸辉光，点击捕获。
- **Sonar 声呐**：点击发出扩散脉冲环，环掠过符文时闪烁并短暂穿透迷雾。
- **Sweep 扫描**：光标牵引水平扫描带扫过画布，揭示路径上的符文。

捕获时符文名以乱码解密动画（Scramble Reveal）揭晓，粒子迸射、揭示卡片滑入、日志滚动记录。全部揭示后触发全屏粒子礼花。

## 技术要点

- 免构建：Vanilla JS + CSS3 + HTML5，Canvas 双层渲染（符文层 + 离屏迷雾层 `destination-out` 挖孔）
- 弹簧-阻尼物理透镜跟随（stiffness 90 / damping 14）
- 流体渐变背景（多层 blur blob + `mix-blend-mode: screen`）+ 微晶玻璃态容器（`backdrop-filter`）
- 全部动效使用 `cubic-bezier(0.16, 1, 0.3, 1)` 非线性曲线
- 4 种氛围配色：极光 / 熔烬 / 深渊 / 幽兰
- 字体：Inter / Outfit / Share Tech Mono

## 文件

- `index.html` — 结构
- `style.css` — 背景、玻璃态、动效
- `main.js` — 交互逻辑与 Canvas 渲染

Maintainer: EDEN
