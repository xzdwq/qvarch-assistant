/**
 * The notebook's state, shared by everything that shows it (and kept while another section is open, so coming
 * back is instant): the tree, the open documents with autosave, and the panes with their tabs. The parts live in
 * src/notebook/workspace/; this is their one entry for the renderer.
 */
export { tree, files, loadTree } from '@nb/workspace/vaultTreeStore'
export { docs, doc, setText, save, saveAll } from '@nb/workspace/noteDocs'
export { takeImages, hasImages, draggedImageUrl } from '@nb/workspace/noteMedia'
export { transcribing } from '@nb/workspace/transcription'
export { layout, openFile, closeTab } from '@nb/workspace/paneLayout'
export { onOutside } from '@nb/workspace/noteSync'
export { noteName, dirOf } from '@nb/domain/notePaths'
