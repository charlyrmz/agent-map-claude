# Mapa de agentes (agent map)

A side panel for Claude Code that shows, live, how your session works: what the main agent
is doing, which tools it uses, which subagents it launches, which model each one runs on,
and when they report back. It also picks a model for each subagent by its type, so planning
goes to Opus, coding to Sonnet and exploration to Haiku. The panel speaks English and Spanish.

![The panel during a session with four subagents](https://raw.githubusercontent.com/charlyrmz/agent-map-claude/main/docs/mapa_agentes.gif)

*Unofficial personal project, not affiliated with or endorsed by Anthropic. Claude and
Claude Code are trademarks of Anthropic.*

## What you see

- **Main agent:** current tool, effort, context used and tool counts.
- **Subagents:** one card each, with its model, why it got that model, task and elapsed time.
- **Advisor:** how many times it was consulted and by whom.
- **Project history:** sessions, tool calls and most used subagents, per Git repository.
- **Session log:** launches, hand-backs and any internal error of the mod.

The desktop app shows an animated map; the terminal shows the same sections as text. The
panel opens by itself, and `/mapa-agentes` opens it again.

## Language

Set the `idioma` option in `/config` to `auto` (default), `es` or `en`, or run
`/mapa-agentes en`, `/mapa-agentes es` or `/mapa-agentes auto`, which saves it there. With
`auto`, the panel follows Claude Code's `language` setting, then the system locale, and
falls back to English.

## It changes the model of your subagents

This is the only thing the mod changes in your session, and it is **on by default**:

| Subagent type | Model |
|---|---|
| Plan, analyze, review (`Plan`, `*-reviewer`…) | Opus |
| Read and explore (`Explore`, `web-fetch`…) | Haiku |
| Everything else | Sonnet |

A model you ask for explicitly always wins, and agents from other plugins keep their own.
Fable is never chosen by default, because it costs more.

Change it in `/config`:

| Option | Default | What it does |
|---|---|---|
| `reglas_activas` | on | turn it off and the mod only observes |
| `asignaciones` | empty | fixed model per type, e.g. `implementer=haiku, reviewer=opus` |
| `familia_por_defecto` | `sonnet` | model for types that match no rule |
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

## Install

```
/plugin install mapa-agentes --marketplace charlyrmz/agent-map-claude
```

## Requirements

Claude Code 2.1.330 or later. Git is optional: without it, the history is kept per folder.

## Resumen en español

Panel lateral para Claude Code que muestra en vivo qué hace el agente principal, qué
subagentes lanza, con qué modelo corre cada uno y cuándo entregan. Además elige el modelo de
cada subagente según su tipo: Opus planifica, Sonnet programa y Haiku explora; se puede
apagar en `/config`. El panel está en español y en inglés: elige con la opción `idioma` de
`/config` o con `/mapa-agentes es|en|auto`. Solo guarda conteos en tu equipo y no envía
nada. Las decisiones de diseño están en el
[README del repositorio](https://github.com/charlyrmz/agent-map-claude).

MIT License.
