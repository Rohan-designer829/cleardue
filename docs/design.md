# ClearDue design handoff

| Figma variable | Value |
| --- | --- |
| Surface / Canvas | #F5F7F5 |
| Surface / Card | #FFFFFF |
| Navigation / Forest | #10382E |
| Action / Primary | #184C36 |
| Navigation / Current | #C9EFAA |
| Text / Strong | #19251F |
| Text / Secondary | #637067 |
| Border / Default | #E0E6E1 |
| Feedback / Success | #176742 on #E5F5EB |
| Feedback / Review | #915407 on #FFF3DC |
| Feedback / Error | #B13732 on #FFEDEB |
| Feedback / Info | #265EB4 on #E9F1FF |
| Radius | Controls 8 px, panels 15 px, dialogs 17 px |
| Spacing | 8 px base, 4 px half step, 16–24 px between sections, 32 px desktop outer padding |
| Type / Titles | Plus Jakarta Sans 730, 27/35 and 17/22 |
| Type / Body | Inter 14/21, labels 13/19, supporting text 12/18 |
| Type / Currency | Plus Jakarta Sans 700, tabular, 22–30 px |

Build the shell with horizontal auto layout. The desktop navigation is 234 px wide or 76 px collapsed. The top bar is 68 px high. Below 1121 px open navigation as a dialog. At 880 px metrics switch to two columns. Below 721 px the charts stack. Below 681 px the action table presents each case as a row with its own review button. Other dense tables scroll within a bounded container. At 540 px forms become a single column.

Component variants include default, hover, focus, disabled and loading actions, selected navigation, metric cards, labelled status pills, customer marks, empty and error states, payment summaries, destructive confirmation dialogs, filters, pagination and notification toasts. Each amount is paired with a label. Each ageing segment has an amount and text equivalent. The expanded trend includes a data table. Keyboard shortcuts are Ctrl or Command + K for search and Escape to close.
