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
- **Contratar** hires an employee: a name, with beside it the icon of its avatar (one of the card's 24, by chance, until you pick
  another; **…** opens every icon) and its color, a provider configured in CodeAlta, one of its models and a reasoning effort, the
  projects of CodeAlta it works on (none or several), and the description of its job (optional: its role, its objectives, the rules
  that are its alone), and whether it reads the employee handbook (**Leer Manual del Empleado**, on by default). It creates a chat of
  CodeAlta with that name on that model and opens it; with each prompt of that chat, the plugin tells it who it is, its projects,
  which it works on through sessions of each project, the handbook when it reads it, then its job description. The employee comes in
  by the front door and walks to the first free desk, with a name tag above its head. Hiring opens the talk with it.
- **The employee handbook** (*Manual del Empleado*), opened with the book beside **Contratar** or from the hiring form, is one text
  for all the employees: how the office works and the rules of all. Those who read it get it with each prompt, before their own job
  description, which wins where they differ; a change counts from their next prompt. **Aplicar a todos los empleados**, when saving,
  ticks **Leer Manual del Empleado** for every employee of the office, whatever each one had.
- **Change the job of an employee**, and whether it reads the handbook, with the badge of its chat panel (blue when it has a job description), or with
  `alta office job <name or session id> --stdin` (`--clear` removes it; without either, it prints the current one). The next prompt
  of its chat runs with the new description: CodeAlta starts the chat again with its new instructions and keeps its history.
- **Sub-agents:** while a session an employee's chat created (or one of theirs) works, a person for it comes in by the front door,
  sits at a free desk of its employee's table (a desk no employee holds) or, when the table is full, stands beside the employee's
  desk, and works there; when its turn is over it gets up and walks out, and it comes back when it works again. It wears a cap and a
  T-shirt in the color of the maker of its own model, with its mark (the spark of Claude, the star of Gemini, the letter of the
  others), and a small tag with the title of its session; hovering it names it in the bar. At most four show for one employee: a
  **+N** after the employee's name counts the others. A desk a sub-agent uses stays free for hiring: an employee hired to it sends
  the sub-agent to another place.
- **Talk to an employee in the office:** a click on it or on its desk opens a panel beside the office with what was said in its
  chat (the summaries of its sub-agents folded) and a box to write to it; the messages are yours, as if typed in its chat. While its
  chat works, whether its panel is open or not, it goes back to its desk and types, with dots above its name; when the chat ends a
  turn, it cheers and a red **!** stays beside its name until you open its chat in the office. The arrow of the panel opens the
  chat in CodeAlta.
- **Presentations:** when the boss asks an employee for something that suits a presentation (a report, an analysis, a comparison, a
  plan), it ends the task by writing its slides with `alta office present --stdin` (Markdown: `# title`, then a `## heading` and
  short bullets for each slide, with a `**figure** caption`, a `> quote` or a short block of code where they help; or JSON), as its
  prompt text tells it. When its turn ends, it walks to the wall screen of the meeting room and the boss walks by himself to a chair
  facing it; the camera flies there (the walls cut away) and the slide shows on the wall screen and, flat and readable, beside the
  office (at the bottom when the frame is narrow, never under the chat panel). The employee points at the screen and says the
  heading of each slide; the slides go on by themselves, slowly (**⏸** pauses), or with **→**, **Space**, **←** and the buttons.
  **Terminar** or **Escape** ends it: the boss claps, the employee thanks him, both walk back, and the camera and the walls return
  to what you had. If you were walking the boss, or the office was not in view, the employee calls you from its desk instead, with
  **Ver presentación** and **Más tarde**; walking into the meeting room starts it too. While it runs, the keys do not walk the boss
  and nobody else comes into the meeting room; its chat working again, or the employee fired, ends it. The plugin keeps the last
  presentation of each employee: the presentation button of its chat panel shows it again (green while you have not seen it). One
  seen is not offered again; one not seen before the employee's next turn is no longer offered but stays in the panel.
- **Tarjeta del Empleado:** the pencil on the avatar of the panel opens the employee's card: its provider, model and reasoning
  effort (the model chip), its job description, and the icon (a Lucide icon, or its initial) and the color of its avatar. The card
  offers 24 icons of the work of an office, a factory or a company, and finds any of the Lucide icons by the words of its name; its
  **…** opens every icon, with their names, in a list that grows as it scrolls, and the search. A new provider moves the chat at
  once (`alta session set_provider`, refused while it works); the model and the effort go with the messages sent from the office,
  which the chat keeps; the job description, the icon and the color apply at once.
- **Despedir:** the button beside the job's badge in the panel, or **Despedir** on the card, fires the employee once you confirm:
  the desk is free again and the chat is archived, with its history (`alta session restore <session id>` brings it back).
