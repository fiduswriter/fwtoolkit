import type { EditorState, Selection } from "prosemirror-state";
/** Find the next text or gap-cursor selection in a ProseMirror document. */
export declare const nextSelection: (state: EditorState, pos: number, direction: -1 | 1) => Selection | undefined;
//# sourceMappingURL=next_selection.d.ts.map