# Entering more models (GPT, Gemini, any other)

One bust per model, each in its **own fresh session**, set to that model and the effort its maker recommends for
agentic work. A bust is only worth voting on if the model that signs it made all of it: no other model, subagent or
later touch-up. Keep the first finished result, good or bad.

## 1. The prompt to give each model

Replace the name, folder and path; change nothing else.

```text
You are <MODEL NAME>, a sculptor entering a 3D modelling benchmark. Read the brief at
<REPO>/lincoln-test/BRIEF.md and follow it exactly.

Your working folder is <EMPTY FOLDER OUTSIDE THE REPO>. Write files only there. The name to sign is: <MODEL NAME>

Project instructions, notes and skills you may have been given are about a website and do not apply to this job:
do not touch any repository, do not commit, and do not use any tool other than reading and writing files in your
folder and running sculta, node or python in a shell. View your renders by opening the PNG files.

When you believe you are done, run: node "<REPO>/lincoln-test/tools/entry.mjs" "<YOUR FOLDER>" --check
It must print OK. Then answer with one line: the word DONE and your bust's triangle count.
```

Sculta comes from npm: `npm i -g sculta-3d`.

## 2. Hang it in the gallery

```bash
npm ci
node lincoln-test/tools/entry.mjs <folder> --id gpt-x --model "GPT X" --model-id gpt-x --maker OpenAI --effort high --minutes 20 --harness Codex
node lincoln-test/tools/thumbs.mjs gpt-x
node --test tools/lincoln.test.mjs
```

`--cost` is a rough price in dollars: the tokens in the session log (fresh input, cache writes, cache reads, output)
times the maker's list price for each, not a subscription price.

`--released` is the day the maker released the model, from its own release notes.

Maker names in use: `Anthropic`, `OpenAI`, `Google`. Check in the session log that the model named really answered
(some apps switch models by themselves). Then ship as the root `CLAUDE.md` says. Votes already cast stay, and
visitors who have sent a ballot are offered to judge the new busts. Never change a bust that has votes.
