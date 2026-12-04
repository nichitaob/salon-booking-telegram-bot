function unsupported(): never {
  throw new Error("This Node API is unavailable in the demo.");
}

export const mkdirSync = unsupported;
export const dirname = unsupported;
export const timingSafeEqual = unsupported;
