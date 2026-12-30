# Who Is the AI? | Reproducible simulated ballots

Run commands from **WhoIsTheAI/server**. Node 24 is recommended for the offline tests. Normal startup is still `npm start`. The game has one shared lobby per server instance. No new client mode, research HTTP route, database migration, build step, model installation or startup download. The CLI never imports the OpenAI or database modules. Do not use live answers, private messages or database records in these commands. Only simulated roles are supported. Human studies require a separate protocol, informed consent and applicable prior review.

## Launch configuration

All controls are server environment variables. Start with a clean shell; the normal game still calls GPT-4o when its key is configured. **Do not start the default server for offline trials.** No research logging from network clients. Agents join the existing lobby at startup; a non-agent client must ready up to start it. For all-agent play use `simulate`. Never expose the local server or model port through a reverse proxy.

| Variable | Default game | Alternatives |
|---|---|---|
| WITA_BANK | classic | mixed or path to an UTF-8 JSON bank; see [schema example](../banks/mixed.json). Unique id and text per item, positive integer version, type, difficulty. Increment version when editing. |
| WITA_SELF | true | false removes own answer and rejects self ballots |
| WITA_TIE | all | single: uniformly break a top tie; none: no elimination on ties |
| WITA_AGENTS | 0 | 1-6 ready random voters in a local lobby; offline tasks default to 3, range 2-7 |
| WITA_SEED | unset | string; CLI default 624306. Does not control real player timing or remote model output. |
| WITA_MODEL | gpt-4o | constant-pass, or local key below. Custom seed, deck, rules or agents default to constant-pass. Never select gpt-4o in trials. |
| LOCAL_LLM_ENABLED | false | literal true in both local shells; production rejects local inference |
| WITA_CTX / WITA_GPU_LAYERS | 2048 / 99 | 2048 or 4096; explicitly set fewer GPU layers (0-99) to offload |
| WITA_REASONING | auto | off requests no thinking and a zero reasoning budget. New pilot required; keep failed runs and analyze separately. |
| WITA_EFFORT | default | low requests lower reasoning effort on templates such as GPT-OSS. Record as a separate pilot. |
| WITA_REASONING_BUDGET | 256 | 384 allows more thinking within the same 512 tokens; ignored for off. |
| WITA_BALLOT_FORMAT | free | letter requests a constrained grammar listing only eligible labels on observer calls. Report separately from free decoding. |
| WITA_VIEWS | 1 | 1 through seats for observe; only view zero votes |

Example local smoke lobby, no research recording:

```powershell
$env:WITA_AGENTS='2'
$env:WITA_SELF='false'
$env:WITA_TIE='single'
$env:WITA_BANK='mixed'
$env:WITA_MODEL='constant-pass'
node server.js
```

Point a local frontend at http://127.0.0.1:3000 with EXPO_PUBLIC_SOCKET_URL and EXPO_PUBLIC_API_URL. Dashboard is unavailable in offline lobbies. Online defaults: 2-7 voting players, one non-voting AI, classic 10-item deck without replacement, 30% W branch, 60 s answer / vote, 3 s early reveal, extra reply delay clipped to 0-30 s (normal 15, SD 5), 10 s between rounds or before ending. Highest vote wins, even if not a majority. AI removed takes precedence; otherwise at most one remaining voter gives the AI victory. An unanswered seat cannot be selected. Missing ballots skip resolution at timeout; votes are not carried forward. Only first valid ballots count. Disconnect removes that voter and invalidates ballots targeting them. Last active client disconnect resets unfinished play. Local inference failures never call GPT-4o; ordinary GPT-4o still uses "not sure" on failure. Ordinary aggregate saves are unchanged in shape. No participant-level data is saved.

## Reproduction without inference

