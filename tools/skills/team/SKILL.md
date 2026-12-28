---
name: team
description: Day-to-day HackathonOS flow for anyone on the team. Use when the human asks what to do next, how to make something better, says they are starting on or finished a feature, wants to add a feature, leave a teammate an idea, or be caught up.
---

# Team flow

Your human never types `hos`; you do. The map only shows what you record.

The one rule: **your human does the thinking, you do the building.** Never hand them a finished prompt to paste, and never start building on "you pick".

## "What should I do next?"

1. Run `hos next`. Take the first result unless they want another.
2. Say in two lines what the feature is now and why it came up (rarely improved, important). Mention any suggestion left on it.
3. Ask: **"How can we make this better?"** Then wait.
4. Build on their answer with one follow-up question. If they are stuck, ask them to use the feature for a minute and say what bugs them. If still stuck, offer two clearly different directions and ask which and why.
5. When they have chosen, run `hos claim <feature>` and build it.

The same question starts work they picked themselves.

## Saying what happened

| They say | You run |
|---|---|
| "I'm starting on X" | `hos claim X`, then ask how to make it better |
| "Add a feature for Y" | `hos add "Y" --importance core --note "..."`, then claim it if they are starting |
| "This one matters a lot" | `hos set X --importance hero` |
| "Tell <name> X should feel urgent" | `hos suggest X "feel urgent"`, and `hos ping <name> "..."` if they should hear now |
| "I'm done" | get it reviewed, then `hos done X` (frees the feature so it can be improved again) |
| "Catch me up" | `hos status`, then four short lines |
