using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using CodeAlta.Plugins.Abstractions;
using XenoAtom.CommandLine;
// XenoAtom.CommandLine has a Command too: these two lines keep Command.Shell and name the other one.
using Command = CodeAlta.Plugins.Abstractions.Command;
using AltaCommand = XenoAtom.CommandLine.Command;

// The office: a canvas that draws the sessions of a space as people working in an office, in an isometric view.
//
// The plugin owns the model of the office (rooms, openings, furniture, desks); the script ui/office.js only draws it. Everything an
// agent or the user can see or do goes through this model, so it stays the single source the canvas, `alta office` and `alta canvas show`
// read. The desks are the places sessions will take: each has a stable id and the point where its chair stands.
[Plugin("office", DisplayName = "Office", Description = "Your agents as people working in an office: a canvas that draws the sessions of a space at their desks.",
    Icon = "building-2", Color = "#d97706", Version = "0.1.0", Author = "Daniel Cazzulino", Tags = ["canvas", "agents", "office"],
    Frontends = PluginFrontends.Desktop)]
public sealed class OfficePlugin : PluginBase
{
    private const string CanvasId = "office";

    private readonly OfficeState _state = new(OfficeLayouts.Default());

    public override IEnumerable<PluginCanvasContribution> GetCanvases()
    {
        yield return new PluginCanvasContribution
        {
            Id = CanvasId,
            Title = "Office",
            Description = "An isometric office where the sessions of the space work at desks: rooms, desks and who sits where.",
            Icon = "building-2",
            Scope = PluginCanvasScope.Application,
            Open = (canvas, _) =>
            {
                // The calls of ui/office.js, registered before the view is returned.
                canvas.Rpc.Handle<GetOffice, OfficeSnapshot>("office.get", (_, _) => ValueTask.FromResult(_state.Read()));
                canvas.Rpc.Stream<WatchOffice, OfficeSnapshot>("office.watch", (_, cancellationToken) => _state.WatchAsync(cancellationToken));

                var view = PluginCanvasView.Html("<p class=\"alta-muted\">Opening the office…</p>") with { Script = PluginScript.File("ui/office.js"), Title = "Office" };
                return ValueTask.FromResult(view);
            },
            Describe = (_, _) => ValueTask.FromResult<string?>(_state.Describe()),
        };
    }

    public override IEnumerable<PluginUiContribution> GetUiContributions()
    {
        yield return PluginUi.Button(PluginButtonPlace.TitleBar, "office", icon: "building-2", label: "Office") with { Canvas = CanvasId };
    }

    public override IEnumerable<PluginCommandContribution> GetCommands()
    {
        yield return Command.Shell("office-open", "Opens the office.", async (_, cancellationToken) =>
        {
            await Services.Canvases.OpenAsync(CanvasId, cancellationToken: cancellationToken);
            return PluginCommandResult.Handled;
        }) with { Label = "Office: open" };
    }

    // `alta office open` shows the tab; `alta office layout` prints the model as JSON, for agents and for tests.
    public override IEnumerable<PluginAltaCommandContribution> GetAltaCommands()
    {
        yield return new PluginAltaCommandContribution { Path = "office", Description = "Opens the office canvas and reads its layout.", CreateCommandNode = CreateOfficeCommand };
    }

    private AltaCommand CreateOfficeCommand(PluginAltaCommandContext context)
    {
        var open = new AltaCommand("open", "Opens the office in a tab of the window.") { new CommandUsage(), new HelpOption() };
        open.Add(async (_, _) =>
        {
            var result = await Services.Canvases.OpenAsync(CanvasId, cancellationToken: CancellationToken.None);
            context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.open", status = result.Status.ToString(), instance = result.InstanceId, shown = result.Shown }));
            return result.Requested ? 0 : 1;
        });

        var layout = new AltaCommand("layout", "Prints the rooms, openings, furniture and desks of the office as JSON.") { new CommandUsage(), new HelpOption() };
        layout.Add((_, _) =>
        {
            var snapshot = _state.Read();
            context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.layout", revision = snapshot.Revision, layout = snapshot.Layout }, OfficeJson.Options));
            return ValueTask.FromResult(0);
        });

        var root = new AltaCommand("office", "Office commands.") { new CommandUsage(), new HelpOption() };
        root.Add(open);
        root.Add(layout);
        return root;
    }

    public sealed record GetOffice;

    public sealed record WatchOffice;

    /// <summary>What the canvas draws: the layout, and the revision that changes with it.</summary>
    public sealed record OfficeSnapshot(int Revision, OfficeLayout Layout);

    // The state of the office, and the streams that follow it. Only the layout so far; the people come next.
    private sealed class OfficeState(OfficeLayout layout)
    {
        private readonly Lock _gate = new();
        private readonly List<Channel<OfficeSnapshot>> _watchers = [];
        private readonly OfficeLayout _layout = layout;
        private readonly int _revision = 1;

