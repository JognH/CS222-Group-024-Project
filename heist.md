# Heist

A turn-based stealth puzzle. Sneak a thief past patrolling guards, grab loot, and reach the exit.

## Overview

Every player gets the same map each day. The thief moves one tile per turn, and after each move every guard takes one step along a fixed, visible patrol route. The goal is to reach the exit without being seen, picking up as much loot as possible along the way. A run takes 2–5 minutes, and you can restart as many times as you want.

## Core loop

1. Look at today's map and study the guards' patrol routes.
2. Move turn by turn: collect loot, avoid vision cones, reach the exit.
3. If caught, restart. The page remembers your best (fewest) turn count for the day.
4. Escape and see your score against par.

## The board

- Grid of about 9×9 tiles: floor, wall and exit.
- Apart from that, a tile holds at most one thing: a guard, the thief or loot.
- The thief starts on a fixed tile; the exit is fixed.

## Turns

- Each turn the player moves one tile (up/down/left/right) or waits.
- After the player acts, every guard advances one step along its looping patrol route.
- Everything is deterministic: the same moves always produce the same result.

## Guards

- Each guard has a vision cone (for example 3 tiles forward, blocked by walls).
- Ending a turn inside a vision cone means being caught.
- Guard types:
  - **Moving**: walks a fixed loop.
  - **Stationary**: stands still and turns to face a new direction every 2 turns.
  - **Camera**: fixed in place, sweeps back and forth.

## Loot

- Each map has 3–5 loot items of different value.
- Only reaching the exit is required; loot is optional points.
- Higher-value loot sits in riskier spots, so the player chooses how much risk to take.

## Tools

Before their first move, the player picks one of three tools. It has one use per attempt:

- **Smoke**: blocks vision in a 3×3 area for 2 turns.
- **Noise**: pulls the nearest guard toward a chosen tile.
- **Dash**: move 2 tiles in one turn.

Each tool suggests a different route, so players can try the same map in different ways. The share text shows which tool was picked.

## Scoring

- **Score** = loot value collected + a bonus for finishing at or under par.
- **Par** = the fewest turns needed to escape with all the loot.
- **Rating**: Clean (all loot, at par), Pro (all loot, over par), Escaped (exited with less loot), or Caught (didn't escape).

**Share text example**

```
Heist #142 🗝️
💎💎💎⬜ 3/4 loot
⏱️ 18 turns (par 16)
🧰 Smoke bomb
```

## Daily map

- The map is generated from a random seed based on the date, so every player gets the same one.
- A BFS solver checks that the map can be escaped and computes par. Unsolvable or too-easy maps are thrown out and regenerated.