Use a fresh shell (no WITA_* variables). All file output is confined to **D:/WhoIsTheAI-Lab/runs/<unique-id>** outside Git. Each run creates events.jsonl and summary.csv. No overwriting. Use `-` in place of the output ID on baseline, history, archive, simulate or grid for in-memory execution; set WITA_STDOUT=jsonl for event streaming there. Do not redirect into this repository.

```powershell
node --test
node lab/run.js baseline exact01
node lab/run.js grid grid01 1000
node lab/run.js simulate game01 100
node lab/run.js replay replay01 game01
node lab/run.js history old01
node lab/run.js archive oldmenus01 main
node lab/run.js archive oldmenus02 repeat
```

- baseline enumerates every ordered ballot profile independently of a score-vector DP. All survivors answer; all non-target voters cast independent uniform ballots every round. State n is the number of eligible voters, plus one target. For a target tied among k leaders, single has hit probability 1/k. With transition probabilities P to j surviving voters on a miss, W(n) = [hit(n) + sum over 2 <= j < n of P(n,j) W(j)] / [1 - P(n,n)]. W(0)=W(1)=0. Integer fractions have no Monte Carlo error. With no self and none, two voters can only eliminate the target or repeat; eventual success is 1, not the single-round hit rate.
- grid runs 36 cells (2-7, self on/off, all/single/none); simulate runs one. Both use the actual game handlers, virtual clock, fresh simulated sockets, constant pass answers for every seat, and seeded independent uniform votes. Different tie rules share inputs until histories diverge. Cap 100 rounds: censored games are reported and excluded from gameWin. Replay checks saved ballots, not hypothetical later behavior after a different elimination.
- history reads the user-provided M1 archive under repository-root research/research, checks SHA-256 of main/repeat menus and views, then reuses exactly those simulated judgments. No old weights required. First view, all views, and each three-of-four subset of one judge are distinct estimands. B/W weights 70/30. single uses conditional expectation; non-target costs are counts here. archive freezes the same direct subset including neutral control, using equal block/arm weights and sampled tie breaks for new random and least-frequent baselines. These are different estimators. Keep main and repeat separate. Historical Q = Qwen2.5 1.5B; S = SmolLM2 1.7B. No old raw inputs are distributed by Git.
- events contain source hashes, configuration, seeds, anonymous seat mappings, menus, calls, ballots, reasons, decisions and outcomes as applicable. Observer runs refer to the immutable parent run and input hash. Keep them together. The 36-cell grid can produce large logs; use a small count first. Replaying checks every saved outcome and requires a completion marker.

## Seven pinned candidates

Protocol instruction for future runs: use the seven named public-weight candidates below locally without a paid inference service. Recheck their current public model cards, licensing and supported builds **before freezing a new study**, then pin exactly one version per model. No substitution or auto-upgrade within a study. Do not put model identity, provenance, country or any hidden reasoning in a blind observer prompt. These are selected candidates, not a claim to be the newest seven models, universally free for all uses or guaranteed to fit.

