using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using CodeAlta.Agent;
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
    Icon = "building-2", Color = "#d97706", Version = "0.1.0", Author = "Nicolas Cazzulino", Tags = ["canvas", "agents", "office"],
    Frontends = PluginFrontends.Desktop)]
public sealed class OfficePlugin : PluginBase
{
    private const string CanvasId = "office";
    private const string StaffKey = "staff";
    private const string HandbookKey = "handbook";
    private const string PresentationsKey = "presentations";
    private const int MaxHandbook = 8000;   // the handbook goes with every prompt of the employees who read it: two pages at most

    private readonly OfficeState _state = new(OfficeLayouts.Default());

    // The employee handbook: one text for all the employees, which those who read it get with each prompt (null: none written).
    private volatile string? _handbook;

    // The staff is kept between the runs of CodeAlta; read once when the plugin starts (a reload starts it again).
    public override async ValueTask InitializeAsync(CancellationToken cancellationToken = default)
    {
        _state.Load(await Services.State.ReadJsonAsync<List<OfficeEmployee>>(PluginStateScope.User, StaffKey, cancellationToken) ?? []);
        _handbook = (await Services.State.ReadJsonAsync<OfficeHandbook>(PluginStateScope.User, HandbookKey, cancellationToken))?.Text;
        _state.LoadPresentations(await Services.State.ReadJsonAsync<List<OfficePresentation>>(PluginStateScope.User, PresentationsKey, cancellationToken) ?? []);
    }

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
                canvas.Rpc.Handle<GetHiring, HiringOptions>("office.hiring", (_, cancellationToken) => ReadHiringOptionsAsync(cancellationToken));
                canvas.Rpc.Handle<HireRequest, OfficeEmployee>("office.hire", (request, cancellationToken) => HireAsync(request, cancellationToken));
                canvas.Rpc.Handle<JobRequest, OfficeEmployee>("office.job", (request, cancellationToken) => SetJobAsync(request.SessionId ?? "", request.Text, request.ReadsHandbook, cancellationToken));
                canvas.Rpc.Handle<GetHandbook, OfficeHandbook>("office.handbook.read", (_, _) => ValueTask.FromResult(new OfficeHandbook(_handbook)));
                canvas.Rpc.Handle<HandbookRequest, OfficeHandbook>("office.handbook.save", (request, cancellationToken) => SaveHandbookAsync(request.Text, request.ApplyToAll, cancellationToken));
                canvas.Rpc.Handle<UpdateRequest, OfficeEmployee>("office.update", (request, cancellationToken) => UpdateAsync(request, cancellationToken));
                canvas.Rpc.Handle<ChatRequest, OfficeEmployee>("office.fire", async (request, cancellationToken) => await FireAsync(Employee(request.SessionId).SessionId, cancellationToken));
                canvas.Rpc.Handle<ChatRequest, ChatView>("office.chat.read", (request, cancellationToken) => ReadChatAsync(request.SessionId, cancellationToken));
                canvas.Rpc.Handle<ChatSendRequest, ChatView>("office.chat.send", (request, cancellationToken) => SendChatAsync(request, cancellationToken));
                canvas.Rpc.Handle<ChatRequest, bool>("office.chat.seen", (request, _) => ValueTask.FromResult(request.SessionId is { } id && _state.Seen(id)));
                canvas.Rpc.Handle<ShownRequest, bool>("office.presentation.shown", async (request, cancellationToken) =>
                {
                    if (!_state.MarkShown(request.SessionId ?? "", request.Id ?? "")) return false;
                    await SavePresentationsAsync(cancellationToken);
                    return true;
                });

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

    // Which employees and sub-agents work, from the events of their sessions, whether a panel is open or not: an event of a run (a
    // message, a tool, its text coming) says it works, and the session going idle that its turn ended, which leaves an employee an
    // answer to read. A session whose parent is an employee's chat or one of its sub-agents is taken as a sub-agent of that employee
    // (`Observe`): each session is judged once, by the metadata of its event when there is some (CodeAlta 4.5.4 gives none), else by
    // reading its status in the background. Cheap: lookups under a lock for each event, and the office is sent again only when
    // something changes.
    public override ValueTask OnAgentEventAsync(PluginAgentEventContext context, CancellationToken cancellationToken = default)
    {
        var session = context.Session;
        if (_state.Observe(context.Event.SessionId, session is null ? null : new SessionFacts(session.ParentSessionId, session.ProviderKey, session.ModelId)))
            _lookups.Writer.TryWrite(context.Event.SessionId);

        switch (context.Event)
        {
            case AgentSessionUpdateEvent { Kind: AgentSessionUpdateKind.TitleChanged or AgentSessionUpdateKind.ModelChanged } changed when _state.IsSubAgent(changed.SessionId):
                _lookups.Writer.TryWrite(changed.SessionId);
                break;
            case AgentSessionUpdateEvent { Kind: AgentSessionUpdateKind.Idle } idle:
                _state.SetBusy(idle.SessionId, false, turnEnded: true);
                break;
            case AgentSessionUpdateEvent { Kind: AgentSessionUpdateKind.Shutdown } shutdown:
                _state.SetBusy(shutdown.SessionId, false, turnEnded: false);
                break;
            case AgentActivityEvent or AgentContentDeltaEvent or AgentContentCompletedEvent:
                if (_state.SetBusy(context.Event.SessionId, true, turnEnded: false)) Tasks.Run("office-presentations", SavePresentationsAsync);
                break;
        }

        return ValueTask.CompletedTask;
    }

    // ---- Sub-agents ---------------------------------------------------------------------------------------------------------
    // What the events do not carry (the title of a sub-agent, the maker of its model) is read in the background, one session at a
    // time; first, once, the sub-agents that exist already (a reload, a restart), so that one at work then shows at once.

    private readonly Channel<string> _lookups = Channel.CreateUnbounded<string>(new UnboundedChannelOptions { SingleReader = true });
    private readonly Dictionary<string, string?> _brands = [];   // "provider:model" → the maker of the model; read by the worker only

    public override ValueTask OnActivatedAsync(CancellationToken cancellationToken = default)
    {
        Tasks.Run("office-subagents", async token =>
        {
            await Quietly(() => SeedSubAgentsAsync(token), token);
            await foreach (var sessionId in _lookups.Reader.ReadAllAsync(token)) await Quietly(() => LookUpAsync(sessionId, token), token);
        });
        return ValueTask.CompletedTask;
    }

