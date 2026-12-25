# Akif portfolio — master brief

## What this is
A personal portfolio website for Akif, an aspiring aerospace/aeronautical engineer. Animated front page; links lead to separate pages: Projects, About Me, YouTube, Hobbies, Links. Goal: impress colleges with proof-of-work and personality. NOT an academic CV — no GPA, no rank, no transcript, no essay text.

## Rule zero — interactivity
EVERYTHING must have an interactive feel. Every heading, link, number, card, image, and background element must react to at least one of: hover, click, scroll, drag, cursor movement, keyboard. No dead or purely decorative static elements. Before finishing any task, list every visible element and state how it reacts; fix any element that does not react.

## Originality rule
A friend's site (voidfull.online) is the quality bar to surpass, NOT a template. Never copy its layout (left text index + right sticky art), its section names, its lowercase deadpan text style, its yellow/black palette, or its dot-art scenes. Our design language is our own: wind-tunnel / flight-deck / aerospace technical drawing — blueprint grid, dimension lines, callout annotations, telemetry readouts, streamlines. Palette: deep ink navy background, cyan streamlines/telemetry, signal orange accents, off-white text. Typography: bold condensed display for headlines, clean sans for body, monospace only for telemetry numbers.

## Stack and hosting
Plain HTML/CSS/JavaScript, no build step, no frameworks. Multi-page static site (index.html, projects.html, about.html, youtube.html, hobbies.html, links.html) with shared css/js files. Must work on GitHub Pages for free. Canvas for simulations. No external images; draw visuals in code (canvas/SVG/CSS). Google Fonts allowed with system-font fallbacks. Respect prefers-reduced-motion. Mobile-first responsive; test at 360px width. 60fps target; pause animations when tab hidden or off-screen.

## Facts — use only these, never invent
- Name: Akif. Aspiring aerospace/aeronautical engineer.
- Working on an airfoil CFD project; studying car downforce.
- Pursuing Autodesk and SolidWorks CAD certifications (NOT yet obtained — always word as "pursuing").
- Frontend/design for Madadh, an AI phone assistant for small businesses (younger brother Arslan is CEO). Site: https://arslanzeyakhan.github.io/madadh-site/
- YouTube: Corelith (@corelith-cd), chess journey. 252 subscribers, 100 videos (Dec 2026), reached 350 ELO aiming for 400 then 500, best recent video ~3.7K views. Keep all stats in ONE clearly-marked STATS object in JS so they are easy to update.
- JV soccer forward; team record 7-1-2; won 2026 JV tournament.
- National Honor Society, 80+ service hours; debate; Math for College Algebra teacher assistant; first place in a mock job interview; spotlight operator for Miss FIHS pageant.
- Do not invent social handles or URLs. Unknown links = clearly marked [ADD LINK] placeholders.
- Physics honesty: simulations are simplified models, never claim real CFD. State model assumptions on the page.

## Animation techniques to use (inspired by Readymag tutorials, implemented in our own language)
Mouse-move animation + custom cursor; parallax layers; scroll animations; stacked/split-screen scroll reveals; hover-animated index with previews; horizontal scroll strip; draggable elements + interactive graphs; shader/flow-field canvas background; fixed instrument-style nav; staggered text reveals. Every technique must serve the wind-tunnel theme, not decoration for its own sake.

## Working rules
One task per prompt. After each task: run/open the site, check console errors, check 360px mobile layout, and report what you verified. Never break existing pages when adding new ones. Keep code commented in plain language so Akif can learn from it.