        public OfficeSnapshot Read()
        {
            lock (_gate) return new OfficeSnapshot(_revision, _layout);
        }

        public string Describe()
        {
            var snapshot = Read();
            var text = new StringBuilder($"# {snapshot.Layout.Name}\n\n");
            foreach (var room in snapshot.Layout.Rooms)
            {
                var desks = snapshot.Layout.Desks.Where(desk => desk.Room == room.Id).ToList();
                text.Append($"- **{room.Name}** ({room.Kind}): {room.Width}×{room.Depth} tiles");
                text.Append(desks.Count switch
                {
                    0 => "\n",
                    1 => ", 1 desk, free\n",
                    _ => $", {desks.Count} desks, all free\n",
                });
            }

            return text.ToString();
        }

        // The office now, then the latest one after each change: a slow reader skips the ones between.
        public async IAsyncEnumerable<OfficeSnapshot> WatchAsync([EnumeratorCancellation] CancellationToken cancellationToken)
        {
            var channel = Channel.CreateBounded<OfficeSnapshot>(new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });
            lock (_gate)
            {
                _watchers.Add(channel);
                channel.Writer.TryWrite(new OfficeSnapshot(_revision, _layout));
            }

            try
            {
                await foreach (var snapshot in channel.Reader.ReadAllAsync(cancellationToken)) yield return snapshot;
            }
            finally
            {
                lock (_gate) _watchers.Remove(channel);
            }
        }
    }
}

internal static class OfficeJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
}

// The model of an office, in tiles of one meter. X grows to the lower right of the screen and Y to the lower left: the walls on the
// lines X = 0 and Y = 0 are the back walls, which the view draws full height; the walls in front are cut so that the rooms stay visible.

/// <summary>An office: its size in tiles and what it holds.</summary>
public sealed record OfficeLayout(string Name, int Width, int Depth, IReadOnlyList<OfficeRoom> Rooms, IReadOnlyList<OfficeOpening> Openings,
    IReadOnlyList<OfficeFurniture> Furniture, IReadOnlyList<OfficeDesk> Desks);

/// <summary>A rectangular room. <paramref name="Floor"/> is <c>carpet</c>, <c>wood</c>, <c>tile</c> or <c>stone</c>.</summary>
public sealed record OfficeRoom(string Id, string Name, string Kind, string Floor, int X, int Y, int Width, int Depth);

/// <summary>
/// A gap in a wall, one tile wide. <paramref name="Axis"/> <c>x</c> is the edge from (X, Y) to (X + 1, Y); <c>y</c> is the edge from (X, Y) to (X, Y + 1).
/// <paramref name="Kind"/> is <c>door</c>, <c>opening</c> (no lintel) or <c>entrance</c>.
/// </summary>
public sealed record OfficeOpening(int X, int Y, string Axis, string Kind);

/// <summary>A piece of furniture, by its footprint. <paramref name="Facing"/> is where its front looks: <c>n</c> (−Y), <c>s</c> (+Y), <c>w</c> (−X) or <c>e</c> (+X).</summary>
public sealed record OfficeFurniture(string Id, string Kind, double X, double Y, double Width, double Depth, string Facing = "s");

/// <summary>
/// A desk where a session will sit. <paramref name="Facing"/> is where the person at the desk looks; <paramref name="SeatX"/> and
/// <paramref name="SeatY"/> are the center of the chair.
/// </summary>
public sealed record OfficeDesk(string Id, string Room, double X, double Y, double Width, double Depth, string Facing, double SeatX, double SeatY);

