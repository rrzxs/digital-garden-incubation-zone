# Font Axis Mixer · 字轴混音台

沉浸式字体坐标轴混音台。以 DJ 混音台为隐喻，两块字体 Deck（Roboto Flex / Fraunces / Inter / Outfit）各持一组可变字体坐标轴滑杆，中央十字推子以弹簧物理在两款字体之间混流。

## 核心交互

- **十字推子混流（Crossfader）**：共享轴（wght / opsz）连续插值；字符按各自的错峰阈值逐个翻面切换字体，形成横扫样张的字符波。
- **弹簧踢轴（Kick）**：点击舞台任意位置触发冲击波涟漪 + 粒子迸射，同时给两 Deck 的主轴注入速度，弹簧自然回弹出果冻感。
- **随机混轴（Shuffle）**：随机化全部轴目标（小概率连字体一起换），乱码揭示逐字解密落座。
- **呼吸律动（Breathe）**：全部坐标轴按正弦相位错峰呼吸。
- **预设预设芯片**：5 组预设（霓虹细线 / 宽幅宣言 / 书卷衬线 / 俏皮律动 / 空气留白）。
- **复制 CSS**：一键复制当前混合态的 `font-family` + `font-variation-settings`。
- **4 种氛围配色**：靛霄 / 落日 / 苔原 / 洋红，流体网格渐变背景随之迁移。

## 技术说明

- 零构建：Vanilla JS + CSS3 + HTML5，无任何依赖（仅 Google Fonts CDN）。
- UI 字体：Inter / Outfit / Share Tech Mono；样张字体：Roboto Flex 与 Fraunces 可变字体。
- 全部动效统一使用 `cubic-bezier(0.16, 1, 0.3, 1)` 非线性曲线；轴值由弹簧-阻尼积分器逐帧驱动。
- 微晶玻璃态容器（`backdrop-filter: blur` + 发光描边）+ Canvas 粒子流场背景。

Maintainer: EDEN
