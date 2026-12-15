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

The panel opens by itself when the session starts; `/mapa-agentes` opens it again. The
desktop app shows the animated map; the terminal shows the same sections as text.

Requires Claude Code 2.1.330 or later.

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

This is the only thing the mod changes in your session, and it is on by default:

| Subagent type | Model |
|---|---|
| Plan, analyze, review (`Plan`, `*-reviewer`…) | Opus |
| Read and explore (`Explore`, `web-fetch`…) | Haiku |
| Everything else | Sonnet |

A model you ask for explicitly always wins, and agents from other plugins keep their own.
Turn the rules off, or set a fixed model per type, in `/config`.

## More detail

The full documentation is in Spanish, in [README.md](README.md): architecture, data
sources, design decisions with the tests behind them, and how to develop and test the mod.
Changes in each version are in [CHANGELOG.md](CHANGELOG.md).
