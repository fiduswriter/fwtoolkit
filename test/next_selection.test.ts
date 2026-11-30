import {GapCursor} from "prosemirror-gapcursor"
import {Schema} from "prosemirror-model"
import {EditorState, TextSelection} from "prosemirror-state"

import {nextSelection} from "../src/prosemirror/next_selection.js"

const schema = new Schema({
    nodes: {
        doc: {content: "block+"},
        paragraph: {content: "inline*", group: "block"},
        rule: {group: "block", atom: true},
        text: {group: "inline"}
    }
})

const paragraph = (text: string) =>
    schema.node("paragraph", null, text ? [schema.text(text)] : [])

describe("nextSelection", () => {
    test("finds nearby inline text in either direction", () => {
        const state = EditorState.create({
            doc: schema.node("doc", null, [paragraph("abc")])
        })

        const forward = nextSelection(state, 1, 1)
        const backward = nextSelection(state, 3, -1)

        expect(forward).toBeInstanceOf(TextSelection)
        expect(forward?.from).toBe(2)
        expect(backward).toBeInstanceOf(TextSelection)
        expect(backward?.from).toBe(2)
    })

    test("uses a gap cursor at a valid boundary between block nodes", () => {
        const state = EditorState.create({
            doc: schema.node("doc", null, [
                paragraph("abc"),
                schema.node("rule"),
                schema.node("rule"),
                paragraph("def")
            ])
        })

        const selection = nextSelection(state, 5, 1)

        expect(selection).toBeInstanceOf(GapCursor)
        expect(selection?.from).toBe(6)
    })

    test("continues past invalid boundaries to the next text selection", () => {
        const state = EditorState.create({
            doc: schema.node("doc", null, [
                paragraph("abc"),
                schema.node("rule"),
                schema.node("rule"),
                paragraph("def")
            ])
        })

        const selection = nextSelection(state, 6, -1)

        expect(selection).toBeInstanceOf(TextSelection)
        expect(selection?.from).toBe(4)
    })

    test("returns undefined at document boundaries and for invalid input", () => {
        const state = EditorState.create({
            doc: schema.node("doc", null, [paragraph("abc")])
        })

        expect(nextSelection(state, 0, -1)).toBeUndefined()
        expect(nextSelection(state, state.doc.nodeSize, 1)).toBeUndefined()
        expect(nextSelection(state, -1, 1)).toBeUndefined()
        expect(nextSelection(state, 1.5, 1)).toBeUndefined()
        expect(nextSelection(state, 1, 0 as -1)).toBeUndefined()
    })
})
