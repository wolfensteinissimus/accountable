# Pipeline board

Part of the Accountable spec; the index is in `docs/spec.md`. The board of deals by stage, with drag and drop.

See also: `deals.md` for the stage rule (R31), late deals (R35), the `position` column and the `move` route.

## 2. Requirements

### Pipeline board

- **R70** Six columns, New to Lost, side by side; the board scrolls horizontally if it doesn't fit.
- **R71** A card shows the deal name, organization, value, probability, close date and the main contact's initials. Late deals are marked (R35). Clicking a card opens the deal.
- **R72** Dragging a card to another column changes its stage through R31. Dragging within a column reorders it. A card can be dropped at any position, and it stays exactly there after a refresh.
- **R73** The board header shows the total value and expected revenue of open deals; each column header shows its count, total value and expected revenue. Figures update the moment a card is dropped (optimistic update), and roll back with an error message if the save fails.
- **R74** Each column has an "Add deal" button that opens the deal form with the stage fixed to that column; the new deal goes to the top of the column.
- **R75** Dragging works with a mouse and with the keyboard (dnd-kit keyboard sensor).

## 3. Data model

### Ordering on the board

`position` is a dense integer order per stage. Moving a deal calls one endpoint with the target stage and index; the backend, in one transaction, closes the gap in the old column, opens a slot in the new one and writes the deal there. Anything that changes the order (a move, a stage change, adding or deleting a deal) first takes one lock for the whole board on Postgres, so two people doing it at once can't leave gaps or repeats. With about 100 deals this is cheap and keeps positions simple.

## 5.5 Screens

**Pipeline**
- Header: title, the board totals (open value and expected revenue), and "Add deal".
- Six columns of fixed width (272 px) in a horizontally scrolling row. Column header: stage name with a stage-color dot, count, total value, expected revenue (open stages only; Won and Lost show total value only), and a "+" to add a deal in that stage.
- Each column scrolls vertically on its own if it's taller than the screen.
- Cards: panel color (white, or black in dark mode), 8 px radius, deal name (14/600), organization (muted), value in JetBrains Mono, probability, close date, contact initials. While dragging: the card lifts with a stronger shadow, and a placeholder shows where it will land; the target column gets a light tint.
- Won and Lost columns have a slightly muted background so the open stages read as the working area.
