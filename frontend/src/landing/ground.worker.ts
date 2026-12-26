import { prepareGround } from "./ground.ts";

const post = self.postMessage.bind(self) as (message: unknown, transfer?: Transferable[]) => void;

prepareGround((w, h) => new OffscreenCanvas(w, h)).then(
  (land) => post(land, [land.soft.buffer, land.edge.buffer, land.packed.buffer]),
  () => post(null),
);
