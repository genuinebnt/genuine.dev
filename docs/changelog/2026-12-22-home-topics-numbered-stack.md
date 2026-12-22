## Home topics are the numbered stack
- Home's Topics section draws the same stack as `/topics` (board 51, owner's pick), still the five biggest topics at most. It is shorter than the cards it replaces: 680 px against 845 px on a desktop, 576 px against 896 px on a phone.
- Removed with the cards of boards 47 and 48: `TopicGrid`, `TopicCardView`, `topicRowSize` and their `.tc-*` styles.
- Fixed a failing test on master: the exported-line block kept the vertical mouse wheel from scrolling the page (`overscroll-behavior-x` now).
