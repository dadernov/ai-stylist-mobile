/**
 * StageSheet: the stage's bottom sheet, graphite in the show and white in the studio, a mono title. It is the app's one
 * sheet (StudioSheet), so every existing sheet and dialog is drawn on the stage. Props:
 *   visible, onClose, children; title? (a show note, capitals), subtitle?; height? ('92%'; by default content-sized up to
 *   88 %); scroll? (false: the children lay themselves out, e.g. a SheetFlatList); dismissOnBackdrop? (false while a form
 *   is dirty); closeLabel?.
 */
export { StudioSheet as StageSheet } from '../studio/StudioSheet';
