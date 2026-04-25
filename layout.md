````md
# Battle Line 前端 UI 统一设计指南（高级桌游风）

## 1. 设计目标

当前问题：
- action slot（酒红）过重
- 卡牌颜色高饱和（teal / pink / green / purple / orange）
- battlefield 过于平淡（视觉缺失）

👉 导致：视觉重心失衡（底部过载，上方空洞）

---

## 2. 核心设计原则

### 一句话原则
> **中性战场 + 深色控制区 + 高饱和卡牌作为唯一视觉焦点**

---

## 3. 色彩系统（最终推荐）

### 3.1 全局背景
```css
--bg-main: #1c1a18;
--text-main: #e6d8c5;
--text-secondary: #a89a85;
--accent-gold: #e0b97a;
````

---

### 3.2 Battlefield（战场层）

```css
background: radial-gradient(circle at 50% 40%, #2a2622, #161412);
border: 1px solid #3a342f;
border-radius: 18px;
```

设计目的：

* 提供空间层次
* 承载 flag，不抢卡牌视觉

---

### 3.3 Action Slot（控制层）

```css
background: linear-gradient(#5c1a1a, #3a0f0f);
border-top: 2px solid #8c3030;
box-shadow: 0 -20px 60px rgba(0,0,0,0.7);
```

说明：

* 保留酒红主色
* 增加深度（避免“平面UI感”）

---

### 3.4 Hand 区（卡牌容器）

```css
background: #2a1a1a;
border: 1px solid #7a2020;
border-radius: 20px;
box-shadow: inset 0 8px 20px rgba(0,0,0,0.6);
```

说明：

* 给卡牌“托底”
* 避免卡牌直接贴在红色背景上

---

### 3.5 Flag 状态（统一规范）

```css
--flag-neutral: #6b645c;
--flag-red: #b13a3a;
--flag-blue: #3a5ab1;
```

规则：

* 未占领 → 中性灰（偏战争风，而不是UI灰）
* 占领 → 使用阵营色（红 / 蓝）
* 避免使用亮蓝（会破坏整体风格）

---

## 4. 视觉层级（非常关键）

| 层级 | 元素          | 权重    |
| -- | ----------- | ----- |
| L1 | 卡牌          | ⭐⭐⭐⭐⭐ |
| L2 | Action Slot | ⭐⭐⭐⭐  |
| L3 | Battlefield | ⭐⭐    |
| L4 | 背景          | ⭐     |

👉 卡牌必须始终是视觉焦点

---

## 5. 布局结构

```text
┌──────────────────────────────┐
│           Battlefield         │
│   (radial gradient + flags)   │
│                               │
├──────── Action Slot ──────────┤
│ Deck | Hand Area | Actions    │
└──────────────────────────────┘
```

---

## 6. React 实际落地建议

### 6.1 替换主题背景

```jsx
themeThemeBg="bg-[#1c1a18] text-[#e6d8c5]"
```

---

### 6.2 Battlefield 容器

```jsx
<div className="rounded-[18px] border border-[#3a342f]"
     style={{
       background: 'radial-gradient(circle at 50% 40%, #2a2622, #161412)'
     }}
>
```

---

### 6.3 Action Slot

```css
.action-slot-container {
    background: linear-gradient(#5c1a1a, #3a0f0f);
    border-top: 2px solid #8c3030;
    box-shadow: 0 -20px 60px rgba(0,0,0,0.7);
}
```

---

### 6.4 Hand 区

```css
.hand-slot-inner {
    background: #2a1a1a;
    border: 1px solid #7a2020;
    border-radius: 20px;
    box-shadow: inset 0 8px 20px rgba(0,0,0,0.6);
}
```

---

## 7. 交互设计（建议但强烈推荐）

### 7.1 卡牌选中

```css
outline: 2px solid #e0b97a;
box-shadow: 0 0 12px rgba(224,185,122,0.6);
transform: translateY(-6px);
```

---

### 7.2 Hover（统一规则）

```css
hover color: #e0b97a
```

❌ 避免：

* 白色 glow
* 蓝色 hover

---

### 7.3 Flag 高亮

```css
red: box-shadow: 0 0 10px rgba(177,58,58,0.6);
blue: box-shadow: 0 0 10px rgba(58,90,177,0.6);
```

---

## 8. 常见错误（你当前已踩）

### ❌ 错误 1：Battlefield 太“白”

→ 导致 UI 像未加载

### ❌ 错误 2：高饱和色分布过多

→ 卡牌 + UI 同时抢注意力

### ❌ 错误 3：红色区域过平

→ 像“色块”而不是“材质”

---

## 9. 最终效果预期

* 整体风格：**沉浸式桌游 UI（接近实体桌游 + 数字质感）**
* 视觉焦点：卡牌
* 操作区：稳定、厚重、有权威感
* 战场：有空间但不抢戏

---
