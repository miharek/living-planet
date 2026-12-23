import { Modal } from './Modal';

/** Three short lines on the first visit (SPEC section 17). */
export function Intro({ name, close }: { name: string; close: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <Modal title={`Welcome to ${name}`} action="Begin" close={close}>
      <p>A whole planet lies around you, and you start with empty hands.</p>
      <p>
        {touch
          ? 'Put your left thumb down anywhere to walk. Drag to look around, and pinch out to see the planet.'
          : 'Walk with W, A, S and D. Drag to look around, and scroll out to see the planet.'}
      </p>
      <p>
        {touch ? 'Tap' : 'Click'} a tree or a rock and you go and cut it down. Open your Pack to
        make tools and a fire for the night, and to build huts, which bring helpers. The parts of a
        bike lie out there: find them and ride farther.
      </p>
    </Modal>
  );
}
