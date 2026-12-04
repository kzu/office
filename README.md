# Office

![The office canvas in CodeAlta Desktop, walls up](docs/office.png)

A CodeAlta Desktop plugin that shows your agents as people working in an office: an isometric canvas, drawn in the manner of a life
simulation game, where each session of a space will sit at a desk.

> **Status:** 0.1, the office only. The rooms, walls and furniture are drawn; no agent sits at a desk yet.

## Install

The plugin is a source plugin: CodeAlta builds it on your computer with the .NET 10 SDK.

```sh
git clone <this repository> ~/.alta/plugins/office
```

Then, in CodeAlta Desktop, **Settings > Plugins > Build and reload** on its card (or restart CodeAlta). Build and load only plugins you
trust: a plugin runs inside CodeAlta with your rights.

## Use

- The **Office** button of the title bar, `Office: open` in the search (`Ctrl+P`), or `alta office open` opens the canvas.
- Drag to move around, the wheel to zoom, **Fit** to see the whole office again.
- **Walls up**, **Cutaway** and **Walls down** choose how much of the inner walls is drawn; the back walls stay up and the front walls cut.
- Agents read it with `alta canvas show office` (rooms and desks) and `alta office layout` (the whole model as JSON).

## How it is made

| File | What it does |
|---|---|
| `plugin.cs` | The plugin: the model of the office (`OfficeLayout`: rooms, openings, furniture, desks), the canvas and its calls (`office.get`, `office.watch`), the title bar button, the `Office: open` command and `alta office`. |
| `ui/office.js` | The canvas: a React component that draws the scene as SVG and handles the view (pan, zoom, walls, labels, the room under the pointer). |
| `ui/iso.js` | The geometry: the isometric projection, the scene built from the layout (floors, walls with their windows and doors, furniture as boxes), and the back-to-front sort. |

The plugin owns the state and the script only draws it. The desks have stable ids (`desk-1`…`desk-16`, `desk-lead`) and the point
of their chair (`seatX`, `seatY`): that is where the sessions will sit. Coordinates are tiles of one meter; X grows to the lower right
of the screen, Y to the lower left, and the walls on X = 0 and Y = 0 are the back walls.

The script uses only what CodeAlta lends (React, Blueprint, the `codealta` module) and its own modules: there is no build step and
nothing to install. CodeAlta serves the package files with web extensions only (`.js`, `.css`, `.json`, images, fonts).

## Develop

1. Edit `plugin.cs` or `ui/*.js`.
2. Reload: **Build and reload** in **Settings > Plugins**, or `alta plugin reload office` from a session. A failed build keeps the
   running version and lists the compiler errors.
3. Look: `alta canvas open office`; `alta plugin status office` lists the errors the plugin raised since the reload.

The plugin API can change between CodeAlta releases. Tested with CodeAlta 4.5.4.
