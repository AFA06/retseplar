/**
 * Starting and stopping a step's video from outside its player (voice control in cooking mode). The player itself
 * knows how to do it, whether it is one of our clips or a YouTube or Vimeo frame; it only has to be told.
 */

export type VideoOrder = "play" | "stop";

const ORDER_EVENT = "step-video-order";
/** Put on the element that listens for orders. */
export const STEP_VIDEO = { "data-step-video": "" } as const;

/** Tells the video on the page what to do. False when the step has no video. */
export function orderStepVideo(order: VideoOrder): boolean {
  const player = document.querySelector<HTMLElement>("main [data-step-video]");
  if (!player) return false;
  if (order === "play") player.scrollIntoView({ behavior: "smooth", block: "center" });
  player.dispatchEvent(new CustomEvent<VideoOrder>(ORDER_EVENT, { detail: order }));
  return true;
}

export function onVideoOrder(element: HTMLElement, handle: (order: VideoOrder) => void): () => void {
  const listener = (event: Event) => handle((event as CustomEvent<VideoOrder>).detail);
  element.addEventListener(ORDER_EVENT, listener);
  return () => element.removeEventListener(ORDER_EVENT, listener);
}
