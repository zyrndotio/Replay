import Image from "next/image";
import { cn } from "@/lib/utils";

type ReplayLogoProps = {
  iconOnly?: boolean;
  className?: string;
};

export function ReplayLogo({ iconOnly = false, className }: ReplayLogoProps) {
  const wordmarkContrastClass =
    "invert brightness-[0.22] sepia-[0.25] dark:invert-0 dark:brightness-100 dark:sepia-0";
  const iconContrastClass =
    "dark:brightness-[2.2] dark:drop-shadow-[0_1px_6px_rgba(255,244,232,0.12)]";

  if (iconOnly) {
    return (
      <Image
        src="/brand/replay-mark.svg"
        alt="Replay"
        width={256}
        height={256}
        priority
        className={cn("size-10", iconContrastClass, className)}
      />
    );
  }

  return (
    <Image
      src="/brand/replay-wordmark.png"
      alt="Replay"
      width={800}
      height={300}
      priority
      className={cn("h-10 w-auto", wordmarkContrastClass, className)}
    />
  );
}
