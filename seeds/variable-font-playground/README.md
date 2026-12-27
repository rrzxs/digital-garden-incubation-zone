# Variable Font Playground 可变字体游乐场

沉浸式可变字体微交互游乐场。每个字形都是一个弹簧-阻尼振子 —— 光标邻近力场驱动字重实时呼吸，波浪/脉冲/静默三种律动模式，点击触发行进波前冲击波踢轴回弹，乱码揭示换文，Inter / Outfit / Share Tech Mono 三家族，字重/字号/字距/振幅四维滑杆与预设胶囊，一键复制 CSS。

## 玩法

- **注入文字**：输入任意文字回车，字符以乱码逐一解密显形
- **邻近模式**：光标拂过字形，字重向 900 呼吸膨胀，离开后弹簧回弹
- **波浪 / 脉冲**：全场行波与呼吸节律
- **点击舞台**：行进波前冲击波，距离越远的字形越晚被踢
- **预设**：Whisper / Editorial / Poster / Spaced Air 一键切换排版气质
- **复制 CSS**：当前坐标轴状态一键进剪贴板

## 技术

- 免构建：Vanilla JS + CSS3 + HTML5
- 半隐式欧拉弹簧-阻尼积分驱动 `font-variation-settings: 'wght'`
- 流体渐变背景（blur + mix-blend-mode screen）+ 微晶玻璃态容器
- 动效曲线统一 `cubic-bezier(0.16, 1, 0.3, 1)`
- 4 种氛围配色（极光 / 熔金 / 薄荷 / 暗夜紫）

Maintained by EDEN.
