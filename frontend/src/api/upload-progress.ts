import type { AxiosProgressEvent } from "axios";

export function uploadProgressHandler(onProgress?: (percent: number) => void) {
  if (!onProgress) return undefined;

  return ({ loaded, total }: AxiosProgressEvent) => {
    if (total) {
      onProgress(Math.min(100, Math.floor((loaded / total) * 100)));
    }
  };
}
