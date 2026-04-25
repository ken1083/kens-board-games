# 🎮 Battle Line UI Redesign Guide

## Overview

This guide defines two viable visual directions for the battlefield UI:

* **Option A (Recommended): Cool Neutral / Structured**
* **Option B: Warm Neutral / Soft**

Both fix the same core issue:

> The battlefield should be a **surface**, not a **void**.

---

# ✅ Option A — Cool Neutral (Recommended)

## Design Intent

* Prioritize **clarity + hierarchy**
* Make battlefield the **primary stage**
* Let cards visually “float” above a neutral board

---

## 🎨 Color System

### Battlefield

```css
--bg-top: #2f343c;
--bg-bottom: #262a31;
```

* Very subtle gradient
* No vignette, no glow
* Cool-neutral (slightly blue)

---

### Lanes (Flag Columns)

```css
--lane-divider: rgba(255,255,255,0.06);
--lane-hover: rgba(255,255,255,0.04);
```

* Always visible but low contrast
* On hover: slight lift, not highlight

---

### Cards (Elevation Focus)

```css
--card-shadow: 0 6px 16px rgba(0,0,0,0.25);
--card-highlight: rgba(255,255,255,0.12);
```

* Cards carry depth, not the background
* Add subtle top-edge highlight

---

### Bottom Panel (Hand Area)

```css
--hand-bg: linear-gradient(#7a1f1f, #5a1414);
--hand-glow: none;
```

* Reduce glow intensity
* Slight desaturation recommended

---

## 🧱 Layout System

### Vertical Hierarchy

```
[ Top Player Area ]
        ↓
[ Battlefield (PRIMARY) ]
        ↓
[ Bottom Player Hand (SECONDARY) ]
```

---

### Battlefield Grid

* 9 columns (flags)
* Each column = a **lane**
* Use consistent spacing:

```css
--lane-gap: 16px;
--lane-width: fixed or responsive
```

---

### Lane Structure

Each lane should visually include:

1. Flag marker (top)
2. Opponent cards
3. Empty slot (dashed)
4. Player cards

---

## ✨ Interaction States

### Hover (Lane)

```css
background: var(--lane-hover);
transform: translateY(-1px);
```

### Active / Selected Lane

```css
outline: 1px solid rgba(255,255,255,0.15);
background: rgba(255,255,255,0.06);
```

---

### Empty Slot

```css
border: 1px dashed rgba(255,255,255,0.15);
opacity: 0.6;
```

Hover:

```css
opacity: 1;
border-color: rgba(255,255,255,0.3);
```

---

## 🧠 Why Option A Works

* Clean separation of **structure vs interaction**
* Cards become focal point
* Scales well with complexity
* Matches competitive/strategy tone

---

# 🟤 Option B — Warm Neutral

## Design Intent

* Softer, more “tabletop” feel
* Less contrast, more atmosphere
* Slightly casual / cozy tone

---

## 🎨 Color System

### Battlefield

```css
--bg-top: #3a352f;
--bg-bottom: #2f2a25;
```

* Warm gray / brown undertone
* Mimics physical table surface

---

### Lanes

```css
--lane-divider: rgba(255,255,255,0.05);
--lane-hover: rgba(255,255,255,0.03);
```

* Even softer than Option A