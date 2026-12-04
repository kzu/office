# Office

![The office canvas in CodeAlta Desktop, walls up](docs/office.png)

A CodeAlta Desktop plugin that shows your agents as people working in an office: an isometric canvas, drawn in the manner of a life
simulation game, where each session of a space will sit at a desk.

> **Status:** 0.1. The rooms, walls and furniture are drawn, and you hire employees: each is a chat of CodeAlta at a desk.

## Install

The plugin is a source plugin: CodeAlta builds it on your computer with the .NET 10 SDK.

```sh
git clone <this repository> ~/.alta/plugins/office
```

Then, in CodeAlta Desktop, **Settings > Plugins > Build and reload** on its card (or restart CodeAlta). Build and load only plugins you
trust: a plugin runs inside CodeAlta with your rights.

## Use

- The **Office** button of the title bar, `Office: open` in the search (`Ctrl+P`), or `alta office open` opens the canvas.
- **Contratar** hires an employee: a name, a provider configured in CodeAlta, one of its models and a reasoning effort, and the
  projects of CodeAlta it works on (none or several). It creates a chat of CodeAlta with that name on that model and opens it; with
  each prompt of that chat, the plugin tells it who it is and its projects, which it works on through sessions of each project. The
  employee takes the first free desk, with a name tag above the chair. A click
  on the desk opens the chat.
- Drag to move around, the wheel to zoom, **Fit** to see the whole office again.
- **Walls up**, **Cutaway** and **Walls down** choose how much of the inner walls is drawn; the back walls stay up and the front walls cut.
- Agents read it with `alta canvas show office` (rooms, desks and staff) and `alta office layout` (the whole model and the staff as JSON).
- `alta office fire <name or session id>` fires an employee: the desk is free again and the chat is archived, with its history
  (`alta session restore <session id>` brings the chat back).

## How it is made

| File | What it does |
|---|---|
| `plugin.cs` | The plugin: the model of the office (`OfficeLayout`: rooms, openings, furniture, desks), the staff (`OfficeEmployee`, kept between runs), the canvas and its calls (`office.get`, `office.watch`, `office.hiring`, `office.hire`), the title bar button, the `Office: open` command and `alta office`. |
| `ui/office.js` | The canvas: a React component that draws the scene as SVG and handles the view (pan, zoom, walls, labels, the room under the pointer). |
| `ui/hire.js` | The hiring form: name, provider, model and effort, read from the providers and models of CodeAlta. |
| `ui/iso.js` | The geometry: the isometric projection, the scene built from the layout (floors, walls with their windows and doors, furniture as boxes), and the back-to-front sort. |

The plugin owns the state and the script only draws it. The desks have stable ids (`desk-1`…`desk-16`, `desk-lead`) and the point
of their chair (`seatX`, `seatY`): that is where the employees sit. `desk-lead` is yours: employees take the others, in order. Coordinates are tiles of one meter; X grows to the lower right
of the screen, Y to the lower left, and the walls on X = 0 and Y = 0 are the back walls.

The script uses only what CodeAlta lends (React, Blueprint, the `codealta` module) and its own modules: there is no build step and
nothing to install. CodeAlta serves the package files with web extensions only (`.js`, `.css`, `.json`, images, fonts).

## Develop

1. Edit `plugin.cs` or `ui/*.js`.
2. Reload: **Build and reload** in **Settings > Plugins**, or `alta plugin reload office` from a session. A failed build keeps the
   running version and lists the compiler errors.
3. Look: `alta canvas open office`; `alta plugin status office` lists the errors the plugin raised since the reload.

The plugin API can change between CodeAlta releases. Tested with CodeAlta 4.5.4.
