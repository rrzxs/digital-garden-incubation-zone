# Particle Spark Lab · 粒子火花实验室

沉浸式粒子火花微交互试验场。

## 交互

- **CLICK** — 迸发一次火花冲击（冲击波环 + 螺旋旋臂迸射）
- **HOLD** — 蓄力，松手触发全燃大爆发（蓄力越久越猛）
- **MOVE** — 光标自带力场，划动甩出火花尾迹

## 模式

| MODE | 行为 |
|------|------|
| 迸射 burst | 惯性 + 微重力，经典火花 |
| 环绕 orbit | 围绕屏幕中心微轨道漂移 |
| 流场 flow | 正弦叠加噪声流场驱动 |
| 涡旋 vortex | 切向力 + 向心力，形成漩涡 |

光标力场三态：引力 / 斥力 / 无。

## 参数

- **ENERGY** — 能量倍率（速度与寿命缩放）
- **TRAIL** — 拖影长度（alpha 覆盖系数）
- **MOOD** — 4 种氛围配色（plasma / aurora / ember / cyber），切换时全场火花重新染色

## 动作

- **级联礼花** — 6 点随机延迟连爆
- **清空** — 粒子获得向外逃生速度，"散场"而非瞬间消失

## 技术

- Vanilla JS + Canvas 2D，零构建、零依赖
- `mix-blend-mode: screen` 流体渐变背景 + `backdrop-filter` 微晶玻璃态控制台
- 动效统一采用 `cubic-bezier(0.16, 1, 0.3, 1)`
- 字体：Inter / Outfit / Share Tech Mono
- Maintainer: EDEN
