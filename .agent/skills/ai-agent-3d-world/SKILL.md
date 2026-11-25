---
name: ai-agent-3d-world
description: >-
  Build or extend the AI Agent World 3D virtual office simulation where multiple AI agents visibly collaborate.
  Use when the user wants to implement the 3D office environment, robots, task pipeline, or event simulation using Three.js, React Three Fiber, Next.js, and Zustand.
---

# AI Agent 3D World Simulation Skill

This skill guides the construction and extension of **AI Agent World**—a browser-based 3D virtual office where six AI agents (Orchestrator, Product Manager, Researcher, Software Engineer, QA Engineer, Code Reviewer) visually collaborate on software tasks.

## Full Specification & Master Prompt

The complete 8-phase implementation prompt is available at:
- File path: `prompts/ai-agent-world.md` or `ai-agent-3d-prompts/prompts/ai-agent-world.md`

## Key Architecture & Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript 5.9
- **3D Graphics**: Three.js r186, React Three Fiber (R3F) 9.8, `@react-three/drei` 10.7
- **State Management**: Zustand 5
- **Styling**: Tailwind CSS 4
- **Audio**: Web Audio API (procedural oscillator sound synthesis)

## Implementation Phases

1. **Phase 1: Project Scaffolding & Verification**
   - Initialize Next.js project with App Router, TypeScript, Tailwind CSS, R3F, Drei, Zustand.
   - Set up typecheck, lint, and test scripts.
2. **Phase 2: Office 3D Layout & Environment**
   - Construct modular floor grid, meeting tables, 6 agent workstations, mission control wall, windows/skyline, lighting & shadows.
3. **Phase 3: Procedural Robot Avatars & Kinematics**
   - Render 6 distinct robot avatars with procedural parts (torso, head, articulated arms, status LEDs).
   - Implement kinematics: idle bobbing, walking interpolation, typing motions, expressive heads.
4. **Phase 4: Task Board & Deterministic Simulation Engine**
   - 7-phase task lifecycle (queued, intake, planning, research, implementation, testing, review, done).
   - Deterministic event loop and state transitions.
5. **Phase 5: Event Protocol & Visual Communication Lines**
   - Communication arcs (quadratic bezier with pulsing energy beads between speaking agents).
   - Thought/speech bubbles and interactive desk monitors.
6. **Phase 6: Audio Synthesizer (Web Audio API)**
   - Procedural sounds for steps, keyboard clicks, task completions, and alerts.
7. **Phase 7: Camera Director, UI Overlays & Controls**
   - OrbitControls, focus framing on active agents, live activity feed, task inspector drawer.
8. **Phase 8: Polish, Responsive Design & E2E Smoke Tests**
   - Playwright test runner, performance quality tiers, accessibility, clean documentation.

## Related Skills

When working on Three.js code in this project, load the relevant Three.js sub-skills:
- `threejs-fundamentals`
- `threejs-react-three-fiber`
- `threejs-geometry`
- `threejs-materials`
- `threejs-lighting`
- `threejs-animation`
- `threejs-interaction`
- `threejs-performance`