internal static class OfficeLayouts
{
    public static OfficeLayout Default()
    {
        OfficeRoom[] rooms =
        [
            new("open", "Open space", "workspace", "carpet", 0, 0, 14, 10),
            new("meeting", "Meeting room", "meeting", "wood", 14, 0, 8, 6),
            new("lead", "Lead's office", "office", "wood", 14, 6, 8, 4),
            new("kitchen", "Kitchen", "break", "tile", 0, 10, 8, 6),
            new("lobby", "Lobby", "lobby", "stone", 8, 10, 14, 6),
        ];

        OfficeOpening[] openings =
        [
            new(14, 3, "y", "door"),                                                   // open space ↔ meeting room
            new(14, 8, "y", "door"),                                                   // open space ↔ lead's office
            new(4, 10, "x", "opening"), new(5, 10, "x", "opening"),                    // open space ↔ kitchen
            new(10, 10, "x", "opening"), new(11, 10, "x", "opening"), new(12, 10, "x", "opening"), // open space ↔ lobby
            new(8, 13, "y", "door"),                                                   // kitchen ↔ lobby
            new(18, 10, "x", "door"),                                                  // lead's office ↔ lobby
            new(15, 16, "x", "entrance"), new(16, 16, "x", "entrance"),                // the front door
        ];

        var desks = new List<OfficeDesk>();
        // Four clusters of four desks in the open space: two desks face the back wall, two face the camera.
        foreach (var (clusterX, clusterY) in new[] { (1.0, 2.0), (7.0, 2.0), (1.0, 6.5), (7.0, 6.5) })
        {
            for (var column = 0; column < 2; column++)
            {
                var x = clusterX + column * 2;
                desks.Add(Desk($"desk-{desks.Count + 1}", "open", x, clusterY, "s"));
                desks.Add(Desk($"desk-{desks.Count + 1}", "open", x, clusterY + 1, "n"));
            }
        }

        desks.Add(Desk("desk-lead", "lead", 17.5, 7.4, "s"));

        var furniture = new List<OfficeFurniture>
        {
            // Open space
            new("open-shelf", "bookshelf", 11.4, 0.08, 2, 0.45),
            new("open-plant-1", "plant", 0.25, 0.25, 0.6, 0.6),
            new("open-plant-2", "plant", 13.2, 9.2, 0.6, 0.6),
            new("open-cooler", "water-cooler", 12.6, 3.4, 0.5, 0.5),
            new("open-printer", "printer", 12.3, 5.6, 0.9, 0.7, "w"),

            // Meeting room
            new("meeting-table", "meeting-table", 16, 2, 4, 2),
            new("meeting-board", "whiteboard", 16.5, 0.08, 3, 0.1),
            new("meeting-plant", "plant", 21.2, 5.2, 0.6, 0.6),

            // Lead's office
            new("lead-shelf", "bookshelf", 14.4, 6.1, 2, 0.45),
            new("lead-rug", "rug", 16.6, 7.0, 3.8, 2.6),
            new("lead-sofa", "sofa", 20.9, 6.8, 0.9, 2.2, "w"),
            new("lead-plant", "plant", 14.3, 9.2, 0.6, 0.6),

            // Kitchen
            new("kitchen-counter", "counter", 0.08, 10.8, 0.75, 3.6, "e"),
            new("kitchen-coffee", "coffee-machine", 0.18, 11.1, 0.5, 0.45, "e"),
            new("kitchen-fridge", "fridge", 0.08, 14.6, 0.85, 0.95, "e"),
            new("kitchen-table", "dining-table", 3, 12, 2.2, 1.2),
            new("kitchen-sofa", "sofa", 4.9, 15.0, 2.4, 0.9, "n"),
            new("kitchen-plant", "plant", 7.3, 10.3, 0.5, 0.5),

            // Lobby
            new("lobby-rug", "rug", 14.4, 13.6, 4.2, 2.2),
            new("lobby-reception", "reception", 14.5, 12, 3, 0.9),
            new("lobby-sofa", "sofa", 9.2, 14.9, 2.4, 0.9, "n"),
            new("lobby-table", "coffee-table", 9.6, 13.4, 1.6, 0.8),
            new("lobby-plant-1", "plant", 8.3, 15.3, 0.5, 0.5),
            new("lobby-plant-2", "plant", 21.3, 15.3, 0.5, 0.5),
            new("lobby-plant-3", "plant", 21.3, 10.3, 0.5, 0.5),
        };

        // The chairs of the meeting room and of the kitchen table.
        for (var i = 0; i < 4; i++)
        {
            furniture.Add(new($"meeting-chair-n{i}", "chair", 16.2 + i, 1.25, 0.6, 0.6, "s"));
            furniture.Add(new($"meeting-chair-s{i}", "chair", 16.2 + i, 4.15, 0.6, 0.6, "n"));
        }

        furniture.Add(new("meeting-chair-w", "chair", 15.2, 2.7, 0.6, 0.6, "e"));
        furniture.Add(new("meeting-chair-e", "chair", 20.2, 2.7, 0.6, 0.6, "w"));
        furniture.Add(new("kitchen-stool-1", "stool", 3.3, 11.3, 0.45, 0.45));
        furniture.Add(new("kitchen-stool-2", "stool", 4.4, 11.3, 0.45, 0.45));
        furniture.Add(new("kitchen-stool-3", "stool", 3.3, 13.35, 0.45, 0.45));
        furniture.Add(new("kitchen-stool-4", "stool", 4.4, 13.35, 0.45, 0.45));

        return new OfficeLayout("The office", 22, 16, rooms, openings, furniture, desks);
    }

    // A desk two tiles wide and one deep, turned to where its person looks; the chair stands half a tile out, on the person's side.
    private static OfficeDesk Desk(string id, string room, double x, double y, string facing) => facing switch
    {
        "n" => new(id, room, x, y, 2, 1, facing, x + 1, y + 1.45),
        "s" => new(id, room, x, y, 2, 1, facing, x + 1, y - 0.45),
        "w" => new(id, room, x, y, 1, 2, facing, x + 1.45, y + 1),
        "e" => new(id, room, x, y, 1, 2, facing, x - 0.45, y + 1),
        _ => throw new ArgumentOutOfRangeException(nameof(facing), facing, "A desk faces n, s, w or e."),
    };
}