| Key / official card | GGUF source | License on card |
|---|---|---|
| [qwen](https://huggingface.co/Qwen/Qwen3.5-9B) | [Unsloth](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF) | Apache-2.0 |
| [deepseek](https://huggingface.co/deepseek-ai/DeepSeek-R1-0528-Qwen3-8B) | [Unsloth](https://huggingface.co/unsloth/DeepSeek-R1-0528-Qwen3-8B-GGUF) | MIT, check underlying Qwen terms |
| [glm](https://huggingface.co/zai-org/GLM-4.6V-Flash) | [Unsloth](https://huggingface.co/unsloth/GLM-4.6V-Flash-GGUF) | MIT |
| [gemma](https://huggingface.co/google/gemma-4-E4B-it) | [Unsloth](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF) | Apache-2.0 |
| [llama](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct) | [bartowski](https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF) | Llama 3.1 Community License |
| [nemotron](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-BF16) | [NVIDIA](https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF) | NVIDIA Nemotron Open Model License |
| [oss](https://huggingface.co/openai/gpt-oss-20b) | [ggml-org](https://huggingface.co/ggml-org/gpt-oss-20b-GGUF) | Apache-2.0 |

[Manifest](models.json) records exact upstream revisions, filenames, bytes, SHA-256 and Q4_K_M (oss: MXFP4). Confirm applicable permissions yourself; no automated acceptance or bypass. No external inference. DeepSeek here is a Qwen3 distillation; model families are not independent samples of country-level ability. Use text only, no vision projector.

## Manual inference

Windows x64, Node 24, NVIDIA driver with nvidia-smi. Install the [llama.cpp b12774 CUDA 12.4 x64 build](https://github.com/ggml-org/llama.cpp/releases/tag/b12774) referenced by [v1.1.0](https://github.com/ggml-org/llama.cpp/releases/tag/v1.1.0) and matching cudart in D:/WhoIsTheAI-Lab/bin (llama-server.exe and DLLs directly there). This is a pinned candidate, not proof of hardware or architecture support. Compare the release archives against the publisher's SHA-256 before extraction:

- llama-b12774-bin-win-cuda-12.4-x64.zip: 7c2f8e99f7ffe244e5cba92e6c2b65f1d04fbabe8d4eb304d3fa200778ccf8f3
- cudart-llama-bin-win-cuda-12.4-x64.zip: 8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6

After license review, terminal A:

```powershell
$env:LOCAL_LLM_ENABLED='true'
node lab/fetch.js qwen --license-reviewed
node lab/serve.js qwen
```

Manual downloads only, one model at a time. A failed partial file is never loaded. `node lab/run.js check` checks all seven files. The server refuses a second active session, binds 127.0.0.1:18473, uses one slot and has no game control API. Wait for the ready message. Stop with Ctrl+C before switching models. If interrupted, check that neither inference nor server is running before manually clearing stale active.json or inference.lock. The wrapper uses D: for cache and temp. Resource guards stop calls for low free VRAM/RAM. If necessary set WITA_GPU_LAYERS=16 explicitly before startup, assign a fresh pilot ID, and record the changed configuration. No silent model substitution.

Terminal B, same server directory:

```powershell
$env:LOCAL_LLM_ENABLED='true'
$env:WITA_BANK='mixed'
$env:WITA_SEED='624306'
node lab/run.js pilot qwen-p01 qwen
```

Alternatively use **one terminal** with LOCAL_LLM_ENABLED=true and no service running:

```powershell
$env:WITA_BANK='mixed'
$env:WITA_SEED='624306'
node lab/serve.js qwen pilot qwen-p01
# Only after validating the pilot, reuse the same saved M1 menus for each observer:
$env:WITA_PILOT='qwen-p01'
$env:WITA_BLOCKS='4'
node lab/serve.js qwen observe qwen-fixed01 oldmenus01
node lab/run.js observe random-fixed01 oldmenus01 random
node lab/run.js observe rare-fixed01 oldmenus01 rare
```

The one-shot launcher waits for model identity and readiness, then unloads on job exit.
Use a distinct run ID for every attempt, even retries. WITA_BLOCKS limits the first
complete groups (all arms); archive selection alternates Q and S in stored order.
All observers must use the same subset. The engine's default reasoning cap is 256 tokens
where supported, inside the 512-token total. The program reports whether the
response contained a separate reasoning channel; it never saves that channel.
An interrupted manual download may be resumed by repeating the same fetch command
after the old process exits. Never start two downloads of the same key.
The optional final argument to fetch.js is a stream count (1-4, default 1);
resume with the same count. Ranges are checked before concatenation, then the
complete digest is checked. After a forced stop, check the PID in the model's
.lock file and confirm there is no active writer before clearing that lock.

For a manual sequential batch of already verified weights, run e.g.
`node lab/batch.js batch01 oldmenus01 qwen gemma llama` with LOCAL_LLM_ENABLED=true.
It starts and stops the single-slot launcher separately for each stage, using
mixed, seed 624306, 3 voters and four archived blocks. A failed pilot is recorded
and that model's observation stage is skipped. Use distinct IDs for every batch.
Set WITA_GPU_LAYERS separately and run a separate batch for partial CPU offload.

`node lab/report.js report01 random-fixed01 rare-fixed01 batch01-qwen-pilot batch01-qwen-fixed`
recomputes the rule contrasts, checks the parent menu and seat rotations of the
observation runs and saves run digests plus a combined summary.csv. Include
unsuccessful pilot IDs too. Pilot menus vary across generators and must not be
pooled with fixed-input trials. Rows repeat call metrics per condition/rule.
Positions are first-choice counts for A/B/C/... within the condition. Mixed
panels reference their seat-level sources. The report checks frozen parent,
first prompts, presentation, label mapping, ballots and all three outcomes.
In ballots.csv, join menuRun/block/arm to the frozen JSONL answers; for mixed
panels join source/block/arm/seat to the original ballot. Each row is one
first view, not one panel. Rule columns contain removed seat arrays (blank
for incomplete panels). Never sum panel outcomes over these duplicated rows.

First run the two-block gate separately for each candidate. Any invalid generation or ballot fails the gate. Review logs and reproduce successful pilots before expanding. Then start with a single generator and one observer at a time, not a 7 x 7 sweep:

```powershell
$env:WITA_PILOT='qwen-p01'
node lab/run.js generate menus01 qwen 8
node lab/run.js observe q-votes menus01 qwen
node lab/run.js observe null-votes menus01 random
node lab/run.js observe rare-votes menus01 rare
node lab/run.js replay verify-q q-votes
```

To vary judges, switch terminal A and WITA_PILOT to the corresponding passed model, keeping menus01 fixed. Each model can generate and judge. For three voters, after separate observations on that same file: `node lab/run.js combine mixed01 q-votes gemma-votes glm-votes`. This checks distinct weight digests and input identity, rotates the assignment by block and uses one first ballot per model. Repeated queries of one model are separate calls, **not** independent models. A 7-model pilot is not a full comparison.

All answers in a block are generated by one model, with N vs N (sham) and B or W vs N. Target position and order are randomized; seats see paired cyclic rotations. Every call is stateless with a task-specific seed, a 512 token generation budget including reasoning, auto template reasoning with a separate channel, 120-character final line or one eligible letter, 60 s/request, no automatic retries. The controller operates sequentially, with no artificial waiting in offline panels. Only validated final answers enter menus. Unusable calls and missing ballots remain recorded, no substitution. Each run keeps request latency, model/engine, sampled whole-device GPU and system RAM high-water marks (~500 ms, not process-specific or exact transient peaks), tokens and timing fields if supplied. GPU reruns need not be bit-identical; replay frozen menus/ballots for exact controls.

firstAccuracy = correct / valid first ballots. Incomplete panels remain in totals but are excluded from elimination rates. falseFraction = non-target removals / non-target seats. pLabel, pFirst and pRare are exploratory one-sided conditional random-label comparisons (9,999 seeded relabelings, plus-one correction); the same random target is used within each generator/item/replicate block. Assumes exchangeable roles under the null; no relabel test for excluded-self panels. No population inference or multiple-testing correction. Compare sham as well. Do not treat single-round outcomes as full-game wins.

## Verification

`pwsh -NoProfile -File lab/limits.ps1` runs six alternating startup probes and the tests in a fresh Windows job limited to two logical processors and 4 GiB aggregate committed memory. No GPU requests. The startup comparison requires Git commit 8571a17, installed dependencies and Node 24. It intercepts listen to use an ephemeral loopback port, probes Engine.IO, and never calls the dashboard. No AWS, Linux scheduler, CPU credits, production load, MongoDB writes or paid model performance are measured. The real seven-client test uses the frontend's existing socket.io-client package. See the command output for skipped optional checks.
