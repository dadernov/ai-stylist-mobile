/**
 * RoomSheet: the room's bottom sheet, a panel of plaster that slides up over the dimmed screen. It is the app's one sheet
 * (StudioSheet), so every existing sheet and dialog is drawn in the room. Props:
 *   visible, onClose, children; title? (Playfair), subtitle?; height? ('92%'; by default content-sized up to 88 %);
 *   scroll? (false: the children lay themselves out, e.g. a SheetFlatList); dismissOnBackdrop? (false while a form is
 *   dirty); closeLabel?.
 */
export { StudioSheet as RoomSheet } from '../studio/StudioSheet';
