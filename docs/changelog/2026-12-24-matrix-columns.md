## Matrix words no longer run over each other in the editor

- A rule for the tables typed in the editor (equal columns) also caught the tables inside drawn blocks, while a matrix keeps its first column on one line, so its words ran over the next column. The rule now stops at the editor's own tables, and a drawn block has the site's columns.
- A matrix whose first column holds sentences (over 36 letters) breaks them over lines, in the editor and on the site, so the other columns keep their room; names such as `FOR UPDATE SKIP LOCKED` stay whole. Renderer version 46.
- The buttons of a table row stand on the line between two rows, not on the next row's words.
- The layout check now finds words that run out of their table cell, and opens a matrix with sentences in the editor.
