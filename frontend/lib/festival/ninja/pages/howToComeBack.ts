import type { MakeOwnPage } from "../../costume";
import type { Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outOfSight } from "./outOfSight";

/** Where he stands, if he does; how high he holds the scroll, and how much of it is open. */
const [HIM, SCROLL] = [34, { y: -48, half: 37, high: 41 }];
/** The small table with his tea, and the lamp. */
const [TABLE, LAMP] = [104, 148];
/** Three times a minute he reads the first chapter once more, runs on to find the one about how to come back, and has not found it. */
const ROUND = 20;
/** How far the scroll is wound on, at each second. A page opens at the first chapter, and wherever he stops one can read what it says. */
const WOUND = waypoints([[3.2, 0, 0], [5.8, 124, 0], [7.4, 124, 0], [9.2, 248, 0], [12.4, 248, 0], [16, 0, 0]]);
/** When he drinks: the cup goes up, tips, and comes down empty. A little later the pot fills it again, and nobody has touched that either. */
const [SIPS, POURS] = [[16.6, 46.6], [24.4, 54.4]] as const;
/** How full the cup is, from 0 to 1, in every half of the minute. */
const TEA = waypoints([[18, 1, 0], [19.4, 0, 0], [25.2, 0, 0], [26.8, 1, 0]]);
/** When one sandal scratches where the other leg must be. */
const SCRATCHES = [10, 30, 50] as const;

/** What the scroll says, over and over: "To come back, first calm down, and drink your tea." He has not got so far yet. Every column ends where a word does, and they go from the right to the left. */
const SAYS = ["もとに", "もどるには、", "まず", "おちついて、", "おちゃを", "のむ。"] as const;
/** How far one column is from the next, and one sign from the one above it. */
const [COLUMN, SIGN] = [8.7, 6.4];
/** How far it is from one time it says so to the next. In the place of the third one there is a frog. */
const [AGAIN, FROG] = [62, 3];
/** The strokes of a brush for each of these signs, in a square of 20 by 20. */
const STROKES: Record<string, string> = {
  も: "M9.4 1.6Q7.4 8 7.5 13Q7.6 18.6 12 18.6Q16.8 18.4 16 12.6M3.6 6.8Q8 7.4 13.6 6.2M3 11.6Q8 12.2 13.2 11",
  と: "M6.4 1.8Q6.8 6 8.8 9M16 5.4Q4.2 10.4 4.4 14.4Q4.8 18.6 16.6 17.6",
  ど: "M6.4 1.8Q6.8 6 8.8 9M15 6.4Q4.2 10.4 4.4 14.4Q4.8 18.6 16.6 17.6M14.6 2l1.3 2.4M17.6 1l1.3 2.4",
  に: "M4.2 2.8Q1.8 10 3.8 17.6L5.4 14.4M9 5.8Q12.6 6.6 16.8 5.4M8.8 12.8Q7.8 17 12.2 17.2Q15 17.2 17.2 16.4",
  る: "M5 3.2Q9 3.6 14 2.8L4 12.6Q9.4 7.8 13.6 8.8Q17.8 10.4 16.4 14.6Q14.6 18.6 9.6 18.4Q6.2 17.8 7.4 15.6Q9.4 13.8 11.6 18",
  は: "M4 2.8Q1.8 10 3.6 17.6L5 14.6M8.2 6.8Q12.4 7.4 17.2 6.2M13.2 2.2V14Q13.2 18.2 10 18.2Q7 17.8 7.6 15.6Q8.8 13.6 12.4 14.6Q15.4 15.8 17.6 17.8",
  ま: "M4 5.6Q10 6.2 16 5M4.6 10.2Q10 10.6 15.6 9.6M10.2 1.8V14Q10.2 18.2 7.2 18.2Q4 17.8 4.6 15.6Q5.8 13.6 9.4 14.4Q12.8 15.4 15.8 17.8",
  ず: "M2.4 6.2Q9 6.8 16.6 5.6M10.8 2V11.4Q10.6 15 8 14.6Q5 13.4 5.8 10.6Q7.4 8 10 9Q12.2 10.8 10.8 14.8Q9.6 17.6 6.8 19M14.8 1l1.2 2.4M17.8 .4l1.2 2.4",
  お: "M2.8 6.2Q7 6.6 11.6 5.4M7.2 1.8V15Q7 18.2 4.6 17Q2.2 15.4 5 13Q9 9.6 13 10Q17.6 10.8 16.8 14.6Q15.8 18 11 18.2M13.8 3.6Q16 4.8 17.6 7",
  ち: "M3.2 5.4Q9 6 15.4 4.4M9 1.6Q7.6 8 5 12.6Q9 9 13 9.6Q17.2 10.6 16.2 14.4Q14.6 18.4 7.8 18.6",
  つ: "M2.2 8Q9 4.8 13 5.4Q18.2 6.4 17.2 11Q15.4 15.8 7.8 16.8",
  い: "M4.4 4.4Q3.2 14.4 6.4 16Q8 16.4 9 13.2M14 5.2Q16.8 8.6 17 13.4",
  て: "M2.8 5.2Q9 4.8 17.2 3.4Q9.4 7 9 12Q9.2 17.2 14.8 18",
  ゃ: "M4.8 12.2Q10.8 8.6 13.6 9.2Q16.2 10 15.4 12.2Q14.2 14 11.6 13.6M10.4 6.8L11.8 8.8M6.8 8.6Q9 13.6 10 19",
  を: "M3.6 4.8Q9 5.4 14.8 4M9.6 1.4Q7.6 7.2 3.8 11.8Q7.4 8.4 9.4 9Q11.2 9.8 10.8 14M16.8 8.2Q7.4 11.4 7 15.2Q7.2 18.8 15.8 18",
  の: "M10.6 4.6Q9.8 12 6.4 15.6Q3.4 16.6 3.2 12Q3.6 5.6 10.4 4.2Q17.2 4 17.2 10Q16.8 15.8 11 17.6",
  む: "M2.8 6.2Q7 6.6 11.8 5.4M7.4 2V12Q7 15.4 4.4 14.6Q1.8 12.6 3.6 10.2Q6.6 9 7.4 12V15.4Q7 18.2 11.6 18.2Q16.4 18.2 16 14M14.4 4.4Q16.8 6 17.8 8.8",
  "、": "M14.4 1L17 4.2",
  "。": "M13.6 3.4a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z",
};