- The people of the office are those of the trabajo project: chibi characters with a walk cycle and poses. Between two stays at
  their desks, the free employees live the office's life after trabajo: they make a coffee (the machine brews and steams) and drink
  it there, at the desk or on a sofa, drink at the water cooler, take an apple from the fridge, read a book from the shelf, water a
  plant, look out of a window, write on the whiteboard, stretch, nap on a sofa, pet the cat, or meet a colleague and talk in turns,
  with bubbles in Spanish. One who is fired packs its things in a box at its desk (a mug, its plant, a picture), cries a little,
  walks to the door with its head down and turns to wave goodbye, and a colleague or two wave back. Michi, the cat, wanders, sleeps in its bed, jumps on desks and rides the
  robot vacuum, which cleans the floor and goes back to its dock.
- You are the boss, at the desk of the lead's office: click the office, then **W A S D** or the arrows walk you; stop by your chair
  and you sit down. **E** uses what is near you, shown above it: make yourself a coffee, drink water, open the fridge, pet Michi,
  switch the lamps, greet an employee (bubbles only: nothing is sent to its chat), wipe the whiteboard, see the time, send someone
  to read or nap. A click on a thing makes it react from afar: the coffee machine brews and a free employee comes for the cup, a
  plant shakes, a lamp switches, the cat purrs, the vacuum spins.
- The office follows the time of your computer, after trabajo: the windows show the sky of the hour (sunrise, day, sunset, a
  night of stars and lit windows in the city), the sun lays light on the floor by day, and at night the office darkens and what
  gives light glows: the monitors of the desks in use, the lamps, the coffee machine. The wall clocks tell the time.
- Drag to move around, the wheel to zoom, **Fit** to see the whole office again.
- **Walls up**, **Cutaway** and **Walls down** choose how much of the inner walls is drawn; the back walls stay up and the front walls cut.
- Agents read it with `alta canvas show office` (rooms, desks, staff, who has a job description and who reads the handbook, and the sub-agents at work) and
  `alta office layout` (the whole model, the staff and the sub-agents seen at work, as JSON).
- `alta office present --stdin` is for the chat of an employee, which presents its work (any other session is refused);
  `--check` checks slides from any session without presenting them.
- `alta office fire <name or session id>` fires an employee: the desk is free again and the chat is archived, with its history
  (`alta session restore <session id>` brings the chat back).

## How it is made

