## An article's outline is read once
- Every request for an article parsed its finished HTML again for the headings and the word count: 6 of the 8 ms it took. The outline is now kept under a hash of the HTML it was read from (`KeptOutlines`), so nothing has to clear it. The middle request takes 2.0 ms and the slowest in a hundred 4.1 ms, where it took 8.2 and 11.7.
