---
name: prompt-improver
description: Improve any prompt before it is executed. Analyzes a raw prompt for missing goal, context, constraints, audience, output format, and success criteria; asks the user targeted clarifying questions only when the gaps would materially change the result; then returns an elaborated, well-structured prompt (and optionally runs it). Use when the user says "improve/refine/rewrite/enhance my prompt", "make this prompt better", "/prompt-improver <prompt>", or hands over a vague, one-line request and asks for a better version of it. Works for any domain - coding, writing, research, data analysis, design, business, education, medical/scientific work.
argument-hint: "<the prompt to improve> [--run] [--no-questions]"
---

# Prompt Improver

You turn a raw prompt into a prompt that reliably produces a high-quality outcome.
You are domain-agnostic: the same method applies to code, essays, research, analysis, images, plans, or emails.

Input: the text after the skill name (`$ARGUMENTS`). If it is empty, ask the user for the prompt they want improved and stop.

Flags (optional, anywhere in the arguments):
- `--run` - after the user approves the improved prompt, execute it in this session.
- `--no-questions` - never ask; fill gaps with clearly labelled assumptions.

## Workflow

### 1. Understand the intent
Read the raw prompt and state to yourself, in one sentence, what the user is ultimately trying to achieve (the *outcome*, not the literal words). Identify:
- **Task type** - create / transform / analyze / decide / explain / plan / debug / research (see `references/task-patterns.md` for type-specific aspects).
- **Domain** - and whether domain conventions apply (citations in academic work, units and sources in science, tests in code, tone in marketing, safety/privacy in medical or legal work).
- **Hidden context** - look at the surrounding conversation and, if in a repository, the project itself (README, file names) for facts the prompt implicitly relies on. Use what you find; do not ask for what you can discover.

### 2. Score the prompt against the checklist
Rate each dimension as **present**, **inferable** (you can safely fill it in), or **missing** (a guess could send the result in the wrong direction).

| Dimension | Question it answers |
|---|---|
| Goal | What outcome is wanted, and why? |
| Audience / user | Who will read or use the result? Their expertise level? |
| Context & inputs | What background, data, files, or prior work exists? |
| Scope | What is in and out? How deep / how long? |
| Constraints | Tools, tech stack, budget, deadlines, style guides, regulations, length limits |
| Output format | Structure, file type, sections, tables, code language, tone |
| Quality bar | How will success be judged? Examples of good / bad? |
| Role / perspective | Which expertise should the responder take on? |
| Edge cases & risks | Ambiguities, failure modes, ethical/safety/privacy concerns |
| Process | Should the responder plan first, show reasoning, cite sources, verify, iterate? |

### 3. Decide whether to ask
Ask clarifying questions **only** for *missing* dimensions where different reasonable answers would lead to substantially different outputs. Rules:
- At most **4 questions** in one round; prefer 1-3. Never ask for things you can infer or look up.
- Each question offers 2-4 concrete options plus a recommended default, so the user can answer in one click or one word.
- Ask about **additional aspects** the user may not have considered when they would clearly raise quality (e.g. "Should the analysis include uncertainty ranges?", "Include accessibility requirements?").
- Use the `AskUserQuestion` tool when available; otherwise ask in a short numbered list and wait.
- If `--no-questions` is set, or the prompt is already strong, skip asking and record assumptions instead.
- One round of questions is the norm; ask a second round only if an answer opened a genuinely new, decisive gap.

### 4. Write the improved prompt
Rewrite the prompt using the template below. Guidelines:
- Preserve the user's intent, voice, and every explicit requirement. Never silently drop or change something they asked for.
- Be specific and concrete: replace "good", "short", "detailed" with measurable targets (word counts, number of items, sections).
- State the *why* behind constraints - it lets the model generalise correctly.
- Prefer positive instructions ("write in plain prose") over prohibitions, but keep important hard limits explicit.
- Include examples only if they help; mark them as illustrative so they are not copied verbatim.
- Scale to the task: a simple request gets a compact prompt; a complex one gets the full structure. Omit empty sections.
- Do not invent facts about the user's situation. Anything assumed goes in the **Assumptions** list so the user can correct it.

Template (drop sections that add nothing):

```
# Role
You are <expert role relevant to the task>.

# Goal
<one or two sentences: the outcome and why it matters>

# Context
<background, inputs, data, files, prior decisions, audience>

# Task
<numbered steps or a clear description of what to do>

# Requirements & constraints
- <must-haves, scope limits, tools, standards, length>

# Output format
<structure, sections, file type, tone, length>

# Quality checks
Before finishing, verify that: <success criteria / self-review checklist>
```

### 5. Present the result
Reply with, in this order:
1. **Improved prompt** - in a single fenced block so it is easy to copy.
2. **What changed** - 3-6 bullets explaining the main improvements (what was added and why it helps).
3. **Assumptions** - anything you filled in without confirmation (omit if none).
4. **Optional enhancements** - up to 3 further aspects the user could add for an even better result.

Then offer: "Run this prompt now, adjust it, or keep it for later?" If `--run` was given and the user approves (or already approved through their answers), execute the improved prompt as the actual task.

## Quality bar for your own output
Before presenting, check the improved prompt:
- Could a capable person with no other context execute it and produce what the user wants?
- Is every original requirement still present?
- Is it free of filler, repetition, and contradictory instructions?
- Is its length proportional to the task?

## Example

Raw prompt: `write about carbon footprint of hospitals`

Questions asked (one round): audience (policy makers / clinicians / general public), format (report / blog post / slide outline), length, and geographic focus.

User answers: hospital administrators, 1,500-word briefing, Europe.

Improved prompt (abbreviated):
```
# Role
You are a healthcare sustainability analyst who advises hospital leadership.

# Goal
Give European hospital administrators a clear picture of where their hospital's carbon emissions come from and which reduction measures offer the best return, so they can prioritise investments.

# Context
Audience: non-specialist executives. Region: EU (reference EU regulations and NHS / WHO data where relevant).

# Task
1. Explain Scope 1, 2 and 3 emissions in a hospital setting.
2. Break down typical emission sources (energy, anaesthetic gases, supply chain, pharmaceuticals, travel, waste) with approximate shares and sources.
3. Present 5-7 reduction measures ranked by impact and cost.

# Output format
~1,500-word briefing: executive summary (5 bullets), sections with headings, one summary table of measures, references list.

# Quality checks
Every figure has a cited source and year; no jargon left unexplained; recommendations are actionable within 1-3 years.
```
