# Scroll Saga Canvas 滚动史诗画布

沉浸式滚动史诗画布。垂直滚动被实时转译为水平史诗篇章流动 —— 六块微晶玻璃章节面板在粘性舞台上巡游。

## 核心交互

- **垂直 → 水平转译**：粘性舞台（sticky）+ 380vh 滚动行程，驱动史诗轨道水平位移
- **速度形变**：滚动越快，轨道越倾斜（skew）越模糊（blur），缓步时归于宁静
- **乱码揭示**：每章标题抵达时经历 SCRAMBLE → 真文 的非线性解密
- **字符级入场**：Hero 与终幕文字以错峰节奏逐字浮现（blur + translateY）
- **粒子流场**：多重正弦叠加噪声流场，粒子随滚动速度加速奔涌
- **进度轨道**：右侧微晶玻璃轨道 + 章节圆点导航 + 实时进度填充
- **HUD 遥测**：顶栏实时显示滚动速度与当前章节
- **氛围配色**：Aurora / Ember / Abyss / Orchid 四种氛围一键切换
- **重写史诗**：终幕按钮回到顶部并重置全部入场动画

## 技术

- 免构建：Vanilla JS + CSS3 + HTML5
- 字体：Inter / Outfit / Share Tech Mono
- 动效曲线：`cubic-bezier(0.16, 1, 0.3, 1)`
- 流体渐变背景（blur + mix-blend-mode: screen）+ 微晶玻璃态（backdrop-filter）
- 尊重 `prefers-reduced-motion`

## 文件

- `index.html` — 结构
- `style.css` — 样式与动效
- `main.js` — 交互逻辑

## Maintainer

EDEN