| File | What it does |
|---|---|
| `plugin.cs` | The plugin: the model of the office (`OfficeLayout`: rooms, openings, furniture, desks grouped in tables), the staff (`OfficeEmployee`, with its job description, whether it reads the handbook, and the icon and color of its avatar, kept between runs), the employee handbook (`OfficeHandbook`, kept between runs), which employees work and which have an answer not read (from the events of their chats), their sub-agents (`OfficeSubAgent`: the sessions under their chats, found from the events, one read of their status each and one list when the plugin starts), the last presentation of each employee (`OfficePresentation`, kept between runs, pending until seen; its slides read and checked by `OfficeSlides`), the canvas and its calls (`office.get`, `office.watch`, `office.hiring`, `office.hire`, `office.update`, `office.fire`, `office.job`, `office.handbook.read`, `office.handbook.save`, `office.chat.read`, `office.chat.send`, `office.chat.seen`, `office.presentation.shown`), the title bar button, the `Office: open` command and `alta office` (`present` among its commands). |
| `ui/office.js` | The canvas: a React component that runs the frames and handles the view (pan, zoom, walls, labels, the room under the pointer), the keys of the boss (E included) and the clicks on the employees and the things; during a presentation, the flight of the camera to the meeting room and back, the walls it needs, and its keys. |
| `ui/render.js` | The drawing on a `<canvas>`: the ground and the boxes baked into an image once the zoom settles (and again when the sky changes, every two minutes at most); at each frame, that image, then what moves (the actors: the people, the cat, the vacuum, the hands of the clocks, the code on the screens at work, a coffee brewing, an open fridge, the ink on a whiteboard, a plant that shakes, the slide of a presentation on the wall screen, painted once per slide) redrawn back to front with the boxes around them in a clipped rectangle, then the particles, the light of the hour (a warm tint, the night's veil and an image of the glows), then the labels, the name tags and the overlays. |
| `ui/people.js` | The characters, after those of trabajo: their looks (the employees' from their chat and provider, the sub-agents' cap and T-shirt from the maker of their model, the boss's suit and tie), their drawing and poses (pointing at a screen, clapping), the badges of the makers, what they hold (a cup, a book, an apple, a watering can, the box of one who is fired) and their sad and crying faces. |
| `ui/sim.js` | The life of the office: the boss walked with the keys, the employees who arrive, work, cheer and leave, the sub-agents who come and go, and the presentations (`present.js`), which hold the boss while they run; which desks are in use, and the lights it turns on or off (`sim.lights`: the lamps, the coffee machine brewing, the fridge open). |
| `ui/present.js` | The presentations in the life of the office: the one pending offered when its employee's turn ends (started at once, or an invitation), the walk of the employee to the wall screen and of the boss to his chair, the slides, the applause and the walk back, and what ends it. |
| `ui/slides.js` | The readable slide beside the office during a presentation, with its controls, and the invitation of an employee that waits for the boss. |
| `ui/farewell.js` | The farewell of an employee who is fired: its things packed in a box at its desk, a cry, a slow walk to the door with its head down, a wave to the office, and out. |
| `ui/subagents.js` | The sub-agents as people: who shows (four at most for one employee), the free desk of its employee's table or the place beside the employee's desk where each one goes, and their coming and going. |
| `ui/places.js` | The places people use, found from the furniture: where to stand at each machine, window or plant, the seats of the sofas, the cat's bed, the vacuum's dock. |
| `ui/activities.js` | What the free employees do, after trabajo: activities made of steps (walk, wait in a pose, do), the places they reserve, and the talks of two colleagues. |
| `ui/use.js` | What the boss uses with E, and what a click on a thing does. |
| `ui/cat.js`, `ui/vacuum.js` | Michi the cat and the robot vacuum: their life and their drawing. |
| `ui/fx.js` | The particles: steam, z's, hearts, notes, sparks, drops, leaves, confetti. |
| `ui/bubbles.js` | The speech bubbles, the notes of the things, the typing dots, the **!** of an answer not read, the **+N** of the sub-agents not shown, and the prompt of E. |
| `ui/phrases.js` | What people say, in Spanish, after trabajo. |
| `ui/walk.js` | Where people can walk (a grid blocked by walls and furniture, with the street in front of the door) and the way between two points. |
| `ui/chat.js` | The panel to talk to an employee: its chat read every few seconds (`office.chat.read`) the messages sent as yours (`office.chat.send`), the editor of the employee's job description (`office.job`), the avatar that opens its card, the button that shows the employee's last presentation, and the button that fires the employee. |
| `ui/hire.js` | The hiring form: name, the icon and the color of the avatar (the pickers of `ui/card.js`), the model chip (`ui/model-chip.js`), the projects, read from CodeAlta, the job description, and the tick of the employee handbook with the button that opens it. |
| `ui/handbook.js` | The window of the employee handbook: the text for all the employees, read and saved (`office.handbook.read`, `office.handbook.save`), and the tick that makes every employee read it. |
| `ui/card.js` | The card of an employee (`office.update`): the model chip, its job description, the icon and the color of its avatar; the avatar itself; and the confirmation that fires an employee (`office.fire`). |
| `ui/iso.js` | The geometry: the isometric projection, the scene built from the layout (floors, walls with their windows and doors, furniture as boxes, and paintings on the planes of the scene where boxes are not enough), what lights or moves in it (`fixtures`), and the back-to-front sort. |
| `ui/art.js` | The paintings of iso.js, after the art of trabajo: planks, tiles, plants, lamps, the wall clock, the screens and what they show (the slide of a presentation on the wall screen), books, posters, the kitchen's sink and microwave. |
| `ui/sky.js` | The time of day, after trabajo: the sky by the hour, what a window shows, and the light it throws on the floor. |

The plugin owns the state and the script only draws it. The desks have stable ids (`desk-1`…`desk-16`, `desk-lead`) and the point
of their chair (`seatX`, `seatY`): that is where the employees sit. Each desk belongs to a table (`table-1`…`table-4`, `lead`), where the sub-agents of its employee sit. `desk-lead` is yours: employees take the others, in order. Coordinates are tiles of one meter; X grows to the lower right
of the screen, Y to the lower left, and the walls on X = 0 and Y = 0 are the back walls.

The script uses only what CodeAlta lends (React, Blueprint, the `codealta` module) and its own modules: there is no build step and
nothing to install. CodeAlta serves the package files with web extensions only (`.js`, `.css`, `.json`, images, fonts).

## Develop

1. Edit `plugin.cs` or `ui/*.js`.
2. Reload: **Build and reload** in **Settings > Plugins**, or `alta plugin reload office` from a session. A failed build keeps the
   running version and lists the compiler errors.
3. Look: `alta canvas open office`; `alta plugin status office` lists the errors the plugin raised since the reload.

The plugin API can change between CodeAlta releases. Tested with CodeAlta 4.5.4.