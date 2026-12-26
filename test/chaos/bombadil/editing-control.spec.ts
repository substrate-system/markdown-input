// Positive control for `editing.spec.ts`, for the page with a bare
// `<markdown-area>`: the same input and the same reading must see an
// edit there. When both runs fail, the fault is not in `<md-input>`.
export { typedTextReachesTheEditor, userActions } from './editing.spec.ts'
