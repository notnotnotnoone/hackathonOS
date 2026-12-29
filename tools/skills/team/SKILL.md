---
name: team
description: Day-to-day HackathonOS flow for anyone on the team. Use when the human asks what to do next, how to make something better, says they are starting on or finished a feature, wants to add a feature, leave a teammate an idea, or be caught up.
---

# Team flow

The human does the thinking, you do the building: before building, ask "How can we make this better?" and work from their answer. You run `hos`; they never do.

| They say | You run |
|---|---|
| "What should I do next?" | `hos next` |
| "I'm starting on X" | `hos claim X` |
| "Add a feature for Y" | `hos add "Y" --importance core --note "..."` |
| "This one matters a lot" | `hos set X --importance hero` |
| "Tell <name> X should feel urgent" | `hos suggest X "feel urgent"`, plus `hos ping <name> "..."` if urgent |
| "I'm done" | review, then `hos done X` |
| "Catch me up" | `hos status`, briefly |
