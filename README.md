# Wumpus World

Open [index.html](index.html) directly in a browser. All fonts, icons and art are local. There is no build step or server dependency.

The theme follows your device until you choose light or dark with the sun or moon button. Your choice is saved in this browser when storage is available.

## Learn one rule at a time

**Learn** opens with one rule linking breezes and pits. The quiet entrance rules out nearby pits. Can the agent rule out the Wumpus too?

- **Choose a rule** compares two formulas. A wrong answer explains the gap and leaves your knowledge base unchanged. A correct answer previews what follows. **Add rule** applies it without taking a game action.
- **Write my own** opens your current program. Try your own sentence and inspect the new facts with **View proof**.
- **Step** takes one action. **Play** runs until another question, a pause or the end of the game. Questions follow the rooms and observations in your cave. You may need different rules in the next cave.

Learn saves its rules separately from Manual and Automatic. Switching tabs keeps the game but changes the active rule set. To start over in Learn, choose **Logic rules → Basic rules → Save rules**, then **Retry**.

## Reproduce the textbook example

This exercise follows Russell and Norvig, *Artificial Intelligence: A Modern Approach*, fourth edition, §7.2, Figures 7.2–7.4 (printed pp. 210–213, PDF pages 223–226 in the supplied copy). The proof technique is discussed in §7.5, printed pp. 223–226.

1. Select **Automatic**. Choose **How it works → Try Figure 7.2** to start a new game with the book’s cave. If you have edited the rules, save a copy of your work before using **Logic rules → Defaults → Save rules**.
2. Select **Automatic**. At (1,1) the agent observes neither breeze nor stench. In **View proof**, select `OK(2,1)`. The agent needs both `¬P(2,1)` and `¬W(2,1)`.
3. Press **Step** once. The breeze at (2,1) leaves `P(2,2) ∨ P(3,1)`. Both are candidates. Neither is yet a confirmed pit.
4. Step five more times. The agent turns around, returns to (1,1), and travels north. At (1,2), the absence of breeze rules out a pit at (2,2). That leaves a pit at (3,1). The earlier absence of stench at (2,1) rules out a Wumpus at (2,2). The new stench places it at (1,3).
5. Trace `P(3,1)`, `W(1,3)` and `OK(2,2)`. Press **Play** to continue. The sample rules prefer straight ahead, so they also visit (3,2) before reaching the gold at (2,3).
6. Retry and comment out the breeze biconditional with `#`. Check which facts disappear. Try replacing it with only `B(1,1) ⇒ P(1,2) ∨ P(2,1)`. Why does a negative breeze observation no longer exclude either pit?

**New cave** starts a random practice game. The generator checks that the default rules can collect the gold and climb out. The trial is discarded before play. Your own rules stay active, and their success depends on your deductions and actions. **Retry** keeps the layout and rules. **Reveal world** never passes hidden data to the agent.

## Writing a knowledge base

Open **Logic rules** and enter one sentence per line. Changes take effect when you save, including on earlier observations in the current game. The editor keeps the source in browser storage when available. Programs from the older action planner remain available as read-only reference. The former explore, home, hunt and risk commands are unavailable.

```text
# An exercise for the first two rooms
B(1,1) ⇔ P(1,2) ∨ P(2,1)
S(1,1) ⇔ W(1,2) ∨ W(2,1)
¬P(x,y) ∧ ¬W(x,y) ⇒ OK(x,y)
OK(x,y) ∧ ¬V(x,y) ⇒ Fresh(x,y)
Glitter ⇒ Grab
Fresh(x,y) ∧ Ahead(x,y) ⇒ Forward
```

This small program can stop after a single step. **Defaults** includes general neighbor rules, turns, backtracking and climbing. There is no built-in route planner. The default agent can miss reachable gold. It never needs a hidden map.

- **Syntax** supports parentheses, ¬, ∧, ∨, ⇒ and ⇔ in descending precedence. NOT, AND, OR and IF … THEN also work. A final implication to an action is an ordered action rule. Other sentences are knowledge. Define new predicates on the right of an implication or the left of a biconditional. LET defines a named equivalence.
- **Coordinates** start at (1,1) in the lower left. A sentence with x or y expands over the board. Terms can use x±1 or y±1. Atoms beyond the wall are false. This lets a four-way disjunction reduce to two neighbors in a corner.
- **Facts** include B (breeze), S (stench), P (pit), W (Wumpus location), OK (safe under your rules) and V (visited). A question mark on the board marks an unresolved alternative. An unproved fact is unknown. To use its negation the agent needs evidence for the negation.
- **Position** includes At, Ahead, OnLeft, OnRight, Behind and Parent. Parent identifies the room from which the current room was first entered. Only your action rules decide whether to retrace that step.
- **State** includes Gold (carrying), Glitter, Arrow, Dead, Bump, Scream, Wall, East, North, West, South and Always. Stench can linger after a kill. Dead removes the live-Wumpus danger but leaves pit risk intact.
- **Actions** are Forward, TurnLeft, TurnRight, Shoot, Grab and Climb. The first provable action in source order fires. For example, `Arrow ∧ W(x,y) ∧ Ahead(x,y) ⇒ Shoot` shoots at a confirmed adjacent Wumpus. A rule can command an unsafe move. The loss screen identifies the action or a faulty safety premise.

## How inference works

TELL records percepts and actions. Each decision rebuilds the current knowledge base from remembered observations, current pose, inventory, first-visit links and shot evidence. The entrance is safe. Surviving a visit excludes a pit and excludes a Wumpus when it was alive. Exactly one Wumpus exists. These givens are independent of the player's editable sentences.

The engine grounds the formulas, converts them to conjunctive normal form and applies unit resolution until no new unit follows. ASK checks each action condition against these literals. The proof view retains source lines, clauses and their supporting literals. A detected contradiction pauses Automatic. Unit resolution is sound for correct premises but incomplete for general propositional logic. Failure to derive a fact does not prove it false. User-written premises can be wrong.

## Play and scoring

The explorer starts at (1,1) facing east. Choose **How it works → Start unrestricted cave** for the unfiltered textbook distribution. Gold and Wumpus positions are sampled independently and uniformly from the other 15 rooms. Each non-start room independently has a 20% pit chance. Overlaps and unreachable prizes are possible.

Use ↑/W, ↓/S, ←/A or →/D to move up, down, left or right. Turns are automatic. Q and E turn in place. F shoots, G grabs and C climbs. On a touchscreen, tap a neighbor to move or the explorer for actions. Movement badges include turns. Direct map input outside the grid is ignored. A Forward action into a wall causes a bump.

Climbing out with gold earns 1,000 points. Death costs 1,000. Each action costs 1 point, and expending the single arrow costs another 10. History records the pre-action percepts and score after each action.

Run `node agent.test.cjs` to check the book example, custom rules, missing premises, shooting, scoring and 100 random games.

## GitHub Pages

Push these files to the root of your GitHub repository. Under **Settings → Pages**, select **Deploy from a branch**, choose your branch and **/(root)**, then save. Relative asset paths work under a project subdirectory.

## Credits

DM Sans is included under the [SIL Open Font License](assets/OFL.txt). Icons are from [Lucide](assets/LUCIDE-LICENSE.txt).
