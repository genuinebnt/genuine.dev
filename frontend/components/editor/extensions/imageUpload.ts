import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { imageFileProblem } from "../../../lib/admin/media";
import { failureWords } from "../../../lib/failureWords";

export type ImageUploadOptions = {
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<string>;
  /** Told when a file was refused or its upload failed, with the reason in the admin's words. */
  onProblem: (fileName: string, reason: string) => void;
};

const key = new PluginKey<DecorationSet>("imageUpload");

/** The bar that holds an upload's place in the document, and how to move it. */
function progressBar(file: File): { element: HTMLElement; setFraction: (fraction: number) => void } {
  const element = document.createElement("div");
  element.className = "ed-upload";
  element.contentEditable = "false";
  const label = document.createElement("span");
  const track = document.createElement("span");
  track.className = "k-fill";
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", `Uploading ${file.name}`);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  element.append(label, track);
  const setFraction = (fraction: number) => {
    const percent = Math.round(fraction * 100);
    label.textContent = `Uploading ${file.name} · ${percent}%`;
    track.style.setProperty("--filled", String(fraction));
    track.setAttribute("aria-valuenow", String(percent));
  };
  setFraction(0);
  return { element, setFraction };
}

/**
 * Pasting or dropping images uploads them in place: a progress bar holds the spot (it moves
 * with the text typed around it) and is replaced by the image when the upload lands. Alt text
 * stays empty on purpose; the Checks tab asks for it before publishing.
 */
export const ImageUpload = Extension.create<ImageUploadOptions>({
  name: "imageUpload",

  addOptions() {
    return { upload: async () => "", onProblem: () => {} };
  },

  addProseMirrorPlugins() {
    const { editor, options } = this;

    const accept = (files: File[], at: number | null): boolean => {
      const images = files.filter((file) => file.type.startsWith("image/"));
      if (images.length === 0) return false;
      images.forEach((file) => {
        const problem = imageFileProblem(file);
        if (problem) return options.onProblem(file.name, problem);
        const { element, setFraction } = progressBar(file);
        const id = Symbol(file.name);
        const place = () => key.getState(editor.state)?.find(undefined, undefined, (spec) => spec.id === id)[0];
        const widget = Decoration.widget(at ?? editor.state.selection.to, element, { side: 1, id });
        editor.view.dispatch(editor.state.tr.setMeta(key, { add: widget }));
        options
          .upload(file, setFraction)
          .then((src) => {
            const found = place();
            if (found) editor.chain().insertContentAt(found.from, { type: "paragraph", content: [{ type: "image", attrs: { src, alt: "" } }] }).run();
          })
          .catch((failure: unknown) => options.onProblem(file.name, failureWords(failure, "the upload failed")))
          .finally(() => editor.view.dispatch(editor.state.tr.setMeta(key, { remove: id })));
      });
      return true;
    };

    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, set) {
            const mapped = set.map(transaction.mapping, transaction.doc);
            const change = transaction.getMeta(key) as { add?: Decoration; remove?: symbol } | undefined;
            if (change?.add) return mapped.add(transaction.doc, [change.add]);
            if (change?.remove) return mapped.remove(mapped.find(undefined, undefined, (spec) => spec.id === change.remove));
            return mapped;
          },
        },
        props: {
          decorations: (state) => key.getState(state),
          handlePaste: (_view, event) => accept(Array.from(event.clipboardData?.files ?? []), null),
          handleDrop: (view, event) => {
            const files = Array.from(event.dataTransfer?.files ?? []);
            if (files.length === 0) return false;
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? null;
            return accept(files, at);
          },
        },
      }),
    ];
  },
});
