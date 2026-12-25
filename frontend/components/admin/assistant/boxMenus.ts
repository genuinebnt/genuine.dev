/** What the menu over the message box offers (docs/redesign/ChatBlocks.html): blocks and commands for `/`, things to point at for `@`, and the values of a block's field. */
import { blockOf, blocksLike, partKind, ASKED_BLOCKS } from "../../../lib/agent/askedBlocks";
import { AT_CURSOR, FIELDS, fieldSays, fromPicture, named, quoted, type Asked, type Field, type Fields } from "../../../lib/agent/blockAsk";
import type { Command, Trigger } from "../../../lib/agent/composer";
import { choicesOf, matching, type PostPart, type PostParts } from "../../../lib/agent/pointAt";
import type { Attached } from "./useAttachedFiles";
import type { BoxMenu, MenuRow } from "./ComposerMenu";
import type { Lists } from "./usePoints";

/** Which field of which block is being filled in. `all` is the list of the three, where a card is too small to show them. */
export type OpenField = { at: number; field: Field | "all" };

export const FIELD_NAMES: Record<Field, string> = { data: "Data", style: "Style", where: "Where" };

/** The blocks a `/` may mean, with the commands under them where the slash opens the message. */
export function slashMenu({ query, opens }: Trigger, commands: readonly Command[], { few, all, showAll }: { few: number; all: boolean; showAll: () => void }, put: (words: string) => () => void, run: (command: Command) => () => void): BoxMenu | null {
  const found = query ? blocksLike(query) : all ? ASKED_BLOCKS : ASKED_BLOCKS.slice(0, few);
  const tiles = found.map((block): MenuRow => ({ key: block.name, title: block.label, about: block.hint, picture: block.name, choose: put(`/${block.name} `) }));
  if (!query && !all) tiles.push({ key: "all blocks", title: `All ${ASKED_BLOCKS.length} blocks`, more: true, choose: showAll });
  const rows = opens ? commands.map((command): MenuRow => ({ key: `/${command.name}`, title: `/${command.name}`, about: command.hint, typed: true, choose: run(command) })) : [];
  if (tiles.length + rows.length === 0) return null;
  // Someone who types the name of a command and presses Enter means the command.
  const meant = query && commands.findIndex(({ name }) => name.startsWith(query.toLowerCase()));
  const drawing = found[0] && [found[0].name, found[0].label.toLowerCase()].some((name) => name.startsWith(query.toLowerCase()));
  return { title: tiles.length > 0 ? "Blocks" : "Commands", tiles, rows, start: opens && typeof meant === "number" && meant >= 0 && !drawing ? tiles.length + meant : 0 };
}

const partRow = (part: PostPart, choose: () => void): MenuRow => ({ key: part.id, title: part.title || partKind(part.kind), about: partKind(part.kind), picture: part.kind, choose });

/** Posts and series, or what is inside the post that was opened with → or `#`. */
export function pointMenu({ query }: Trigger, { lists, posts, open }: { lists: Lists | null; posts: Record<string, PostParts>; open?: string }, put: (words: string) => () => void): BoxMenu {
  const title = "Posts and series";
  if (!lists) return { title, rows: [], none: "Reading your posts…" };
  const [inside, within] = query.split("#");
  if (within === undefined) {
    const rows = matching(choicesOf(lists.posts, lists.series, open), query, ({ ref }) => ref).map(
      (one): MenuRow => ({ key: one.ref, title: one.title, about: one.about, inside: one.series ? undefined : { said: "its parts", open: put(`@${one.ref}#`) }, choose: put(`@${one.ref} `) }),
    );
    return { title, rows, none: `No post or series matches “${query}”.` };
  }
  const listed = lists.posts.find(({ slug }) => slug === inside);
  if (!listed) return { title, rows: [], none: `No post matches “${inside}”.` };
  const post = posts[inside];
  if (!post) return { title: `Inside “${listed.title}”`, rows: [], none: "Reading its parts…" };
  const parts = matching(post.parts, within, ({ id }) => id, Infinity).map((part) => partRow(part, put(`@${inside}#${part.id} `)));
  const whole: MenuRow = { key: "", title: "All of it", about: post.title, choose: put(`@${inside} `) };
  return { title: `Inside “${listed.title}”`, rows: within ? parts : [whole, ...parts], none: `Nothing in it matches “${within}”.` };
}