/** Wiki: the scroll about becoming invisible is being read. The first chapter has worked. */
export const howToComeBack: MakeOwnPage = (look) => {
  const kit = outOfSight(look);
  const { ink, light, pick, wash, rim, wood, woodDark, stone, paper, paperDark, red, white, plate, boards, shade, shine, paperLamp, pale, near, behind, mist, TAU } = kit;
  const written = pick("#4a4658", "#3a3850");
  const cloth = wash(ink.cloth, 0.86, 0.9);

  /** One of the small men in the scroll, 24 high: `left` is how much of him one still sees. */
  const drawn = (g: Pen, left: number) => {
    const body = "M-5.4 0L-4.6 -9C-6.4 -13 -3 -15.4 0 -15.4C3 -15.4 6.4 -13 4.6 -9L5.4 0H1.4L0 -6L-1.4 0Z";
    const head = "M-4.4 -19.4a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0 -8.8 0Z";
    if (left > 0) {
      g.save();
      g.globalAlpha *= left;
      fill(g, cloth, body);
      fill(g, cloth, head);
      line(g, paper, 1.8, "M-2.8 -19.8H2.8");
      fill(g, red, "M-4.6 -9.6H4.6V-7.8H-4.6Z");
      g.restore();
    }
    if (left < 1) {
      g.setLineDash([1.7, 2]);
      line(g, written, 0.9, body + head);
      g.setLineDash([]);
    }
  };
  /** What is in the scroll, on its whole length: it goes on to the left, as such scrolls do. Pictures first, for that is quicker. */
  const chapters = (g: Pen, from: number, to: number) => {
    for (const [x, left] of [[-22, 1], [0, 0.38], [22, 0]] as const) if (x > from - 12 && x < to + 12) at(g, x, 12.4, 0, 1.1, () => drawn(g, left));
    for (const x of [-11, 11]) if (x > from && x < to) line(g, wash(ink.red, 1, 0.9), 1.3, `M${x - 2.4} 0h4.4M${x + 0.4} -1.8l2 1.8l-2 1.8`);
    // Then a great deal of writing.
    for (let time = 1; time <= 5; time++) for (const [c, column] of SAYS.entries()) {
      const x = -AGAIN * time + ((SAYS.length - 1) / 2 - c) * COLUMN;
      if (time === FROG || x < from - 4 || x > to + 4) continue;
      // Every column begins with a full brush, and it gets thinner until it is dipped again.
      for (const [i, sign] of [...column].entries()) at(g, x + 0.3 * Math.sin(i * 2.3 + c), -13.6 + i * SIGN, 0.05 * Math.sin(i * 1.7 + c * 2), 0.31, () => {
        g.translate(-10, -10);
        line(g, written, (1 - 0.04 * i) / 0.31, STROKES[sign]);
      });
    }
    // A picture of a frog, though nobody had asked for that.
    if (from < 12 - AGAIN * FROG && to > -12 - AGAIN * FROG) at(g, -AGAIN * FROG, 6, 0, 1.2, () => {
      fill(g, wash(ink.pine, 0.8, 0.8), "M-9 4C-11 -4 -5 -8 0 -8C5 -8 11 -4 9 4Z");
      for (const side of [-1, 1]) {
        oval(g, wash(ink.pine, 0.8, 0.8), side * 4, -8.4, 2.6);
        oval(g, paper, side * 4, -8.8, 1.3);
      }
    });
  };
  /** The scroll with its two rods, `turns` how far they have turned. */
  const scroll = (g: Pen, wound: number) => {
    const { half, high } = SCROLL;
    const h = high / 2;
    fill(g, paper, `M${-half} ${-h}H${half}V${h}H${-half}Z`);
    fill(g, wash(ink.red, 0.72, 0.62), `M${-half} ${-h}H${half}V${-h + 2.6}H${-half}ZM${-half} ${h - 2.6}H${half}V${h}H${-half}Z`);
    g.save();
    g.beginPath();
    g.rect(-half + 5, -h + 3, 2 * half - 10, high - 6);
    g.clip();
    g.translate(wound, 0);
    chapters(g, -wound - half, half - wound);
    g.restore();
    line(g, rim, 0.7, `M${-half} ${-h}H${half}M${-half} ${h}H${half}`);
    // What has been read is on the right one, and the rest on the other.
    for (const [side, thick] of [[1, 4.4 + wound * 0.012], [-1, 7.6 - wound * 0.012]] as const) {
      const x = side * half;
      fill(g, paperDark, `M${x - thick} ${-h}h${2 * thick}V${h}h${-2 * thick}Z`);
      line(g, rim, 0.6, `M${x - thick} ${-h}V${h}M${x + thick} ${-h}V${h}`);
      const lines = 2 - ((wound * 0.35) % 4);
      line(g, paper, 0.9, `M${x + lines} ${-h + 1}V${h - 1}`);
      for (const end of [-1, 1]) {
        line(g, woodDark, 2.6, `M${x} ${end * h}V${end * (h + 4)}`);
        oval(g, wood, x, end * (h + 5), 2.4, 2);
      }
    }
  };
  /** A sandal of straw, seen a little from above, with its red strap. */
  const sandal = (g: Pen) => {
    fill(g, wash(ink.gold, 0.96, 0.72), "M-11 0C-12 -3.4 -6 -5 0 -4.6C7 -4.6 12.6 -3.4 12.4 -.6C12.4 2 -10 2.4 -11 0Z");
    line(g, wash(ink.wood, 0.7, 0.4), 0.7, "M-9 1.2Q2 2.6 11.6 .4M-6 -4l-1.4 4.6M-1 -4.4l-1 5.4M4 -4.4l-.6 5.6M8.4 -3.8l-.2 4.6");
    line(g, red, 2, "M7.4 -3Q4 -9 -2 -8.4Q-6 -8 -7 -3.6M3 -8Q0 -6 -1 -2.4");
  };
  /** The pot for the tea, its foot at 0, 0. */
  const pot = (g: Pen) => {
    fill(g, wash(ink.cloth, 0.8, 0.66), "M-9.4 0C-11 -10 -6 -14 0 -14C6 -14 11 -10 9.4 0Z");
    line(g, wash(ink.cloth, 0.8, 0.66), 3, "M-8 -6Q-14 -7 -16 -12");
    line(g, woodDark, 1.8, "M-6 -12Q0 -26 7 -12");
    oval(g, woodDark, 0, -15, 1.8);
  };
  const cup = (g: Pen, full: number) => {
    plate(g, white, "M-5 -9H5L4 0H-4Z", 0.8);
    line(g, wash(ink.cloth, 0.8, 0.8), 1.2, "M-4.8 -6H4.8");
    if (full > 0) oval(g, wash(ink.bamboo, 0.96, 0.8), 0, -8.8, 4.2 * full, 1);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Steps go up to the gate, and one does not see where to.
          for (let i = 0; i < 7; i++) fill(g, i % 2 ? pale : near, `M${-150 + i * 5} ${-i * 5.4}H${-54 - i * 5}V${-i * 5.4 - 5.4}H${-150 + i * 5}Z`);
          fill(g, pale, "M-330 0V-30Q-280 -58 -230 -46T-150 -20V0ZM-54 0V-22Q-10 -52 50 -46T160 -56T260 -30V0Z");
          at(g, -102, -37, 0, 1, () => {
            fill(g, near, "M-26 1L-24 -38H-19L-20 1ZM26 1L24 -38H19L20 1ZM-31 -30H31V-26H-31ZM-37 -44Q0 -39 37 -44L35 -37.6Q0 -34 -35 -37.6Z");
          });
          mist(g, -100, -20, 70, 8, 0.75);
          mist(g, 60, -14, 110, 9, 0.7);
          mist(g, -240, -16, 80, 10, 0.8);
        });
        boards(g);
        // The veranda: a post, and the edge of its roof.
        for (const x of [-30, 192]) {
          plate(g, stone, `M${x - 6} 0L${x - 5} -5H${x + 5}L${x + 6} 0Z`, 0.7);
          plate(g, wood, `M${x - 3} -5V-112H${x + 3}V-5Z`, 0.7);
        }
        shade(g, HIM, -1.2, 24, 0.8);
        shade(g, TABLE, -1.2, 24);
        at(g, TABLE, -1, 0, 1, () => {
          plate(g, wood, "M-20 -20H20V-16.4H-20Z", 0.8);
          plate(g, wood, "M-17 -16.4H-13L-14.4 0H-18ZM17 -16.4H13L14.4 0H18Z", 0.7);
        });
        at(g, LAMP, -1, 0, 1, () => paperLamp(g, 16, 30));
        shine(g, LAMP, -18, 58);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => fill(g, near, `M-97 -67Q${-95 + 2 * often(20)} -60 ${-96 + 3.4 * often(20, -0.8)} -52L${-90 + 3.4 * often(20, -0.8)} -52Q${-89 + 2 * often(20)} -60 -91 -67Z`));

        const wound = WOUND(s)[0];
        // It shakes a little where he is in a hurry.
        const hurry = Math.min(1, Math.abs(WOUND(s + 0.1)[0] - WOUND(Math.max(0, s - 0.1))[0]) / 9);
        const breath = 0.9 * often(14);
        at(g, HIM + 0.8 * hurry * often(330), SCROLL.y + breath, 0.012 * often(9), 1, () => scroll(g, wound));

        const scratches = momentOf(t, SCRATCHES, 1.8, 0.5);
        at(g, HIM - 13, -2.6, 0, 1.1, () => sandal(g));
        const lifted = mix([HIM + 13, -2.6], [HIM - 1 + 1.6 * often(150) * scratches, -13 + 3 * often(150) * scratches], scratches);
        at(g, ...lifted, -0.75 * scratches, 1.1, () => sandal(g));

        // His tea goes to where his mouth must be.
        const lifts = momentOf(t, SIPS, 3.4, 0.9);
        const tips = momentOf(t, SIPS.map((when) => when + 1), 1.6, 0.4);
        const place: Place = mix([TABLE - 11, -21], [HIM + 11, -73], lifts);
        const over = -10 * Math.sin(Math.PI * lifts);
        const full = TEA(t % 30)[0];
        const pours = momentOf(t, POURS, 2.4, 0.7);
        if (pours > 0.97) line(g, wash(ink.bamboo, 0.96, 0.8), 1.4, `M${TABLE - 9.4} -37Q${TABLE - 11} -34 ${TABLE - 11} -24`);
        at(g, TABLE + 9 - 1.4 * pours, -21 - 13 * pours, -0.5 * pours, 1, () => pot(g));
        at(g, place[0], place[1] + over, -0.9 * tips, 1.1, () => cup(g, full));
        if (full > 0.6 && lifts < 0.05) for (const i of [0, 1]) {
          const u = (t / 5 + i * 0.5) % 1;
          g.save();
          g.globalAlpha = 0.7 * Math.sin(Math.PI * u) * (full - 0.6) * 2.5;
          line(g, light ? pale : near, 1.8, `M${TABLE - 12 + i * 3} ${-32 - 12 * u}q3 -3 0 -6t0 -6`);
          g.restore();
        }

        // And a butterfly has sat down on something that nobody sees.
        const flaps = 0.35 + 0.65 * Math.abs(often(36)) * (0.3 + 0.7 * momentOf(s, [1, 8, 14.6], 1.6, 0.4));
        at(g, HIM - 5, -88 + breath * 0.6, 0.12, 1.1, () => {
          for (const side of [-1, 1]) {
            g.save();
            g.scale(side * flaps, 1);
            fill(g, wash(ink.gold, 1, 0.92), "M0 0C3 -9 12 -11 12.6 -5C13 0 6 2 0 1Z");
            fill(g, wash(ink.red, 0.8, 0.8), "M0 1C5 0 10 2.6 8.4 6.4C6 9 1.4 5 0 1Z");
            oval(g, white, 8.8, -5, 1.5);
            g.restore();
          }
          line(g, written, 1.7, "M0 -3V4.6");
          line(g, written, 0.6, "M0 -3Q-1 -6 -3 -7.4M0 -3Q1 -6 3 -7.4");
        });
      },
    },
  };
};
