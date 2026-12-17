import { Modal } from './Modal';

/** Three short lines on the first visit (SPEC section 17). */
export function Intro({ name, close }: { name: string; close: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <Modal title={`Welcome to ${name}`} action="Begin" close={close}>
      <p>A small island floats in the sky, and it is yours.</p>
      <p>
        {touch ? 'Tap' : 'Click'} the land to build. Drag to look around, and{' '}
        {touch ? 'pinch' : 'use the mouse wheel'} to zoom.
      </p>
      <p>Explore the mist at the edge. Your helpers keep working while you are away.</p>
    </Modal>
  );
}
