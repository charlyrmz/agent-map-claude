# Agent map for Claude Code

[Español](README.md) · **English**

<img src="docs/icono.svg" alt="Pixel art crab holding a map" width="128">

A Claude Code mod that adds a side panel showing agentic work **live**: what the main agent
is doing, which tools it uses, which subagents it launches, which model each one runs on,
when they report back and what goes into the session log. It also applies **model rules**
when each subagent starts: Opus plans and reviews, Sonnet codes and Haiku explores.

**Stack:** TypeScript · Claude Code mod API (function hooks), 2.1.330+ · animated SVG (SMIL)
· `claude plugin test` · GitHub Actions

> Unofficial personal project, not affiliated with or endorsed by Anthropic. Claude and
> Claude Code are trademarks of Anthropic.

![The agent map in English, with four subagents](docs/mapa_agentes_en.png)

The map in English, drawn from a simulated session (sample events sent through the mod's
test engine): three `Explore` agents and one `general-purpose` agent in the background.
Each card shows its model and where it came from: requested at launch or set by one of the
mod's rules. The [animated version](docs/mapa_agentes.gif), recorded in a real session,
shows the Spanish interface.

## What you see

- **Orchestrator:** its model, what it is doing now, effort and how much context is used.
- **Tools:** how many times the orchestrator called each one.
- **Available agents:** the subagent types this session can launch, and how often each was
  invoked.
- **Agents running:** one card per subagent, with its model, why it got that model, its
  task, elapsed time and how it ended.
- **Advisor:** how many times it was consulted and by whom.
- **Project history:** sessions, tool calls and most used subagents, per Git repository.
- **Session log:** launches, hand-backs and any internal error of the mod.

The desktop app shows the animated map; the terminal shows the same sections as text.

## Install

From a Claude Code session in a terminal:

```
/plugin install mapa-agentes --marketplace charlyrmz/agent-map-claude
```

Answer `y` to add the marketplace and choose the user scope. From a shell:

```
claude plugin install mapa-agentes --marketplace charlyrmz/agent-map-claude
```

In the desktop app: **+** next to the prompt box → **Plugins** → **Add marketplace** with
`charlyrmz/agent-map-claude` → **Add plugin**.

The panel opens by itself when the session starts; `/mapa-agentes` opens it again.

**Requirements:** Claude Code 2.1.330 or later. Git is optional: without it, the history
is kept per folder instead of per repository.

## Update

From a shell:

```
claude plugin marketplace update agent-map-claude
claude plugin update mapa-agentes@agent-map-claude
```

Claude Code only replaces the installed copy when the plugin's version number changes.
What changed in each version is in [CHANGELOG.md](CHANGELOG.md) (in Spanish).

## Language

The panel speaks Spanish and English. Choose with the `idioma` option in `/config`
(`auto`, `es` or `en`), or with the command:

```
/mapa-agentes en      # English
/mapa-agentes es      # Spanish
/mapa-agentes auto    # automatic (default)
```

The command saves the choice in `/config`, as if you had picked it there. With `auto`, the
panel follows Claude Code's `language` setting (free text such as `english` or
`Mexican Spanish`); if it is not set, it follows the system locale; if neither is Spanish,
it uses English.

## Model rules

This is the only thing the mod changes in your session, and it is **on by default**:

| Subagent type | Model |
|---|---|
| Plan, analyze, review (`Plan`, `*-reviewer`…) | Opus |
| Read and explore (`Explore`, `web-fetch`…) | Haiku |
| Everything else | Sonnet |

The rules apply to built-in agents and to your own (`~/.claude/agents`, `.claude/agents`).
A model you ask for explicitly when launching an agent always wins, and agents from other
plugins keep the model their author chose. Forks always keep the session's model. Fable is
never chosen by default, because it costs more: ask for it, assign it or make it the default
family.

Change the rules in `/config`:

| Option | Default | What it does |
|---|---|---|
| `reglas_activas` | on | turn it off and the mod only observes: it changes no model |
| `asignaciones` | empty | a fixed model per type, e.g. `implementer=haiku, reviewer=opus`; it takes priority over the rules and also applies to agents from other plugins |
| `familia_por_defecto` | `sonnet` | the model for types that match no rule |

Each card says where its model came from:

| Mark | Meaning |
|---|---|
| `✓ rule` | chosen by one of the mod's rules |
| `⚙ assigned` | chosen by your `asignaciones` |
| `✎ requested` | asked for when the agent was launched |
| `◆ defined` | an agent from another plugin, with its own model |
| `⛓ forced` | the agent runs on another model than the one requested, because something else fixed it (for example `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`) |

## What it runs, stores and sends

- **Runs:** one command, `git rev-parse --path-format=absolute --git-common-dir`, to know
  which repository the session belongs to. It runs once per session, and once more for each
  folder saved by versions before 0.2.2, when migrating that history.
- **Stores:** per session, its ID, start and end times, model, and counts of tools,
  subagents, failures and advisor consultations, under the path of the repository. It is
  kept in the plugin's own store in your Claude Code configuration folder, limited to 50
  runs per project and 30 projects. Prompts, task descriptions, file contents and results
  are never stored. Runs with `claude -p` are not stored.
- **Sends:** nothing. The mod makes no network requests and has no telemetry.

If one of its hooks fails, the mod catches the error and shows it in red in the session
log: the tool or subagent it was watching carries on.

## Design decisions in brief

Each one is explained in Spanish, with the tests behind it, in the
[design decisions of README.md](README.md#decisiones-de-diseño).

- **The rules run in a hook, not in a prompt.** The `agent.spawn` hook sets the model before
  the subagent starts, so the rule is always applied and recorded. A `deny` rule or
  `CLAUDE_CODE_SUBAGENT_MODEL` cannot give a different model to each agent type.
- **The history keeps one key per run.** Two windows on the same project never overwrite
  each other. With one shared key, a test with three processes writing at once kept 27 of
  75 records; with one key per run it kept all 75.
- **The state stores codes, not sentences.** The text is written when the panel is drawn,
  in the chosen language. A missing translation fails the build, and the Spanish map stayed
  byte for byte the same as in 0.2.4.
- **An observer must never break the session.** The hooks catch their own errors, which
  then appear in the session log instead of failing silently.

## More detail

The full documentation is in Spanish, in [README.md](README.md): architecture, data
sources, every design decision with its evidence, and how to develop and test the mod.
