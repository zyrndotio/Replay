import {
  checkTextSafety,
  CONTENT_SAFETY_MESSAGE,
} from "../src/lib/moderation";

export function assertTextSafety(text: string) {
  if (!checkTextSafety(text)) {
    throw new Error(CONTENT_SAFETY_MESSAGE);
  }
}
