/**
 * @particle-academy/fancy-cms-ui/editor — the WYSIWYG editor.
 *
 * Layers · canvas · inspector over the op-spine, with snapshot undo/redo. Import
 * the lightweight renderer from `./react` for published pages; import the editor
 * here for authoring.
 */
export { Editor, type EditorProps } from "./Editor";
export { EditablePage, type EditablePageProps, type NodeTransform } from "./EditablePage";
export { Canvas, type CanvasProps } from "./Canvas";
export { LayersPanel, type LayersPanelProps } from "./LayersPanel";
export { Inspector, type InspectorProps } from "./Inspector";
export { NodeInspector, type NodeInspectorProps } from "./NodeInspector";
export { INSPECTOR_FIELD_LABELS, type InspectorFieldLabels, type InspectorFieldsOptions, type InspectorFieldText } from "./fields/labels";
export type { ElementDescription } from "./fields/descriptions";
export { FieldSession } from "./fields/session";
export { useEditor, type EditorApi } from "./useEditor";
export { editorReduce, initEditor, type EditorAction, type EditorState } from "./state";