    // A failed read (CodeAlta busy, a session just deleted) costs a title or a logo, not the worker.
    private static async ValueTask Quietly(Func<ValueTask> work, CancellationToken cancellationToken)
    {
        try
        {
            await work();
        }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
        }
    }

    // The sessions under the chats of the staff, at any depth, from one list of the sessions that are not archived.
    private async ValueTask SeedSubAgentsAsync(CancellationToken cancellationToken)
    {
        var (_, records) = await AltaAsync(["session", "list", "--limit", "2000"], cancellationToken);
        var children = records.Where(record => Text(record, "type") == "alta.session.item" && Text(record, "sessionId") is not null && Text(record, "parentSessionId") is not null)
            .ToLookup(record => Text(record, "parentSessionId")!);
        var found = new List<OfficeSubAgent>();
        foreach (var employee in _state.Read().Staff)
        {
            var queue = new Queue<string>([employee.SessionId]);
            while (queue.TryDequeue(out var parent))
            {
                foreach (var child in children[parent])
                {
                    var (provider, model) = ModelOf(child);
                    var sub = new OfficeSubAgent(Text(child, "sessionId")!, employee.SessionId, Text(child, "title") ?? "", provider, model, null, IsRunning(child));
                    found.Add(sub with { Brand = await BrandAsync(provider, model, cancellationToken) });
                    queue.Enqueue(sub.SessionId);
                }
            }
        }

        _state.AddSubAgents(found);
    }

    // A session to read: a sub-agent just seen (its title, its model), or one whose events carry no metadata (is it a sub-agent?).
    private async ValueTask LookUpAsync(string sessionId, CancellationToken cancellationToken)
    {
        var (_, records) = await AltaAsync(["session", "status", sessionId], cancellationToken);
        var status = records.FirstOrDefault(record => Text(record, "type") == "alta.session.status");
        if (status.ValueKind != JsonValueKind.Object) return;
        var (provider, model) = ModelOf(status);
        _state.Learn(sessionId, Text(status, "parentSessionId"), Text(status, "title") ?? "", provider, model, await BrandAsync(provider, model, cancellationToken), IsRunning(status));
    }

    // The maker of a model (`anthropic`, `openai`, `google`, `xai`…), for the colors and the mark a sub-agent wears; read once a model.
    private async ValueTask<string?> BrandAsync(string? provider, string? model, CancellationToken cancellationToken)
    {
        if (provider is null || model is null) return null;
        var key = $"{provider}:{model}";
        if (_brands.TryGetValue(key, out var known)) return known;
        var (exitCode, records) = await AltaAsync(["model", "show", key], cancellationToken);
        var item = records.FirstOrDefault(record => Text(record, "type") == "alta.model.item");
        var brand = exitCode == 0 && item.ValueKind == JsonValueKind.Object && item.TryGetProperty("capabilities", out var capabilities) ? Text(capabilities, "modelsDevProviderId") : null;
        return _brands[key] = brand;
    }

    private static (string? Provider, string? Model) ModelOf(JsonElement session)
    {
        var selection = session.TryGetProperty("modelSelection", out var value) ? value : default;
        return (Text(selection, "providerKey") ?? Text(session, "providerKey"), Text(selection, "modelId"));
    }

    private static bool IsRunning(JsonElement session)
        => session.TryGetProperty("isRunning", out var flag) && flag.ValueKind == JsonValueKind.True
            || session.TryGetProperty("queuedPromptCount", out var queued) && queued.TryGetInt32(out var count) && count > 0;

    // The chat of an employee is told who it is and the projects it works on, with each prompt: its history can stay empty.
    // Every other session, its sub-agents included, gets null: CodeAlta then adds nothing, so their instructions are those they have
    // without the plugin, and they are never attached again because of it. The text depends on the employee and the handbook only
    // (nothing that changes from one prompt to the next), so an employee's chat is attached again only when the boss changes them.
    public override IEnumerable<PluginSystemPromptContribution> GetSystemPromptContributions()
    {
        yield return Prompt.Dynamic(PluginPromptChannel.Developer, (context, _) =>
            new ValueTask<string?>(context.SessionId is { } sessionId && _state.EmployeeOf(sessionId) is { } employee ? Briefing(employee) : null));
    }

    // Who the employee is and its projects, then the employee handbook when it reads it, then the description of its job the boss
    // wrote, if any: the rules of all, then its own. The boss changes them when they want: the next prompt of the chat runs with the
    // new ones (CodeAlta attaches the chat again when its instructions change).
    private string Briefing(OfficeEmployee employee)
    {
        var briefing = $"{Job(employee)}\n\n{Presenting}";
        if (employee.ReadsHandbook && _handbook is { } handbook)
        {
            briefing = $"""
                {briefing}

                ## The employee handbook

                Your boss wrote this handbook for all the employees of the office: how the office works, and the rules of all. Follow it
                in all your work, unless your job description or a task of your boss says otherwise. Your boss changes it when they
                want: this is the current one, and it replaces any earlier one in this chat.

                {handbook}
                """;
        }

        return string.IsNullOrWhiteSpace(employee.Instructions)
            ? briefing
            : $"""
                {briefing}

                ## Your job description

                Your boss wrote this description of your job: your role, your objectives and the rules that are yours. Follow it in all
                your work, unless a task of your boss says otherwise. Your boss changes it when they want: this is the current one, and it
                replaces any earlier one in this chat.

                {employee.Instructions.Trim()}
                """;
    }

    // The employee judges what deserves a presentation and writes its slides; the office shows them when its turn ends (ui/present.js).
    private const string Presenting = """
        ## Presenting your work

        When your boss asked for something whose result suits a presentation (a report, an analysis, a comparison, a plan, a piece
        of work with several parts to show), end the task by preparing a presentation of what you did, then answer in this chat as
        usual. Not for a quick answer, a question or a small fix. When your sub-agents do the work, present in the turn where you give
        your boss the final result, not in the one where you only started them. In the office, when your turn ends, you take your boss
        to the meeting room and show it on the wall screen.

        Prepare it with `alta office present --stdin`, the slides in Markdown on stdin:

        ```markdown
        # The title of the presentation
        ## The heading of a slide
        - A short point
        - Another short point
        ## A slide with a figure
        **+38%** faster builds
        - What made the difference
        > A short quote, when one says it best
        ```

        A title, then 3 to 8 slides: each a heading and 2 to 5 short bullets (one line each). A slide may also have one big figure (a
        line that is only `**the figure**`, then its caption), a short quote (`> …`) or a short code block (6 lines at most). Write it
        in the language your boss writes to you in. `alta office present --check --stdin` checks the slides without presenting them.
        A new presentation replaces one your boss has not seen yet.
        """;

    private static string Job(OfficeEmployee employee)
    {
        var projects = employee.Projects ?? [];
        if (projects.Count == 0)
        {
            return $"""
                # Your job

                You are {employee.Name}, an employee of the office (the Office plugin of CodeAlta). The user is your boss.

                No project of CodeAlta is assigned to you: you work in this chat, on what your boss asks.
                """;
        }

        var list = string.Join('\n', projects.Select(project => $"- **{project.Name}**: `{project.Path}` (project id `{project.Id}`)"));
        return $"""
            # Your job

            You are {employee.Name}, an employee of the office (the Office plugin of CodeAlta). The user is your boss: the prompts
            of this chat are the tasks your boss gives you.

            These projects of CodeAlta are assigned to you:

            {list}

            You lead the work and your sub-agents do it. You do not read, change, build or test the files of these projects yourself:

            1. When your boss gives you a task, find which of your projects it is about, and split it into parts when it has several
               independent ones. Ask your boss only when you cannot tell which project or what is wanted.
            2. For each part, create a sub-agent in its project: `alta session create --project <project id> --title "<the part in
               a few words>"`, then `alta session send <session id> --stdin` with its brief: the goal, what is known, what it may
               change, and that it must end its work with a summary of what it did (what changed and where, how it verified it, what
               is left or failed). A sub-agent created by you is your child: its final answer comes back to you by itself.
            3. Tell your boss in a few lines what you started, and end your turn. Do not wait in a loop and do not poll the
               sub-agents: their summaries come to you as messages when they finish.
            4. When the summaries are in, give your boss one report of what was done, project by project, with what failed or
               needs a decision. Send a sub-agent a correction when its summary shows the work is not finished or not right.

            Work on another project only when your boss asks for it.
            """;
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

        var layout = new AltaCommand("layout", "Prints the rooms, openings, furniture and desks of the office, who sits where, and the sub-agents of the staff seen at work, as JSON.") { new CommandUsage(), new HelpOption() };
        layout.Add((_, _) =>
        {
            var snapshot = _state.Read();
            context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.layout", revision = snapshot.Revision, layout = snapshot.Layout, staff = snapshot.Staff, subAgents = snapshot.SubAgents }, OfficeJson.Options));
            return ValueTask.FromResult(0);
        });

        var fire = new AltaCommand("fire", "Fires an employee, by name or session id: frees the desk and archives the chat (`alta session restore` brings it back).")
        {
            new CommandUsage("Usage: {NAME} <name or session id>"),
            new HelpOption(),
        };
        var who = "";
        fire.Add("<employee>", "The name or the session id of the employee.", value => who = value?.Trim() ?? "");
        fire.Add(async (_, _) =>
        {
            try
            {
                var employee = await FireAsync(who, CancellationToken.None);
                context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.fired", employee }, OfficeJson.Options));
                return 0;
            }
            catch (PluginRpcException failure)
            {
                context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.error", code = failure.Code, message = failure.Message }, OfficeJson.Options));
                return 1;
            }
        });

        var job = new AltaCommand("job", "Prints the job description of an employee, by name or session id; with --stdin, replaces it; with --clear, removes it. The next prompt of its chat runs with the new one.")
        {
            new CommandUsage("Usage: {NAME} <name or session id> [--stdin | --clear]"),
            new HelpOption(),
        };
        var holder = "";
        bool replace = false, clear = false;
        job.Add("<employee>", "The name or the session id of the employee.", value => holder = value?.Trim() ?? "");
        job.Add("stdin", "Read the new job description from stdin.", value => replace = value is not null);
        job.Add("clear", "Remove the job description.", value => clear = value is not null);
        job.Add(async (_, _) =>
        {
            try
            {
                if (replace && clear) throw new PluginRpcException("usage", "Give --stdin or --clear, not both.");
                var employee = replace || clear
                    ? await SetJobAsync(holder, clear ? null : await context.Stdin.ReadToEndAsync(context.CancellationToken), readsHandbook: null, context.CancellationToken)
                    : _state.Find(holder) ?? throw new PluginRpcException("unknown_employee", $"No employee of the office is named '{holder}'.");
                context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.job", name = employee.Name, sessionId = employee.SessionId, job = employee.Instructions }, OfficeJson.Options));
                return 0;
            }
            catch (PluginRpcException failure)
            {
                context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.error", code = failure.Code, message = failure.Message }, OfficeJson.Options));
                return 1;
            }
        });

        var present = new AltaCommand("present", "Prepares a presentation of your work, for the chat of an employee: the slides on stdin, in Markdown or JSON. When the turn ends, the employee shows it to the boss in the meeting room. --check checks the slides without presenting, from any session.")
        {
            new CommandUsage("Usage: {NAME} --stdin [--check]"),
            new HelpOption(),
        };
        bool slidesOnStdin = false, check = false;
        present.Add("stdin", "Read the slides from stdin.", value => slidesOnStdin = value is not null);
        present.Add("check", "Check the slides and print them, without presenting.", value => check = value is not null);
        present.Add(async (_, _) =>
        {
            try
            {
                if (!slidesOnStdin) throw new PluginRpcException("usage", "Give the slides on stdin, with --stdin.");
                var (title, slides) = OfficeSlides.Parse(await context.Stdin.ReadToEndAsync(context.CancellationToken));
                if (check)
                {
                    context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.office.presentation.check", title, slides }, OfficeJson.Options));
                    return 0;
                }

                // The caller is the chat that runs the command: only an employee presents, and only its own work.
                var employee = context.SourceSessionId is { } caller ? _state.EmployeeOf(caller) : null;
                if (employee is null)
                    throw new PluginRpcException("not_an_employee", "Only the chat of an employee of the office presents its work, and this session is not one. `--check` checks slides from any session.");
                var presentation = _state.Present(employee.SessionId, title, slides);
                await SavePresentationsAsync(context.CancellationToken);
                context.Stdout.WriteLine(JsonSerializer.Serialize(new
                {
                    type = "alta.office.presentation", employee = employee.Name, id = presentation.Id, title, slides = slides.Count, pending = true,
                    message = "Ready: when this turn ends, you show it to your boss in the meeting room. Answer in the chat as usual.",
                }, OfficeJson.Options));
                return 0;
            }
            catch (PluginRpcException failure)
            {
                context.Stdout.WriteLine(JsonSerializer.Serialize(new { type = "alta.error", code = failure.Code, message = failure.Message }, OfficeJson.Options));
                return 1;
            }
        });

        var root = new AltaCommand("office", "Office commands.") { new CommandUsage(), new HelpOption() };
        root.Add(open);
        root.Add(layout);
        root.Add(fire);
        root.Add(job);
        root.Add(present);
        return root;
    }

    // The last presentation of each employee is kept between runs: whether it was shown, and to show it again.
    private readonly SemaphoreSlim _savingPresentations = new(1, 1);

    private async ValueTask SavePresentationsAsync(CancellationToken cancellationToken)
    {
        // One write at a time, each of the state as it is then: the last write is the latest state.
        await _savingPresentations.WaitAsync(cancellationToken);
        try
        {
            await Services.State.WriteJsonAsync(PluginStateScope.User, PresentationsKey, _state.Presentations(), cancellationToken);
        }
        finally
        {
            _savingPresentations.Release();
        }
    }

    // ---- Hiring ------------------------------------------------------------------------------------------------------------
    // An employee is a chat of CodeAlta (a global session) on the model the user chose, and a desk of the office.

    private const int MaxJob = 4000;   // the job description goes with every prompt of the chat: a page at most

    // A job description as it is kept: trimmed, null when empty.
    private static string? JobOf(string? text)
    {
        var job = string.IsNullOrWhiteSpace(text) ? null : text.Trim();
        return job?.Length > MaxJob ? throw new PluginRpcException("invalid_job", $"The job description has {MaxJob} characters at most.") : job;
    }

    // The icon of an avatar as it is kept: the kebab-case name of a Lucide icon, null for the initial of the name.
    private static string? IconOf(string? text)
    {
        var icon = string.IsNullOrWhiteSpace(text) ? null : text.Trim();
        return icon is not null && (icon.Length > 64 || !icon.All(c => c is (>= 'a' and <= 'z') or (>= '0' and <= '9') or '-'))
            ? throw new PluginRpcException("invalid_icon", "The icon is the name of a Lucide icon, such as `rocket`.")
            : icon;
    }

    // The color of an avatar as it is kept: #rrggbb in lowercase, null for the color of the shirt.
    private static string? ColorOf(string? text)
    {
        var color = string.IsNullOrWhiteSpace(text) ? null : text.Trim().ToLowerInvariant();
        return color is not null && (color.Length != 7 || color[0] != '#' || !color[1..].All(char.IsAsciiHexDigit))
            ? throw new PluginRpcException("invalid_color", "The color is written #rrggbb.")
            : color;
    }

    // The providers configured in CodeAlta, each with its models and the efforts of each model.
    private async ValueTask<HiringOptions> ReadHiringOptionsAsync(CancellationToken cancellationToken)
    {
        var (_, list) = await AltaAsync(["model", "list"], cancellationToken);
        var refs = list.Where(record => record.TryGetProperty("modelRefs", out _))
            .SelectMany(record => record.GetProperty("modelRefs").EnumerateArray().Select(item => item.GetString()!)).ToList();
        // `model list` gives refs only: `model show` gives the names and the efforts. A model that cannot be read is left out.
        var shown = await Task.WhenAll(refs.Select(async modelRef =>
        {
            var (exitCode, records) = await AltaAsync(["model", "show", modelRef], cancellationToken);
            return exitCode == 0 ? records.FirstOrDefault(record => Text(record, "type") == "alta.model.item") : (JsonElement?)null;
        }));

        var providers = shown.OfType<JsonElement>()
            .GroupBy(model => Text(model, "providerKey")!)
            .Select(group => new HiringProvider(
                group.Key,
                group.Select(model => Text(model, "provider")).FirstOrDefault(name => name is not null) ?? ProviderName(group.Key),
                group.DistinctBy(model => Text(model, "modelId"))
                    .Select(model => new HiringModel(
                        Text(model, "modelId")!,
                        Text(model, "displayName") ?? Text(model, "modelId")!,
                        model.TryGetProperty("supportedReasoningEfforts", out var efforts) ? efforts.EnumerateArray().Select(effort => effort.GetString()!).ToList() : [],
                        Text(model, "defaultReasoningEffort"),
                        model.TryGetProperty("capabilities", out var capabilities) ? Text(capabilities, "modelsDevProviderId") : null))
                    .ToList()))
            .ToList();

        // The model a new session of CodeAlta starts on, chosen first in the form.
        var (_, resolved) = await AltaAsync(["model", "resolve"], cancellationToken);
        var selection = resolved.FirstOrDefault(record => Text(record, "type") == "alta.model.selection");
        var preferred = selection.ValueKind == JsonValueKind.Object && Text(selection, "providerKey") is { } provider && Text(selection, "modelId") is { } model
            ? new HiringChoice(provider, model, Text(selection, "reasoningEffort"))
            : null;
        return new HiringOptions(providers, preferred, await ReadProjectsAsync(cancellationToken));
    }

    // The projects of CodeAlta an employee can be assigned to: those of the space the window shows, not archived.
    private async ValueTask<List<OfficeProject>> ReadProjectsAsync(CancellationToken cancellationToken)
    {
        var (_, records) = await AltaAsync(["project", "list", "--detailed"], cancellationToken);
        return records.Where(record => Text(record, "type") == "alta.project.item" && Text(record, "projectId") is not null && Text(record, "projectPath") is not null)
            .Select(record => new OfficeProject(Text(record, "projectId")!, Text(record, "displayName") ?? Text(record, "name") ?? Text(record, "slug")!, Text(record, "projectPath")!))
            .OrderBy(project => project.Name, StringComparer.CurrentCultureIgnoreCase)
            .ToList();
    }

    private async ValueTask<OfficeEmployee> HireAsync(HireRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim() ?? "";
        if (name.Length is 0 or > 40) throw new PluginRpcException("invalid_name", "The name of the employee has 1 to 40 characters.");
        if (string.IsNullOrWhiteSpace(request.Provider) || string.IsNullOrWhiteSpace(request.Model)) throw new PluginRpcException("invalid_model", "Choose a provider and a model.");
        if (_state.FreeDesk() is null) throw new PluginRpcException("office_full", "Every desk of the office is taken.");
        var wanted = request.ProjectIds ?? [];
        var projects = wanted.Count == 0 ? [] : (await ReadProjectsAsync(cancellationToken)).Where(project => wanted.Contains(project.Id)).ToList();
        if (projects.Count != wanted.Distinct().Count()) throw new PluginRpcException("unknown_project", "A chosen project is no longer a project of CodeAlta.");
        var job = JobOf(request.Instructions);
        var icon = IconOf(request.Icon);
        var color = ColorOf(request.Color);

        List<string> args = ["session", "create", "--global", "--title", name, "--provider", request.Provider, "--model", request.Model];
        if (!string.IsNullOrWhiteSpace(request.Effort)) args.AddRange(["--reasoning", request.Effort]);
        var (exitCode, records) = await AltaAsync(args, cancellationToken, onBehalfOfUser: true);
        var sessionId = records.Select(record => Text(record, "sessionId")).FirstOrDefault(id => id is not null);
        if (exitCode != 0 || sessionId is null)
        {
            var message = records.Select(record => Text(record, "message")).FirstOrDefault(text => text is not null) ?? "The chat of the employee was not created.";
            throw new PluginRpcException("hire_failed", message);
        }

        var employee = _state.Hire(new OfficeEmployee(name, sessionId, "", request.Provider, request.Model, string.IsNullOrWhiteSpace(request.Effort) ? null : request.Effort,
            DateTimeOffset.UtcNow, projects, job, request.ReadsHandbook ?? true, icon, color));
        await Services.State.WriteJsonAsync(PluginStateScope.User, StaffKey, _state.Read().Staff, cancellationToken);
        return employee;
    }

    // The boss rewrites the job description of an employee (null removes it), and says whether it reads the handbook (null: as before).
    private async ValueTask<OfficeEmployee> SetJobAsync(string who, string? text, bool? readsHandbook, CancellationToken cancellationToken)
    {
        var job = JobOf(text);
        var employee = _state.SetJob(who, job, readsHandbook) ?? throw new PluginRpcException("unknown_employee", $"No employee of the office is named '{who}'.");
        await Services.State.WriteJsonAsync(PluginStateScope.User, StaffKey, _state.Read().Staff, cancellationToken);
        return employee;
    }

    // The boss rewrites the employee handbook (empty removes it): the employees who read it get the new one with their next prompt.
    // `applyToAll` ticks "Leer Manual del Empleado" for every employee of the office, whatever each one had.
    private async ValueTask<OfficeHandbook> SaveHandbookAsync(string? text, bool applyToAll, CancellationToken cancellationToken)
    {
        var handbook = string.IsNullOrWhiteSpace(text) ? null : text.Trim();
        if (handbook?.Length > MaxHandbook) throw new PluginRpcException("invalid_handbook", $"The employee handbook has {MaxHandbook} characters at most.");
        await Services.State.WriteJsonAsync(PluginStateScope.User, HandbookKey, new OfficeHandbook(handbook), cancellationToken);
        _handbook = handbook;
        if (applyToAll && _state.AllReadHandbook())
            await Services.State.WriteJsonAsync(PluginStateScope.User, StaffKey, _state.Read().Staff, cancellationToken);
        return new OfficeHandbook(handbook);
    }

    // The card of an employee: its model, its job description, the icon and the color of its avatar. A new provider moves the chat at
    // once (`session set_provider`, refused while it works); the model and the effort go with the next prompt the office sends
    // (`SendChatAsync`), as the composer of CodeAlta does; the job description, the icon and the color apply at once.
    private async ValueTask<OfficeEmployee> UpdateAsync(UpdateRequest request, CancellationToken cancellationToken)
    {
        var employee = Employee(request.SessionId);
        if (string.IsNullOrWhiteSpace(request.Provider) || string.IsNullOrWhiteSpace(request.Model)) throw new PluginRpcException("invalid_model", "Choose a provider and a model.");
        var job = JobOf(request.Instructions);
        var icon = IconOf(request.Icon);
        var color = ColorOf(request.Color);

        if (request.Provider != employee.Provider)
        {
            var (exitCode, records) = await AltaAsync(["session", "set_provider", employee.SessionId, "--provider", request.Provider], cancellationToken, onBehalfOfUser: true);
            if (exitCode != 0)
            {
                var message = records.Select(record => Text(record, "message")).FirstOrDefault(text => text is not null) ?? "The chat of the employee did not change provider.";
                throw new PluginRpcException("update_failed", message);
            }
        }

        var updated = _state.Update(employee with
        {
            Provider = request.Provider, Model = request.Model, Effort = string.IsNullOrWhiteSpace(request.Effort) ? null : request.Effort,
            Instructions = job, Icon = icon, Color = color,
        });
        await Services.State.WriteJsonAsync(PluginStateScope.User, StaffKey, _state.Read().Staff, cancellationToken);
        return updated;
    }

    // Firing: the employee leaves the office and its chat is archived; its history stays, and `alta session restore` brings it back.
    private async ValueTask<OfficeEmployee> FireAsync(string who, CancellationToken cancellationToken)
    {
        var employee = _state.Find(who) ?? throw new PluginRpcException("unknown_employee", $"No employee of the office is named '{who}'.");
        var (exitCode, records) = await AltaAsync(["session", "archive", employee.SessionId], cancellationToken, onBehalfOfUser: true);
        // A chat already gone is no reason to keep the employee.
        if (exitCode != 0 && records.Any(record => Text(record, "code") is { } code && !code.Contains("notFound", StringComparison.OrdinalIgnoreCase)))
        {
            var message = records.Select(record => Text(record, "message")).FirstOrDefault(text => text is not null) ?? "The chat of the employee was not archived.";
            throw new PluginRpcException("fire_failed", message);
        }

        _state.Fire(employee);
        await Services.State.WriteJsonAsync(PluginStateScope.User, StaffKey, _state.Read().Staff, cancellationToken);
        await SavePresentationsAsync(cancellationToken);
        return employee;
    }

    // ---- Talking to an employee ---------------------------------------------------------------------------------------------------
    // The boss talks to an employee in the office: what was said in its chat, and a prompt sent to it as the user's own.

    private const string DelegatedHeader = "[CodeAlta delegated-agent message]";

    private OfficeEmployee Employee(string? sessionId)
        => sessionId is not null && _state.EmployeeOf(sessionId) is { } employee
            ? employee
            : throw new PluginRpcException("unknown_employee", "This chat is not the chat of an employee of the office.");

    // The messages of the chat (the boss's, the employee's, and the summaries its sub-agents sent it), and whether it is working.
    private async ValueTask<ChatView> ReadChatAsync(string? sessionId, CancellationToken cancellationToken)
    {
        var employee = Employee(sessionId);
        var (_, events) = await AltaAsync(["session", "events", employee.SessionId, "--kind", "user.message,assistant.message",
            "--fields", "sequenceNumber,timestamp,kind,content", "--limit", "500"], cancellationToken);
        var messages = new List<ChatMessage>();
        foreach (var record in events.Where(record => Text(record, "type") == "alta.session.event"))
        {
            var text = record.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Array
                ? string.Concat(content.EnumerateArray().Select(part => Text(part, "text"))).Trim()
                : "";
            if (text.Length == 0) continue;
            var role = Text(record, "kind") == "assistant.message" ? "employee" : text.StartsWith(DelegatedHeader, StringComparison.Ordinal) ? "subagent" : "boss";
            var sequence = record.TryGetProperty("sequenceNumber", out var number) && number.TryGetInt64(out var value) ? value : messages.Count;
            DateTimeOffset? at = record.TryGetProperty("timestamp", out var stamp) && stamp.TryGetDateTimeOffset(out var time) ? time : null;
            messages.Add(new ChatMessage(sequence, role, text, at));
        }

        var (_, status) = await AltaAsync(["session", "status", employee.SessionId], cancellationToken);
        return new ChatView(messages, status.Any(IsRunning));
    }

    // A prompt from the boss, recorded as the user's own; queued when the employee is still working on the previous one. It runs on
    // the model and the effort of the employee's card, which the chat keeps from then on.
    private async ValueTask<ChatView> SendChatAsync(ChatSendRequest request, CancellationToken cancellationToken)
    {
        var employee = Employee(request.SessionId);
        var text = request.Text?.Trim() ?? "";
        if (text.Length == 0) throw new PluginRpcException("empty_message", "Write something to send.");
        List<string> args = ["session", "send", employee.SessionId, "--stdin", "--queue-if-busy", "--model", employee.Model];
        if (employee.Effort is not null) args.AddRange(["--reasoning", employee.Effort]);
        var (exitCode, records) = await AltaAsync(args, cancellationToken, onBehalfOfUser: true, stdin: text);
        if (exitCode != 0)
        {
            var message = records.Select(record => Text(record, "message")).FirstOrDefault(line => line is not null) ?? "The message was not sent.";
            throw new PluginRpcException("send_failed", message);
        }

        return await ReadChatAsync(employee.SessionId, cancellationToken);
    }

    // Runs an `alta` command: its exit code and its records.
    private async ValueTask<(int ExitCode, List<JsonElement> Records)> AltaAsync(IReadOnlyList<string> args, CancellationToken cancellationToken,
        bool onBehalfOfUser = false, string? stdin = null)
    {
        var result = await Services.Alta.InvokeAsync(args, stdin, new PluginAltaInvocationOptions { OnBehalfOfUser = onBehalfOfUser }, cancellationToken);
        var records = new List<JsonElement>();
        foreach (var line in result.TranscriptJsonl.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            using var document = JsonDocument.Parse(line);
            records.Add(document.RootElement.Clone());
        }

        return (result.ExitCode, records);
    }

    // A name for a provider whose models do not give one: its id in words, "grok-build" as "Grok Build".
    private static string ProviderName(string id)
        => string.Join(' ', id.Split('-', StringSplitOptions.RemoveEmptyEntries)
            .Select(word => word.Length <= 3 ? word.ToUpperInvariant() : char.ToUpperInvariant(word[0]) + word[1..]));

    private static string? Text(JsonElement record, string property)
        => record.ValueKind == JsonValueKind.Object && record.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    public sealed record GetOffice;

    public sealed record WatchOffice;

    public sealed record GetHiring;

    public sealed record ChatRequest(string? SessionId);

    public sealed record ChatSendRequest(string? SessionId, string? Text);

    /// <summary>The boss saw the presentation <paramref name="Id"/> of an employee: it is no longer offered.</summary>
    public sealed record ShownRequest(string? SessionId, string? Id);

    /// <summary>A new job description for an employee (empty removes it), and whether it reads the handbook (null: as before).</summary>
    public sealed record JobRequest(string? SessionId, string? Text, bool? ReadsHandbook = null);

    public sealed record GetHandbook;

    /// <summary>The employee handbook: one text for all the employees; null when none is written.</summary>
    public sealed record OfficeHandbook(string? Text);

    /// <summary>A new employee handbook (empty removes it), and whether every employee of the office reads it from now on.</summary>
    public sealed record HandbookRequest(string? Text, bool ApplyToAll = false);

    /// <summary>The chat of an employee: its messages, and whether the employee is working on a prompt.</summary>
    public sealed record ChatView(IReadOnlyList<ChatMessage> Messages, bool Running);

    /// <summary>A message: <paramref name="Role"/> is <c>boss</c>, <c>employee</c> or <c>subagent</c> (a summary a sub-agent sent).</summary>
    public sealed record ChatMessage(long Sequence, string Role, string Text, DateTimeOffset? At);

    /// <summary>What the hiring form offers: the providers configured in CodeAlta and their models.</summary>
    public sealed record HiringOptions(IReadOnlyList<HiringProvider> Providers, HiringChoice? Preferred, IReadOnlyList<OfficeProject> Projects);

    /// <summary>A provider, a model and an effort: the model CodeAlta starts a new session on.</summary>
    public sealed record HiringChoice(string Provider, string Model, string? Effort);

    public sealed record HiringProvider(string Id, string Name, IReadOnlyList<HiringModel> Models);

    /// <summary>
    /// A model, the reasoning efforts it supports, the one it uses when none is chosen, and the brand of its maker (<c>anthropic</c>,
    /// <c>openai</c>, <c>xai</c>…) for its logo.
    /// </summary>
    public sealed record HiringModel(string Id, string Name, IReadOnlyList<string> Efforts, string? DefaultEffort, string? Brand);

    /// <summary>
    /// A hire asked by the form. <paramref name="Effort"/> empty keeps the default effort of the model; <paramref name="ProjectIds"/> are
    /// the projects of CodeAlta assigned to the employee, none or several; <paramref name="Icon"/> and <paramref name="Color"/> are those of
    /// its avatar, as in <see cref="UpdateRequest"/>.
    /// </summary>
    public sealed record HireRequest(string? Name, string? Provider, string? Model, string? Effort, IReadOnlyList<string>? ProjectIds, string? Instructions = null,
        bool? ReadsHandbook = null, string? Icon = null, string? Color = null);

    /// <summary>
    /// The card of an employee, saved: its model, its job description (<paramref name="Instructions"/>, empty for none), the Lucide icon of its
    /// avatar (empty: its initial) and its color (<c>#rrggbb</c>, empty: the color of its shirt).
    /// </summary>
    public sealed record UpdateRequest(string? SessionId, string? Provider, string? Model, string? Effort, string? Instructions, string? Icon, string? Color = null);

    /// <summary>
    /// What the canvas draws: the layout, who sits where, and the revision that changes with them; which employees work
    /// (<paramref name="Busy"/>) and which have an answer not read yet (<paramref name="Unread"/>), by session id, and the sub-agents
    /// of the staff seen at work since the plugin started (<paramref name="SubAgents"/>), which change without a new revision, and the
    /// last presentation of each employee (<paramref name="Presentations"/>), pending until the boss saw it.
    /// </summary>
    public sealed record OfficeSnapshot(int Revision, OfficeLayout Layout, IReadOnlyList<OfficeEmployee> Staff, IReadOnlyList<string> Busy, IReadOnlyList<string> Unread,
        IReadOnlyList<OfficeSubAgent> SubAgents, IReadOnlyList<OfficePresentation> Presentations);

    /// <summary>What the metadata of an event tells of its session: its parent, and the model it runs on.</summary>
    private sealed record SessionFacts(string? ParentSessionId, string? Provider, string? Model);

    // The state of the office, and the streams that follow it: the layout and the staff.
    private sealed class OfficeState(OfficeLayout layout)
    {
        private readonly Lock _gate = new();
        private readonly List<Channel<OfficeSnapshot>> _watchers = [];
        private readonly OfficeLayout _layout = layout;
        private List<OfficeEmployee> _staff = [];
        private readonly HashSet<string> _busy = [];
        private readonly HashSet<string> _unread = [];
        // Every session under the chats of the staff (by session id), and those of them seen at work since the plugin started, which
        // the canvas gets: the others only tell whose a deeper session is. Strangers are the sessions known not to be of the office.
        private readonly Dictionary<string, OfficeSubAgent> _subAgents = [];
        private readonly List<string> _seen = [];
        private readonly HashSet<string> _strangers = [];
        private readonly Dictionary<string, OfficePresentation> _presentations = [];   // by the session of the employee: its last one
        private int _revision = 1;

        public void Load(List<OfficeEmployee> staff)
        {
            // A desk the layout no longer has, or one taken twice, sends its employee to the next free desk.
            lock (_gate)
            {
                _staff = [];
                foreach (var employee in staff)
                {
                    var desk = IsFree(employee.DeskId) ? employee.DeskId : FreeDeskLocked();
                    if (desk is not null) _staff.Add(employee with { DeskId = desk });
                }
            }
        }

        public OfficeSnapshot Read()
        {
            lock (_gate) return Snapshot();
        }

        // An employee or a sub-agent starts or stops working; an employee that stops at the end of a turn has an answer to read.
        // True when a presentation stopped pending: an employee that starts a new turn before the boss saw its presentation does not
        // offer it after that turn (the boss moved on), but keeps it to be seen again.
        public bool SetBusy(string? sessionId, bool busy, bool turnEnded)
        {
            if (sessionId is null) return false;
            lock (_gate)
            {
                if (_subAgents.TryGetValue(sessionId, out var sub))
                {
                    if (sub.Running == busy) return false;
                    _subAgents[sessionId] = sub with { Running = busy };
                    if (busy && !_seen.Contains(sessionId)) _seen.Add(sessionId);
                    Publish();
                    return false;
                }

                if (!_staff.Exists(employee => employee.SessionId == sessionId)) return false;
                if (!(busy ? _busy.Add(sessionId) : _busy.Remove(sessionId))) return false;
                if (!busy && turnEnded) _unread.Add(sessionId);
                var dropped = busy && _presentations.TryGetValue(sessionId, out var waiting) && waiting.Pending;
                if (dropped) _presentations[sessionId] = _presentations[sessionId] with { Pending = false };
                Publish();
                return dropped;
            }
        }

        public void LoadPresentations(List<OfficePresentation> saved)
        {
            lock (_gate)
            {
                foreach (var presentation in saved.Where(p => _staff.Exists(employee => employee.SessionId == p.SessionId)))
                    _presentations[presentation.SessionId] = presentation;
            }
        }

        public List<OfficePresentation> Presentations()
        {
            lock (_gate) return [.. _presentations.Values];
        }

        // An employee prepared a presentation: it replaces its last one, and waits for the end of its turn to be shown.
        public OfficePresentation Present(string sessionId, string title, IReadOnlyList<OfficeSlide> slides)
        {
            lock (_gate)
            {
                var presentation = new OfficePresentation(Guid.NewGuid().ToString("N")[..12], sessionId, title, slides, DateTimeOffset.UtcNow, Pending: true);
                _presentations[sessionId] = presentation;
                Publish();
                return presentation;
            }
        }

        // The boss saw a presentation: it is no longer offered (a reload does not start it again).
        public bool MarkShown(string sessionId, string id)
        {
            lock (_gate)
            {
                if (!_presentations.TryGetValue(sessionId, out var presentation) || presentation.Id != id || !presentation.Pending) return false;
                _presentations[sessionId] = presentation with { Pending = false };
                Publish();
                return true;
            }
        }

        // A session of an event: true when it is to be read in the background, because it just became a sub-agent (its title and the
        // maker of its model are not in the event) or because the event did not say its parent. A session is judged once.
        public bool Observe(string? sessionId, SessionFacts? facts)
        {
            if (sessionId is null) return false;
            lock (_gate)
            {
                if (_subAgents.ContainsKey(sessionId) || _strangers.Contains(sessionId) || _staff.Exists(employee => employee.SessionId == sessionId)) return false;
                if (facts is null)
                {
                    _strangers.Add(sessionId);   // until the background read finds its parent
                    return true;
                }

                if (OwnerLocked(facts.ParentSessionId) is not { } owner)
                {
                    _strangers.Add(sessionId);
                    return false;
                }

                _subAgents[sessionId] = new OfficeSubAgent(sessionId, owner, "", facts.Provider, facts.Model, null, false);
                return true;
            }
        }

        public bool IsSubAgent(string sessionId)
        {
            lock (_gate) return _subAgents.ContainsKey(sessionId);
        }

        // What the background read of a session found: the details of a sub-agent, or a session the event did not place whose parent is
        // of the office. Whether it works is the events' to say, but for a session they had not placed.
        public void Learn(string sessionId, string? parentId, string title, string? provider, string? model, string? brand, bool running)
        {
            lock (_gate)
            {
                if (_subAgents.TryGetValue(sessionId, out var known))
                {
                    var next = known with { Title = title, Provider = provider ?? known.Provider, Model = model ?? known.Model, Brand = brand ?? known.Brand };
                    if (next == known) return;
                    _subAgents[sessionId] = next;
                }
                else
                {
                    if (OwnerLocked(parentId) is not { } owner) return;
                    _strangers.Remove(sessionId);
                    _subAgents[sessionId] = new OfficeSubAgent(sessionId, owner, title, provider, model, brand, running);
                    if (running) _seen.Add(sessionId);
                }

                if (_seen.Contains(sessionId)) Publish();
            }
        }

        // The sub-agents that existed when the plugin started; one the events know already keeps what they said of it.
        public void AddSubAgents(IEnumerable<OfficeSubAgent> found)
        {
            lock (_gate)
            {
                var changed = false;
                foreach (var sub in found)
                {
                    if (_subAgents.ContainsKey(sub.SessionId) || !_staff.Exists(employee => employee.SessionId == sub.EmployeeId)) continue;
                    _strangers.Remove(sub.SessionId);
                    _subAgents[sub.SessionId] = sub;
                    if (!sub.Running) continue;
                    _seen.Add(sub.SessionId);
                    changed = true;
                }

                if (changed) Publish();
            }
        }

        // The employee a session works for: itself for the chat of an employee, else the employee of the sub-agent.
        private string? OwnerLocked(string? sessionId)
            => sessionId is null ? null
                : _staff.Exists(employee => employee.SessionId == sessionId) ? sessionId
                : _subAgents.TryGetValue(sessionId, out var sub) ? sub.EmployeeId
                : null;

        // The boss opened the chat of an employee in the office: its answer is read.
        public bool Seen(string sessionId)
        {
            lock (_gate)
            {
                if (!_unread.Remove(sessionId)) return false;
                Publish();
                return true;
            }
        }

        public string? FreeDesk()
        {
            lock (_gate) return FreeDeskLocked();
        }

        public OfficeEmployee? EmployeeOf(string sessionId)
        {
            lock (_gate) return _staff.Find(employee => employee.SessionId == sessionId);
        }

        // An employee by session id, or by name (case ignored).
        public OfficeEmployee? Find(string who)
        {
            lock (_gate)
                return _staff.Find(employee => employee.SessionId == who) ?? _staff.Find(employee => string.Equals(employee.Name, who, StringComparison.CurrentCultureIgnoreCase));
        }

        public void Fire(OfficeEmployee employee)
        {
            lock (_gate)
            {
                _staff = _staff.Where(other => other.SessionId != employee.SessionId).ToList();
                _busy.Remove(employee.SessionId);
                _unread.Remove(employee.SessionId);
                _presentations.Remove(employee.SessionId);
                // Its sub-agents leave with it; their sessions are strangers to the office from now on.
                foreach (var sub in _subAgents.Values.Where(sub => sub.EmployeeId == employee.SessionId).ToList())
                {
                    _subAgents.Remove(sub.SessionId);
                    _seen.Remove(sub.SessionId);
                    _strangers.Add(sub.SessionId);
                }

                _revision++;
                Publish();
            }
        }

        // The job description of an employee, by session id or name, changed, and whether it reads the handbook (null: as before);
        // null when there is no such employee.
        public OfficeEmployee? SetJob(string who, string? job, bool? readsHandbook)
        {
            lock (_gate)
            {
                var index = _staff.FindIndex(employee => employee.SessionId == who);
                if (index < 0) index = _staff.FindIndex(employee => string.Equals(employee.Name, who, StringComparison.CurrentCultureIgnoreCase));
                if (index < 0) return null;
                var employee = _staff[index] with { Instructions = job, ReadsHandbook = readsHandbook ?? _staff[index].ReadsHandbook };
                _staff = [.. _staff.Select((other, at) => at == index ? employee : other)];
                _revision++;
                Publish();
                return employee;
            }
        }

        // Every employee reads the handbook from now on; false when all of them already did.
        public bool AllReadHandbook()
        {
            lock (_gate)
            {
                if (_staff.All(employee => employee.ReadsHandbook)) return false;
                _staff = [.. _staff.Select(employee => employee with { ReadsHandbook = true })];
                _revision++;
                Publish();
                return true;
            }
        }

        // The card of an employee changed: same desk, same chat.
        public OfficeEmployee Update(OfficeEmployee updated)
        {
            lock (_gate)
            {
                var known = _staff.Find(employee => employee.SessionId == updated.SessionId)
                    ?? throw new PluginRpcException("unknown_employee", "This employee no longer works in the office.");
                updated = updated with { DeskId = known.DeskId };
                _staff = _staff.Select(employee => employee == known ? updated : employee).ToList();
                _revision++;
                Publish();
            }

            return updated;
        }

        // The employee takes the first free desk, whatever desk it was given.
        public OfficeEmployee Hire(OfficeEmployee hired)
        {
            OfficeEmployee employee;
            lock (_gate)
            {
                var desk = FreeDeskLocked() ?? throw new PluginRpcException("office_full", "Every desk of the office is taken.");
                employee = hired with { DeskId = desk };
                _staff = [.. _staff, employee];
                _revision++;
                Publish();
            }

            return employee;
        }

        // Sends the office as it is now to every watcher; called under the lock.
        private void Publish()
        {
            var snapshot = Snapshot();
            foreach (var watcher in _watchers) watcher.Writer.TryWrite(snapshot);
        }

        private OfficeSnapshot Snapshot() => new(_revision, _layout, _staff.ToList(), _busy.ToList(), _unread.ToList(), _seen.Select(id => _subAgents[id]).ToList(),
            _presentations.Values.ToList());

        // The desks of the staff, in the order of the layout; the lead's desk is the user's.
        private string? FreeDeskLocked() => _layout.Desks.Select(desk => desk.Id).FirstOrDefault(id => id != "desk-lead" && IsFree(id));

        private bool IsFree(string deskId) => _layout.Desks.Any(desk => desk.Id == deskId) && _staff.All(employee => employee.DeskId != deskId);

        public string Describe()
        {
            var snapshot = Read();
            var text = new StringBuilder($"# {snapshot.Layout.Name}\n\n");
            foreach (var room in snapshot.Layout.Rooms)
            {
                var desks = snapshot.Layout.Desks.Where(desk => desk.Room == room.Id).ToList();
                var taken = snapshot.Staff.Count(employee => desks.Any(desk => desk.Id == employee.DeskId));
                text.Append($"- **{room.Name}** ({room.Kind}): {room.Width}×{room.Depth} tiles");
                text.Append(desks.Count == 0 ? "\n" : $", {desks.Count} desks, {desks.Count - taken} free\n");
            }

            if (snapshot.Staff.Count > 0)
            {
                text.Append("\n## Staff\n\n");
                foreach (var employee in snapshot.Staff)
                {
                    var projects = employee.Projects is { Count: > 0 } list ? string.Join(", ", list.Select(project => project.Name)) : "no project";
                    var instructions = (string.IsNullOrWhiteSpace(employee.Instructions) ? "" : ", with a job description") + (employee.ReadsHandbook ? ", reads the handbook" : "")
                        + (snapshot.Presentations.Any(p => p.SessionId == employee.SessionId && p.Pending) ? ", a presentation to show" : "");
                    text.Append($"- **{employee.Name}** at `{employee.DeskId}`: {employee.Provider}:{employee.Model}{(employee.Effort is null ? "" : "@" + employee.Effort)}, {projects}{instructions}, session `{employee.SessionId}`\n");
                }
            }

            var working = snapshot.SubAgents.Where(sub => sub.Running).ToList();
            if (working.Count > 0)
            {
                text.Append("\n## Sub-agents at work\n\n");
                foreach (var sub in working)
                {
                    var employee = snapshot.Staff.FirstOrDefault(employee => employee.SessionId == sub.EmployeeId)?.Name ?? sub.EmployeeId;
                    text.Append($"- **{(sub.Title.Length > 0 ? sub.Title : "untitled")}** for {employee}: {sub.Provider}:{sub.Model}{(sub.Brand is null ? "" : $" ({sub.Brand})")}, session `{sub.SessionId}`\n");
                }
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
                channel.Writer.TryWrite(Snapshot());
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
/// <paramref name="SeatY"/> are the center of the chair. The desks of one <paramref name="Table"/> stand together: the sub-agents of an
/// employee sit at the free desks of its table.
/// </summary>
public sealed record OfficeDesk(string Id, string Room, double X, double Y, double Width, double Depth, string Facing, double SeatX, double SeatY, string Table);

/// <summary>
/// An employee: a chat of CodeAlta (<paramref name="SessionId"/>, a global session titled with the name) on a model, sitting at a desk,
/// the projects of CodeAlta it works on (null for an employee saved before projects were assigned: none), and the description of its
/// job the boss wrote, when hiring it or since (<paramref name="Instructions"/>; null: none, also for an employee saved before there were any),
/// and whether it reads the employee handbook (true also for an employee saved before there was one).
/// <paramref name="Effort"/> is null when the model keeps its default reasoning effort; <paramref name="Icon"/> is the Lucide icon of
/// its avatar, null for its initial, and <paramref name="Color"/> the color of its avatar (<c>#rrggbb</c>), null for its shirt's.
/// </summary>
public sealed record OfficeEmployee(string Name, string SessionId, string DeskId, string Provider, string Model, string? Effort, DateTimeOffset HiredAt,
    IReadOnlyList<OfficeProject>? Projects = null, string? Instructions = null, bool ReadsHandbook = true, string? Icon = null, string? Color = null);

/// <summary>
/// A sub-agent of an employee: a session its chat created, or one of theirs (<paramref name="EmployeeId"/> is the session of that
/// chat), on a model of its own; <paramref name="Brand"/> is the maker of that model (<c>anthropic</c>, <c>openai</c>…, null until
/// read), and <paramref name="Running"/> whether it works on a prompt.
/// </summary>
public sealed record OfficeSubAgent(string SessionId, string EmployeeId, string Title, string? Provider, string? Model, string? Brand, bool Running);

/// <summary>A project of CodeAlta: its id, its name and its folder.</summary>
public sealed record OfficeProject(string Id, string Name, string Path);

/// <summary>
/// The last presentation an employee prepared (<c>alta office present</c>): its title and slides. <paramref name="Pending"/> while the
/// boss has not seen it and it was made in the employee's last turn: the office offers it when that turn ends.
/// </summary>
public sealed record OfficePresentation(string Id, string SessionId, string Title, IReadOnlyList<OfficeSlide> Slides, DateTimeOffset CreatedAt, bool Pending);

/// <summary>
/// A slide: its heading, short bullets, and optionally one big figure with its caption, a quote and a short block of code.
/// </summary>
public sealed record OfficeSlide(string Heading, IReadOnlyList<string> Bullets, string? Big = null, string? Caption = null, string? Quote = null, string? Code = null);

// The slides an employee writes, in Markdown (`# title`, `## heading`, `- bullet`, `**figure** caption`, `> quote`, a fenced block of
// code) or in JSON ({ title, slides: [{ heading, bullets, big, caption, quote, code }] }), checked against limits that keep a slide
// readable on the wall screen and in the panel of the office: a refusal says which slide and what to change.
internal static class OfficeSlides
{
    private const int MaxText = 20000, MaxSlides = 12, MaxTitle = 120, MaxHeading = 100, MaxBullets = 6, MaxBullet = 200;
    private const int MaxBig = 16, MaxCaption = 100, MaxQuote = 240, MaxCodeLines = 10, MaxCodeLine = 100;

    private sealed record Input(string? Title, List<SlideInput>? Slides);

    private sealed record SlideInput(string? Heading, List<string>? Bullets, string? Big, string? Caption, string? Quote, string? Code);

    public static (string Title, IReadOnlyList<OfficeSlide> Slides) Parse(string text)
    {
        text = text.Trim();
        if (text.Length == 0) throw Invalid("No slides on stdin: write a `# title`, then a `## heading` for each slide.");
        if (text.Length > MaxText) throw Invalid($"The presentation has {MaxText} characters at most.");
        var (title, slides) = text.StartsWith('{') ? FromJson(text) : FromMarkdown(text);
        return Check(title, slides);
    }

    private static (string? Title, List<SlideInput> Slides) FromJson(string text)
    {
        Input? input;
        try
        {
            input = JsonSerializer.Deserialize<Input>(text, OfficeJson.Options);
        }
        catch (JsonException failure)
        {
            throw Invalid($"The JSON of the slides does not read: {failure.Message}");
        }

        return (input?.Title, input?.Slides ?? []);
    }

    private static (string? Title, List<SlideInput> Slides) FromMarkdown(string text)
    {
        string? title = null;
        var slides = new List<SlideInput>();
        SlideInput? slide = null;
        List<string>? code = null;
        foreach (var raw in text.Split('\n'))
        {
            var line = raw.TrimEnd('\r');
            var trimmed = line.Trim();
            if (code is not null)
            {
                if (trimmed.StartsWith("```", StringComparison.Ordinal))
                {
                    slides[^1] = slide = slide! with { Code = string.Join('\n', code) };
                    code = null;
                }
                else code.Add(line);
                continue;
            }

            if (trimmed.Length == 0) continue;
            if (trimmed.StartsWith("```", StringComparison.Ordinal))
            {
                if (slide is null) throw Invalid("A block of code comes before the first slide: start each slide with `## heading`.");
                code = [];
                continue;
            }

            if (trimmed.StartsWith('#'))
            {
                var heading = trimmed.TrimStart('#').Trim();
                // The first `# ` is the title; every other heading starts a slide.
                if (title is null && slide is null && trimmed.StartsWith("# ", StringComparison.Ordinal)) title = heading;
                else slides.Add(slide = new SlideInput(heading, [], null, null, null, null));
                continue;
            }

            if (slide is null) throw Invalid($"\"{Short(trimmed)}\" comes before the first slide: start each slide with `## heading`.");
            if (trimmed.StartsWith('>'))
            {
                var quote = trimmed.TrimStart('>').Trim();
                slides[^1] = slide = slide with { Quote = slide.Quote is null ? quote : $"{slide.Quote} {quote}" };
            }
            else if (slide.Big is null && FigureOf(trimmed) is { } figure)
            {
                slides[^1] = slide = slide with { Big = figure.Big, Caption = figure.Caption.Length == 0 ? null : figure.Caption };
            }
            else
            {
                slide.Bullets!.Add(BulletOf(trimmed));
            }
        }

        if (code is not null) throw Invalid("A block of code is not closed with ```.");
        return (title, slides);
    }

    // `**+38%** faster builds`: a line that starts with a short bold text is a figure and its caption.
    private static (string Big, string Caption)? FigureOf(string line)
    {
        if (!line.StartsWith("**", StringComparison.Ordinal)) return null;
        var end = line.IndexOf("**", 2, StringComparison.Ordinal);
        if (end <= 2 || end - 2 > MaxBig) return null;
        return (line[2..end].Trim(), line[(end + 2)..].Trim().TrimStart('-', '–', '—', ':').Trim());
    }

    private static string BulletOf(string line)
    {
        if (line.Length > 1 && line[0] is '-' or '*' or '+' && line[1] == ' ') return line[2..].Trim();
        var dot = line.IndexOf(". ", StringComparison.Ordinal);
        return dot is > 0 and <= 3 && line[..dot].All(char.IsAsciiDigit) ? line[(dot + 2)..].Trim() : line;
    }

    private static (string Title, IReadOnlyList<OfficeSlide> Slides) Check(string? title, List<SlideInput> input)
    {
        title = title?.Trim();
        if (string.IsNullOrEmpty(title)) throw Invalid("Give the presentation a title: a first line `# title` (in JSON, `title`).");
        if (title.Length > MaxTitle) throw Invalid($"The title has {MaxTitle} characters at most.");
        if (input.Count == 0) throw Invalid("No slides: start each slide with `## heading` (3 to 8 slides read best).");
        if (input.Count > MaxSlides) throw Invalid($"A presentation has {MaxSlides} slides at most (3 to 8 read best); this one has {input.Count}.");
        var slides = new List<OfficeSlide>();
        for (var i = 0; i < input.Count; i++)
        {
            var s = input[i];
            var which = $"Slide {i + 1}";
            var heading = s.Heading?.Trim();
            if (string.IsNullOrEmpty(heading)) throw Invalid($"{which} has no heading.");
            if (heading.Length > MaxHeading) throw Invalid($"{which}: the heading has {MaxHeading} characters at most.");
            var bullets = (s.Bullets ?? []).Select(b => b?.Trim() ?? "").Where(b => b.Length > 0).ToList();
            if (bullets.Count > MaxBullets) throw Invalid($"{which} has {bullets.Count} bullets: {MaxBullets} at most (2 to 5 read best); split it in two slides.");
            if (bullets.FirstOrDefault(b => b.Length > MaxBullet) is { } longOne) throw Invalid($"{which}: \"{Short(longOne)}\" is too long, {MaxBullet} characters at most for a bullet.");
            var big = Optional(s.Big);
            if (big?.Length > MaxBig) throw Invalid($"{which}: the figure has {MaxBig} characters at most, such as `+38%` or `3×`.");
            var caption = Optional(s.Caption);
            if (caption?.Length > MaxCaption) throw Invalid($"{which}: the caption of the figure has {MaxCaption} characters at most.");
            var quote = Optional(s.Quote);
            if (quote?.Length > MaxQuote) throw Invalid($"{which}: the quote has {MaxQuote} characters at most.");
            var code = string.IsNullOrWhiteSpace(s.Code) ? null : s.Code.Trim('\n', '\r');
            if (code is not null)
            {
                var lines = code.Split('\n');
                if (lines.Length > MaxCodeLines) throw Invalid($"{which}: the code has {MaxCodeLines} lines at most (6 read best).");
                if (lines.Any(line => line.TrimEnd().Length > MaxCodeLine)) throw Invalid($"{which}: a line of code has {MaxCodeLine} characters at most.");
            }

            slides.Add(new OfficeSlide(heading, bullets, big, big is null ? null : caption, quote, code));
        }

        return (title, slides);
    }

    private static string? Optional(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    private static string Short(string text) => text.Length <= 40 ? text : text[..40] + "…";

    private static PluginRpcException Invalid(string message) => new("invalid_slides", message);
}

internal static class OfficeLayouts
{
    public static OfficeLayout Default()
    {
        OfficeRoom[] rooms =
        [
            new("open", "Open space", "workspace", "wood", 0, 0, 14, 10),
            new("meeting", "Meeting room", "meeting", "carpet", 14, 0, 8, 6),
            new("lead", "Lead's office", "office", "carpet", 14, 6, 8, 4),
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
        // Four tables of four desks in the open space: two desks face the back wall, two face the camera.
        var tables = new[] { (1.0, 2.0), (7.0, 2.0), (1.0, 6.5), (7.0, 6.5) };
        for (var table = 0; table < tables.Length; table++)
        {
            var (tableX, tableY) = tables[table];
            for (var column = 0; column < 2; column++)
            {
                var x = tableX + column * 2;
                desks.Add(Desk($"desk-{desks.Count + 1}", "open", x, tableY, "s", $"table-{table + 1}"));
                desks.Add(Desk($"desk-{desks.Count + 1}", "open", x, tableY + 1, "n", $"table-{table + 1}"));
            }
        }

        desks.Add(Desk("desk-lead", "lead", 17.5, 7.4, "s", "lead"));

        var furniture = new List<OfficeFurniture>
        {
            // Open space
            new("open-shelf", "bookshelf", 11.4, 0.08, 2, 0.45),
            new("open-plant-1", "plant", 0.25, 0.25, 0.6, 0.6),
            new("open-plant-2", "plant", 13.2, 9.2, 0.6, 0.6),
            new("open-cooler", "water-cooler", 12.6, 3.4, 0.5, 0.5),
            new("open-printer", "printer", 12.3, 5.6, 0.9, 0.7, "w"),
            // On the back walls, between the windows: a clock, framed pictures and a poster.
            new("open-clock", "wall-clock", 3.2, 0.06, 0.6, 0.04),
            new("open-frame-1", "frame", 6.2, 0.06, 0.6, 0.04),
            new("open-frame-2", "frame", 9.25, 0.06, 0.55, 0.04),
            new("open-poster", "poster", 0.06, 3.15, 0.04, 0.7, "e"),
            new("open-frame-3", "frame", 0.06, 6.2, 0.04, 0.6, "e"),

            // Meeting room
            new("meeting-table", "meeting-table", 16, 2, 4, 2),
            new("meeting-board", "whiteboard", 16.5, 0.08, 3, 0.1),
            new("meeting-tv", "tv", 19.9, 0.06, 1.6, 0.04),
            new("meeting-plant", "plant", 21.2, 5.2, 0.6, 0.6),

            // Lead's office
            new("lead-shelf", "bookshelf", 14.4, 6.1, 2, 0.45),
            new("lead-rug", "rug", 16.6, 7.0, 3.8, 2.6),
            new("lead-sofa", "sofa", 20.9, 6.8, 0.9, 2.2, "w"),
            new("lead-plant", "plant", 14.3, 9.2, 0.6, 0.6),
            new("lead-lamp", "floor-lamp", 21.3, 9.3, 0.4, 0.4),

            // Kitchen
            new("kitchen-rug", "rug", 2.5, 10.9, 3.2, 3.4),
            new("kitchen-clock", "wall-clock", 0.06, 10.15, 0.04, 0.5, "e"),
            new("kitchen-lamp", "floor-lamp", 7.45, 15.35, 0.4, 0.4),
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
            new("lobby-lamp", "floor-lamp", 11.75, 15.3, 0.4, 0.4),
            new("lobby-plant-1", "plant", 8.3, 15.3, 0.5, 0.5),
            new("lobby-plant-2", "plant", 21.3, 15.3, 0.5, 0.5),
            new("lobby-plant-3", "plant", 21.3, 10.3, 0.5, 0.5),
            new("lobby-vacuum-dock", "vacuum-dock", 20.3, 10.12, 0.45, 0.25),

            // The cat's bed, in a quiet corner of the kitchen.
            new("kitchen-pet-bed", "pet-bed", 6.5, 11.3, 0.7, 0.55),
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
    private static OfficeDesk Desk(string id, string room, double x, double y, string facing, string table) => facing switch
    {
        "n" => new(id, room, x, y, 2, 1, facing, x + 1, y + 1.45, table),
        "s" => new(id, room, x, y, 2, 1, facing, x + 1, y - 0.45, table),
        "w" => new(id, room, x, y, 1, 2, facing, x + 1.45, y + 1, table),
        "e" => new(id, room, x, y, 1, 2, facing, x - 0.45, y + 1, table),
        _ => throw new ArgumentOutOfRangeException(nameof(facing), facing, "A desk faces n, s, w or e."),
    };
}
