# Johnny Cache

*I keep a close watch on this cache of mine.*

A side panel for [Claude Code](https://code.claude.com) that shows, at a glance, everything you usually have to type commands to find out: how much of your plan you have used, every session you have open, how full each one is, and how long until its prompt cache goes cold. Dressed in black, of course.

## What it shows

**At the top**
- Your **5-hour** and **weekly** limits as bars, with the percentage and the time they reset.
- Optionally, the **money** side: how much of your monthly plan price you have used this month, and today. At the start of a new month it also shows last month: what you used and what you left unused.

**One card per open session**
- The session's **tab title**, its short name, the folder and **git branch** it is really working in (it notices when a session works in a separate git worktree).
- A **context bar** (`194.6k / 1M`). It turns orange once the conversation passes a limit you choose (250k by default): a good moment to wrap up and start a fresh one.
- A thin **cache timer** bar: empty right after the session replies, full when the cache has gone cold, then grey.
- The session's **share of your weekly limit** (and of the 5-hour one), and its value in your currency if you set a price.
- A **Warm** button, shown only when the session is idle and its cache is still warm. It sends that session a tiny message so the cache is read again and stays alive. Use it when you will be back within the hour; letting it go cold overnight is cheaper.
- An **Open** button that jumps to that session's tab in VS Code (it reuses the tab if it is open; it never opens the same session twice).
- A **Git** button, shown when a session works in another folder (a git worktree). Grey adds that folder to the VS Code window, so Source Control shows what the session is changing; blue removes it again. Nothing is deleted from disk.

The border colour tells the state: purple is the session you are in, green is working, grey is idle with a warm cache, dim is cold.

**Compact view.** The **Compact** button at the top turns each card into just the session's name, two thin bars glued together (context on top, cache timer below) and the buttons. Handy when the panel is narrow. **Full** brings the details back; the choice is remembered across sessions.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install johnny-cache --marketplace vsmsystem/johnny-cache-claude
```

From a shell:

```
claude plugin install johnny-cache --marketplace vsmsystem/johnny-cache-claude
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `vsmsystem/johnny-cache-claude`, then **Add plugin**.

The panel opens by itself in every new session. If you close it, type `/johnny-cache`.

## Settings

Everything is set with one command, and remembered across sessions:

```
/johnny-cache-config lang=en price=20 currency=$ context=250k
```

| Option | What it does | Default |
|---|---|---|
| `lang` | `en` or `pt` (Brazilian Portuguese) | `en` |
| `price` | What you pay per month for your plan. Turns on the money bar and the value per session. | off |
| `currency` | The symbol shown before values (`$`, `R$`, `€`…) | `$` |
| `context` | Where the context bar turns orange (`250k`, `400k`, `1m`…) | `250k` |

The first time you set a price, the current month starts with the weekly usage you already had, so a mid-month install is not empty.

## How the numbers are worked out

- **Limits** come from Claude Code itself, the same figures as its status line.
- **Value of 1% of the week** = monthly price ÷ 4.35 weeks (365.25 ÷ 12 ÷ 7) ÷ 100. With a 20-dollar plan, a week is worth about $4.60 and each 1% about $0.046.
- **A session's share** is the sum of how much the weekly limit went up during that session's own turns. When two sessions work at the same time their shares mix a little, hence the `≈`. Only sessions opened after the panel is installed are counted.
- **Other sessions'** context and cache timer are read from their transcripts in `~/.claude/projects`; the list of sessions comes from `claude agents --json`.

## Requirements

- Claude Code with mod support (hooks modules), in VS Code, the terminal or the desktop app.
- macOS, Linux or WSL: the panel uses `sh`, `grep`, `git` and `tac` (or `tail -r` on macOS).
- The **Git** button uses VS Code's `code` command.

Nothing leaves your machine: the panel only reads local files and runs local commands.

## Em português

Um painel para o Claude Code que mostra, sem digitar comando nenhum, os seus limites de 5 horas e da semana, cada sessão aberta com o título da aba, o branch, o contexto (que fica laranja quando passa do limite que você escolher), o tempo até o cache esfriar, a parte da cota que cada sessão gastou e, se você quiser, quanto isso vale em reais do seu plano. Tem botão para aquecer o cache de uma sessão parada e para abrir no Source Control a pasta em que ela trabalha.

Para usar em português e em reais:

```
/johnny-cache-config lang=pt price=115 currency=R$ context=250k
```

## The name

It started as a pun: *cache* and *cash* sound the same in English, and this panel watches both, your prompt cache and the money your plan is worth. Johnny Cash was the Man in Black, so the panel wears black, and the line at the bottom is a nod to the first verse of *I Walk the Line*.

Then it turned out to be a family portrait. As a kid everybody called me Johnny; hardly anyone knew my name was Valdecir. My son's name is Johnny, for real, on his papers. And "Claude" sits right next to Claudio, my father, and Claudia, the aunt who raised me from two months old. Named after a pun, and after a family.

## License

[MIT](LICENSE). Not affiliated with Anthropic or with the estate of Johnny Cash.