export type FieldMenuNeeds = {
  asked: Asked;
  fields: Fields;
  /** The pictures that go along. */
  pictures: readonly Attached[];
  /** The post the message is about: the first it points at, else the one that is open. */
  post: PostParts | null;
  /** The words carry where the cursor is, so a block can go there. */
  cursor: boolean;
  titleOf: (ref: string) => string;
  open: (field: Field) => void;
  fill: (field: Field, value: string | undefined) => void;
  /** Fills it in while it is typed, with the menu left open. */
  type: (value: string | undefined) => void;
};

const PICK: Pick<MenuRow, "key" | "title"> = { key: "", title: "Let it pick" };

const TITLES: Record<OpenField["field"], string> = { all: "fill in what you like", data: "where its data comes from", style: "how it should look", where: "where in the post" };

/** What can go in one field of a block, or the three fields as a list. */
export function fieldMenu(which: OpenField["field"], { asked, fields, pictures, post, cursor, titleOf, open, fill, type }: FieldMenuNeeds): BoxMenu {
  const title = `${asked.block.label}: ${TITLES[which]}`;
  if (which === "all") {
    return {
      title,
      rows: FIELDS.map((field): MenuRow => {
        const go = () => open(field);
        return { key: field, title: FIELD_NAMES[field], about: fieldSays(field, fields[field], titleOf).text, inside: { said: "change", open: go }, choose: go };
      }),
    };
  }
  const value = fields[which];
  const parts = post?.parts ?? [];
  const pick = (row: Omit<MenuRow, "choose">): MenuRow => ({ ...row, choose: () => fill(which, row.key || undefined) });
  /** The menu opens on what is filled in now. */
  const onNow = (menu: BoxMenu): BoxMenu => ({ ...menu, start: Math.max(0, menu.rows.findIndex(({ key }) => key === (value ?? ""))) });
  if (which === "data") {
    const what = value ? named(value) : null;
    return onNow({
      title,
      paste: { value: what && "text" in what ? what.text : "", change: (text) => type(text.trim() ? quoted(text) : undefined) },
      rows: [
        pick({ key: "", title: "Your words", about: asked.about || "the sentence it stands in" }),
        ...pictures.map((picture) => pick({ key: fromPicture(picture.name), title: "Your sketch", about: pictures.length > 1 ? picture.name : "read from the photo", sketch: picture })),
        ...(post ? parts.map((part) => pick({ ...partRow(part, () => undefined), key: `@${post.slug}#${part.id}` })) : []),
      ],
    });
  }
  if (which === "style") {
    const same = post ? parts.filter((part) => blockOf(part.kind) === asked.block) : [];
    return onNow({
      title,
      rows: [
        pick(PICK),
        ...asked.block.styles.map((style) => pick({ key: quoted(style), title: style })),
        ...same.map((part) => pick({ key: `like @${post?.slug}#${part.id}`, title: `Like “${part.title || partKind(part.kind)}”`, about: "same colours and wording", picture: part.kind })),
      ],
    });
  }
  return onNow({
    title,
    rows: [
      pick(PICK),
      ...(cursor ? [pick({ key: AT_CURSOR, title: "Where the cursor is", about: "in the post that is open" })] : []),
      ...parts.map((part) => {
        const place = part.kind === "section" ? "end of" : "after";
        return pick({ key: `${place} @${post?.slug}#${part.id}`, title: `${place === "after" ? "After" : "End of"} “${part.title || partKind(part.kind)}”`, about: place === "after" ? partKind(part.kind) : undefined, picture: part.kind });
      }),
      ...(post ? [pick({ key: `end of @${post.slug}`, title: "End of the post", about: post.title })] : []),
    ],
    hint: post ? undefined : "Point at a post with @ to choose a place in it.",
  });
}
