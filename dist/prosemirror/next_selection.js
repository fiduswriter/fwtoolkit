import { GapCursor } from "prosemirror-gapcursor";
import { TextSelection } from "prosemirror-state";
/** Find the next text or gap-cursor selection in a ProseMirror document. */
export const nextSelection = (state, pos, direction) => {
    if (!Number.isInteger(pos) ||
        pos < 0 ||
        pos > state.doc.nodeSize ||
        (direction !== -1 && direction !== 1)) {
        return undefined;
    }
    let nextPos = pos;
    while (true) {
        nextPos += direction;
        if (nextPos <= 0 || nextPos >= state.doc.nodeSize) {
            return undefined;
        }
        const $nextPos = state.doc.resolve(nextPos);
        if ($nextPos.parent.inlineContent) {
            return new TextSelection($nextPos);
        }
        if (GapCursor.valid($nextPos)) {
            return new GapCursor($nextPos);
        }
    }
};
//# sourceMappingURL=next_selection.js.map