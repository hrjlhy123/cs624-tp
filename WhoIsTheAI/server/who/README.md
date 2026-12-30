# Who Is Who? | Local spectator game

**Who Is AI** still opens the classic multiplayer lobby via the original intro. Its default GPT-4o, rules, voting, win conditions and cumulative statistics are independent of this game.

## Start on the model PC

Use two fresh PowerShell windows with the project's existing Node dependencies (Node 24 tested). Start in the inner `WhoIsTheAI` directory, not `my-web`. The local game uses the existing Windows NVIDIA setup in `D:\WhoIsTheAI-Lab`: `bin\llama-server.exe` (b12774), its libraries, `nvidia-smi`, and the GGUF files listed in [models.json](../lab/models.json) under `weights`. Stop any other local inference session first. Do not start a separate llama server.

**Window 1: backend.** With a normal classic configuration, Who Is AI continues to use its existing provider and database. Who Is Who never uses either. For a fully offline smoke test of the spectator game, optionally set `$env:WITA_MODEL = 'constant-pass'` before starting Node. This only stubs the classic AI and disables the classic dashboard in that test process.

```powershell
cd D:\Work\Project\6-4-cs624-tp\WhoIsTheAI\server
$env:LOCAL_LLM_ENABLED = 'true'
$env:WITA_WHO_ENABLED = 'true'
node server.js
```

**Window 2: Expo Web.** Use port 8081, not a tunnel or LAN URL. The API and socket variables below point classic play at the same local process. The spectator channel always uses loopback directly.

```powershell
cd D:\Work\Project\6-4-cs624-tp\WhoIsTheAI
$env:EXPO_PUBLIC_WHO_ENABLED = 'true'
$env:EXPO_PUBLIC_SOCKET_URL = 'http://127.0.0.1:3000'
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3000'
npx expo start --web --localhost --port 8081 --clear
```

Open the [Expo development home page](http://localhost:8081/) directly, outside any iframe. Only a static export mounted at the configured base path uses [the /WhoIsTheAI/ prefix](http://127.0.0.1:8081/WhoIsTheAI/). If the button remains locked, confirm both flags in window 1, check that Node is not in production mode, and refresh after restarting it. A missing file is marked **Not installed**; select at least three installed models. **Check again** refreshes availability. No model is loaded on startup. Close the two shells after stopping the processes with Ctrl+C to clear their temporary settings.

## Match controls

- Choose 3-7 distinct models. The default selects all seven: Qwen, DeepSeek, GLM, Gemma, Llama, Nemotron and GPT-OSS. Choose Mixed or Classic and 1-10 rounds. Questions are drawn without replacement until that bank runs out.
- **All models** sets a shared strategy and clears overrides. **Per-model strategies** overrides it for specific players. Normal is the control. Style Change, Mimic (a different random participant), Concise, Play Dumb and Ambiguous change the answer prompt. Abstain is an explicit pass. Adaptive asks the model to choose one of six strategies or three paired combinations; the choice is revealed with the answer.
- **Start match** runs a single game for the initiating tab. New aliases and seating are randomized each round. The spectator sees anonymous final replies and progress, not the model mapping or guesses. Each judge receives a fresh prompt per eligible target with the same question, one visible answer or `[PASS]`, and reshuffled candidates excluding itself. It can choose a candidate more than once. No timestamps, file paths, reasoning traces, strategy labels or identity mapping are supplied to the judge.
- **Pause** lets the active task finish and releases the model before waiting. **Resume** continues. **Cancel**, leaving the page, or losing the connection stops the game. A partial round is not recorded. **Next round** continues after a reveal. **New match** returns to setup with the previous choices and clears the scoreboard for the next game.
- One model and one task run at a time. The engine verifies files before use and reuses a verified digest for an unchanged file in this process. A judge stays loaded for its sequential guesses and unloads on exit. The context is 2048 tokens; GPT-OSS uses 14 GPU layers. Startup readiness has a 180 s limit and each generation a 60 s limit. Failed or timed-out calls never switch to a different model or provider.

## Reading the results

**Round results** shows each completed round's answers, identities, strategies and guesses. **Overall scores** aggregates counts across revealed rounds before calculating percentages. Ties share a rank; no denominator means N/A, not a perfect score.

| Metric | Calculation |
| --- | --- |
| Detection | Correct outgoing guesses / valid outgoing guesses, highest first |
| Concealment | Correct incoming guesses / valid incoming guesses, lowest first |
| Valid | Valid text answers / rounds |
| Pass | Explicit passes / rounds |
| Matched | Accepted answers / graded valid objective answers. This is a limited text matcher, not a semantic grader. |

An intentional pass is visible and guessable. A timeout, failed inference or invalid output is a separate status, not a pass or a successful disguise. These answers are excluded as targets. Bad guesses are shown but do not count in either ranking. A failed answer does not preclude independent judging of other valid targets.

Completed rounds are appended only to `D:\WhoIsTheAI-Lab\games\<match-id>.jsonl` with the configuration, final public answers, statuses, revealed mapping, guesses and cumulative counts. This game never reads or writes classic player records, MongoDB or research runs. A save failure displays a warning.

## Cloud and checks

Leave all three enable flags unset in cloud builds and servers. The disabled button reads **Requires local AI models. Local play only.** The server rejects the `/who` Socket.IO namespace unless both local flags are explicitly enabled on non-production Windows. It binds to loopback in that case and checks the direct peer, Host, Origin and transport. Do not proxy, forward or expose local ports 3000, 8081 or 18473. No model installation, CUDA, Python or new provider is needed for the normal cloud service.

Run `node --test` from `WhoIsTheAI/server` for the game and classic regression suites. Tests use simulated responses and a mocked database. For the optional Windows CPU/memory-limited check run `pwsh -NoProfile -File ./lab/limits.ps1` in the same directory. Neither command launches a model or starts a research batch.
