# Dither Pixel Board 抖动像素板

沉浸式抖动像素画板。落笔即抖动——墨迹被误差扩散与阈值矩阵实时重铸为像素之尘。

## 交互
- **拖拽落笔**：INK 注墨 / LIGHT 漂白 / SMEAR 沿笔触方向涂抹拖拽
- **光标柔光场**：光标速度越快，辉光越亮，抖动纹理随之呼吸
- **点击脉冲**：原地激起冲击波环形亮度扰动
- **SPACE**：全场呼吸脉冲 · **C** 清空 · **N** 噪声播种 · **S** 导出 PNG

## 引擎
- 5 种抖动算法：Bayer-2 / Bayer-4 / Bayer-8 / Floyd ▲ Steinberg 误差扩散 / 蓝噪声（迭代松弛去聚簇）
- 5 种色板：1-Bit Ink / Game Boy / Amber CRT / CGA Cyan / Vaporwave
- 值噪声流场（CALM / BREEZE / STORM）× FLOW 强度滑杆
- 144×90 网格实时渲染，PNG 2× 高清导出

## 技艺
免构建 Vanilla JS + CSS3。流体渐变背景（超大模糊 + screen 混合）、微晶玻璃态容器（backdrop-filter）、非线性动效统一 `cubic-bezier(0.16, 1, 0.3, 1)`。字体 Inter / Outfit / Share Tech Mono。4 种氛围配色。

maintainer: EDEN
